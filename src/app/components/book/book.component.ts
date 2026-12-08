import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Auth, onAuthStateChanged, signInWithCustomToken, signOut } from '@angular/fire/auth';
import { Firestore, collection, doc, getDoc } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import mapboxgl from 'mapbox-gl';
import {
  GeoHit, MAPBOX_STYLE_STREET, MAPBOX_TOKEN, TN_CENTER_LNGLAT, makePinEl, mapboxForwardGeocode, mapboxReverseGeocode,
} from '../../shared/mapbox';
import { toastError, toastSuccess, confirmAction } from '../../shared/swal';
import { BizService, roadRoute, vehicleImage } from '../../user-dashboard/business/biz.service';
import { BizTripPanelComponent } from '../../user-dashboard/business/biz-trip-panel.component';
import { DriverCard, LiveState, LiveTrip } from '../../user-dashboard/business/biz-models';
import { LOAD_CATEGORIES, LoadCategory, LoadPick } from './book-catalog';

type Step = 'route' | 'load' | 'quote' | 'contact' | 'track';

interface Place { label: string; lat: number | null; lng: number | null; query: string; hits: GeoHit[]; busy: boolean; }
interface Drop extends Place { name: string; phone: string; }
interface QuoteOption { type: string; name: string; price: number; maxWeightKg?: number; image?: string; }
interface Quote {
  quoteId: string; options: QuoteOption[]; currency: string; minPrice: number; maxPrice: number;
  distanceKm: number; expiresAtMs: number; moving?: any;
}

const HOMES: { id: string; label: string }[] = [
  { id: 'few', label: 'Quelques meubles' }, { id: 'studio', label: 'Studio' }, { id: 's1', label: 'S+1' },
  { id: 's2', label: 'S+2' }, { id: 's3', label: 'S+3' }, { id: 's4', label: 'S+4 et plus' }, { id: 'villa', label: 'Villa' },
];

const STATE: Record<LiveState, { label: string; tone: string; icon: string }> = {
  scheduled:   { label: 'Planifié',        tone: 'tone-info',  icon: 'bi-calendar-event' },
  searching:   { label: 'Recherche d’un chauffeur', tone: 'tone-warn', icon: 'bi-broadcast' },
  offers:      { label: 'Offres reçues',   tone: 'tone-warn',  icon: 'bi-cash-coin' },
  no_driver:   { label: 'Aucun chauffeur', tone: 'tone-bad',   icon: 'bi-exclamation-circle' },
  assigned:    { label: 'Chauffeur en route', tone: 'tone-info', icon: 'bi-person-check' },
  in_progress: { label: 'En cours',        tone: 'tone-ok',    icon: 'bi-truck' },
  delivered:   { label: 'Livré',           tone: 'tone-ok',    icon: 'bi-check2-all' },
  canceled:    { label: 'Annulé',          tone: 'tone-muted', icon: 'bi-x-circle' },
  expired:     { label: 'Expiré',          tone: 'tone-muted', icon: 'bi-hourglass-bottom' },
};

/** Same reasons, same keys as the client app's cancel sheet (lib/cancel_policy.js). */
const CANCEL_REASONS: { id: string; label: string }[] = [
  { id: 'changed_mind', label: 'Je n’en ai plus besoin' },
  { id: 'found_other', label: 'J’ai trouvé une autre solution' },
  { id: 'driver_asked', label: 'Le chauffeur m’a demandé d’annuler' },
  { id: 'driver_late', label: 'Le chauffeur est en retard' },
  { id: 'driver_early', label: 'Le chauffeur ne bouge pas' },
  { id: 'price_dispute', label: 'Désaccord sur le prix' },
  { id: 'other', label: 'Autre' },
];

/** Server error → French sentence (functions/index.js web* + lib/phone_otp.js). */
const ERRORS: Record<string, string> = {
  'invalid-phone': 'Numéro invalide. Exemple : +216 20 123 456.',
  'wait-before-resend': 'Patientez une minute avant de redemander un code.',
  'too-many-codes': 'Trop de codes demandés pour ce numéro. Réessayez dans une heure.',
  'too-many-requests': 'Trop de demandes depuis votre connexion. Réessayez plus tard.',
  'otp-not-configured': 'La vérification WhatsApp est momentanément indisponible.',
  'whatsapp-send-failed': 'Le code WhatsApp n’a pas pu être envoyé. Ce numéro a-t-il WhatsApp ?',
  'wrong-code': 'Code incorrect.',
  'code-expired': 'Ce code a expiré : demandez-en un nouveau.',
  'no-code': 'Demandez d’abord un code.',
  'too-many-attempts': 'Trop d’essais : demandez un nouveau code.',
  'name-required': 'Indiquez votre nom.',
  'banned': 'Ce numéro ne peut plus réserver. Contactez-nous.',
  'sign-in-failed': 'Connexion impossible pour le moment. Réessayez.',
  'cancel-blocked': 'Trop d’annulations récentes : la réservation est bloquée 24 h.',
  'Too many open bookings.': 'Vous avez déjà 3 réservations en attente.',
};

