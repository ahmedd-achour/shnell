import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Auth, onAuthStateChanged, signInWithCustomToken, signOut } from '@angular/fire/auth';
import { Firestore, collection, doc, getDoc } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import mapboxgl from 'mapbox-gl';
import { parsePhoneNumberFromString } from 'libphonenumber-js/mobile';
import {
  GeoHit, MAPBOX_STYLE_STREET, MAPBOX_TOKEN, TN_CENTER_LNGLAT, makePinEl, mapboxForwardGeocode, mapboxReverseGeocode,
} from '../../shared/mapbox';
import { toastError, toastSuccess, confirmAction } from '../../shared/swal';
import { BizService, roadRoute, vehicleImage } from '../../user-dashboard/business/biz.service';
import { BizTripPanelComponent } from '../../user-dashboard/business/biz-trip-panel.component';
import { DriverCard, LiveState, LiveTrip, ReturnRequestRow } from '../../user-dashboard/business/biz-models';
import { LOAD_CATEGORIES, LoadCategory, LoadPick, Tx } from './book-catalog';
import { LANGS, Lang, TEXTS, initialLang } from './book-i18n';

type Step = 'route' | 'load' | 'quote' | 'contact' | 'track';

interface Place { label: string; lat: number | null; lng: number | null; query: string; hits: GeoHit[]; busy: boolean; }
interface Drop extends Place { name: string; phone: string; }
interface QuoteOption { type: string; name: string; price: number; maxWeightKg?: number; image?: string; }
/** A truck already on this road (a return, or a trip in progress) with room for this load. */
interface SeatOffer {
  returnId: string; kind?: string; driverName: string; vehicleType: string; startAtMs: number;
  price: number; fullPrice: number; discountPct: number; sharePct: number; currency: string; detourKm: number;
}
interface Quote {
  quoteId: string; options: QuoteOption[]; currency: string; minPrice: number; maxPrice: number;
  distanceKm: number; expiresAtMs: number; moving?: any; returnDeals?: SeatOffer[];
}

const HOMES = ['few', 'studio', 's1', 's2', 's3', 's4', 'villa'];

const STATE: Record<LiveState, { tone: string; icon: string }> = {
  scheduled:   { tone: 'tone-info',  icon: 'bi-calendar-event' },
  searching:   { tone: 'tone-warn',  icon: 'bi-broadcast' },
  offers:      { tone: 'tone-warn',  icon: 'bi-cash-coin' },
  no_driver:   { tone: 'tone-bad',   icon: 'bi-exclamation-circle' },
  assigned:    { tone: 'tone-info',  icon: 'bi-person-check' },
  in_progress: { tone: 'tone-ok',    icon: 'bi-truck' },
  delivered:   { tone: 'tone-ok',    icon: 'bi-check2-all' },
  canceled:    { tone: 'tone-muted', icon: 'bi-x-circle' },
  expired:     { tone: 'tone-muted', icon: 'bi-hourglass-bottom' },
};

/** Same reasons, same keys as the client app's cancel sheet (lib/cancel_policy.js). */
const CANCEL_REASONS = ['changed_mind', 'found_other', 'driver_asked', 'driver_late', 'driver_early', 'price_dispute', 'other'];

