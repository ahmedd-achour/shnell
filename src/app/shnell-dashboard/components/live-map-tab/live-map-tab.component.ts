import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, AfterViewInit, OnDestroy, ElementRef, ViewChild, NgZone, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import mapboxgl from 'mapbox-gl';
import { DriverRTDBLocation, ShnellUser, Vehicle, Deals, Orders } from '../../models/dashboard.models';
import { DashboardDataService } from '../../services/dashboard-data.service';
import { vehicleImage } from '../../../shared/vehicle-assets';
import {
  MAPBOX_TOKEN, MAPBOX_STYLE_STREET, MAPBOX_STYLE_SATELLITE,
  TN_CENTER_LNGLAT, makeTruckMarkerEl, tnLngLat,
} from '../../../shared/mapbox';

/** What a driver is doing right now, from their own switch, their position age and their deals. */
export type DriverStatus = 'on_trip' | 'available' | 'stale' | 'offline';

/** One driver profile on the map: account, vehicles, status, current trip, last position. */
export interface DriverPin {
  id: string;
  user?: ShnellUser;
  name: string;
  phone: string;
  photo: string | null;
  verified: boolean;
  rating: { avg: number; count: number } | null;
  vehicles: Vehicle[];
  /** The approved vehicle shown on the pin (else the first one). */
  vehicle?: Vehicle;
  status: DriverStatus;
  ts: number;
  lngLat: [number, number] | null;
  trip?: { dealId?: string; orderId: string; stage: string; pickup: string; stops: number; price?: number; currency?: string };
}

/** A position older than this is not "live", even if the driver's switch is on. */
const FRESH_MS = 15 * 60 * 1000;

const STATUS_META: Record<DriverStatus, { label: string; icon: string }> = {
  on_trip: { label: 'On a trip', icon: 'bi-truck' },
  available: { label: 'Available', icon: 'bi-check-circle-fill' },
  stale: { label: 'Online · position old', icon: 'bi-exclamation-triangle-fill' },
  offline: { label: 'Offline', icon: 'bi-moon-fill' },
};