function errText(e: any): string {
  const reason = e?.details?.reason;
  if (reason === 'cross_border') return 'Le départ et les arrivées doivent être dans le même pays.';
  if (reason === 'service_unavailable') return 'Ce service n’est pas encore disponible dans ce pays.';
  if (reason === 'country_unverified') return 'Impossible de vérifier le pays du trajet, réessayez.';
  const msg = String(e?.message || '');
  if (ERRORS[msg]) return ERRORS[msg];
  if (/maintenance/i.test(msg)) return 'Shnell est en maintenance. Réessayez un peu plus tard.';
  if (/expired/i.test(msg)) return 'Le prix a expiré : nous le recalculons.';
  return msg && msg.length < 160 ? msg : 'Une erreur est survenue. Réessayez.';
}

const emptyPlace = (): Place => ({ label: '', lat: null, lng: null, query: '', hits: [], busy: false });
const emptyDrop = (): Drop => ({ ...emptyPlace(), name: '', phone: '' });

/**
 * Book a truck from the website — the client app's flow (route → load →
 * price → confirm), without the app. The WhatsApp code comes at the very end,
 * so a booking always carries a real, working number: the driver calls it
 * (web customers have no app for in-app calls) and the customer sees the
 * driver's number once a driver takes the trip.
 */
@Component({
  selector: 'app-book',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, BizTripPanelComponent],
  templateUrl: './book.component.html',
  styleUrls: ['./book.component.css', '../../user-dashboard/business/biz.css'],
})
export class BookComponent implements OnInit, AfterViewInit, OnDestroy {
  private auth = inject(Auth);
  private fs = inject(Firestore);
  private fns = inject(Functions);
  private biz = inject(BizService);
  private zone = inject(NgZone);

  @ViewChild('mapEl') mapEl?: ElementRef<HTMLDivElement>;

  readonly categories = LOAD_CATEGORIES;
  readonly homes = HOMES;
  readonly reasons = CANCEL_REASONS;
  readonly state = STATE;

  step: Step = 'route';
  category: LoadCategory = LOAD_CATEGORIES[0];
  pickup: Place = emptyPlace();
  drops: Drop[] = [emptyDrop()];
  qty: Record<string, number> = {};
  freeText = '';
  tier: 'eco' | 'pro' = 'eco';
  home = '';
  floorFrom = 0;
  floorTo = 0;
  acUnits = 0;
  curtains = false;
  when: 'now' | 'later' = 'now';
  scheduleAt = '';

  quote: Quote | null = null;
  quoting = false;
  distanceKm: number | null = null;

  name = '';
  phone = '+216 ';
  code = '';
  codeSent = false;
  resendAt = 0;
  sending = false;
  booking = false;
  /** Signed in as a web guest (verified number) in this browser. */
  guest: { uid: string; name: string; phone: string } | null = null;

  trips: LiveTrip[] = [];
  cards: Record<string, DriverCard | undefined> = {};
  selected: string | null = null;
  busy = new Set<string>();
  cancelFor: LiveTrip | null = null;
  cancelReason = 'changed_mind';
  now = Date.now();

  private map: mapboxgl.Map | null = null;
  private markers: mapboxgl.Marker[] = [];
  private searchTimers = new Map<Place, any>();
  private unsubAuth: () => void = () => {};
  private stopLive: () => void = () => {};
  private tick: any;

  ngOnInit(): void {
    this.unsubAuth = onAuthStateChanged(this.auth, (u) => this.zone.run(() => this.onUser(u)));
    this.tick = setInterval(() => (this.now = Date.now()), 1000);
  }

  ngAfterViewInit(): void { this.initMap(); }

  ngOnDestroy(): void {
    this.unsubAuth();
    this.stopLive();
    clearInterval(this.tick);
    this.map?.remove();
  }

  /* ------------------------------ account ------------------------------ */

