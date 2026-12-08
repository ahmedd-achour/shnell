import { Component, EventEmitter, NgZone, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { GeoHit, mapboxForwardGeocode } from '../../shared/mapbox';
import { confirmAction, toastError, toastSuccess } from '../../shared/swal';
import { BizService, callableError, vehicleImage } from './biz.service';
import { BIZ_MAX_STOPS, DealPoint, ReturnOffer, ReturnRequestRow } from './biz-models';

interface FormStop { address: string; lat: number | null; lng: number | null; name: string; phone: string; description: string; }

const REQ_STATE: Record<string, { label: string; tone: string }> = {
  pending: { label: 'En attente du chauffeur', tone: 'tone-warn' },
  accepted: { label: 'Accepté', tone: 'tone-ok' },
  declined: { label: 'Refusé', tone: 'tone-bad' },
  expired: { label: 'Sans réponse', tone: 'tone-muted' },
  canceled: { label: 'Annulé', tone: 'tone-muted' },
};

const newFormStop = (): FormStop => ({ address: '', lat: null, lng: null, name: '', phone: '', description: '' });

/**
 * Shnell Business → Trajets retour: drivers' ways back with free space, priced
 * on the share of the truck the load takes — the client app's "return deals", same server
 * (quoteReturnSeat -> requestReturnSeat -> the driver accepts or declines).
 * An accepted request becomes a normal trip in "Trajets en cours".
 */
@Component({
  selector: 'app-biz-returns',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './biz-returns.component.html',
  styleUrls: ['./biz.css'],
})
export class BizReturnsComponent implements OnInit, OnDestroy {
  @Output() openLive = new EventEmitter<void>();
  biz = inject(BizService);
  private zone = inject(NgZone);

  offers: ReturnOffer[] = [];
  requests: ReturnRequestRow[] = [];
  loading = true;
  search = '';
  now = Date.now();
  readonly reqState = REQ_STATE;
  readonly maxStops = BIZ_MAX_STOPS;

  /** The return being asked for, and the trip to fit on it. */
  chosen: ReturnOffer | null = null;
  pickup: FormStop = newFormStop();
  stops: FormStop[] = [newFormStop()];
  sharePct = 50;
  notes = '';
  quote: any = null;
  quoting = false;
  sending = false;
  suggest: { target: FormStop; items: GeoHit[] } | null = null;
  private typeTimer: any;
  private subs: (() => void)[] = [];
  private tick: any;

  ngOnInit(): void {
    this.subs.push(this.biz.watchReturns((r) => this.zone.run(() => { this.offers = r; this.loading = false; })));
    this.subs.push(this.biz.watchMyReturnRequests((r) => this.zone.run(() => (this.requests = r))));
    this.tick = setInterval(() => (this.now = Date.now()), 30000);
  }

  ngOnDestroy(): void {
    this.subs.forEach((u) => u());
    clearInterval(this.tick);
    clearTimeout(this.typeTimer);
  }

  get shown(): ReturnOffer[] {
    const q = this.search.trim().toLowerCase();
    return this.offers.filter((o) => !q || `${o.from.label} ${o.to.label} ${o.driverName} ${o.vehicleType}`.toLowerCase().includes(q));
  }

  get pendingCount(): number { return this.requests.filter((r) => r.status === 'pending').length; }

  img(type: string): string { return vehicleImage(type); }
  vehicleName(type: string): string { return this.biz.vehicles.find((v) => v.key === type)?.name || type.replace(/_/g, ' '); }

  /** Space steps a request can ask for, up to what is left. */
  pctSteps(o: ReturnOffer): number[] {
    const out: number[] = [];
    for (let p = 10; p <= Math.min(100, o.availablePct); p += 10) out.push(p);
    if (!out.length || out[out.length - 1] !== o.availablePct) out.push(o.availablePct);
    return out;
  }

  choose(o: ReturnOffer): void {
    this.chosen = o;
    this.quote = null;
    this.sharePct = Math.min(50, o.availablePct) || o.availablePct;
    if (this.pickup.lat == null && !this.pickup.address) {
      // The driver's start is usually the right pickup area: a hint, not a value.
      this.pickup = newFormStop();
    }
  }

  cancelForm(): void {
    this.chosen = null;
    this.quote = null;
  }

  /* ---------------- addresses ---------------- */

  onType(target: FormStop): void {
    target.lat = null;
    target.lng = null;
    this.quote = null;
    clearTimeout(this.typeTimer);
    if (target.address.trim().length < 3) { this.suggest = null; return; }
    this.typeTimer = setTimeout(async () => {
      const items = await mapboxForwardGeocode(target.address, 5).catch(() => []);
      this.zone.run(() => (this.suggest = { target, items }));
    }, 300);
  }

  pick(target: FormStop, h: GeoHit): void {
    target.address = h.display_name;
    target.lat = Number(h.lat);
    target.lng = Number(h.lon);
    this.suggest = null;
    this.quote = null;
  }

  addStop(): void {
    if (this.stops.length < BIZ_MAX_STOPS) this.stops.push(newFormStop());
  }

  removeStop(i: number): void {
    this.stops.splice(i, 1);
    if (!this.stops.length) this.stops.push(newFormStop());
    this.quote = null;
  }

  private point(s: FormStop): DealPoint { return { lat: s.lat!, lng: s.lng!, label: s.address.trim() }; }

  get formProblem(): string {
    if (this.pickup.lat == null) return 'Point de retrait à choisir dans la liste';
    if (this.stops.some((s) => s.lat == null)) return 'Chaque arrêt doit être choisi dans la liste';
    if (this.stops.some((s) => !s.phone.trim())) return 'Téléphone obligatoire pour chaque arrêt';
    return '';
  }

  /* ---------------- price + request ---------------- */

  async getQuote(): Promise<void> {
    if (!this.chosen || this.formProblem || this.quoting) return;
    this.quoting = true;
    try {
      this.quote = await this.biz.quoteReturn(this.chosen.id, this.point(this.pickup), this.stops.map((s) => this.point(s)), this.sharePct);
    } catch (e: any) {
      this.quote = null;
      toastError('Prix impossible', callableError(e));
    } finally {
      this.quoting = false;
    }
  }

  async send(): Promise<void> {
    if (!this.quote || this.sending) return;
    if (this.quote.expiresAtMs && this.quote.expiresAtMs < Date.now()) { this.quote = null; toastError('Prix expiré, recalculez-le.'); return; }
    this.sending = true;
    try {
      await this.biz.requestReturn(this.quote.quoteId, this.stops.map((s) => ({
        name: s.name.trim() || undefined, receiverPhone: s.phone.trim() || undefined, description: s.description.trim() || undefined,
      })), this.notes);
      toastSuccess('Demande envoyée : le chauffeur a 15 minutes pour répondre');
      this.chosen = null;
      this.quote = null;
      this.stops = [newFormStop()];
      this.notes = '';
    } catch (e: any) {
      toastError('Demande impossible', callableError(e));
    } finally {
      this.sending = false;
    }
  }

  async cancelRequest(r: ReturnRequestRow): Promise<void> {
    const ok = await confirmAction({ title: 'Retirer cette demande ?', text: 'La place réservée est libérée.', confirmText: 'Retirer', danger: true });
    if (!ok) return;
    try {
      await this.biz.cancelReturnRequest(r.id);
      toastSuccess('Demande retirée');
    } catch (e: any) {
      toastError('Action impossible', callableError(e));
    }
  }

  left(ms: number): string {
    const m = Math.max(0, Math.round((ms - this.now) / 60000));
    return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
  }

  trackId(_: number, x: { id: string }): string { return x.id; }
}
