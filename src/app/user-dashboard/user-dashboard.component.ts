import { Component, NgZone, OnInit, OnDestroy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  Firestore, collection, doc, getDoc, query, where, Timestamp, onSnapshot, getCountFromServer,
} from '@angular/fire/firestore';
import { Auth, signOut } from '@angular/fire/auth';
import { Swal } from '../shared/swal';
import { isUserBanned } from '../roleguard';
import { BizComposerComponent } from './business/biz-composer.component';
import { BizWizardComponent } from './business/biz-wizard.component';
import { BizLiveComponent } from './business/biz-live.component';
import { BizHistoryComponent } from './business/biz-history.component';
import { BizReturnsComponent } from './business/biz-returns.component';
import { BizRequestComponent } from './business/biz-request.component';
import { BizFleetComponent } from './business/biz-fleet.component';
import { BizService, vehicleImage } from './business/biz.service';
import { LiveTrip } from './business/biz-models';
import { BizVideoComponent } from '../shared/biz-video.component';

type View = 'home' | 'jobs' | 'bulk' | 'live' | 'returns' | 'fleet' | 'history';
const VIEWS: View[] = ['home', 'jobs', 'bulk', 'live', 'returns', 'fleet', 'history'];

/**
 * Shnell Business (/app): the client app for companies, on the web, free.
 * Trips are defined and booked in biz-composer (server-priced, same engine
 * as the client app: up to 20 stops, 50 trips waiting at once), followed in
 * biz-live (offers, map, chat and the driver's phone), return trips at half
 * price in biz-returns, own drivers in biz-fleet, accounts in biz-history.
 * The business pays only the trip, cash to the driver.
 */
@Component({
  selector: 'app-user-dashboard',
  standalone: true,
  imports: [CommonModule, BizComposerComponent, BizWizardComponent, BizLiveComponent, BizHistoryComponent, BizReturnsComponent, BizRequestComponent, BizFleetComponent, BizVideoComponent],
  templateUrl: './user-dashboard.component.html',
  styleUrls: ['./user-dashboard.component.css']
})
export class UserDashboardComponent implements OnInit, OnDestroy {
  private firestore = inject(Firestore);
  private auth = inject(Auth);
  private router = inject(Router);
  biz = inject(BizService);
  private zone = inject(NgZone);

  menuOpen = false;
  showVideo = false;
  /** Live trips (open / assigned / in progress), for the dashboard and the menu badge. */
  activeTrips: LiveTrip[] = [];
  private liveUnsub?: () => void;

  readonly todayLabel = (() => {
    const d = new Date();
    const days = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    const months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
  })();

  get initial(): string { return ((this.companyName || this.userEmail || 'S').trim()[0] || 'S').toUpperCase(); }
  get activeCount(): number { return this.activeTrips.length; }
  get inProgressCount(): number { return this.activeTrips.filter((t) => t.state === 'in_progress').length; }

  stateLabel(s: string): string {
    return ({ scheduled: 'Programmé', searching: 'Recherche', offers: 'Offres reçues', no_driver: 'Sans chauffeur', assigned: 'Chauffeur en route', in_progress: 'En livraison' } as Record<string, string>)[s] || s;
  }

  truckImg(type?: string): string { return vehicleImage(type || ''); }

  // ---- real-time ban wall ----
  banned = false;
  private banUnsub?: () => void;

  // ---- home / business overview ----
  companyName = '';
  loadingOverview = true;
  ordersTotal = 0;
  ordersThisWeek = 0;
  ordersOpen = 0;

  view: View = 'home';
  userEmail = '';
  userUid = '';