  private async onUser(u: any): Promise<void> {
    this.stopLive();
    this.trips = [];
    if (!u || !String(u.uid).startsWith('web_')) { this.guest = null; return; }
    const me = await getDoc(doc(this.fs, 'users', u.uid)).catch(() => null);
    const d: any = me?.exists() ? me.data() : {};
    this.guest = { uid: u.uid, name: String(d.name || ''), phone: String(d.phone || '') };
    if (!this.name) this.name = this.guest.name;
    this.stopLive = this.biz.watchLive((t) => this.zone.run(() => {
      this.trips = t;
      t.forEach((x) => {
        [x.driverId, ...x.bids.map((b) => b.driverId)].filter(Boolean).forEach((id) => {
          if (!this.cards[id]) this.biz.driverCard(id).then((c) => (this.cards[id] = c));
        });
      });
    }));
  }

  async changeNumber(): Promise<void> {
    await signOut(this.auth);
    this.codeSent = false;
    this.code = '';
    this.phone = '+216 ';
  }

  get activeTrips(): LiveTrip[] {
    return this.trips.filter((t) => !['canceled', 'expired', 'delivered'].includes(t.state));
  }

  /* ------------------------------ route ------------------------------ */

  private mapTries = 0;

  private initMap(): void {
    if (!this.mapEl || this.map) return;
    // The token arrives with Remote Config, maybe just after the page opens.
    if (!MAPBOX_TOKEN) {
      if (this.mapTries++ < 30) setTimeout(() => this.initMap(), 500);
      return;
    }
    (mapboxgl as any).accessToken = MAPBOX_TOKEN;
    this.map = new mapboxgl.Map({
      container: this.mapEl.nativeElement, style: MAPBOX_STYLE_STREET,
      center: TN_CENTER_LNGLAT, zoom: 6.2, attributionControl: false,
    });
    this.map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    this.map.on('load', () => this.drawRoute());
  }

  search(p: Place): void {
    clearTimeout(this.searchTimers.get(p));
    p.lat = p.lng = null;
    p.label = '';
    this.quote = null;
    const q = p.query.trim();
    if (q.length < 3) { p.hits = []; return; }
    this.searchTimers.set(p, setTimeout(async () => {
      p.busy = true;
      try { p.hits = await mapboxForwardGeocode(q, 6); } catch { p.hits = []; }
      p.busy = false;
    }, 300));
  }

  pick(p: Place, h: GeoHit): void {
    p.label = h.display_name;
    p.query = h.display_name;
    p.lat = Number(h.lat);
    p.lng = Number(h.lon);
    p.hits = [];
    this.quote = null;
    this.drawRoute();
  }

