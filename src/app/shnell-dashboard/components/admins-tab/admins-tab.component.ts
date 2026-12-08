import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AdminAction, AdminRequestRow, AdminRow, RegionAdminService, regionError } from '../../../shared/region-admin.service';
import { COUNTRY_OPTIONS, countryFlag, countryName } from '../../../shared/admin-countries';

/**
 * Super admin only: who manages which country. Requests are approved,
 * rejected or banned here; country admins can be moved or removed at any
 * time. Every action goes through manageAdmin (audited).
 */
@Component({
  selector: 'app-admins-tab',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admins-tab.component.html',
  styleUrls: ['../../hub.css', './admins-tab.component.css'],
})
export class AdminsTabComponent implements OnInit {
  private api = inject(RegionAdminService);

  readonly countries = COUNTRY_OPTIONS;
  readonly flag = countryFlag;
  readonly countryName = countryName;

  admins: AdminRow[] = [];
  requests: AdminRequestRow[] = [];
  filter: 'pending' | 'all' = 'pending';
  loading = true;
  busy = '';
  error = '';
  done = '';
  /** Country chosen per row before approving / moving. */
  pick: Record<string, string> = {};

  get supers() { return this.admins.filter(a => a.kind === 'super'); }
  get countryAdmins() { return this.admins.filter(a => a.kind === 'country').sort((a, b) => a.country.localeCompare(b.country)); }
  get shownRequests() { return this.requests.filter(r => this.filter === 'all' || r.status === 'pending'); }
  get pendingCount() { return this.requests.filter(r => r.status === 'pending').length; }

  ngOnInit(): void { this.load(); }

  async load() {
    this.loading = true;
    this.error = '';
    try {
      const r = await this.api.listAdmins();
      this.admins = r.admins;
      this.requests = r.requests;
      for (const q of r.requests) this.pick[q.uid] = this.pick[q.uid] || q.country;
      for (const a of r.admins) this.pick[a.uid] = this.pick[a.uid] || a.country || 'TN';
    } catch (e) {
      this.error = regionError(e);
    } finally {
      this.loading = false;
    }
  }

  private readonly verbs: Record<AdminAction, string> = {
    approve: 'approved', reject: 'rejected', revoke: 'removed', ban: 'banned', unban: 'unbanned', set_country: 'moved',
  };

  async act(uid: string, name: string, action: AdminAction) {
    const country = this.pick[uid];
    if (action === 'ban' && !confirm(`Ban ${name || 'this account'} from admin access? They lose access now and cannot ask again.`)) return;
    if (action === 'revoke' && !confirm(`Remove ${name || 'this account'} as admin?`)) return;
    if (action === 'set_country' && !confirm(`Make ${name || 'this account'} the admin of ${countryName(country)} only?`)) return;
    this.busy = uid;
    this.error = '';
    this.done = '';
    try {
      await this.api.manage(uid, action, action === 'approve' || action === 'set_country' ? country : undefined);
      this.done = `${name || 'Account'} ${this.verbs[action]}${action === 'approve' || action === 'set_country' ? ` for ${countryName(country)}` : ''}.`;
      await this.load();
    } catch (e) {
      this.error = regionError(e);
    } finally {
      this.busy = '';
    }
  }

  statusTone(s: string) {
    return s === 'pending' ? 'tone-warning' : s === 'approved' ? 'tone-success' : s === 'banned' ? 'tone-danger' : 'tone-muted';
  }
  statusLabel(s: string) {
    return ({ pending: 'Waiting', approved: 'Approved', rejected: 'Rejected', revoked: 'Removed', banned: 'Banned' } as any)[s] || s;
  }
  ms(t: number) { return t ? new Date(t) : null; }
}