  async ngOnInit(): Promise<void> {
    this.userEmail = this.auth.currentUser?.email || '';
    this.userUid = this.auth.currentUser?.uid || '';
    const fromUrl = new URLSearchParams(location.search).get('view') as View | null;
    if (fromUrl && VIEWS.includes(fromUrl)) this.view = fromUrl;

    // Defence-in-depth beyond AuthedGuard: a user banned mid-session is kicked
    // out the next time this view initialises.
    if (this.userUid) {
      try {
        const uSnap = await getDoc(doc(this.firestore, 'users', this.userUid));
        if (uSnap.exists() && isUserBanned(uSnap.data())) {
          await signOut(this.auth).catch(() => {});
          this.router.navigateByUrl('/sign-in?banned=1');
          return;
        }
      } catch { /* fail open */ }
      // Live watch — a ban applied while the user is working stops them at once,
      // no refresh needed. Losing read access to one's own user doc mid-session
      // (permission-denied) is also treated as a lockout.
      this.banUnsub = onSnapshot(
        doc(this.firestore, 'users', this.userUid),
        (snap) => { if (snap.exists() && isUserBanned(snap.data())) this.enforceBanNow(); },
        (err: any) => { if (err?.code === 'permission-denied') this.enforceBanNow(); },
      );
    }

    await this.biz.init();
    this.loadOverview();
    if (this.biz.enabled === true) {
      this.liveUnsub = this.biz.watchLive((trips) => this.zone.run(() => {
        this.activeTrips = trips.filter((t) => ['scheduled', 'searching', 'offers', 'no_driver', 'assigned', 'in_progress'].includes(t.state));
      }));
    }
  }

  /** Server-truth counts for the home view. */
  async loadOverview(): Promise<void> {
    this.loadingOverview = true;
    try {
      const uid = this.userUid;
      if (!uid) return;
      const userSnap = await getDoc(doc(this.firestore, 'users', uid));
      this.companyName = (userSnap.exists() ? (userSnap.data() as any)?.name : '') || '';

      const ordersCol = collection(this.firestore, 'orders');
      const weekAgo = Timestamp.fromMillis(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const [total, week, open] = await Promise.all([
        getCountFromServer(query(ordersCol, where('clientId', '==', uid))),
        getCountFromServer(query(ordersCol, where('clientId', '==', uid), where('timestamp', '>=', weekAgo))),
        getCountFromServer(query(ordersCol, where('clientId', '==', uid), where('isAccepted', '==', false))),
      ]);
      this.ordersTotal = total.data().count;
      this.ordersThisWeek = week.data().count;
      this.ordersOpen = open.data().count;
    } catch (err) {
      console.error('loadOverview failed:', err);
    } finally {
      this.loadingOverview = false;
    }
  }

  ngOnDestroy(): void {
    this.banUnsub?.();
    this.liveUnsub?.();
  }

  /** Immediate, refresh-free lockout: raise the ban wall, then sign out. */
  private enforceBanNow(): void {
    if (this.banned) return;
    this.banned = true;
    Swal.fire({
      icon: 'error',
      title: 'Compte suspendu',
      text: "Votre accès à l'espace professionnel Shnell vient d'être suspendu.",
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      customClass: { popup: 'sh-swal' },
    });
    setTimeout(async () => {
      this.banUnsub?.();
      await signOut(this.auth).catch(() => {});
      this.router.navigateByUrl('/sign-in?banned=1');
    }, 2600);
  }

  /** An admin approved the request while the page was open. */
  onActivated(): void {
    if (this.biz.enabled === true) return;
    this.biz.enabled = true;
    this.setView('home');
    Swal.fire({
      icon: 'success',
      title: 'Shnell Business activé',
      text: 'Votre espace professionnel est prêt.',
      timer: 2600,
      showConfirmButton: false,
      customClass: { popup: 'sh-swal' },
    });
  }

  setView(v: View): void {
    this.view = v;
    this.menuOpen = false;
    window.scrollTo({ top: 0 });
    this.router.navigate([], { queryParams: { view: v === 'home' ? null : v }, replaceUrl: true });
    if (v === 'home') this.loadOverview();
  }

  async signOut(): Promise<void> {
    await signOut(this.auth);
    this.router.navigateByUrl('/sign-in');
  }
}