  locateMe(): void {
    if (!navigator.geolocation) { toastError('Position indisponible'); return; }
    this.pickup.busy = true;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      const label = (await mapboxReverseGeocode(lat, lng).catch(() => null)) || 'Ma position';
      this.zone.run(() => {
        Object.assign(this.pickup, { lat, lng, label, query: label, hits: [], busy: false });
        this.quote = null;
        this.drawRoute();
      });
    }, () => this.zone.run(() => {
      this.pickup.busy = false;
      toastError('Position refusée', 'Autorisez la localisation ou tapez l’adresse.');
    }), { enableHighAccuracy: true, timeout: 12000 });
  }

  addDrop(): void { if (this.drops.length < 5) this.drops.push(emptyDrop()); this.quote = null; }
  removeDrop(i: number): void { this.drops.splice(i, 1); this.quote = null; this.drawRoute(); }

  private located(p: Place): boolean { return p.lat != null && p.lng != null; }
  get routeReady(): boolean { return this.located(this.pickup) && this.drops.every((d) => this.located(d)); }

  private drawRoute(): void {
    if (!this.map) return;
    this.markers.forEach((m) => m.remove());
    this.markers = [];
    const bounds = new mapboxgl.LngLatBounds();
    const pts: [number, number][] = [];
    if (this.located(this.pickup)) pts.push([this.pickup.lng!, this.pickup.lat!]);
    this.drops.forEach((d) => { if (this.located(d)) pts.push([d.lng!, d.lat!]); });
    pts.forEach((p, i) => {
      const el = i === 0 && this.located(this.pickup) ? makePinEl('A', '#0E7A5F', 28) : makePinEl(String(i), '#17140D', 26);
      this.markers.push(new mapboxgl.Marker({ element: el }).setLngLat(p).addTo(this.map!));
      bounds.extend(p);
    });
    if (!bounds.isEmpty()) this.map.fitBounds(bounds, { padding: 60, maxZoom: 13, duration: 400 });
  }

  /* ------------------------------ load ------------------------------ */

  setCategory(c: LoadCategory): void { this.category = c; this.quote = null; }

  get isMove(): boolean { return this.category.id === 'house_moving'; }

  inc(it: LoadPick, d: number): void {
    const v = Math.max(0, Math.round(((this.qty[it.id] || 0) + d * it.step) * 10) / 10);
    if (v) this.qty[it.id] = v; else delete this.qty[it.id];
    this.quote = null;
  }

  get lines(): { it: LoadPick; qty: number }[] {
    return this.category.items.filter((it) => this.qty[it.id] > 0).map((it) => ({ it, qty: this.qty[it.id] }));
  }

  get totalKg(): number { return Math.round(this.lines.reduce((n, l) => n + l.it.kg * l.qty, 0)); }

  get loadReady(): boolean {
    return this.lines.length > 0 || this.freeText.trim().length >= 3 || (this.isMove && !!this.home);
  }

  /** "2 × Canapé, 10 × Cartons · Total ≈ 240 kg" + the customer's own words, as the app writes it. */
  private notes(): string {
    const parts = this.lines.map((l) => (l.it.unit === 'm³' ? `${l.qty} m³ ${l.it.label}` : `${l.qty} × ${l.it.label}`));
    const head = parts.length ? `${parts.join(', ')} · Total ≈ ${this.totalKg} kg` : '';
    return [head, this.freeText.trim()].filter(Boolean).join('\n');
  }

  private moving(): any {
    if (!this.isMove) return null;
    const m: any = { tier: this.tier };
    if (this.home) m.home = this.home;
    if (this.tier === 'pro') Object.assign(m, { floorFrom: this.floorFrom, floorTo: this.floorTo, acUnits: this.acUnits, curtains: this.curtains });
    return m;
  }

  /* ------------------------------ price ------------------------------ */

  go(step: Step): void {
    this.step = step;
    if (step === 'route') setTimeout(() => this.map?.resize(), 0);
    if (step === 'quote' && !this.quote) this.loadQuote();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async loadQuote(): Promise<void> {
    if (!this.routeReady || this.quoting) return;
    this.quoting = true;
    this.quote = null;
    try {
      const pts: [number, number][] = [[this.pickup.lat!, this.pickup.lng!], ...this.drops.map((d) => [d.lat!, d.lng!] as [number, number])];
      const route = await roadRoute(pts).catch(() => null);
      this.distanceKm = route?.km ?? null;
      const r = await httpsCallable<any, Quote>(this.fns, 'webQuote', { timeout: 45000 })({
        pickup: { lat: this.pickup.lat, lng: this.pickup.lng, label: this.pickup.label },
        stops: this.drops.map((d) => ({ lat: d.lat, lng: d.lng, label: d.label })),
        ...(this.distanceKm ? { distanceKm: this.distanceKm } : {}),
        serviceTypeId: this.category.id,
        notes: this.notes(),
        loadItems: this.lines.map((l) => ({ id: l.it.profile, item: l.it.id, qty: l.qty, kg: Math.round(l.it.kg * l.qty) })),
        freeText: this.freeText.trim() || null,
        budget: 0,
        ...(this.moving() ? { moving: this.moving() } : {}),
        countryCode: 'TN',
        stopCountries: this.drops.map(() => 'TN'),
      });
      this.quote = r.data;
    } catch (e: any) {
      toastError('Prix indisponible', errText(e));
    } finally {
      this.quoting = false;
    }
  }

  img(o: QuoteOption): string { return vehicleImage(o.type); }

  get minSchedule(): string {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }

  get scheduleMs(): number {
    if (this.when !== 'later' || !this.scheduleAt) return 0;
    const ms = new Date(this.scheduleAt).getTime();
    return ms > Date.now() ? ms : 0;
  }

  get quoteReady(): boolean { return !!this.quote && (this.when === 'now' || this.scheduleMs > 0); }

  /* ------------------------------ WhatsApp code + booking ------------------------------ */

  get resendIn(): number { return Math.max(0, Math.ceil((this.resendAt - this.now) / 1000)); }

  async sendCode(): Promise<void> {
    if (this.sending || this.resendIn > 0) return;
    if (this.name.trim().length < 2) { toastError('Votre nom', 'Indiquez votre nom pour le chauffeur.'); return; }
    this.sending = true;
    try {
      const r = await httpsCallable<any, any>(this.fns, 'webPhoneOtp')({ phone: this.phone });
      this.phone = String(r.data?.phone || this.phone);
      this.codeSent = true;
      this.code = '';
      this.resendAt = Date.now() + (Number(r.data?.resendInMs) || 60000);
      toastSuccess('Code envoyé sur WhatsApp');
    } catch (e: any) {
      toastError('Code non envoyé', errText(e));
    } finally {
      this.sending = false;
    }
  }

  /** Last step: the code proves the number (and signs this browser in), then the booking goes out. */
  async confirm(): Promise<void> {
    if (this.booking || !this.quote) return;
    this.booking = true;
    try {
      if (!this.guest) {
        if (!/^\d{6}$/.test(this.code.trim())) { toastError('Code à 6 chiffres', 'Entrez le code reçu sur WhatsApp.'); return; }
        const r = await httpsCallable<any, { token: string }>(this.fns, 'webVerifyPhone')({
          phone: this.phone, code: this.code.trim(), name: this.name.trim(),
        });
        await signInWithCustomToken(this.auth, r.data.token);
      }
      await this.book();
    } catch (e: any) {
      toastError('Réservation impossible', errText(e));
    } finally {
      this.booking = false;
    }
  }

  private async book(): Promise<void> {
    const q = this.quote!;
    const requestId = doc(collection(this.fs, 'orders')).id;
    const payload = {
      requestId,
      order: {
        namePickUp: this.pickup.label,
        pickUpLocation: { coordinates: [this.pickup.lng, this.pickup.lat] },
        quoteId: q.quoteId,
        category: this.isMove && this.tier === 'pro' ? 'pro' : 'eco',
        scheduleAtMs: this.scheduleMs || Date.now(),
        notes: this.notes() || undefined,
      },
      stops: this.drops.map((d) => ({
        destination: { latitude: d.lat, longitude: d.lng },
        destinationName: d.label,
        name: d.name.trim() || this.name.trim(),
        receiverPhone: d.phone.trim() || this.phone,
      })),
    };
    try {
      await httpsCallable<any, any>(this.fns, 'webBook', { timeout: 90000 })(payload);
    } catch (e: any) {
      const code = String(e?.code || '');
      // No answer: the server may well have booked it — the list below shows it.
      if (!/deadline-exceeded|unavailable/.test(code)) {
        if (/failed-precondition/.test(code) && /expired|changed/i.test(String(e?.message))) {
          toastError('Prix mis à jour', 'Le prix a expiré : vérifiez le nouveau prix puis confirmez.');
          this.quote = null;
          this.go('quote');
          return;
        }
        throw e;
      }
    }
    toastSuccess('Réservation envoyée aux chauffeurs');
    this.reset();
    this.step = 'track';
  }

  private reset(): void {
    this.pickup = emptyPlace();
    this.drops = [emptyDrop()];
    this.qty = {};
    this.freeText = '';
    this.home = '';
    this.tier = 'eco';
    this.quote = null;
    this.code = '';
    this.codeSent = false;
    this.when = 'now';
    this.scheduleAt = '';
    this.markers.forEach((m) => m.remove());
  }

  newBooking(): void { this.reset(); this.go('route'); }

  /* ------------------------------ live trips ------------------------------ */

  selectedTrip(): LiveTrip | null { return this.trips.find((t) => t.orderId === this.selected) || null; }

  async accept(t: LiveTrip, driverId: string, amount: number): Promise<void> {
    if (this.busy.has(t.orderId)) return;
    this.busy.add(t.orderId);
    try {
      await this.biz.acceptBid(t.orderId, driverId, amount);
      toastSuccess('Offre acceptée : le chauffeur arrive');
      this.selected = t.orderId;
    } catch (e: any) {
      toastError('Offre non acceptée', e?.message);
    } finally {
      this.busy.delete(t.orderId);
    }
  }

  async cancel(t: LiveTrip): Promise<void> {
    if (!t.dealId) {
      if (!(await confirmAction({ title: 'Annuler cette réservation ?', text: 'Aucun chauffeur ne l’a encore prise : l’annulation est gratuite.', confirmText: 'Annuler la réservation', cancelText: 'Garder', danger: true }))) return;
      await this.run(t, () => this.biz.cancelOrder(t.orderId), 'Réservation annulée');
      return;
    }
    this.cancelFor = t;
    this.cancelReason = 'changed_mind';
  }

  async confirmCancel(): Promise<void> {
    const t = this.cancelFor;
    if (!t) return;
    this.cancelFor = null;
    await this.run(t, () => this.biz.cancelDeal(t.dealId, this.cancelReason, '', false), 'Trajet annulé');
  }

  private async run(t: LiveTrip, fn: () => Promise<void>, ok: string): Promise<void> {
    this.busy.add(t.orderId);
    try { await fn(); toastSuccess(ok); } catch (e: any) { toastError('Action impossible', e?.message); } finally { this.busy.delete(t.orderId); }
  }

  left(ms: number): string {
    const s = Math.max(0, Math.round((ms - this.now) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  stars(r: number): string { return r > 0 ? r.toFixed(1) : '—'; }
}