@Component({
  selector: 'app-live-map-tab',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './live-map-tab.component.html',
  styleUrls: ['./live-map-tab.component.css']
})
export class LiveMapTabComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() driverLocations: DriverRTDBLocation[] = [];
  @Input() users: ShnellUser[] = [];
  @Input() vehicles: Vehicle[] = [];
  @Input() deals: Deals[] = [];
  @Input() orders: Orders[] = [];
  /** drivers/{uid} docs (identity verification). */
  @Input() verifications: any[] = [];

  @Output() selectUserForNotification = new EventEmitter<ShnellUser>();
  @Output() inspectDriver = new EventEmitter<string>();

  @ViewChild('mapElement') mapElementRef!: ElementRef<HTMLDivElement>;

  private zone = inject(NgZone);
  readonly locationsError$ = inject(DashboardDataService).locationsError$;
  readonly statusMeta = STATUS_META;
  readonly statusOrder: DriverStatus[] = ['on_trip', 'available', 'stale', 'offline'];
  vehicleImage = vehicleImage;

  private map: mapboxgl.Map | null = null;
  /** Markers kept between updates (moved, not rebuilt) so an open popup stays open. */
  private markers = new Map<string, { marker: mapboxgl.Marker; key: string }>();
  private framedOnce = false;

  pins: DriverPin[] = [];
  counts: Record<DriverStatus, number> = { on_trip: 0, available: 0, stale: 0, offline: 0 };

  searchQuery = '';
  vehicleTypeFilter = 'all';
  /** Statuses shown; offline drivers (last seen days ago) are hidden by default. */
  shown = new Set<DriverStatus>(['on_trip', 'available', 'stale']);
  sortBy: 'status' | 'recent' | 'name' = 'status';
  mapStyle: 'street' | 'satellite' = 'street';
  selectedId: string | null = null;

  /* ─────────────────────────── lifecycle ─────────────────────────── */

  ngAfterViewInit(): void { this.initMap(); }

  ngOnChanges(changes: SimpleChanges): void {
    this.buildPins();
    this.syncMarkers(false);
  }

  ngOnDestroy(): void {
    this.markers.forEach(m => m.marker.remove());
    this.markers.clear();
    this.map?.remove();
    this.map = null;
  }

  private initMap(): void {
    if (!this.mapElementRef?.nativeElement) return;
    mapboxgl.accessToken = MAPBOX_TOKEN;
    this.zone.runOutsideAngular(() => {
      this.map = new mapboxgl.Map({
        container: this.mapElementRef.nativeElement,
        style: this.mapStyle === 'satellite' ? MAPBOX_STYLE_SATELLITE : MAPBOX_STYLE_STREET,
        center: TN_CENTER_LNGLAT,
        zoom: 7,
        attributionControl: false,
      });
      this.map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
      this.map.addControl(new mapboxgl.AttributionControl({ compact: true }));
      this.map.on('load', () => { this.map?.resize(); this.syncMarkers(true); });
    });
  }

  /* ─────────────────────────── data ─────────────────────────── */

  private ms(ts: any): number {
    if (!ts) return 0;
    if (typeof ts === 'number') return ts;
    if (ts.seconds) return ts.seconds * 1000;
    if (ts.toDate) return ts.toDate().getTime();
    const n = new Date(ts).getTime();
    return isNaN(n) ? 0 : n;
  }

  private approved(v: Vehicle): boolean {
    return v.isAdminApproved === true || (v as any).isAdminApproved === 'true';
  }

  /** Every driver account (with or without a position), joined with vehicles, deals and identity. */
  private buildPins(): void {
    const now = Date.now();
    const locById = new Map(this.driverLocations.map(l => [l.driverId, l]));
    const vehiclesBy = new Map<string, Vehicle[]>();
    this.vehicles.forEach(v => { if (v.idDriver) vehiclesBy.set(v.idDriver, [...(vehiclesBy.get(v.idDriver) || []), v]); });
    const verifiedBy = new Map(this.verifications.map((d: any) => [d.uid || d.id, d.isVerified === true]));
    const orderById = new Map(this.orders.map(o => [o.id, o]));
    const liveDealBy = new Map<string, Deals>();
    this.deals.forEach(d => {
      const st = String(d.status || '').toLowerCase();
      if ((st === 'accepted' || st === 'almost') && d.idDriver) {
        const cur = liveDealBy.get(d.idDriver);
        if (!cur || this.ms(d.timestamp) > this.ms(cur.timestamp)) liveDealBy.set(d.idDriver, d);
      }
    });

    const drivers = this.users.filter(u => String(u.role || '').toLowerCase() === 'driver');
    this.pins = drivers.map(u => {
      const id = u.uid || u.id || '';
      const loc = locById.get(id);
      const vehicles = (vehiclesBy.get(id) || []).sort((a, b) => Number(this.approved(b)) - Number(this.approved(a)));
      const deal = liveDealBy.get(id);
      const ts = Number(loc?.ts) || 0;
      const fresh = ts > 0 && now - ts < FRESH_MS;
      const switchOn = (u as any).isActive === true;
      const status: DriverStatus = deal ? 'on_trip' : switchOn && fresh ? 'available' : switchOn ? 'stale' : 'offline';
      const order = deal ? orderById.get(deal.idOrder) : undefined;
      const count = Number((u as any).ratingCount) || 0;
      return {
        id,
        user: u,
        name: u.name || 'Driver ' + id.slice(0, 6),
        phone: u.phone || '',
        photo: (u as any).photoUrl || (u as any).profilePic || (u as any).image || null,
        verified: verifiedBy.get(id) === true,
        rating: count > 0 ? { avg: Number((u as any).ratingAvg) || 0, count } : null,
        vehicles,
        vehicle: vehicles[0],
        status,
        ts,
        lngLat: loc ? tnLngLat(loc.coordinates) : null,
        trip: deal ? {
          dealId: deal.id,
          orderId: deal.idOrder,
          stage: String(deal.status).toLowerCase() === 'almost' ? 'Loaded, on the way' : 'Going to pickup',
          pickup: order?.namePickUp || '—',
          stops: order?.stops?.length || 0,
          price: (deal as any).agreedPrice ?? order?.price,
          currency: (deal as any).currency || order?.currencyCode || 'TND',
        } : undefined,
      } as DriverPin;
    });

    const counts: Record<DriverStatus, number> = { on_trip: 0, available: 0, stale: 0, offline: 0 };
    this.pins.forEach(p => counts[p.status]++);
    this.counts = counts;
  }

  get vehicleTypes(): string[] {
    const set = new Set<string>();
    this.pins.forEach(p => p.vehicles.forEach(v => v.type && set.add(v.type)));
    return [...set].sort();
  }

  get filtered(): DriverPin[] {
    const q = this.searchQuery.toLowerCase().trim();
    const rank: Record<DriverStatus, number> = { on_trip: 0, available: 1, stale: 2, offline: 3 };
    return this.pins
      .filter(p => this.shown.has(p.status))
      .filter(p => this.vehicleTypeFilter === 'all' || p.vehicles.some(v => v.type === this.vehicleTypeFilter))
      .filter(p => !q || p.name.toLowerCase().includes(q) || p.phone.includes(q) || p.id.toLowerCase().includes(q)
        || p.vehicles.some(v => String(v.licensePlate || '').toLowerCase().includes(q)))
      .sort((a, b) => this.sortBy === 'name' ? a.name.localeCompare(b.name)
        : this.sortBy === 'recent' ? b.ts - a.ts
        : rank[a.status] - rank[b.status] || b.ts - a.ts);
  }

  get selected(): DriverPin | null {
    return this.selectedId ? this.pins.find(p => p.id === this.selectedId) || null : null;
  }

  get withoutPosition(): number {
    return this.filtered.filter(p => !p.lngLat).length;
  }

  /* ─────────────────────────── controls ─────────────────────────── */

  toggleStatus(s: DriverStatus): void {
    if (this.shown.has(s)) this.shown.delete(s); else this.shown.add(s);
    this.shown = new Set(this.shown);
    this.syncMarkers(true);
  }

  applyFilters(): void { this.syncMarkers(true); }

  resetFilters(): void {
    this.searchQuery = '';
    this.vehicleTypeFilter = 'all';
    this.shown = new Set<DriverStatus>(['on_trip', 'available', 'stale']);
    this.sortBy = 'status';
    this.syncMarkers(true);
  }

  setMapStyle(style: 'street' | 'satellite'): void {
    if (this.mapStyle === style) return;
    this.mapStyle = style;
    this.map?.setStyle(style === 'satellite' ? MAPBOX_STYLE_SATELLITE : MAPBOX_STYLE_STREET);
  }

  recenter(): void { this.fit(this.filtered); }

  select(p: DriverPin, fly = true): void {
    this.selectedId = p.id;
    if (fly && this.map && p.lngLat) {
      this.map.flyTo({ center: p.lngLat, zoom: Math.max(this.map.getZoom(), 13), duration: 900 });
    }
  }

  closeSelection(): void { this.selectedId = null; }

  openProfile(id: string): void { this.inspectDriver.emit(id); }

  notify(p: DriverPin): void { if (p.user) this.selectUserForNotification.emit(p.user); }

  /* ─────────────────────────── map markers ─────────────────────────── */

  private fit(list: DriverPin[]): void {
    if (!this.map) return;
    const b = new mapboxgl.LngLatBounds();
    list.forEach(p => p.lngLat && b.extend(p.lngLat));
    if (!b.isEmpty()) this.map.fitBounds(b, { padding: 70, maxZoom: 13, duration: 600 });
  }

  /** Adds, moves or removes markers; rebuilds one only when its look changes. */
  private syncMarkers(refit: boolean): void {
    if (!this.map) return;
    const list = this.filtered.filter(p => p.lngLat);
    const keep = new Set(list.map(p => p.id));
    this.markers.forEach((m, id) => { if (!keep.has(id)) { m.marker.remove(); this.markers.delete(id); } });

    for (const p of list) {
      const key = `${p.status}|${p.vehicle?.type || ''}|${p.name}|${p.vehicles.length}|${p.trip?.orderId || ''}`;
      const cur = this.markers.get(p.id);
      if (cur && cur.key === key) { cur.marker.setLngLat(p.lngLat!); continue; }
      cur?.marker.remove();
      const el = makeTruckMarkerEl(vehicleImage(p.vehicle?.type), { size: 30, live: p.status === 'available' || p.status === 'on_trip' });
      el.classList.add('pin-status', `pin-${p.status}`);
      el.title = `${p.name} · ${STATUS_META[p.status].label}`;
      el.addEventListener('click', () => this.zone.run(() => this.select(p, false)));
      const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
        .setLngLat(p.lngLat!)
        .setPopup(this.popupFor(p))
        .addTo(this.map);
      this.markers.set(p.id, { marker, key });
    }

    if (refit || !this.framedOnce) {
      if (list.length) this.framedOnce = true;
      this.fit(list);
    }
  }

  /** Popup: the driver profile in short, with buttons wired to the console. */
  private popupFor(p: DriverPin): mapboxgl.Popup {
    const esc = (x: unknown) => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);
    const veh = p.vehicles.length
      ? p.vehicles.map(v => `<li><span class="dot ${this.approved(v) ? 'ok' : 'wait'}"></span>${esc(v.type || 'vehicle')}${v.licensePlate ? ' · ' + esc(v.licensePlate) : ''}${this.approved(v) ? '' : ' <em>(not approved)</em>'}</li>`).join('')
      : '<li><em>No vehicle registered</em></li>';
    const box = document.createElement('div');
    box.className = 'map-driver-popup';
    box.innerHTML = `
      <div class="map-driver-popup__head">
        ${p.photo ? `<img class="map-driver-popup__avatar" src="${esc(p.photo)}" alt="">` : `<span class="map-driver-popup__avatar">${esc(p.name.charAt(0).toUpperCase())}</span>`}
        <div>
          <h6 class="mb-0">${esc(p.name)}${p.verified ? ' <i class="bi bi-patch-check-fill" title="Identity verified"></i>' : ''}</h6>
          <div class="muted small">${esc(STATUS_META[p.status].label)} · ${esc(this.ago(p.ts))}</div>
        </div>
      </div>
      ${p.trip ? `<div class="map-driver-popup__trip"><i class="bi bi-signpost-split me-1"></i>${esc(p.trip.stage)} · ${esc(p.trip.pickup)}</div>` : ''}
      <ul class="map-driver-popup__veh-list">${veh}</ul>
      <button type="button" class="map-driver-popup__btn" data-act="profile"><i class="bi bi-person-vcard me-1"></i>Open driver profile</button>`;
    box.querySelector('[data-act="profile"]')?.addEventListener('click', () => this.zone.run(() => this.openProfile(p.id)));
    return new mapboxgl.Popup({ offset: 18, closeButton: true, maxWidth: '260px' }).setDOMContent(box);
  }

  /* ─────────────────────────── display helpers ─────────────────────────── */

  ago(ts?: number): string {
    if (!ts) return 'no position yet';
    const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (s < 60) return `${s}s ago`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} min ago`;
    const h = Math.floor(m / 60);
    if (h < 48) return `${h} h ago`;
    return `${Math.floor(h / 24)} days ago`;
  }

  isApproved(v: Vehicle): boolean { return this.approved(v); }

  trackPin(_: number, p: DriverPin): string { return p.id; }
}
