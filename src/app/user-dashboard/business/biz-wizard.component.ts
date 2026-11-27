import { AfterViewInit, Component, ElementRef, EventEmitter, NgZone, OnDestroy, OnInit, Output, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import mapboxgl from 'mapbox-gl';
import { GeoHit, MAPBOX_STYLE_STREET, MAPBOX_TOKEN, makePinEl, mapboxForwardGeocode } from '../../shared/mapbox';
import { toastError, toastSuccess } from '../../shared/swal';
import { BizService, callableError, vehicleImage } from './biz.service';
import { BIZ_MAX_STOPS, BizStop, BizTrip, ReturnMatch, newStop, newTrip, stopHasPhone } from './biz-models';


type Step = 1 | 2 | 3;
/** What the search box fills: the pickup, a new stop, or stop #i. */
type Target = { kind: 'pickup' } | { kind: 'add' } | { kind: 'stop'; index: number };

/**
 * Shnell Business → Nouveau trajet, for professionals who know their trip:
 *   1. Itinéraire — one address search; pickup, then stops (add / edit /
 *      remove / reorder), receiver phone per stop; map on the side.
 *   2. Véhicules — every vehicle type with Shnell's price for this route;
 *      pick one or several (the trip goes to drivers of each, at its price).
 *   3. Confirmer — when, who drives, an optional note; then book.
 * No load questions. Same server: bizQuote, then bizBook.
 */
@Component({
  selector: 'app-biz-wizard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './biz-wizard.component.html',
  styleUrls: ['./biz.css', './biz-wizard.css'],
})
export class BizWizardComponent implements OnInit, AfterViewInit, OnDestroy {
  @Output() openLive = new EventEmitter<void>();
  @Output() openBulk = new EventEmitter<void>();
  @ViewChild('mapEl') mapEl?: ElementRef<HTMLDivElement>;
  @ViewChild('searchEl') searchEl?: ElementRef<HTMLInputElement>;

  biz = inject(BizService);
  private zone = inject(NgZone);

  readonly steps = [
    { n: 1 as Step, label: 'Itinéraire' },
    { n: 2 as Step, label: 'Véhicules' },
    { n: 3 as Step, label: 'Confirmer' },
  ];
  readonly maxStops = BIZ_MAX_STOPS;
  step: Step = 1;
  trip: BizTrip = this.fresh();

  /* step 1: search */
  target: Target = { kind: 'pickup' };
  query = '';
  hits: GeoHit[] = [];
  /** The text `hits` answer (Enter must never pick results of older text). */
  private hitsFor = '';
  searching = false;
  private typeTimer: any;

  /* step 2: vehicles */
  quoting = false;
  /** Vehicle types picked (the trip is offered to drivers of each). */
  kept = new Set<string>();

  /* step 3: confirm */
  note = '';
  when: 'now' | 'later' = 'now';
  driverMode: 'network' | 'fleet' = 'network';
  booking = false;

  private map: mapboxgl.Map | null = null;
  private markers: mapboxgl.Marker[] = [];
  /** The draft survives a refresh (this browser, this account) until booked. */
  private saver: any;
  private lastSaved = '';
  private get draftKey(): string { return `biz_wizard_v1_${this.biz.uid}`; }

  ngOnInit(): void {
    this.biz.init();
    this.restoreDraft();
    this.saver = setInterval(() => this.saveDraft(), 1500);
  }

  private snapshot(): string {
    const t = { ...this.trip, quote: null, quoting: false, status: 'draft', error: '' };
    return JSON.stringify({ t, step: Math.min(this.step, 2), kept: [...this.kept], note: this.note, when: this.when, driverMode: this.driverMode });
  }

  private saveDraft(): void {
    if (!this.biz.uid) return;
    const empty = this.trip.pickupLat == null && !this.trip.stops.length;
    const snap = empty ? '' : this.snapshot();
    if (snap === this.lastSaved) return;
    this.lastSaved = snap;
    try { snap ? localStorage.setItem(this.draftKey, snap) : localStorage.removeItem(this.draftKey); } catch { /* storage full / off */ }
  }

  private restoreDraft(): void {
    try {
      const raw = this.biz.uid ? localStorage.getItem(this.draftKey) : null;
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || !d.t) return;
      this.trip = { ...this.fresh(), ...d.t, quote: null, roadSig: '' };
      this.kept = new Set(Array.isArray(d.kept) ? d.kept.map(String) : []);
      this.note = String(d.note || '');
      this.when = d.when === 'later' ? 'later' : 'now';
      this.driverMode = d.driverMode === 'fleet' ? 'fleet' : 'network';
      this.target = { kind: this.trip.pickupLat == null ? 'pickup' : 'add' };
      this.step = (d.step === 2 ? 2 : 1) as Step;
      if (this.step === 2) setTimeout(() => this.price(), 0);
      this.lastSaved = raw;
      setTimeout(() => this.refreshRoute(), 0);
    } catch { /* a broken draft is dropped */ }
  }

  ngAfterViewInit(): void {
    this.initMap();
    setTimeout(() => this.searchEl?.nativeElement.focus(), 50);
  }

  ngOnDestroy(): void {
    clearTimeout(this.typeTimer);
    clearInterval(this.saver);
    this.saveDraft();
    this.map?.remove();
  }

  private fresh(): BizTrip {
    const t = newTrip(1);
    t.stops = [];
    return t;
  }

  /* ============================== step 1: route ============================== */

  get pickupSet(): boolean { return this.trip.pickupLat != null; }

  get searchLabel(): string {
    const t = this.target;
    if (t.kind === 'pickup') return 'Lieu de prise en charge';
    if (t.kind === 'stop') return `Modifier l’arrêt ${t.index + 1}`;
    return `Lieu de livraison${this.trip.stops.length ? ' (arrêt ' + (this.trip.stops.length + 1) + ')' : ''}`;
  }

  get searchPlaceholder(): string {
    return this.target.kind === 'pickup' ? 'Où récupérer la marchandise ?' : 'Où livrer ?';
  }

  setTarget(t: Target): void {
    this.target = t;
    this.query = '';
    this.hits = [];
    setTimeout(() => this.searchEl?.nativeElement.focus(), 0);
  }

  onType(): void {
    clearTimeout(this.typeTimer);
    const q = this.query.trim();
    if (q.length < 2) { this.hits = []; this.searching = false; return; }
    this.searching = true;
    this.typeTimer = setTimeout(async () => {
      const hits = await mapboxForwardGeocode(q, 6).catch(() => [] as GeoHit[]);
      this.zone.run(() => {
        if (this.query.trim() !== q) return;
        this.hits = hits;
        this.hitsFor = q;
        this.searching = false;
      });
    }, 250);
  }

  /** Enter: the first result for exactly what is typed (searched now if needed). */
  async enter(): Promise<void> {
    const q = this.query.trim();
    if (q.length < 2) return;
    if (this.hitsFor === q && this.hits[0]) { this.choose(this.hits[0]); return; }
    clearTimeout(this.typeTimer);
    this.searching = true;
    const hits = await mapboxForwardGeocode(q, 6).catch(() => [] as GeoHit[]);
    this.zone.run(() => {
      this.searching = false;
      if (this.query.trim() !== q) return;
      if (hits[0]) this.choose(hits[0]);
      else { this.hits = []; toastError('Adresse introuvable', 'Essayez avec la ville ou un lieu proche.'); }
    });
  }

  /** Same place (~50 m) as the pickup or another stop. */
  private duplicate(lat: number, lng: number, except = -1): string {
    const near = (a: number | null, b: number | null) => a != null && b != null && Math.abs(a - lat) < 0.0005 && Math.abs(b - lng) < 0.0005;
    if (this.target.kind !== 'pickup' && near(this.trip.pickupLat, this.trip.pickupLng)) return 'C’est le lieu de prise en charge.';
    const i = this.trip.stops.findIndex((s, k) => k !== except && near(s.lat, s.lng));
    return i >= 0 ? `Déjà dans le trajet (arrêt ${i + 1}).` : '';
  }

  choose(h: GeoHit): void {
    const lat = Number(h.lat), lng = Number(h.lon);
    const t = this.target;
    const dup = t.kind === 'pickup' ? '' : this.duplicate(lat, lng, t.kind === 'stop' ? t.index : -1);
    if (dup) { toastError('Adresse déjà utilisée', dup); return; }
    if (t.kind === 'pickup') {
      Object.assign(this.trip, { pickupAddress: h.display_name, pickupLat: lat, pickupLng: lng });
    } else if (t.kind === 'stop' && this.trip.stops[t.index]) {
      Object.assign(this.trip.stops[t.index], { address: h.display_name, lat, lng });
    } else if (this.trip.stops.length < BIZ_MAX_STOPS) {
      this.trip.stops.push({ ...newStop(), address: h.display_name, lat, lng });
    }
    this.trip.quote = null;
    this.query = '';
    this.hits = [];
    this.hitsFor = '';
    // Next point to fill, as the app: pickup -> first stop -> more stops.
    this.target = { kind: 'add' };
    this.refreshRoute();
    if (this.trip.stops.length >= BIZ_MAX_STOPS) this.searchEl?.nativeElement.blur();
    else setTimeout(() => this.searchEl?.nativeElement.focus(), 0);
  }

  removePickup(): void {
    Object.assign(this.trip, { pickupAddress: '', pickupLat: null, pickupLng: null, quote: null });
    this.setTarget({ kind: 'pickup' });
    this.refreshRoute();
  }

  removeStop(i: number): void {
    this.trip.stops.splice(i, 1);
    this.trip.quote = null;
    if (this.target.kind === 'stop') this.target = { kind: 'add' };
    this.refreshRoute();
  }

  move(i: number, d: -1 | 1): void {
    const j = i + d;
    const s = this.trip.stops;
    if (j < 0 || j >= s.length) return;
    [s[i], s[j]] = [s[j], s[i]];
    this.trip.keepOrder = true;      // the dispatcher's order now
    this.trip.quote = null;
    this.refreshRoute();
  }

  optimise(): void {
    this.trip.keepOrder = false;
    this.trip.roadSig = '';
    this.trip.quote = null;
    this.refreshRoute();
  }

  trackStop(_: number, s: BizStop): string { return s.uid; }

  get routeProblem(): string {
    if (!this.pickupSet) return 'Choisissez le lieu de prise en charge';
    if (!this.trip.stops.length) return 'Ajoutez au moins un lieu de livraison';
    const i = this.trip.stops.findIndex((s) => !stopHasPhone(s));
    if (i >= 0) return `Téléphone du destinataire manquant (arrêt ${i + 1})`;
    return '';
  }

  /* ============================== map ============================== */

  private initMap(): void {
    if (!this.mapEl || !MAPBOX_TOKEN || this.map) return;
    (mapboxgl as any).accessToken = MAPBOX_TOKEN;
    this.map = new mapboxgl.Map({
      container: this.mapEl.nativeElement, style: MAPBOX_STYLE_STREET,
      center: [10.1815, 36.8065], zoom: 6.4, attributionControl: false,
    });
    this.map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    this.map.on('load', () => this.draw());
  }

  private async refreshRoute(): Promise<void> {
    this.draw();
    const t = this.trip;
    if (t.pickupLat == null || !t.stops.length) return;
    try {
      await this.biz.plan(t);
    } finally {
      this.zone.run(() => this.draw());
    }
  }

  private draw(): void {
    const map = this.map;
    if (!map || !map.isStyleLoaded()) return;
    this.markers.forEach((m) => m.remove());
    this.markers = [];
    const t = this.trip;
    const b = new mapboxgl.LngLatBounds();
    if (t.pickupLat != null && t.pickupLng != null) {
      this.markers.push(new mapboxgl.Marker({ element: makePinEl('R', '#0E7A5F', 30) }).setLngLat([t.pickupLng, t.pickupLat]).addTo(map));
      b.extend([t.pickupLng, t.pickupLat]);
    }
    t.stops.forEach((s, i) => {
      if (s.lat == null || s.lng == null) return;
      this.markers.push(new mapboxgl.Marker({ element: makePinEl(String(i + 1), '#17140D', 26) }).setLngLat([s.lng, s.lat]).addTo(map));
      b.extend([s.lng, s.lat]);
    });
    const line = this.biz.routeLines.get(t.key) || [];
    const data: any = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } };
    const src = map.getSource('wz-route') as mapboxgl.GeoJSONSource | undefined;
    if (src) src.setData(data);
    else {
      map.addSource('wz-route', { type: 'geojson', data });
      map.addLayer({ id: 'wz-route', type: 'line', source: 'wz-route', layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#0E7A5F', 'line-width': 4.5, 'line-opacity': 0.85 } });
    }
    if (!b.isEmpty()) {
      const single = this.markers.length === 1;
      if (single) map.easeTo({ center: b.getCenter(), zoom: 13, duration: 400 });
      else map.fitBounds(b, { padding: 60, maxZoom: 14, duration: 400 });
    }
  }

  /* ============================== steps ============================== */

  get canNext(): boolean {
    if (this.step === 1) return !this.routeProblem;
    if (this.step === 2) return !this.vehicleProblem;
    return false;
  }

  get vehicleProblem(): string {
    if (this.quoting) return 'Calcul des prix…';
    if (!this.trip.quote) return 'Prix indisponible';
    if (!this.keptOptions.length) return 'Choisissez un ou plusieurs véhicules';
    return '';
  }

  get confirmProblem(): string {
    if (this.when === 'later') {
      const ms = new Date(this.trip.scheduleAt).getTime();
      if (!this.trip.scheduleAt || !(ms > Date.now())) return 'Choisissez une date à venir';
    }
    if (this.driverMode === 'fleet' && !this.trip.driverId) return 'Choisissez un chauffeur de votre flotte';
    return '';
  }

  go(n: Step): void {
    // Only back, or forward over steps already valid.
    if (n > this.step) {
      for (let s = this.step; s < n; s++) {
        this.step = s as Step;
        if (!this.canNext) return;
      }
    }
    this.step = n;
    window.scrollTo({ top: 0 });
    if (n === 1) setTimeout(() => { this.map?.resize(); this.draw(); }, 0);
    if (n === 2 && (!this.trip.quote || this.trip.quote.expiresAtMs < Date.now())) this.price();
  }

  next(): void {
    if (this.canNext) this.go((this.step + 1) as Step);
  }

  back(): void {
    if (this.step > 1) this.go((this.step - 1) as Step);
  }

  pickDriver(id: string): void {
    const d = this.biz.fleet.find((x) => x.id === id);
    this.trip.driverId = d ? d.id : '';
    this.trip.driverName = d ? d.name : '';
  }

  setDriverMode(m: 'network' | 'fleet'): void {
    this.driverMode = m;
    if (m === 'network') this.pickDriver('');
  }

  /* ============================== step 2: vehicles ============================== */

  /** Every active vehicle type (bizQuote prices up to 10 at once). */
  private candidateTypes(): string[] {
    return this.biz.vehicles.map((v) => v.key).slice(0, 10);
  }

  async price(): Promise<void> {
    const types = this.candidateTypes();
    if (!types.length) { toastError('Aucun véhicule disponible'); return; }
    this.trip.vehicleTypes = types;
    this.quoting = true;
    try {
      await this.biz.quote([this.trip]);
      // Keep what was picked and still priced; nothing pre-picked.
      const priced = new Set((this.trip.quote?.options || []).map((o) => o.type));
      this.kept = new Set([...this.kept].filter((k) => priced.has(k)));
      if (!this.trip.quote && this.trip.error) toastError('Prix impossible', this.trip.error);
    } finally {
      this.quoting = false;
    }
  }

  toggleKeep(type: string): void {
    if (this.kept.has(type)) this.kept.delete(type); else this.kept.add(type);
  }

  get keptOptions() { return (this.trip.quote?.options || []).filter((o) => this.kept.has(o.type)); }
  get priceRange(): string {
    const o = this.keptOptions;
    if (!o.length || !this.trip.quote) return '—';
    const lo = Math.min(...o.map((x) => x.price)), hi = Math.max(...o.map((x) => x.price));
    return lo === hi ? `${lo}` : `${lo} – ${hi}`;
  }
  get returnDeals(): ReturnMatch[] { return this.trip.quote?.returnDeals || []; }

  img(type: string): string { return vehicleImage(type); }
  weight(kg: number | null | undefined): string {
    if (!kg) return '';
    return kg >= 1000 ? `${(kg / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} t` : `${kg} kg`;
  }

  private notesForDriver(): string { return this.note.trim(); }

  get keptNames(): string { return this.keptOptions.map((o) => o.name).join(', '); }

  async book(): Promise<void> {
    if (this.booking || !this.trip.quote || this.confirmProblem) return;
    this.booking = true;
    this.trip.notes = this.notesForDriver();
    try {
      // The trip goes to the drivers of the vehicles kept: price exactly those.
      const keep = [...this.kept];
      if (keep.length !== this.trip.quote.options.length) {
        this.trip.vehicleTypes = keep;
        await this.biz.quote([this.trip]);
        if (!this.trip.quote) throw new Error(this.trip.error || 'Prix indisponible');
      }
      const r = await this.biz.book([this.trip]);
      if (!r.ok) throw new Error(this.trip.error || 'Réservation impossible');
      toastSuccess(this.trip.driverId ? `Trajet envoyé à ${this.trip.driverName}` : 'Trajet réservé : recherche de chauffeur en cours');
      this.reset();
      this.openLive.emit();
    } catch (e: any) {
      toastError('Réservation impossible', e?.message || callableError(e));
    } finally {
      this.booking = false;
    }
  }

  async askReturn(d: ReturnMatch): Promise<void> {
    // Same half-price request as the composer (share of the truck, then send).
    const { Swal } = await import('../../shared/swal');
    const steps: Record<string, string> = {};
    for (let p = 10; p <= Math.min(100, d.availablePct); p += 10) steps[String(p)] = `${p} %`;
    steps[String(d.availablePct)] = `${d.availablePct} %`;
    const res = await Swal.fire({
      title: 'Place nécessaire dans le camion', input: 'select', inputOptions: steps, inputValue: String(Math.min(50, d.availablePct)),
      showCancelButton: true, confirmButtonText: 'Envoyer la demande', cancelButtonText: 'Retour', customClass: { popup: 'sh-swal' },
    });
    if (!res.isConfirmed) return;
    const t = this.trip;
    try {
      const q = await this.biz.quoteReturn(d.returnId, { lat: t.pickupLat!, lng: t.pickupLng!, label: t.pickupAddress },
        t.stops.map((s) => ({ lat: s.lat!, lng: s.lng!, label: s.address })), Number(res.value), t.roadKm);
      await this.biz.requestReturn(q.quoteId, t.stops.map((s) => ({
        name: s.name.trim() || undefined, receiverPhone: (s.phone.trim() || s.phone2.trim()) || undefined, description: s.description.trim() || undefined,
      })), this.notesForDriver());
      toastSuccess(`Demande envoyée (${q.price} ${q.currency}) : suivez-la dans « Trajets retour »`);
    } catch (e: any) {
      toastError('Demande impossible', callableError(e));
    }
  }

  reset(): void {
    try { localStorage.removeItem(this.draftKey); } catch { /* ignore */ }
    this.lastSaved = '';
    this.trip = this.fresh();
    this.step = 1;
    this.note = '';
    this.when = 'now';
    this.driverMode = 'network';
    this.kept.clear();
    this.setTarget({ kind: 'pickup' });
    setTimeout(() => this.draw(), 0);
  }
}
