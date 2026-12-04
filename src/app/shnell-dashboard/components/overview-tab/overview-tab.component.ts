import { Component, Input, OnDestroy, OnChanges, ViewChild, ElementRef, Output, EventEmitter, NgZone, inject, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import Chart from 'chart.js/auto';
import { walletBalances } from '../../services/wallet';
import { ShnellUser, Vehicle, Orders, Deals, Commission, Bid } from '../../models/dashboard.models';

type Range = 'today' | '7d' | '30d' | '1y';
type Outcome = 'delivered' | 'inProgress' | 'searching' | 'expired' | 'canceled';

interface Tile { label: string; value: string; sub: string; icon: string; tone?: 'good' | 'bad'; tab?: string; }
interface Bucket { label: string; start: number; end: number; }

/**
 * Admin overview. One time range drives every tile and chart. Orders are
 * dated by creation (timestamp), money by the commission ledger (wallet
 * lines of kind "commission": dealAmount = trip price, -delta = Shnell's
 * share), so the numbers match Finance. Nothing is invented when a period is
 * empty: the chart says so.
 *
 * Colours: a categorical set validated for colour-blind separation in light
 * and dark (orange · blue · aqua · violet · red), always the same colour for
 * the same outcome; text stays in the theme's ink colours.
 */
@Component({
  selector: 'app-overview-tab',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './overview-tab.component.html',
  styleUrls: ['./overview-tab.component.css']
})
export class OverviewTabComponent implements OnChanges, AfterViewInit, OnDestroy {
  @Input() users: ShnellUser[] = [];
  @Input() vehicles: Vehicle[] = [];
  @Input() orders: Orders[] = [];
  @Input() deals: Deals[] = [];
  @Input() commissions: Commission[] = [];
  @Input() bids: Bid[] = [];

  @Output() navigateTab = new EventEmitter<string>();
  @Output() selectUserForNotification = new EventEmitter<ShnellUser>();
  @Output() inspectDriver = new EventEmitter<string>();

  @ViewChild('outcomeChart') outcomeChartRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('moneyChart') moneyChartRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('fleetChart') fleetChartRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('rateChart') rateChartRef?: ElementRef<HTMLCanvasElement>;

  readonly ranges: { id: Range; label: string }[] = [
    { id: 'today', label: 'Today' }, { id: '7d', label: '7 days' }, { id: '30d', label: '30 days' }, { id: '1y', label: '12 months' },
  ];
  range: Range = '7d';
  tableView = false;

  readonly outcomes: { id: Outcome; label: string }[] = [
    { id: 'delivered', label: 'Delivered' },
    { id: 'inProgress', label: 'In progress' },
    { id: 'searching', label: 'Searching' },
    { id: 'expired', label: 'Expired · no driver' },
    { id: 'canceled', label: 'Canceled' },
  ];

  tiles: Tile[] = [];
  buckets: Bucket[] = [];
  outcomeSeries: Record<Outcome, number[]> = this.emptySeries(0);
  outcomeTotals: Record<Outcome, number> = { delivered: 0, inProgress: 0, searching: 0, expired: 0, canceled: 0 };
  grossSeries: number[] = [];
  netSeries: number[] = [];
  currency = 'TND';
  fleetRows: { type: string; approved: number; pending: number }[] = [];
  rateRows: { type: string; rate: number; trips: number }[] = [];
  topDrivers: { driver: ShnellUser; delivered: number; vehicleType: string }[] = [];
  periodOrders = 0;
  readonly walletBalances = walletBalances;

  private charts: Chart[] = [];
  private zone = inject(NgZone);
  private renderTimer: ReturnType<typeof setTimeout> | null = null;
  private themeObserver: MutationObserver | null = null;

  ngOnChanges(): void {
    this.compute();
    this.scheduleRender();
  }

  ngAfterViewInit(): void {
    this.scheduleRender();
    // Re-colour when the console switches light/dark.
    this.themeObserver = new MutationObserver(() => this.scheduleRender());
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  ngOnDestroy(): void {
    if (this.renderTimer) clearTimeout(this.renderTimer);
    this.themeObserver?.disconnect();
    this.destroyCharts();
  }

  setRange(r: Range): void {
    this.range = r;
    this.compute();
    this.scheduleRender();
  }

  toggleTable(): void {
    this.tableView = !this.tableView;
    this.scheduleRender();
  }

  /* ─────────────────────────── data ─────────────────────────── */

  private ms(ts: any): number {
    if (!ts) return 0;
    if (typeof ts === 'number') return ts;
    if (ts.seconds) return ts.seconds * 1000;
    if (ts.toDate) return ts.toDate().getTime();
    const n = new Date(ts).getTime();
    return isNaN(n) ? 0 : n;
  }

  private emptySeries(n: number): Record<Outcome, number[]> {
    const z = () => new Array(n).fill(0);
    return { delivered: z(), inProgress: z(), searching: z(), expired: z(), canceled: z() };
  }

  private makeBuckets(): Bucket[] {
    const now = new Date();
    const out: Bucket[] = [];
    if (this.range === 'today') {
      const start = new Date(now); start.setHours(0, 0, 0, 0);
      for (let h = 0; h < 24; h += 2) {
        const s = start.getTime() + h * 3600000;
        out.push({ label: `${String(h).padStart(2, '0')}h`, start: s, end: s + 2 * 3600000 });
      }
    } else if (this.range === '1y') {
      for (let i = 11; i >= 0; i--) {
        const s = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const e = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
        out.push({ label: s.toLocaleDateString('en-GB', { month: 'short' }), start: s.getTime(), end: e.getTime() });
      }
    } else {
      const days = this.range === '7d' ? 7 : 30;
      for (let i = days - 1; i >= 0; i--) {
        const s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const e = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
        const label = days === 7
          ? s.toLocaleDateString('en-GB', { weekday: 'short' })
          : s.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
        out.push({ label, start: s.getTime(), end: e.getTime() });
      }
    }
    return out;
  }

  private bucketOf(t: number): number {
    const b = this.buckets;
    if (!t || !b.length || t < b[0].start || t >= b[b.length - 1].end) return -1;
    for (let i = 0; i < b.length; i++) if (t >= b[i].start && t < b[i].end) return i;
    return -1;
  }

  /** The deal that counts for an order: the live one, else the latest. */
  private dealByOrder(): Map<string, Deals> {
    const m = new Map<string, Deals>();
    for (const d of this.deals) {
      if (!d.idOrder) continue;
      const cur = m.get(d.idOrder);
      const live = (x?: Deals) => ['accepted', 'almost'].includes(String(x?.status || '').toLowerCase());
      if (!cur || (live(d) && !live(cur)) || (!live(cur) && this.ms(d.timestamp) > this.ms(cur.timestamp))) m.set(d.idOrder, d);
    }
    return m;
  }

  private outcomeOf(o: Orders, deal?: Deals): Outcome {
    const st = String((o as any).status || '').toLowerCase();
    const ds = String(deal?.status || '').toLowerCase();
    if (ds === 'terminated') return 'delivered';
    if (ds === 'accepted' || ds === 'almost') return 'inProgress';
    if (st === 'canceled' || ds === 'canceled') return 'canceled';
    if (st === 'expired') return 'expired';
    return 'searching';
  }

  private compute(): void {
    this.buckets = this.makeBuckets();
    const n = this.buckets.length;
    const deals = this.dealByOrder();

    // Orders by outcome, per bucket.
    this.outcomeSeries = this.emptySeries(n);
    const totals: Record<Outcome, number> = { delivered: 0, inProgress: 0, searching: 0, expired: 0, canceled: 0 };
    const typeOf = new Map<string, string>();
    for (const o of this.orders) {
      typeOf.set(o.id, o.vehicleType || '');
      const i = this.bucketOf(this.ms(o.timestamp));
      if (i < 0) continue;
      const out = this.outcomeOf(o, deals.get(o.id));
      this.outcomeSeries[out][i]++;
      totals[out]++;
    }
    this.outcomeTotals = totals;
    this.periodOrders = Object.values(totals).reduce((a, b) => a + b, 0);

    // Money from the ledger, in the currency with the most trips.
    const lines = this.commissions.filter(c => c.kind === 'commission');
    const byCur = new Map<string, number>();
    lines.forEach(c => byCur.set(c.currencyCode || 'TND', (byCur.get(c.currencyCode || 'TND') || 0) + 1));
    this.currency = [...byCur.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'TND';
    this.grossSeries = new Array(n).fill(0);
    this.netSeries = new Array(n).fill(0);
    for (const c of lines) {
      if ((c.currencyCode || 'TND') !== this.currency) continue;
      const i = this.bucketOf(this.ms(c.time));
      if (i < 0) continue;
      this.grossSeries[i] += Number(c.dealAmount) || 0;
      this.netSeries[i] += Math.max(0, -(Number(c.delta) || 0));
    }
    const gross = this.grossSeries.reduce((a, b) => a + b, 0);
    const net = this.netSeries.reduce((a, b) => a + b, 0);

    // Price per km, delivered trips of the period, per vehicle type.
    const rate = new Map<string, { sum: number; n: number }>();
    for (const o of this.orders) {
      if (this.bucketOf(this.ms(o.timestamp)) < 0) continue;
      if (this.outcomeOf(o, deals.get(o.id)) !== 'delivered') continue;
      const km = Number(o.distance) || 0; const price = Number(o.price) || 0;
      if (km < 1 || price <= 0) continue;
      const t = o.vehicleType || 'other';
      const cur = rate.get(t) || { sum: 0, n: 0 };
      cur.sum += price / km; cur.n++;
      rate.set(t, cur);
    }
    this.rateRows = [...rate.entries()]
      .map(([type, v]) => ({ type, rate: Math.round((v.sum / v.n) * 100) / 100, trips: v.n }))
      .sort((a, b) => b.rate - a.rate);

    // Fleet now (not period-bound): approved vs waiting per type.
    const fleet = new Map<string, { approved: number; pending: number }>();
    for (const v of this.vehicles) {
      const t = v.type || 'unclassified';
      const cur = fleet.get(t) || { approved: 0, pending: 0 };
      if (v.isAdminApproved) cur.approved++; else cur.pending++;
      fleet.set(t, cur);
    }
    this.fleetRows = [...fleet.entries()].map(([type, v]) => ({ type, ...v }))
      .sort((a, b) => (b.approved + b.pending) - (a.approved + a.pending));

    // Drivers now.
    const drivers = this.users.filter(u => u.role === 'driver');
    const online = drivers.filter(d => d.isActive === true);
    const busyIds = new Set(this.deals.filter(d => ['accepted', 'almost'].includes(String(d.status || '').toLowerCase())).map(d => d.idDriver));
    const busy = online.filter(d => busyIds.has(d.uid || d.id || '')).length;

    // Top drivers: delivered trips in the period.
    const delivered = new Map<string, number>();
    for (const d of this.deals) {
      if (String(d.status || '').toLowerCase() !== 'terminated' || !d.idDriver) continue;
      if (this.bucketOf(this.ms((d as any).completedAt || d.timestamp)) < 0) continue;
      delivered.set(d.idDriver, (delivered.get(d.idDriver) || 0) + 1);
    }
    const vehicleOf = new Map<string, string>();
    this.vehicles.forEach(v => { if (v.idDriver && v.isAdminApproved && !vehicleOf.has(v.idDriver)) vehicleOf.set(v.idDriver, v.type); });
    this.topDrivers = drivers
      .map(d => ({ driver: d, delivered: delivered.get(d.uid || d.id || '') || 0, vehicleType: vehicleOf.get(d.uid || d.id || '') || '—' }))
      .filter(x => x.delivered > 0)
      .sort((a, b) => b.delivered - a.delivered)
      .slice(0, 6);

    const decided = totals.delivered + totals.canceled + totals.expired;
    const pct = (x: number, of: number) => (of > 0 ? `${Math.round((x * 100) / of)}%` : '—');
    const money = (x: number) => `${Math.round(x).toLocaleString('fr-FR')} ${this.currency}`;
    this.tiles = [
      { label: 'Orders', value: String(this.periodOrders), sub: `${totals.searching} still searching`, icon: 'bi-receipt', tab: 'deals' },
      { label: 'Delivered', value: String(totals.delivered), sub: `${pct(totals.delivered, decided)} of finished orders`, icon: 'bi-check2-circle', tone: 'good', tab: 'deals' },
      { label: 'Expired · no driver', value: String(totals.expired), sub: `${pct(totals.expired, decided)} of finished orders`, icon: 'bi-hourglass-bottom', tone: totals.expired ? 'bad' : undefined, tab: 'unmatched' },
      { label: 'Trip volume', value: money(gross), sub: 'Price of settled trips', icon: 'bi-cash-stack', tab: 'finance' },
      { label: 'Shnell earnings', value: money(net), sub: gross > 0 ? `${((net * 100) / gross).toFixed(1)}% of volume` : 'Commission on settled trips', icon: 'bi-graph-up-arrow', tab: 'finance' },
      { label: 'Drivers online now', value: String(online.length), sub: `${busy} on a trip · ${drivers.length} drivers`, icon: 'bi-broadcast', tab: 'live-map' },
    ];
  }

  get hasOutcomes(): boolean { return this.periodOrders > 0; }
  get hasMoney(): boolean { return this.grossSeries.some(v => v > 0); }
  outcomeAt(id: Outcome, i: number): number { return this.outcomeSeries[id][i]; }

  /* ─────────────────────────── charts ─────────────────────────── */

  private palette(): { series: Record<string, string>; text: string; muted: string; grid: string; surface: string; font: string } {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const s = getComputedStyle(document.documentElement);
    const read = (name: string, fb: string) => s.getPropertyValue(name).trim() || fb;
    return {
      series: dark
        ? { orange: '#e76624', blue: '#338ced', aqua: '#00a888', violet: '#9887ef', red: '#eb6263' }
        : { orange: '#f47230', blue: '#257de0', aqua: '#00b894', violet: '#6a4ce2', red: '#ec4647' },
      text: read('--sh-ink-700', dark ? '#E7E1D3' : '#3B362D'),
      muted: read('--sh-ink-500', dark ? '#A49C8C' : '#6B6459'),
      grid: read('--sh-line', dark ? 'rgba(255,236,179,0.10)' : '#E9E4D8'),
      surface: read('--sh-card', dark ? '#1E1B15' : '#FFFFFF'),
      font: 'Inter, system-ui, -apple-system, Segoe UI, sans-serif',
    };
  }

  private outcomeColor(id: Outcome, p: ReturnType<OverviewTabComponent['palette']>): string {
    return ({ delivered: p.series['orange'], inProgress: p.series['blue'], searching: p.series['aqua'], expired: p.series['violet'], canceled: p.series['red'] } as Record<Outcome, string>)[id];
  }

  private scheduleRender(): void {
    if (this.renderTimer) clearTimeout(this.renderTimer);
    this.renderTimer = setTimeout(() => {
      this.renderTimer = null;
      // Chart.js redraws on every frame: keep it out of change detection.
      this.zone.runOutsideAngular(() => this.buildCharts());
    }, 60);
  }

  private destroyCharts(): void {
    this.charts.forEach(c => c.destroy());
    this.charts = [];
  }

  private buildCharts(): void {
    this.destroyCharts();
    if (this.tableView) return;
    const p = this.palette();
    const ticks = { color: p.muted, font: { family: p.font, size: 11 } };
    const legend = {
      position: 'top' as const, align: 'start' as const,
      labels: { color: p.text, font: { family: p.font, size: 12, weight: 600 as const }, usePointStyle: true, pointStyle: 'rectRounded', boxWidth: 10, boxHeight: 10, padding: 14 },
    };
    const tooltip = {
      backgroundColor: p.surface, titleColor: p.text, bodyColor: p.text, borderColor: p.grid, borderWidth: 1,
      padding: 10, cornerRadius: 8, boxPadding: 4, usePointStyle: true,
      titleFont: { family: p.font, weight: 700 as const }, bodyFont: { family: p.font },
    };
    const labels = this.buckets.map(b => b.label);

    const outcomeEl = this.outcomeChartRef?.nativeElement;
    if (outcomeEl && this.hasOutcomes) {
      this.charts.push(new Chart(outcomeEl, {
        type: 'bar',
        data: {
          labels,
          datasets: this.outcomes.map(o => ({
            label: `${o.label} · ${this.outcomeTotals[o.id]}`,
            data: this.outcomeSeries[o.id],
            backgroundColor: this.outcomeColor(o.id, p),
            borderColor: p.surface,
            borderWidth: { top: 2 },
            borderSkipped: 'bottom' as const,
            borderRadius: 3,
            maxBarThickness: 28,
          })),
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend, tooltip: { ...tooltip, filter: (i: any) => i.raw > 0, callbacks: { label: (i: any) => ` ${this.outcomes[i.datasetIndex].label}: ${i.raw}` } } },
          scales: {
            x: { stacked: true, grid: { display: false }, border: { color: p.grid }, ticks: { ...ticks, maxRotation: 0, autoSkipPadding: 12 } },
            y: { stacked: true, beginAtZero: true, grid: { color: p.grid }, border: { display: false }, ticks: { ...ticks, precision: 0 } },
          },
        },
      }));
    }

    const moneyEl = this.moneyChartRef?.nativeElement;
    if (moneyEl && this.hasMoney) {
      const line = (label: string, data: number[], color: string) => ({
        label, data, borderColor: color, backgroundColor: color, borderWidth: 2, tension: 0.3,
        pointRadius: 0, pointHoverRadius: 5, pointHoverBorderWidth: 2, pointHoverBorderColor: p.surface, fill: false,
      });
      this.charts.push(new Chart(moneyEl, {
        type: 'line',
        data: {
          labels,
          datasets: [
            line(`Trip volume (${this.currency})`, this.grossSeries, p.series['orange']),
            line(`Shnell earnings (${this.currency})`, this.netSeries, p.series['blue']),
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend,
            tooltip: { ...tooltip, callbacks: { label: (i: any) => ` ${i.dataset.label.replace(/ \(.*\)$/, '')}: ${Math.round(i.raw).toLocaleString('fr-FR')} ${this.currency}` } },
          },
          scales: {
            x: { grid: { display: false }, border: { color: p.grid }, ticks: { ...ticks, maxRotation: 0, autoSkipPadding: 12 } },
            y: { beginAtZero: true, grid: { color: p.grid }, border: { display: false }, ticks: { ...ticks, callback: (v: any) => Number(v).toLocaleString('fr-FR') } },
          },
        },
      }));
    }

    const fleetEl = this.fleetChartRef?.nativeElement;
    if (fleetEl && this.fleetRows.length) {
      const bar = (label: string, data: number[], color: string) => ({
        label, data, backgroundColor: color, borderColor: p.surface, borderWidth: { right: 2 }, borderSkipped: 'left' as const,
        borderRadius: 3, maxBarThickness: 18,
      });
      this.charts.push(new Chart(fleetEl, {
        type: 'bar',
        data: {
          labels: this.fleetRows.map(r => r.type),
          datasets: [
            bar('Approved', this.fleetRows.map(r => r.approved), p.series['orange']),
            bar('Waiting / refused', this.fleetRows.map(r => r.pending), p.series['blue']),
          ],
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend, tooltip },
          scales: {
            x: { stacked: true, beginAtZero: true, grid: { color: p.grid }, border: { display: false }, ticks: { ...ticks, precision: 0 } },
            y: { stacked: true, grid: { display: false }, border: { color: p.grid }, ticks: { ...ticks, color: p.text } },
          },
        },
      }));
    }

    const rateEl = this.rateChartRef?.nativeElement;
    if (rateEl && this.rateRows.length) {
      this.charts.push(new Chart(rateEl, {
        type: 'bar',
        data: {
          labels: this.rateRows.map(r => r.type),
          datasets: [{
            label: `${this.currency} per km`, data: this.rateRows.map(r => r.rate),
            backgroundColor: p.series['orange'], borderRadius: 3, borderSkipped: 'left' as const, maxBarThickness: 18,
          }],
        },
        options: {
          indexAxis: 'y', responsive: true, maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: { ...tooltip, callbacks: { label: (i: any) => ` ${i.raw} ${this.currency}/km · ${this.rateRows[i.dataIndex].trips} trips` } },
          },
          scales: {
            x: { beginAtZero: true, grid: { color: p.grid }, border: { display: false }, ticks },
            y: { grid: { display: false }, border: { color: p.grid }, ticks: { ...ticks, color: p.text } },
          },
        },
      }));
    }
  }

  onQuickNav(tab?: string): void {
    if (tab) this.navigateTab.emit(tab);
  }

  onSendNotification(user: ShnellUser): void {
    this.selectUserForNotification.emit(user);
    this.navigateTab.emit('notifications');
  }
}
