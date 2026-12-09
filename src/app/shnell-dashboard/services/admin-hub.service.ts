import { Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
  Firestore, collection, collectionData, doc, docData, query, where, orderBy, limit,
  updateDoc, serverTimestamp, documentId, getDoc,
} from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';
import { Observable, combineLatest, of } from 'rxjs';
import { catchError, map, shareReplay, startWith } from 'rxjs/operators';
import { AuditRow, LedgerRow, normalizeAudit, normalizeLedger, toMillis } from './hub-format';

/**
 * Data + server actions of the admin hub (Finance, Activity, Alerts,
 * Account 360, topbar bell / search). Every write that touches money or an
 * account goes through a Cloud Function, which logs it in admin_audit.
 */
@Injectable({ providedIn: 'root' })
export class AdminHubService {
  private fs = inject(Firestore);
  private fns = inject(Functions);
  private auth = inject(Auth);

  get myUid(): string { return this.auth.currentUser?.uid || ''; }

  private safe<T>(o: Observable<T>, empty: T): Observable<T> {
    return o.pipe(catchError(err => { console.error('[hub]', err); return of(empty); }));
  }

  private call<I, O = any>(name: string) {
    const fn = httpsCallable<I, O>(this.fns, name);
    return async (data: I): Promise<O> => (await fn(data)).data;
  }

  /* ------------------------------ ledger ------------------------------ */

  /** Latest ledger lines of the whole platform (newest first). */
  ledger$(sinceMs: number, max = 1000): Observable<LedgerRow[]> {
    const q = query(collection(this.fs, 'commissions'),
      where('time', '>=', new Date(sinceMs)), orderBy('time', 'desc'), limit(max));
    return this.safe(collectionData(q, { idField: 'id' }).pipe(map(l => l.map(normalizeLedger))), []);
  }

  /** Every ledger line of one account (newest first). */
  userLedger$(uid: string): Observable<LedgerRow[]> {
    const q = query(collection(this.fs, 'commissions'), where('uid', '==', uid), orderBy('time', 'desc'), limit(300));
    return this.safe(collectionData(q, { idField: 'id' }).pipe(map(l => l.map(normalizeLedger))), []);
  }

  /* ------------------------------ audit ------------------------------ */

  audit$(max = 300): Observable<AuditRow[]> {
    const q = query(collection(this.fs, 'admin_audit'), orderBy('at', 'desc'), limit(max));
    return this.safe(collectionData(q, { idField: 'id' }).pipe(map(l => l.map(normalizeAudit))), []);
  }

  userAudit$(uid: string): Observable<AuditRow[]> {
    const q = query(collection(this.fs, 'admin_audit'), where('targetUid', '==', uid), orderBy('at', 'desc'), limit(200));
    return this.safe(collectionData(q, { idField: 'id' }).pipe(map(l => l.map(normalizeAudit))), []);
  }

  /* ------------------------------ alerts ------------------------------ */

  /** Open alerts, shared by the bell, the sidebar badge and the Alerts tab. */
  readonly openAlerts$: Observable<any[]> = this.safe(collectionData(
    query(collection(this.fs, 'admin_alerts'), where('resolved', '==', false), orderBy('lastAt', 'desc'), limit(200)),
    { idField: 'id' }), [] as any[]).pipe(shareReplay({ bufferSize: 1, refCount: true }));

  recentAlerts$(max = 300): Observable<any[]> {
    const q = query(collection(this.fs, 'admin_alerts'), orderBy('lastAt', 'desc'), limit(max));
    return this.safe(collectionData(q, { idField: 'id' }), []);
  }

  userAlerts$(uid: string): Observable<any[]> {
    const one = (f: string) => this.safe(collectionData(
      query(collection(this.fs, 'admin_alerts'), where(f, '==', uid), limit(100)), { idField: 'id' }), [] as any[])
      .pipe(startWith([] as any[]));
    return combineLatest([one('driverId'), one('clientId')]).pipe(
      map(([a, b]) => [...a, ...b].sort((x, y) => toMillis(y.lastAt) - toMillis(x.lastAt))));
  }

