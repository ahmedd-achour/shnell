import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Functions, httpsCallable } from '@angular/fire/functions';

interface Config {
  enabled: boolean; target_prob: number; min_window_h: number; max_window_h: number;
  fill_threshold_pct: number; min_rate_pct: number; min_saving_pct: number; max_share_pct: number;
  guarantee_daily_budget: number; dispatch_lead_h: number; factors: Record<string, number>;
}

/**
 * Shared freight (functions/lib/shared_freight.js): the smart-window
 * settings, shipments looking for a truck, runs offered to drivers, and how
 * busy each lane is. Data comes from the adminSharedFreight callable.
 */
@Component({
  selector: 'app-shared-freight-tab',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './shared-freight-tab.component.html',
  styleUrls: ['../../hub.css', './shared-freight-tab.component.css'],
})
export class SharedFreightTabComponent implements OnInit {
  private fns = inject(Functions);
  cfg: Config | null = null;
  shipments: any[] = [];
  runs: any[] = [];
  lanes: any[] = [];
  loading = true;
  saving = false;
  error = '';
  done = '';
  readonly windows = ['2', '6', '12', '24', '48', '72'];

  ngOnInit(): void { this.load(); }

  async load(config?: Partial<Config>) {
    this.error = '';
    try {
      const r: any = (await httpsCallable(this.fns, 'adminSharedFreight')(config ? { config } : {})).data;
      this.cfg = r.config;
      this.shipments = r.shipments || [];
      this.runs = r.runs || [];
      this.lanes = r.lanes || [];
    } catch (e: any) {
      this.error = String(e?.message || e).replace(/^FirebaseError:\s*/, '');
    } finally {
      this.loading = false;
    }
  }

  async save() {
    if (!this.cfg) return;
    this.saving = true;
    this.done = '';
    await this.load({ ...this.cfg, target_prob: Number(this.cfg.target_prob) });
    this.saving = false;
    if (!this.error) this.done = 'Saved. New quotes use these settings within a few minutes.';
  }

  count(status: string) { return this.shipments.filter((s) => s.status === status).length; }

  statusLabel(s: string) {
    return ({ waiting: 'Grouping', offered: 'Driver on the road deciding', in_run: 'In a run (offered)', booked: 'Driver found',
      needs_choice: 'Customer must choose', offering: 'Being offered', accepted: 'Accepted', canceled: 'Cancelled' } as any)[s] || s;
  }
  tone(s: string) {
    return s === 'booked' || s === 'accepted' ? 'tone-success' : s === 'needs_choice' ? 'tone-warning' : s === 'canceled' ? 'tone-muted' : 'tone-info';
  }
}
