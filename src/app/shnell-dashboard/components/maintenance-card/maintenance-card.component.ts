import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Firestore, doc, onSnapshot } from '@angular/fire/firestore';
import { Functions, httpsCallable } from '@angular/fire/functions';

type AppKey = 'client' | 'driver';

interface AppState { on: boolean; message: string; untilMs: number | null; atMs: number | null; }

/**
 * Maintenance mode: pause the customer app, the driver app, or both
 * (server: adminSetMaintenance, functions/lib/maintenance.js). The apps show
 * a "being updated" screen live and come back by themselves when it is
 * switched off or the end time passes; new bookings and offers are refused.
 */
@Component({
  selector: 'app-maintenance-card',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './maintenance-card.component.html',
  styleUrls: ['../../hub.css', './maintenance-card.component.css'],
})
export class MaintenanceCardComponent implements OnInit, OnDestroy {
  private fs = inject(Firestore);
  private fns = inject(Functions);
  private unsub: (() => void) | null = null;
  private tick: any = null;

  readonly apps: { key: AppKey; label: string; icon: string }[] = [
    { key: 'client', label: 'Customer app', icon: 'bi-phone' },
    { key: 'driver', label: 'Driver app', icon: 'bi-truck' },
  ];
  readonly durations = [
    { label: 'No end time (until I switch it off)', min: 0 },
    { label: '15 minutes', min: 15 }, { label: '30 minutes', min: 30 },
    { label: '1 hour', min: 60 }, { label: '2 hours', min: 120 }, { label: '6 hours', min: 360 },
  ];

  state: Record<AppKey, AppState> = {
    client: { on: false, message: '', untilMs: null, atMs: null },
    driver: { on: false, message: '', untilMs: null, atMs: null },
  };
  target: AppKey | 'both' = 'both';
  message = '';
  minutes = 30;
  busy = false;
  error = '';
  done = '';
  now = Date.now();

  ngOnInit(): void {
    this.unsub = onSnapshot(doc(this.fs, 'settings', 'config'), (snap) => {
      const m = (snap.data() as any)?.maintenance || {};
      for (const a of ['client', 'driver'] as AppKey[]) {
        const e = m[a] || {};
        this.state[a] = {
          on: e.on === true,
          message: String(e.message || ''),
          untilMs: e.until?.toMillis ? e.until.toMillis() : null,
          atMs: e.at?.toMillis ? e.at.toMillis() : null,
        };
      }
    }, (err) => { this.error = 'Could not read the maintenance status: ' + (err?.message || err); });
    this.tick = setInterval(() => (this.now = Date.now()), 15000);
  }

  ngOnDestroy(): void {
    this.unsub?.();
    if (this.tick) clearInterval(this.tick);
  }

  /** Paused right now (switched on and the end time not passed). */
  active(a: AppKey): boolean {
    const s = this.state[a];
    return s.on && (!s.untilMs || this.now < s.untilMs);
  }

  minutesLeft(a: AppKey): number {
    const u = this.state[a].untilMs;
    return u ? Math.max(0, Math.ceil((u - this.now) / 60000)) : 0;
  }

  async set(app: AppKey | 'both', on: boolean) {
    const names = app === 'both' ? 'both apps' : app === 'client' ? 'the customer app' : 'the driver app';
    if (on && !confirm(`Pause ${names}? Users will see a "Shnell is being updated" screen and cannot book or send offers until you switch it off. Trips in progress continue.`)) return;
    this.busy = true;
    this.error = '';
    this.done = '';
    try {
      const untilMs = on && this.minutes > 0 ? Date.now() + this.minutes * 60000 : null;
      await httpsCallable(this.fns, 'adminSetMaintenance')({ app, on, message: on ? this.message.trim() : '', untilMs });
      this.done = on ? `Maintenance is ON for ${names}.` : `Maintenance is OFF for ${names}. The apps are back.`;
      if (!on) this.message = '';
    } catch (e: any) {
      this.error = String(e?.message || e).replace(/^FirebaseError:\s*/, '');
    } finally {
      this.busy = false;
    }
  }
}
