import { Component, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Orders, Deals, Commission, ShnellUser, Bid, CallLog, Vehicle } from '../../models/dashboard.models';
import { AdminHubService, DispatchCandidate } from '../../services/admin-hub.service';
import { DashboardDataService } from '../../services/dashboard-data.service';
import { confirmAction, toastSuccess, toastError } from '../../../shared/swal';
import { vehicleImage, onVehicleImgError } from '../../../shared/vehicle-assets';

@Component({
  selector: 'app-deals-tab',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './deals-tab.component.html',
  styleUrls: ['./deals-tab.component.css']
})
export class DealsTabComponent implements OnInit {
  @Input() orders: Orders[] = [];
  @Input() deals: Deals[] = [];
  @Input() commissions: Commission[] = [];
  @Input() users: ShnellUser[] = [];

  statusFilter: 'all' | 'accepted' | 'almost' | 'terminated' | 'pending' | 'canceled' | 'expired' = 'all';
  searchQuery: string = '';
  processingDeleteId: string | null = null;
  @Input() bids: Bid[] = [];
  @Input() callLogs: CallLog[] = [];
  // Need vehicles to find eligible drivers
  @Input() vehicles: Vehicle[] = [];


  
  expandedOrderId: string | null = null;
  assigningDriverId: string | null = null;

  vehicleImage = vehicleImage;
  onVehicleImgError = onVehicleImgError;

  toggleExpand(orderId: string): void {
    if (this.expandedOrderId === orderId) {
      this.expandedOrderId = null;
      return;
    }
    this.expandedOrderId = orderId;
    const o = this.orders.find(x => x.id === orderId);
    if (o && this.canAssign(o) && !this.candidates[orderId]) this.loadCandidates(o);
  }

  getOrderBids(orderId: string): Bid[] {
    return this.bids.filter(b => b.idOrder === orderId);
  }

  getOrderCallLogs(orderId: string): CallLog[] {
    // Calls carry the deal (or order) id; never list unrelated calls.
    const dealId = this.getDealForOrder(orderId)?.id;
    return this.callLogs.filter(c => !!c.dealId && (c.dealId === orderId || c.dealId === dealId));
  }

  /** Server-ranked drivers near the pickup (adminDispatchCandidates): the
   *  same list as Unmatched Orders, loaded when a row is opened. */
  candidates: Record<string, DispatchCandidate[] | 'loading' | 'error'> = {};

  async loadCandidates(order: Orders): Promise<void> {
    if (!order.id || this.candidates[order.id] === 'loading') return;
    this.candidates[order.id] = 'loading';
    try {
      const res = await this.hub.dispatchCandidates({ orderId: order.id, limit: 15 });
      this.candidates[order.id] = res.candidates;
    } catch (e) {
      console.error(e);
      this.candidates[order.id] = 'error';
    }
  }

  candidateList(orderId: string): DispatchCandidate[] {
    const c = this.candidates[orderId];
    return Array.isArray(c) ? c : [];
  }

  /** A live deal means re-assigning (the current driver is taken off). */
  canAssign(o: Orders): boolean {
    const st = String(this.getDealForOrder(o.id)?.status || '').toLowerCase();
    return (o as any).status !== 'canceled' && st !== 'almost' && st !== 'terminated';
  }

  async assignDriver(order: Orders, driverId: string): Promise<void> {
    if (!order.id) return;
    const live = String(this.getDealForOrder(order.id)?.status || '').toLowerCase() === 'accepted';
    const ok = await confirmAction({
      title: live ? 'Changer de chauffeur ?' : 'Assigner ce chauffeur ?',
      text: live
        ? 'Le chauffeur actuel sera retiré de la course et prévenu ; le nouveau chauffeur est affecté.'
        : 'Le chauffeur sélectionné sera affecté manuellement à cette course.',
      confirmText: live ? 'Réassigner' : 'Assigner',
    });
    if (!ok) return;

    this.assigningDriverId = driverId;
    try {
      // Audited server assignment (deal, driver's job, bids closed, search stopped).
      const res = await this.hub.assignOrder({ orderId: order.id, driverId, reassign: live, allowTypeMismatch: true });
      toastSuccess(res.reopened ? 'Commande ré-ouverte et chauffeur assigné' : 'Chauffeur assigné');
      order.isAccepted = true;
    } catch(e: any) {
      console.error(e);
      toastError(e?.message || 'Échec de l\'assignation du chauffeur');
    } finally {
      this.assigningDriverId = null;
    }
  }

