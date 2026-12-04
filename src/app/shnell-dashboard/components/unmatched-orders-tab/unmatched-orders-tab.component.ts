import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ShnellUser } from '../../models/dashboard.models';
import { AdminHubService, DispatchCandidates, DispatchCandidate } from '../../services/admin-hub.service';
import { short, toMillis } from '../../services/hub-format';
import { confirmAction, toastError, toastSuccess } from '../../../shared/swal';

type Row = {
  id: string; kind: 'open' | 'expired'; pickup: string; clientId: string; vehicleType: string;
  price: number; currency: string; country: string; createdMs: number; scheduleMs: number; expiredMs: number;
  stops: number; administrative: boolean;
};

/**
 * Unmatched orders (data model v2) — replaces the old "Expired Orders" page
 * and the "Dispatch Center" of the retired company missions.
 *   open     isAccepted == false: the search is running (or never started)
 *   expired  status == "expired": the search ended and nobody took it
 * Every action goes through an audited Cloud Function: Find drivers
 * (adminDispatchCandidates) → Assign (adminAssignOrder, which also re-opens
 * an expired order), Retry search (retryOrderDispatch), Cancel
 * (adminCancelOrder). Nothing is hard-deleted from the browser.
 */
@Component({
  selector: 'app-unmatched-orders-tab',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './unmatched-orders-tab.component.html',
  styleUrls: ['../../hub.css'],
})
export class UnmatchedOrdersTabComponent implements OnInit, OnDestroy {
  @Input() users: ShnellUser[] = [];
  /** Opened from an alert: select that order. */
  @Input() focusOrderId: string | null = null;
  @Output() openAccount = new EventEmitter<string>();

  private destroy$ = new Subject<void>();
  rows: Row[] = [];
  loading = true;
  view: 'all' | 'open' | 'expired' = 'all';
  search = '';
  busy: string | null = null;

  selected: Row | null = null;
  candidates: DispatchCandidates | null = null;
  loadingCandidates = false;
  radiusKm = 30;
  priceOverride: number | null = null;

  readonly short = short;

  constructor(private hub: AdminHubService) {}

