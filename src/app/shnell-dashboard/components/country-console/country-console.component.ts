import { Component, ElementRef, Input, NgZone, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import mapboxgl from 'mapbox-gl';
import {
  RegionAdminService, RegionDriver, RegionOverview, RegionPin, RegionTransactions, regionError,
} from '../../../shared/region-admin.service';
import { COUNTRY_OPTIONS, countryFlag, countryName } from '../../../shared/admin-countries';
import { MAPBOX_STYLE_STREET, MAPBOX_TOKEN, makeDotEl } from '../../../shared/mapbox';
import { vehicleImage, onVehicleImgError } from '../../../shared/vehicle-assets';

export type CountryPage = 'home' | 'drivers' | 'money' | 'map' | 'services' | 'assistant';

const VEHICLE_NAMES: Record<string, string> = {
  super_light: 'Scooter', personal_car: 'Personal car', light: 'Small van', light_medium: 'Pick-up',
  medium: 'Large van', medium_heavy: 'Flatbed truck', heavy: 'Box truck', super_heavy: 'Semi-trailer', tow_truck: 'Tow truck',
};

const SERVICE_TEXT: Record<string, { label: string; help: string; icon: string }> = {
  freight: { label: 'Freight', help: 'Moving goods, house moves, deliveries.', icon: 'bi-truck' },
  towing: { label: 'Towing', help: 'Breakdowns and moving a car or van.', icon: 'bi-car-front-fill' },
  parcel: { label: 'Parcels', help: 'Small parcels and documents.', icon: 'bi-box-seam' },
};

/**
 * One country's console: home, drivers, money, live map, services and an AI
 * assistant. A country admin sees only their country (the server enforces
 * it); a super admin opens it with a country picker.
 */
@Component({
  selector: 'app-country-console',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './country-console.component.html',
  styleUrls: ['../../hub.css', './country-console.component.css'],
})
export class CountryConsoleComponent implements OnInit, OnDestroy {
  private api = inject(RegionAdminService);
  private zone = inject(NgZone);

  /** Super admins may switch country; country admins are fixed. */
  @Input() superMode = false;
  @Input() country = 'TN';

  @ViewChild('mapEl') mapEl?: ElementRef<HTMLDivElement>;

  readonly pages: { id: CountryPage; label: string; icon: string; help: string }[] = [
    { id: 'home', label: 'Home', icon: 'bi-house-door-fill', help: 'The country at a glance: drivers, orders and money over the last 30 days.' },
    { id: 'drivers', label: 'Drivers', icon: 'bi-people-fill', help: 'Every driver in the country, with vehicles, status and wallet balance.' },
    { id: 'money', label: 'Money', icon: 'bi-wallet2', help: 'Commissions, wallet top-ups and adjustments of the country\'s drivers.' },
    { id: 'map', label: 'Live map', icon: 'bi-geo-alt-fill', help: 'Where the country\'s drivers are right now.' },
    { id: 'services', label: 'Services', icon: 'bi-toggles', help: 'Which services customers in this country can book.' },
    { id: 'assistant', label: 'Ask the AI', icon: 'bi-stars', help: 'Ask questions about this country\'s data in plain words.' },
  ];
  readonly countries = COUNTRY_OPTIONS;
  readonly flag = countryFlag;
  readonly countryName = countryName;
  readonly vehicleImage = vehicleImage;
  readonly onImgError = onVehicleImgError;

  page: CountryPage = 'home';
  loading = false;
  error = '';

  overview: RegionOverview | null = null;
  drivers: RegionDriver[] = [];
  driverFilter: 'all' | 'online' | 'unverified' | 'banned' = 'all';
  driverSearch = '';
  openDriver: RegionDriver | null = null;
  tx: RegionTransactions | null = null;
  pins: RegionPin[] = [];
  services: Record<string, boolean> = {};
  servicesSaved = '';
  savingServices = false;

  question = '';
  chat: { role: 'admin' | 'assistant'; text: string }[] = [];
  asking = false;

  private map: mapboxgl.Map | null = null;
  private markers: mapboxgl.Marker[] = [];
  private mapTimer: any = null;

  get pageInfo() { return this.pages.find(p => p.id === this.page)!; }
  get serviceKeys() { return Object.keys(SERVICE_TEXT); }
  serviceText(k: string) { return SERVICE_TEXT[k]; }
  vehicleName(t: string) { return VEHICLE_NAMES[t] || t || 'Other'; }

  ngOnInit(): void { this.load(); }
  ngOnDestroy(): void { this.stopMap(); }

  setCountry(cc: string) {
    this.country = cc;
    this.overview = null; this.drivers = []; this.tx = null; this.pins = []; this.chat = []; this.openDriver = null;
    this.load();
  }

  go(p: CountryPage) {
    if (p === this.page) return;
    if (this.page === 'map') this.stopMap();
    this.page = p;
    this.error = '';
    this.load();
  }

  async load() {
    this.loading = true;
    this.error = '';
    try {
      switch (this.page) {
        case 'home': this.overview = await this.api.overview(this.country); this.services = this.overview.services; break;
        case 'drivers': this.drivers = (await this.api.drivers(this.country)).drivers; break;
        case 'money': this.tx = await this.api.transactions(this.country); break;
        case 'services': this.services = (await this.api.services(this.country)).services; break;
        case 'map': await this.loadMap(); break;
        case 'assistant': break;
      }
    } catch (e) {
      this.error = regionError(e);
    } finally {
      this.loading = false;
    }
  }

  /* ---------------- home ---------------- */

  get days(): { day: string; n: number; pct: number }[] {
    const per = this.overview?.orders.perDay || {};
    const out: { day: string; n: number; pct: number }[] = [];
    for (let i = 29; i >= 0; i--) {
      const day = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      out.push({ day, n: per[day] || 0, pct: 0 });
    }
    const max = Math.max(1, ...out.map(d => d.n));
    out.forEach(d => d.pct = Math.round(d.n / max * 100));
    return out;
  }

  rows(rec: Record<string, number> | undefined): { key: string; n: number; pct: number }[] {
    const list = Object.entries(rec || {}).map(([key, n]) => ({ key, n, pct: 0 })).sort((a, b) => b.n - a.n);
    const max = Math.max(1, ...list.map(r => r.n));
    list.forEach(r => r.pct = Math.round(r.n / max * 100));
    return list;
  }

  /** Delivered-trip value per currency, the country's own currency first. */
  get gmvRows(): { cur: string; amount: number }[] {
    const o = this.overview;
    if (!o) return [];
    const by = o.orders.gmvByCurrency || (o.orders.gmv ? { [o.currency]: o.orders.gmv } : {});
    return Object.entries(by).map(([cur, amount]) => ({ cur, amount }))
      .sort((a, b) => Number(b.cur === o.currency) - Number(a.cur === o.currency) || b.amount - a.amount);
  }

  moneyRows(rec: Record<string, any> | undefined) { return Object.entries(rec || {}).map(([cur, r]) => ({ cur, ...r })); }

  /* ---------------- drivers ---------------- */

  get shownDrivers(): RegionDriver[] {
    const q = this.driverSearch.trim().toLowerCase();
    return this.drivers.filter(d => {
      if (this.driverFilter === 'online' && !d.online) return false;
      if (this.driverFilter === 'unverified' && d.isVerified) return false;
      if (this.driverFilter === 'banned' && !d.isBanned) return false;
      if (!q) return true;
      return `${d.name} ${d.phone} ${d.email} ${d.vehicles.map(v => v.plate).join(' ')}`.toLowerCase().includes(q);
    }).sort((a, b) => Number(b.online) - Number(a.online) || b.completedTrips - a.completedTrips);
  }
  count(f: 'all' | 'online' | 'unverified' | 'banned') {
    return this.drivers.filter(d => f === 'all' || (f === 'online' ? d.online : f === 'banned' ? d.isBanned : !d.isVerified)).length;
  }

  /* ---------------- services ---------------- */

  async toggleService(k: string) {
    const next = { ...this.services, [k]: !this.services[k] };
    if (!Object.values(next).some(Boolean)) { this.error = 'At least one service must stay open.'; return; }
    this.savingServices = true;
    this.error = '';
    try {
      this.services = (await this.api.saveServices(this.country, next)).services;
      this.servicesSaved = `${SERVICE_TEXT[k].label} ${this.services[k] ? 'opened' : 'closed'} in ${countryName(this.country)}.`;
    } catch (e) {
      this.error = regionError(e);
    } finally {
      this.savingServices = false;
    }
  }

  /* ---------------- map ---------------- */

  private async loadMap() {
    this.pins = (await this.api.map(this.country)).drivers;
    setTimeout(() => this.drawMap(), 0);
    if (!this.mapTimer) this.mapTimer = setInterval(() => this.refreshPins(), 30000);
  }

  private async refreshPins() {
    if (this.page !== 'map') return;
    try { this.pins = (await this.api.map(this.country)).drivers; this.drawMap(); } catch { /* keep the last pins */ }
  }

  private drawMap() {
    const el = this.mapEl?.nativeElement;
    if (!el) return;
    this.zone.runOutsideAngular(() => {
      if (!this.map) {
        mapboxgl.accessToken = MAPBOX_TOKEN;
        this.map = new mapboxgl.Map({ container: el, style: MAPBOX_STYLE_STREET, center: [10.18, 36.8], zoom: 5, attributionControl: false });
        this.map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
        this.map.on('load', () => this.placePins(true));
      } else this.placePins(false);
    });
  }

  private placePins(fit: boolean) {
    if (!this.map) return;
    this.markers.forEach(m => m.remove());
    this.markers = [];
    const bounds = new mapboxgl.LngLatBounds();
    for (const p of this.pins) {
      const el = makeDotEl(p.online ? '#2E7D32' : '#8A9BB0', 14);
      el.title = `${p.name || 'Driver'}${p.online ? ' (online)' : ''}`;
      const box = document.createElement('div');
      box.style.fontSize = '12px';
      const title = document.createElement('strong'); title.textContent = p.name || 'Driver'; box.appendChild(title);
      const lines = [p.online ? 'Online' : 'Offline', p.phone, p.vehicleTypes.map(t => this.vehicleName(t)).join(', '),
        `${p.completedTrips} trips · ★ ${p.ratingAvg.toFixed(1)}`, `Seen ${new Date(p.ts).toLocaleString()}`];
      for (const l of lines.filter(Boolean)) { const d = document.createElement('div'); d.textContent = l; box.appendChild(d); }
      const m = new mapboxgl.Marker({ element: el }).setLngLat([p.lng, p.lat])
        .setPopup(new mapboxgl.Popup({ offset: 12, maxWidth: '240px' }).setDOMContent(box)).addTo(this.map);
      this.markers.push(m);
      bounds.extend([p.lng, p.lat]);
    }
    if (fit && this.pins.length) this.map.fitBounds(bounds, { padding: 60, maxZoom: 12, duration: 0 });
  }

  private stopMap() {
    if (this.mapTimer) { clearInterval(this.mapTimer); this.mapTimer = null; }
    this.markers.forEach(m => m.remove());
    this.markers = [];
    this.map?.remove();
    this.map = null;
  }

  get onlinePins() { return this.pins.filter(p => p.online).length; }

  /* ---------------- assistant ---------------- */

  async ask() {
    const q = this.question.trim();
    if (!q || this.asking) return;
    const history = this.chat.slice(-6).map(m => ({ role: m.role, text: m.text }));
    this.chat.push({ role: 'admin', text: q });
    this.question = '';
    this.asking = true;
    try {
      this.chat.push({ role: 'assistant', text: (await this.api.ask(this.country, q, history)).answer || 'No answer.' });
    } catch (e) {
      this.chat.push({ role: 'assistant', text: regionError(e) });
    } finally {
      this.asking = false;
    }
  }

  readonly suggestions = [
    'How many drivers are online now?',
    'Which vehicle types are missing?',
    'How much commission did we earn this month?',
    'Which drivers have a negative balance?',
  ];

  ms(t: number) { return t ? new Date(t) : null; }
}
