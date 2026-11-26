import { AfterViewInit, Component, ElementRef, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import mapboxgl from 'mapbox-gl';
import { MAPBOX_TOKEN, MAPBOX_STYLE_STREET, makePinEl, makeTruckMarkerEl } from '../../shared/mapbox';
import { toastError } from '../../shared/swal';
import { BizService, vehicleImage } from './biz.service';
import { BizChatComponent } from './biz-chat.component';
import { DriverCard, LiveStop, LiveTrip } from './biz-models';

const STOP_STATE: Record<string, { label: string; tone: string; color: string }> = {
  pending:    { label: 'À livrer',   tone: 'tone-muted', color: '#F59E0B' },
  on_the_way: { label: 'En route',   tone: 'tone-info',  color: '#2563EB' },
  delivered:  { label: 'Livré',      tone: 'tone-ok',    color: '#0E7A5F' },
  failed:     { label: 'Échec',      tone: 'tone-bad',   color: '#DC2626' },
};

/**
 * One booked trip, opened from "Trajets en cours": the map with the driver's
 * live position (as the client app's tracking screen), every stop and its
 * state, the driver's card with their personal phone (the in-app call is
 * for the mobile apps), and the live chat with the driver.
 */
@Component({
  selector: 'app-biz-trip-panel',
  standalone: true,
  imports: [CommonModule, BizChatComponent],
  templateUrl: './biz-trip-panel.component.html',
  styleUrls: ['./biz.css'],
})
export class BizTripPanelComponent implements OnChanges, AfterViewInit, OnDestroy {
  @Input() trip!: LiveTrip;
  @Input() stateLabel = '';
  @Input() stateTone = '';
  @Output() closed = new EventEmitter<void>();
  @ViewChild('mapEl') mapEl?: ElementRef<HTMLDivElement>;

  private biz = inject(BizService);
  private zone = inject(NgZone);

  stops: LiveStop[] = [];
  driver: DriverCard | null = null;
  phone = '';
  phoneBusy = false;
  driverPos: { lat: number; lng: number; ts: number } | null = null;
  readonly stopState = STOP_STATE;

  private map: mapboxgl.Map | null = null;
  private markers: mapboxgl.Marker[] = [];
  private truck: mapboxgl.Marker | null = null;
  private fitted = false;
  private unsubStops: () => void = () => {};
  private unsubPos: () => void = () => {};
  private watching = { order: '', driver: '' };

  get live(): boolean { return ['assigned', 'in_progress'].includes(this.trip?.state); }
  get chatOpen(): boolean { return ['accepted', 'almost'].includes(this.trip?.dealStatus); }
  get delivered(): number { return this.stops.filter((s) => s.state === 'delivered').length; }
  get codTotal(): number { return this.stops.reduce((n, s) => n + (s.parcelPrice || 0), 0); }

  ngOnChanges(ch: SimpleChanges): void {
    const t = this.trip;
    if (!t) return;
    if (this.watching.order !== t.orderId) {
      this.watching.order = t.orderId;
      this.unsubStops();
      this.stops = [];
      this.fitted = false;
      this.phone = '';
      this.unsubStops = this.biz.watchStops(t.stopIds, (s) => this.zone.run(() => { this.stops = s; this.draw(); }));
    }
    const driverId = this.live ? t.driverId : '';
    if (this.watching.driver !== driverId) {
      this.watching.driver = driverId;
      this.unsubPos();
      this.driverPos = null;
      this.driver = null;
      if (t.driverId) this.biz.driverCard(t.driverId).then((c) => (this.driver = c));
      if (driverId) {
        this.unsubPos = this.biz.watchDriverPosition(driverId, (p) => this.zone.run(() => { this.driverPos = p; this.drawTruck(); }));
      }
    } else if (t.driverId && !this.driver) {
      this.biz.driverCard(t.driverId).then((c) => (this.driver = c));
    }
    if (ch['trip'] && this.map) this.draw();
  }

  ngAfterViewInit(): void {
    if (!this.mapEl || !MAPBOX_TOKEN) return;
    (mapboxgl as any).accessToken = MAPBOX_TOKEN;
    this.map = new mapboxgl.Map({
      container: this.mapEl.nativeElement, style: MAPBOX_STYLE_STREET,
      center: [this.trip.pickupLng ?? 10.1815, this.trip.pickupLat ?? 36.8065], zoom: 9, attributionControl: false,
    });
    this.map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    this.map.on('load', () => { this.draw(); this.drawTruck(); });
  }

  ngOnDestroy(): void {
    this.unsubStops();
    this.unsubPos();
    this.map?.remove();
  }

  private draw(): void {
    if (!this.map) return;
    this.markers.forEach((m) => m.remove());
    this.markers = [];
    const bounds = new mapboxgl.LngLatBounds();
    const t = this.trip;
    if (t.pickupLat != null && t.pickupLng != null) {
      this.markers.push(new mapboxgl.Marker({ element: makePinEl('R', '#0E7A5F', 28) }).setLngLat([t.pickupLng, t.pickupLat]).addTo(this.map));
      bounds.extend([t.pickupLng, t.pickupLat]);
    }
    this.stops.forEach((s, i) => {
      if (s.lat == null || s.lng == null) return;
      const color = (STOP_STATE[s.state] || STOP_STATE['pending']).color;
      this.markers.push(new mapboxgl.Marker({ element: makePinEl(String(i + 1), color, 24) }).setLngLat([s.lng, s.lat]).addTo(this.map!));
      bounds.extend([s.lng, s.lat]);
    });
    if (this.driverPos) bounds.extend([this.driverPos.lng, this.driverPos.lat]);
    if (!this.fitted && !bounds.isEmpty()) {
      this.map.fitBounds(bounds, { padding: 46, maxZoom: 13, duration: 0 });
      this.fitted = true;
    }
  }

  private drawTruck(): void {
    if (!this.map) return;
    if (!this.driverPos) { this.truck?.remove(); this.truck = null; return; }
    const at: [number, number] = [this.driverPos.lng, this.driverPos.lat];
    if (!this.truck) {
      this.truck = new mapboxgl.Marker({ element: makeTruckMarkerEl(vehicleImage(this.trip.types[0] || ''), { live: true }) }).setLngLat(at).addTo(this.map);
    } else {
      this.truck.setLngLat(at);
    }
  }

  /** The driver on the map, centred. */
  focusDriver(): void {
    if (this.map && this.driverPos) this.map.flyTo({ center: [this.driverPos.lng, this.driverPos.lat], zoom: 13 });
  }

  /** The driver's personal number (tripContactPhone: only while the trip is live). */
  async showPhone(): Promise<void> {
    if (this.phone || this.phoneBusy) return;
    this.phoneBusy = true;
    try {
      this.phone = (await this.biz.driverPhone(this.trip.orderId)).phone;
    } catch (e: any) {
      toastError('Numéro indisponible', e?.message);
    } finally {
      this.phoneBusy = false;
    }
  }

  get truckImg(): string { return vehicleImage(this.trip.types[0] || ''); }

  get whatsapp(): string { return 'https://wa.me/' + this.phone.replace(/\D/g, ''); }

  ago(ms: number): string {
    const m = Math.round((Date.now() - ms) / 60000);
    return m < 1 ? 'à l’instant' : m < 60 ? `il y a ${m} min` : `il y a ${Math.round(m / 60)} h`;
  }

  stars(r: number): string { return r > 0 ? r.toFixed(1) : '—'; }
}