  constructor(private dashboardDataService: DashboardDataService, private hub: AdminHubService) {}

  ngOnInit(): void {}

  get filteredOrders(): Orders[] {
    const filtered = this.orders.filter(o => {
      const deal = this.getDealForOrder(o.id);
      const dealStatus = (deal?.status || '').toLowerCase().trim();

      const matchesStatus =
        this.statusFilter === 'all' ||
        (this.statusFilter === 'accepted' && dealStatus === 'accepted') ||
        (this.statusFilter === 'almost' && dealStatus === 'almost') ||
        (this.statusFilter === 'terminated' && dealStatus === 'terminated') ||
        (this.statusFilter === 'pending' && !deal && !['canceled', 'expired'].includes((o as any).status)) ||
        (this.statusFilter === 'canceled' && ((o as any).status === 'canceled' || dealStatus === 'canceled')) ||
        (this.statusFilter === 'expired' && !deal && this.isOrderExpired(o));

      const matchesQuery = !this.searchQuery ||
        o.id?.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
        o.namePickUp?.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
        o.vehicleType?.toLowerCase().includes(this.searchQuery.toLowerCase()) ||
        o.clientId?.toLowerCase().includes(this.searchQuery.toLowerCase());

      return matchesStatus && matchesQuery;
    });

    return filtered.sort((a, b) => {
      const dealA = this.getDealForOrder(a.id);
      const dealB = this.getDealForOrder(b.id);

      const getTime = (deal: any, order: any) => {
        if (deal?.timestamp?.seconds) return deal.timestamp.seconds * 1000;
        if (deal?.timestamp) return new Date(deal.timestamp).getTime();
        if (order?.timestamp?.seconds) return order.timestamp.seconds * 1000;
        if (order?.timestamp) return new Date(order.timestamp).getTime();
        return 0;
      };

      return getTime(dealB, b) - getTime(dealA, a);
    });
  }

  /** The deal that counts for an order: the live one, else the most recent
   *  (an order can have a canceled deal and then a new driver). */
  getDealForOrder(orderId: string): Deals | undefined {
    const all = this.deals.filter(d => d.idOrder === orderId);
    if (all.length <= 1) return all[0];
    const live = all.find(d => ['accepted', 'almost'].includes(String(d.status || '').toLowerCase()));
    return live || all.sort((a, b) => this.tsToMs(b.timestamp) - this.tsToMs(a.timestamp))[0];
  }

  /** Earlier deals of the same order (e.g. a driver who canceled). */
  previousDeals(orderId: string): number {
    return Math.max(0, this.deals.filter(d => d.idOrder === orderId).length - 1);
  }

  /** How the order was made: shared load, return seat, business, admin… */
  originLabel(o: Orders): string | null {
    const via = String((o as any).createdVia || '');
    if (via === 'pool') return 'Shared load (on a trip in progress)';
    if (via === 'return') return 'Return deal';
    if (o.isAdministrative) return 'Created by admin';
    if (via) return via.charAt(0).toUpperCase() + via.slice(1);
    return null;
  }

  getNormalizedStatus(dealStatus?: string): { label: string; badgeClass: string } {
    const st = (dealStatus || '').toLowerCase().trim();
    if (st === 'accepted') {
      return { label: 'Driver assigned', badgeClass: 'bg-primary text-white' };
    } else if (st === 'almost') {
      return { label: 'In transit', badgeClass: 'bg-warning text-dark' };
    } else if (st === 'terminated') {
      return { label: 'Delivered', badgeClass: 'bg-success text-white' };
    } else if (st === 'canceled') {
      return { label: 'Canceled', badgeClass: 'bg-danger text-white' };
    }
    return { label: 'Pending Matching', badgeClass: 'bg-secondary text-white' };
  }