  async resolveAlert(id: string, note?: string): Promise<void> {
    await updateDoc(doc(this.fs, 'admin_alerts', id), {
      resolved: true, resolvedBy: this.myUid, resolvedAt: serverTimestamp(),
      ...(note ? { note: note.slice(0, 300) } : {}),
    });
  }

  /* ------------------------------ recharges ------------------------------ */

  readonly pendingRecharges$: Observable<any[]> = this.safe(collectionData(
    query(collection(this.fs, 'recharge_requests'), where('status', '==', 'pending')), { idField: 'id' }), [] as any[])
    .pipe(map(l => l.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))), shareReplay({ bufferSize: 1, refCount: true }));

  rechargeRequests$(max = 200): Observable<any[]> {
    const q = query(collection(this.fs, 'recharge_requests'), orderBy('createdAt', 'desc'), limit(max));
    return this.safe(collectionData(q, { idField: 'id' }), []);
  }

  /** Daily cash-count reports (reports/recharges_YYYY-MM-DD), newest first. */
  rechargeReports$(max = 31): Observable<any[]> {
    const q = query(collection(this.fs, 'reports'),
      where(documentId(), '>=', 'recharges_'), where(documentId(), '<', 'recharges_~'),
      orderBy(documentId(), 'desc'), limit(max));
    return this.safe(collectionData(q, { idField: 'id' }), []);
  }

  readonly config$: Observable<any> = this.safe(docData(doc(this.fs, 'settings', 'config')), null)
    .pipe(shareReplay({ bufferSize: 1, refCount: true }));

  /* ------------------------------ account 360 ------------------------------ */

  user$(uid: string): Observable<any> {
    return this.safe(docData(doc(this.fs, 'users', uid), { idField: 'uid' }), null);
  }

  wallet$(uid: string): Observable<any> {
    return this.safe(docData(doc(this.fs, 'wallets', uid)), null);
  }

  driverFile$(uid: string): Observable<any> {
    return this.safe(docData(doc(this.fs, 'drivers', uid)), null);
  }

  devices$(uid: string): Observable<any[]> {
    return this.safe(collectionData(query(collection(this.fs, 'notifications'), where('userId', '==', uid)), { idField: 'id' }), []);
  }

  inbox$(uid: string): Observable<any[]> {
    const q = query(collection(this.fs, 'users', uid, 'inbox'), orderBy('createdAt', 'desc'), limit(50));
    return this.safe(collectionData(q, { idField: 'id' }), []);
  }

  /** Admin-only private files: the AI identity review (drivers/{uid}/private/identity)
   *  and each vehicle's carte grise (vehicles/{id}/private/papers). */
  async driverPapers(uid: string, vehicleIds: string[]): Promise<{ identity: any; papers: Record<string, any> }> {
    const read = async (path: string[]) => {
      try {
        const s = await getDoc(doc(this.fs, path[0], ...path.slice(1)));
        return s.exists() ? s.data() : null;
      } catch (e) {
        console.warn('papers read failed', path.join('/'), e);
        return null;
      }
    };
    const [identity, ...cards] = await Promise.all([
      read(['drivers', uid, 'private', 'identity']),
      ...vehicleIds.map(id => read(['vehicles', id, 'private', 'papers'])),
    ]);
    const papers: Record<string, any> = {};
    vehicleIds.forEach((id, i) => { if (cards[i]) papers[id] = cards[i]; });
    return { identity, papers };
  }

  vehicles$(uid: string): Observable<any[]> {
    return this.safe(collectionData(query(collection(this.fs, 'vehicles'), where('idDriver', '==', uid)), { idField: 'id' }), []);
  }

  /** Orders the account placed (customer / partner side). */
  ordersOf$(uid: string): Observable<any[]> {
    return this.safe(collectionData(query(collection(this.fs, 'orders'), where('clientId', '==', uid), limit(300)), { idField: 'id' }), []);
  }

  /** Deals the account drove (driver side) and deals on its orders (customer side). */
  dealsOf$(uid: string): Observable<{ asDriver: any[]; asClient: any[] }> {
    const one = (f: string) => this.safe(collectionData(
      query(collection(this.fs, 'deals'), where(f, '==', uid), limit(300)), { idField: 'id' }), [] as any[])
      .pipe(startWith([] as any[]));
    return combineLatest([one('idDriver'), one('idUser')]).pipe(map(([asDriver, asClient]) => ({ asDriver, asClient })));
  }

  /** Orders no driver holds (data model v2): still searching (isAccepted
   *  false) and expired (status "expired": the search ended, nobody took it).
   *  Two bounded queries instead of reading every order and every deal. */
  unmatchedOrders$(max = 300): Observable<{ open: any[]; expired: any[] }> {
    const q = (c: any) => this.safe(collectionData(query(collection(this.fs, 'orders'), c, limit(max)), { idField: 'docId' }), [] as any[])
      .pipe(startWith([] as any[]));
    return combineLatest([q(where('isAccepted', '==', false)), q(where('status', '==', 'expired'))])
      .pipe(map(([open, expired]) => ({ open, expired })));
  }

  calls$(uid: string): Observable<any[]> {
    const q = query(collection(this.fs, 'call_logs'), where('participants', 'array-contains', uid), limit(100));
    return this.safe(collectionData(q, { idField: 'id' }), []);
  }

  /* ------------------------------ audited server actions ------------------------------ */

  updateAccount = this.call<{ userId: string; name?: string; isBanned?: boolean; accType?: string; isVerified?: boolean; business?: boolean; bizTier?: 'free' | 'pro' | 'elite'; note?: string },
    { success: boolean; changed: string[] }>('adminUpdateAccount');

  reviewVehicle = this.call<{ vehicleId: string; approve?: boolean; type?: string; remove?: boolean }>('adminReviewVehicle');

  saveSettings = this.call<{ docId: 'config' | 'vehicles' | 'service_areas' | 'dispatch'; data: any },
    { success: boolean; changed: string[] }>('adminSaveSettings');

  cancelOrder = this.call<{ orderId: string; reason?: string }>('adminCancelOrder');

  retryDispatch = this.call<{ orderId: string }>('retryOrderDispatch');

  /** Ranked drivers for an order (near, online, free, right vehicle), server-side. */
  dispatchCandidates = this.call<{ orderId: string; radiusKm?: number; limit?: number }, DispatchCandidates>('adminDispatchCandidates');

  /** Hands an order to a driver (deal, job card, bids closed, search stopped,
   *  audited). Re-opens an order whose search expired with nobody. */
  assignOrder = this.call<{ orderId: string; driverId: string; price?: number; allowTypeMismatch?: boolean; reassign?: boolean; note?: string },
    { success: boolean; dealId: string; previousDriver: string | null; reopened?: boolean }>('adminAssignOrder');

  resetPassword = this.call<{ email: string; newPassword: string }>('updateUserPasswordAdmin');

  broadcast = this.call<{ title: string; body: string; userIds?: string[]; topic?: string; category?: string }>('adminBroadcast');

  /** Admin assistant (Gemini over live data). Several tool rounds: allow 3 min. */
  async askAssistant(question: string, history: AssistantTurn[]): Promise<AssistantAnswer> {
    const fn = httpsCallable<{ question: string; history: AssistantTurn[] }, AssistantAnswer>(this.fns, 'adminAssistant', { timeout: 180000 });
    return (await fn({ question, history })).data;
  }
}

export interface DispatchCandidate {
  driverId: string; name: string; phone: string; distanceKm: number; online: boolean; banned: boolean;
  activeTrips: number; approvedTypes: string[]; typeMatch: boolean; rating: number | null; ratingCount: number;
  completedTrips: number; balance: number; currencyCode: string; lastSeenMinutes: number | null; bidAmount: number | null;
}
export interface DispatchCandidates {
  pickup: { lat: number; lng: number }; radiusKm: number; requestedType: string | null;
  candidates: DispatchCandidate[]; totalInRange: number;
}

export interface AssistantTurn { role: 'user' | 'model'; text: string; }
export interface AssistantStep { tool: string; args: any; summary: string; ms: number; }
export interface AssistantAnswer { answer: string; steps: AssistantStep[]; model: string | null; tokens: number; }