  ngOnInit(): void {
    this.hub.unmatchedOrders$().pipe(takeUntil(this.destroy$)).subscribe(({ open, expired }) => {
      const seen = new Set<string>();
      const all: Row[] = [];
      for (const [kind, list] of [['open', open], ['expired', expired]] as const) {
        for (const o of list) {
          if (seen.has(o.docId) || o.status === 'canceled' || o.chosenDriver) continue;
          seen.add(o.docId);
          all.push({
            id: o.docId,
            kind,
            pickup: o.namePickUp || '—',
            clientId: o.clientId || '',
            vehicleType: o.vehicleType || '—',
            price: Number(o.price) || 0,
            currency: o.currencyCode || 'TND',
            country: o.countryCode || 'TN',
            createdMs: toMillis(o.timestamp),
            scheduleMs: toMillis(o.scheduleAt),
            expiredMs: toMillis(o.expiredAt),
            stops: Array.isArray(o.stops) ? o.stops.length : 0,
            administrative: o.isAdministrative === true,
          });
        }
      }
      this.rows = all.sort((a, b) => (b.expiredMs || b.createdMs) - (a.expiredMs || a.createdMs));
      this.loading = false;
      if (this.focusOrderId && !this.selected) {
        const r = this.rows.find((x) => x.id === this.focusOrderId);
        if (r) this.select(r);
      }
      if (this.selected && !this.rows.some((r) => r.id === this.selected!.id)) this.close();
    });
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  count(v: 'all' | 'open' | 'expired'): number {
    return v === 'all' ? this.rows.length : this.rows.filter((r) => r.kind === v).length;
  }

  get filtered(): Row[] {
    const q = this.search.trim().toLowerCase();
    return this.rows.filter((r) => (this.view === 'all' || r.kind === this.view) &&
      (!q || r.id.toLowerCase().includes(q) || r.pickup.toLowerCase().includes(q) ||
        this.name(r.clientId).toLowerCase().includes(q) || r.vehicleType.toLowerCase().includes(q)));
  }

  name(uid: string): string {
    if (!uid) return '—';
    if (uid === 'ADMIN_CONSOLE') return 'Admin console';
    return this.users.find((u: any) => u.uid === uid || u.id === uid)?.name || short(uid);
  }

  ageLabel(ms: number): string {
    if (!ms) return '—';
    const min = Math.round((Date.now() - ms) / 60000);
    if (min < 60) return `${min} min`;
    if (min < 48 * 60) return `${Math.round(min / 60)} h`;
    return `${Math.round(min / 1440)} d`;
  }

  async select(r: Row): Promise<void> {
    this.selected = r;
    this.priceOverride = null;
    await this.loadCandidates();
  }

  close(): void { this.selected = null; this.candidates = null; }

  async loadCandidates(): Promise<void> {
    if (!this.selected) return;
    this.loadingCandidates = true;
    this.candidates = null;
    try {
      this.candidates = await this.hub.dispatchCandidates({ orderId: this.selected.id, radiusKm: this.radiusKm, limit: 30 });
    } catch (e: any) {
      toastError(e?.message || 'Could not load drivers');
    } finally {
      this.loadingCandidates = false;
    }
  }

  /** Position older than an hour: the server no longer trusts it. */
  staleLabel(c: DispatchCandidate): string | null {
    if (c.lastSeenMinutes === null) return 'no position';
    return c.lastSeenMinutes > 60 ? `seen ${this.ageLabel(Date.now() - c.lastSeenMinutes * 60000)} ago` : null;
  }

  async assign(c: DispatchCandidate): Promise<void> {
    const r = this.selected;
    if (!r) return;
    const price = this.priceOverride && this.priceOverride > 0 ? this.priceOverride : null;
    const warn = [
      !c.typeMatch ? `their approved vehicles (${c.approvedTypes.join(', ') || 'none'}) are not "${r.vehicleType}"` : '',
      c.activeTrips ? `they already have ${c.activeTrips} trip(s)` : '',
      !c.online ? 'they are offline' : '',
      r.kind === 'expired' ? 'the order expired: it will be re-opened for them' : '',
    ].filter(Boolean);
    const ok = await confirmAction({
      title: `Assign to ${c.name}?`,
      html: `Order <b>${short(r.id)}</b> · ${price ?? r.price} ${r.currency}` +
        (warn.length ? `<br><br><small>Note: ${warn.join('; ')}.</small>` : ''),
    });
    if (!ok) return;
    this.busy = c.driverId;
    try {
      const res = await this.hub.assignOrder({
        orderId: r.id, driverId: c.driverId, allowTypeMismatch: !c.typeMatch,
        ...(price ? { price } : {}),
      });
      toastSuccess(res.reopened ? `Re-opened and assigned to ${c.name}` : `Assigned to ${c.name}`);
      this.close();
    } catch (e: any) {
      toastError(e?.message || 'Assignment failed');
    } finally {
      this.busy = null;
    }
  }

  async retry(r: Row): Promise<void> {
    this.busy = r.id;
    try {
      await this.hub.retryDispatch({ orderId: r.id });
      toastSuccess('Search restarted');
    } catch (e: any) {
      toastError(e?.message || 'Could not restart the search');
    } finally {
      this.busy = null;
    }
  }

  async cancel(r: Row): Promise<void> {
    const ok = await confirmAction({ title: 'Cancel this order?', text: `Order ${short(r.id)} — the customer is told.`, danger: true });
    if (!ok) return;
    this.busy = r.id;
    try {
      await this.hub.cancelOrder({ orderId: r.id, reason: r.kind === 'expired' ? 'Admin: expired, no driver' : 'Admin: no driver' });
      toastSuccess('Order cancelled');
      if (this.selected?.id === r.id) this.close();
    } catch (e: any) {
      toastError(e?.message || 'Could not cancel');
    } finally {
      this.busy = null;
    }
  }
}
