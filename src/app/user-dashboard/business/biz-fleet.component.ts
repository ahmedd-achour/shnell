import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Firestore, collection, doc, onSnapshot, query, where } from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { confirmAction, toastError, toastSuccess } from '../../shared/swal';
import { BizService } from './biz.service';

interface LinkRow {
  driverUid: string;
  driverName: string;
  phone: string;
  status: 'pending' | 'active' | 'declined' | 'ended';
  invitedAtMs: number;
}

/**
 * Shnell Business → Ma flotte: the account's own drivers. A driver joins
 * only by accepting the invitation in the Shnell Driver app
 * (bizInviteDriver -> fleetLinkRespond); then trips can be handed to them
 * directly from "Créer des trajets". Free, like the whole console.
 */
@Component({
  selector: 'app-biz-fleet',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './biz-fleet.component.html',
  styleUrls: ['./biz.css'],
})
export class BizFleetComponent implements OnInit, OnDestroy {
  private fs = inject(Firestore);
  private auth = inject(Auth);
  private fns = inject(Functions);
  private biz = inject(BizService);

  links: LinkRow[] = [];
  loading = true;
  driverIdInput = '';
  busy = false;
  removing: string | null = null;
  usage = { trips: 0, drivers: 0 };
  readonly month = new Date().toISOString().slice(0, 7);

  private unsubs: (() => void)[] = [];

  /**
   * The company's offer (functions/lib/biz_tiers.js, same rules): while the
   * admin keeps offers off, everyone is free with the largest limit.
   */
  offer = { billing: false, tier: 'free', name: 'Gratuite', limit: 500, price: 0, next: '' as string, nextLimit: 0, nextPrice: 0 };

  private applyOffer(cfg: any, user: any): void {
    const bt = (cfg && cfg.business_tiers) || {};
    const DEF: Record<string, [number, number]> = { free: [5, 0], pro: [50, 50], elite: [500, 250] };
    const num = (v: any, d: number) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : d);
    const tier = (t: string) => ({ limit: num(bt[t]?.max_drivers, DEF[t][0]), price: num(bt[t]?.price, DEF[t][1]) });
    const names: Record<string, string> = { free: 'Gratuite', pro: 'Pro', elite: 'Elite' };
    const billing = bt.billing_enabled === true;
    const mine = ['pro', 'elite'].includes(user?.bizTier) ? user.bizTier : 'free';
    if (!billing) {
      const top = Math.max(tier('free').limit, tier('pro').limit, tier('elite').limit);
      this.offer = { billing, tier: mine, name: 'Gratuite', limit: top, price: 0, next: '', nextLimit: 0, nextPrice: 0 };
      return;
    }
    const next = mine === 'free' ? 'pro' : mine === 'pro' ? 'elite' : '';
    this.offer = {
      billing, tier: mine, name: names[mine], ...tier(mine),
      next: next ? names[next] : '', nextLimit: next ? tier(next).limit : 0, nextPrice: next ? tier(next).price : 0,
    };
  }

  get full(): boolean { return this.active.length >= this.offer.limit; }

  ngOnInit(): void {
    const uid = this.auth.currentUser?.uid;
    if (!uid) return;
    let cfg: any = {}, me: any = {};
    this.unsubs.push(onSnapshot(doc(this.fs, 'settings', 'config'), (d) => { cfg = d.data() || {}; this.applyOffer(cfg, me); }, () => null));
    this.unsubs.push(onSnapshot(doc(this.fs, 'users', uid), (d) => { me = d.data() || {}; this.applyOffer(cfg, me); }, () => null));
    this.unsubs.push(onSnapshot(query(collection(this.fs, 'fleet_links'), where('bizUid', '==', uid)), (s) => {
      const before = this.links.filter((l) => l.status === 'active').length;
      this.links = s.docs.map((d) => {
        const m: any = d.data();
        return {
          driverUid: String(m.driverUid || ''), driverName: String(m.driverName || 'Chauffeur'), phone: String(m.phone || ''),
          status: m.status, invitedAtMs: m.invitedAt?.toMillis?.() || 0,
        } as LinkRow;
      }).filter((l) => l.status === 'pending' || l.status === 'active')
        .sort((a, b) => (a.status === b.status ? b.invitedAtMs - a.invitedAtMs : a.status === 'active' ? -1 : 1));
      this.loading = false;
      // A driver accepted (or left): the composer's driver list follows.
      if (this.links.filter((l) => l.status === 'active').length !== before) this.biz.reloadFleet();
    }, () => { this.loading = false; }));
    this.unsubs.push(onSnapshot(doc(this.fs, 'business_usage', `${uid}_${this.month}`), (s) => {
      const m: any = s.exists() ? s.data() : {};
      this.usage = { trips: Number(m.ownFleetTrips) || 0, drivers: Array.isArray(m.ownFleetDrivers) ? m.ownFleetDrivers.length : 0 };
    }, () => null));
  }

  ngOnDestroy(): void { this.unsubs.forEach((u) => u()); }

  get active(): LinkRow[] { return this.links.filter((l) => l.status === 'active'); }
  get pending(): LinkRow[] { return this.links.filter((l) => l.status === 'pending'); }

  async invite(): Promise<void> {
    // Pasted IDs often carry spaces or quotes around them.
    const driverId = this.driverIdInput.replace(/[\s"'`]/g, '');
    if (!driverId || this.busy) return;
    this.busy = true;
    try {
      const r: any = await httpsCallable(this.fns, 'bizInviteDriver')({ driverId });
      this.driverIdInput = '';
      toastSuccess(`Invitation envoyée${r.data?.driverName ? ' à ' + r.data.driverName : ''} : il accepte dans Shnell Driver`);
    } catch (e: any) {
      toastError('Invitation impossible', e?.message);
    } finally {
      this.busy = false;
    }
  }

  async remove(l: LinkRow): Promise<void> {
    const ok = await confirmAction({
      title: l.status === 'pending' ? `Annuler l’invitation de ${l.driverName} ?` : `Retirer ${l.driverName} de votre flotte ?`,
      text: l.status === 'pending' ? '' : 'Vous ne pourrez plus lui confier de trajets directement. Ses trajets en cours ne changent pas.',
      confirmText: l.status === 'pending' ? 'Annuler l’invitation' : 'Retirer',
      danger: true,
    });
    if (!ok) return;
    this.removing = l.driverUid;
    try {
      await httpsCallable(this.fns, 'bizRemoveDriver')({ driverId: l.driverUid });
      toastSuccess(l.status === 'pending' ? 'Invitation annulée' : 'Chauffeur retiré');
    } catch (e: any) {
      toastError('Action impossible', e?.message);
    } finally {
      this.removing = null;
    }
  }
}