  /** Extra trips the customer accepted, or a request still waiting for them
   *  (functions/lib/trip_revision.js). Null when the trip is a single one. */
  tripRevisionLine(deal: Deals): { text: string; tone: string } | null {
    const d = deal as any;
    const plan = d.tripPlan;
    const rev = d.revision;
    const cur = plan?.currency || rev?.currency || 'TND';
    if (rev?.status === 'pending') {
      return { text: `Asked: ${rev.trips} trips · ${rev.price} ${cur} (was ${rev.originalPrice})`, tone: 'text-warning' };
    }
    if (plan && Number(plan.trips) > 1) {
      return { text: `${plan.trips} trips agreed · ${plan.price} ${cur}`, tone: 'text-success' };
    }
    if (rev?.status === 'declined') return { text: `Extra trips declined: one trip`, tone: 'text-muted' };
    return null;
  }

  private static readonly CANCEL_REASONS: Record<string, string> = {
    driver_asked: 'Driver asked to cancel',
    driver_late: 'Driver late',
    driver_early: 'Driver too early',
    price_dispute: 'Price dispute',
    changed_mind: 'Changed mind',
    found_other: 'Found another way',
    other: 'Other',
    load_mismatch: 'Load needed more trips (no fault)',
  };

  /** Who canceled and why (the reason drives the blame: cancel_policy.js). */
  cancelLine(deal: Deals): string | null {
    const d = deal as any;
    const st = String(d.status || '').toLowerCase();
    if (st !== 'canceled') return null;
    const by = d.canceledBy;
    const who = by === d.idUser ? 'customer' : by === 'admin' || by === 'admin_reassign' ? 'admin' : 'driver';
    const reason = d.cancelReason ? DealsTabComponent.CANCEL_REASONS[d.cancelReason] || d.cancelReason : '';
    return `By ${who}${reason ? ': ' + reason : ''}${d.cancelNote ? ' (“' + d.cancelNote + '”)' : ''}`;
  }

  private tsToMs(ts: any): number {
    if (!ts) return 0;
    if (ts.seconds) return ts.seconds * 1000;
    if (ts.toDate) return ts.toDate().getTime();
    const n = new Date(ts).getTime();
    return isNaN(n) ? 0 : n;
  }

  /** An order with no deal is "expired" once its scheduled time has passed
   *  or it's been sitting unmatched for > 72h. */
  isOrderExpired(o: Orders): boolean {
    if ((o as any).status === 'expired') return true;
    if (this.getDealForOrder(o.id)) return false;
    const now = Date.now();
    const sched = this.tsToMs(o.scheduleAt);
    const created = this.tsToMs(o.timestamp);
    if (sched && sched < now) return true;
    if (created && (now - created) > 72 * 3600 * 1000) return true;
    return false;
  }

  /** Sub-status shown on rows with no matched deal:
   *  Driver matched · No driver matching yet · Expired · no driver. */
  getPendingSubStatus(o: Orders): { label: string; badgeClass: string } {
    if ((o as any).status === 'canceled') {
      return { label: 'Canceled before a driver', badgeClass: 'bg-danger text-white' };
    }
    if (this.getDealForOrder(o.id)) {
      return { label: 'Driver matched', badgeClass: 'bg-primary text-white' };
    }
    if (this.isOrderExpired(o)) {
      return { label: 'Expired · no driver', badgeClass: 'bg-danger text-white' };
    }
    const bids = this.getOrderBids(o.id).length;
    return {
      label: bids > 0 ? `Awaiting match · ${bids} bid(s)` : 'No driver matching yet',
      badgeClass: 'bg-warning text-dark'
    };
  }

  getUserName(userId?: string): string {
    if (!userId) return 'Unknown User';
    const u = this.users.find(x => x.uid === userId || x.id === userId);
    return u ? u.name : userId;
  }

  /** Cancels the order for the customer (and its live deal), audited
   *  server-side (adminCancelOrder) — never a silent flag flip. */
  async softDeleteOrder(order: Orders): Promise<void> {
    if (!order.id) return;
    const ok = await confirmAction({
      title: 'Annuler cette commande ?',
      text: `La commande ${order.id} sera annulée ; le client et le chauffeur éventuel sont prévenus.`,
      confirmText: 'Annuler la commande',
      danger: true,
    });
    if (!ok) return;

    this.processingDeleteId = order.id;
    try {
      await this.hub.cancelOrder({ orderId: order.id, reason: 'Admin: Orders & Deals' });
      (order as any).status = 'canceled';
      toastSuccess('Commande annulée');
    } catch (err: any) {
      console.error('Failed to cancel order:', err);
      toastError(err?.message || 'Erreur lors de l\'annulation de la commande');
    } finally {
      this.processingDeleteId = null;
    }
  }
}