/** Server error → text key (functions/index.js web* + lib/phone_otp.js). */
const ERRORS: Record<string, string> = {
  'invalid-phone': 'e_invalid_phone', 'wait-before-resend': 'e_wait', 'too-many-codes': 'e_too_many_codes',
  'too-many-requests': 'e_too_many_requests', 'otp-not-configured': 'e_otp_off', 'whatsapp-send-failed': 'e_wa_failed',
  'wrong-code': 'e_wrong_code', 'code-expired': 'e_code_expired', 'no-code': 'e_no_code', 'too-many-attempts': 'e_attempts',
  'name-required': 'e_name', 'banned': 'e_banned', 'sign-in-failed': 'e_sign_in', 'cancel-blocked': 'e_cancel_blocked',
  'Too many open bookings.': 'e_open',
};
const REASONS: Record<string, string> = { cross_border: 'e_cross_border', service_unavailable: 'e_service', country_unverified: 'e_country' };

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
  readonly langs = LANGS;
  lang: Lang = initialLang();

  /** Page text in the chosen language; `{name}` filled from vars. */
  t(key: string, vars: Record<string, string | number> = {}): string {
    const raw = TEXTS[this.lang][key] ?? TEXTS.fr[key] ?? key;
    return raw.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));
  }

  /** A catalogue text in the chosen language. */
  tx(v: Tx): string { return v[this.lang] || v.fr; }

  setLang(l: Lang): void {
    this.lang = l;
    try { localStorage.setItem('shnell_lang', l); } catch { /* storage off */ }
  }

  stateLabel(s: LiveState): string { return this.t('st_' + s); }

  private errText(e: any): string {
    const reason = e?.details?.reason;
    if (REASONS[reason]) return this.t(REASONS[reason]);
    const msg = String(e?.message || '');
    if (ERRORS[msg]) return this.t(ERRORS[msg]);
    if (/maintenance/i.test(msg)) return this.t('e_maintenance');
    if (/expired/i.test(msg)) return this.t('e_price_expired');
    return msg && msg.length < 160 ? msg : this.t('e_generic');
  }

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
  /** Picked instead of a whole truck: a share of a truck already on this road. */
  seat: SeatOffer | null = null;
  requests: ReturnRequestRow[] = [];
  private stopRequests: () => void = () => {};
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
    this.resumeFromLink();
  }

  /**
   * …/reserver?k=… — the personal link in the customer's WhatsApp updates:
   * signs this browser in as them and opens their bookings, on any phone.
   */
  private async resumeFromLink(): Promise<void> {
    const k = new URLSearchParams(location.search).get('k');
    if (!k) return;
    history.replaceState(null, '', location.pathname);
    try {
      const r = await httpsCallable<any, { token: string }>(this.fns, 'webResume')({ k });
      await signInWithCustomToken(this.auth, r.data.token);
      this.zone.run(() => (this.step = 'track'));
    } catch (e: any) {
      toastError(this.t('t_link_expired'), this.t('t_link_expired_sub'));
    }
  }

  ngAfterViewInit(): void { this.initMap(); }

  ngOnDestroy(): void {
    this.unsubAuth();
    this.stopLive();
    this.stopRequests();
    clearInterval(this.tick);
    this.map?.remove();
  }

  /* ------------------------------ account ------------------------------ */

  private async onUser(u: any): Promise<void> {
    this.stopLive();
    this.stopRequests();
    this.trips = [];
    this.requests = [];
    if (!u || !String(u.uid).startsWith('web_')) { this.guest = null; return; }
    this.stopRequests = this.biz.watchMyReturnRequests((r) => this.zone.run(() => (this.requests = r)));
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
    if (!navigator.geolocation) { toastError(this.t('t_no_position')); return; }
    this.pickup.busy = true;
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      const label = (await mapboxReverseGeocode(lat, lng).catch(() => null)) || this.t('myPosition');
      this.zone.run(() => {
        Object.assign(this.pickup, { lat, lng, label, query: label, hits: [], busy: false });
        this.quote = null;
        this.drawRoute();
      });
    }, () => this.zone.run(() => {
      this.pickup.busy = false;
      toastError(this.t('t_position_denied'), this.t('t_position_denied_sub'));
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
    // In French, as the app writes it for drivers, whatever the page language.
    const parts = this.lines.map((l) => (l.it.unit.fr === 'm³' ? `${l.qty} m³ ${l.it.label.fr}` : `${l.qty} × ${l.it.label.fr}`));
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
    this.seat = null;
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
      toastError(this.t('t_price_unavailable'), this.errText(e));
    } finally {
      this.quoting = false;
    }
  }

  img(o: QuoteOption): string { return vehicleImage(o.type); }

  vehicleImg(type: string): string { return vehicleImage(type); }

  /** The vehicle's name as the price lists it (falls back to its id). */
  vehicleLabel(type: string): string {
    return this.quote?.options.find((o) => o.type === type)?.name || type.replace(/_/g, ' ');
  }

  /** Arrows follow the reading direction. */
  get fwd(): string { return this.lang === 'ar' ? 'bi-arrow-left' : 'bi-arrow-right'; }
  get backIcon(): string { return this.lang === 'ar' ? 'bi-arrow-right' : 'bi-arrow-left'; }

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

  get quoteReady(): boolean { return !!this.quote && (!!this.seat || this.when === 'now' || this.scheduleMs > 0); }

  /** Shares of trucks already on this road, cheapest first. */
  get seats(): SeatOffer[] {
    return [...(this.quote?.returnDeals || [])].sort((a, b) => a.price - b.price).slice(0, 4);
  }

  pickSeat(s: SeatOffer | null): void { this.seat = this.seat === s ? null : s; }

  /* ------------------------------ WhatsApp code + booking ------------------------------ */

  get resendIn(): number { return Math.max(0, Math.ceil((this.resendAt - this.now) / 1000)); }

  async sendCode(): Promise<void> {
    if (this.sending || this.resendIn > 0) return;
    if (this.name.trim().length < 2) { toastError(this.t('t_name'), this.t('t_name_sub')); return; }
    // "+352 621 123 456", "+33 06 12…" (the 0 is dropped): checked per
    // country before any code is asked; no "+" means a Tunisian number.
    const parsed = parsePhoneNumberFromString(this.phone, 'TN');
    if (!parsed || !(parsed.isValid() || parsed.isPossible())) { toastError(this.t('t_code_not_sent'), this.t('e_invalid_phone')); return; }
    this.phone = parsed.formatInternational();
    this.sending = true;
    try {
      const r = await httpsCallable<any, any>(this.fns, 'webPhoneOtp')({ phone: parsed.number });
      this.phone = String(r.data?.phone || this.phone);
      this.codeSent = true;
      this.code = '';
      this.resendAt = Date.now() + (Number(r.data?.resendInMs) || 60000);
      toastSuccess(this.t('t_code_sent'));
    } catch (e: any) {
      toastError(this.t('t_code_not_sent'), this.errText(e));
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
        if (!/^\d{6}$/.test(this.code.trim())) { toastError(this.t('t_code6'), this.t('t_code6_sub')); return; }
        const r = await httpsCallable<any, { token: string }>(this.fns, 'webVerifyPhone')({
          phone: this.phone, code: this.code.trim(), name: this.name.trim(),
        });
        await signInWithCustomToken(this.auth, r.data.token);
      }
      if (this.seat) await this.askSeat(); else await this.book();
    } catch (e: any) {
      toastError(this.t('t_book_failed'), this.errText(e));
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
          toastError(this.t('t_price_updated'), this.t('t_price_updated_sub'));
          this.quote = null;
          this.go('quote');
          return;
        }
        throw e;
      }
    }
    toastSuccess(this.t('t_booked'));
    this.reset();
    this.step = 'track';
  }

  /**
   * A share of a truck already on the road: priced on the share this load
   * takes (the trip quote's), then the driver accepts or declines within
   * 15 min. Accepting books the trip; the customer hears it on WhatsApp.
   */
  private async askSeat(): Promise<void> {
    const s = this.seat!;
    const q = await httpsCallable<any, any>(this.fns, 'quoteReturnSeat')({
      returnId: s.returnId,
      pickup: { lat: this.pickup.lat, lng: this.pickup.lng, label: this.pickup.label },
      stops: this.drops.map((d) => ({ lat: d.lat, lng: d.lng, label: d.label })),
      sharePct: s.sharePct,
      tripQuoteId: this.quote!.quoteId,
      ...(this.distanceKm ? { distanceKm: this.distanceKm } : {}),
    });
    await this.biz.requestReturn(String(q.data?.quoteId || ''), this.drops.map((d) => ({
      name: d.name.trim() || this.name.trim(), receiverPhone: d.phone.trim() || this.phone,
    })), this.notes());
    toastSuccess(this.t('shareSent'));
    this.reset();
    this.step = 'track';
  }

  async cancelRequest(r: ReturnRequestRow): Promise<void> {
    if (this.busy.has(r.id)) return;
    this.busy.add(r.id);
    try { await this.biz.cancelReturnRequest(r.id); toastSuccess(this.t('t_canceled')); }
    catch (e: any) { toastError(this.t('t_action_failed'), e?.message); }
    finally { this.busy.delete(r.id); }
  }

  /** The driver said no (or never answered): same road, a whole truck this time. */
  wholeTruck(r: ReturnRequestRow): void {
    this.reset();
    const at = (p: { lat: number; lng: number; label: string }) =>
      ({ lat: p.lat, lng: p.lng, label: p.label, query: p.label, hits: [], busy: false });
    this.pickup = at(r.pickup);
    this.drops = [{ ...at(r.drop), name: '', phone: '' }];
    this.go('load');
    setTimeout(() => this.drawRoute(), 0);
  }

  /** Requests still waiting for the driver, or answered in the last day. */
  get openRequests(): ReturnRequestRow[] {
    return this.requests.filter((r) => r.status === 'pending' || (['declined', 'expired'].includes(r.status) && this.now - r.createdAtMs < 24 * 3600 * 1000));
  }

  private reset(): void {
    this.pickup = emptyPlace();
    this.drops = [emptyDrop()];
    this.qty = {};
    this.freeText = '';
    this.home = '';
    this.tier = 'eco';
    this.quote = null;
    this.seat = null;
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
      toastSuccess(this.t('t_accepted'));
      this.selected = t.orderId;
    } catch (e: any) {
      toastError(this.t('t_not_accepted'), e?.message);
    } finally {
      this.busy.delete(t.orderId);
    }
  }

  async cancel(t: LiveTrip): Promise<void> {
    if (!t.dealId) {
      if (!(await confirmAction({ title: this.t('t_cancel_q'), text: this.t('t_cancel_free'), confirmText: this.t('t_cancel_btn'), cancelText: this.t('t_keep'), danger: true }))) return;
      await this.run(t, () => this.biz.cancelOrder(t.orderId), this.t('t_canceled'));
      return;
    }
    this.cancelFor = t;
    this.cancelReason = 'changed_mind';
  }

  async confirmCancel(): Promise<void> {
    const t = this.cancelFor;
    if (!t) return;
    this.cancelFor = null;
    await this.run(t, () => this.biz.cancelDeal(t.dealId, this.cancelReason, '', false), this.t('t_trip_canceled'));
  }

  private async run(t: LiveTrip, fn: () => Promise<void>, ok: string): Promise<void> {
    this.busy.add(t.orderId);
    try { await fn(); toastSuccess(ok); } catch (e: any) { toastError(this.t('t_action_failed'), e?.message); } finally { this.busy.delete(t.orderId); }
  }

  left(ms: number): string {
    const s = Math.max(0, Math.round((ms - this.now) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  stars(r: number): string { return r > 0 ? r.toFixed(1) : '—'; }
}
