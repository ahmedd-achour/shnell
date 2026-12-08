import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { Auth, authState, signOut } from '@angular/fire/auth';
import { firstValueFrom } from 'rxjs';
import { filter, take, timeout } from 'rxjs/operators';
import { RegionAdminService, regionError } from '../shared/region-admin.service';
import { COUNTRY_OPTIONS, countryFlag, countryName } from '../shared/admin-countries';

/** "Manage Shnell in your country": a signed-in account asks to become a country admin. */
@Component({
  selector: 'app-admin-request-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './admin-request-page.component.html',
  styleUrls: ['./admin-request-page.component.css'],
})
export class AdminRequestPageComponent implements OnInit {
  private api = inject(RegionAdminService);
  private auth = inject(Auth);
  private router = inject(Router);

  readonly countries = COUNTRY_OPTIONS;
  readonly flag = countryFlag;
  readonly countryName = countryName;

  signedIn = false;
  loading = true;
  sending = false;
  error = '';
  status = 'none';
  askedCountry = '';
  form = { country: 'TN', name: '', phone: '', note: '' };

  get email() { return this.auth.currentUser?.email || ''; }

  async ngOnInit() {
    const user = this.auth.currentUser || await firstValueFrom(authState(this.auth).pipe(
      timeout({ first: 4000 }), filter(Boolean), take(1))).catch(() => null);
    this.signedIn = !!user;
    if (user) {
      this.form.name = user.displayName || '';
      await this.refresh();
    }
    this.loading = false;
  }

  async refresh() {
    try {
      const me = await this.api.whoAmI().catch(() => null);
      if (me) { this.router.navigateByUrl(me.kind === 'super' ? '/home-admin' : '/country-admin'); return; }
      const r = await this.api.myRequest();
      this.status = r.status;
      this.askedCountry = r.country || '';
    } catch (e) {
      this.error = regionError(e);
    }
  }

  async send() {
    if (this.sending) return;
    if (this.form.name.trim().length < 2) { this.error = 'Your full name is required.'; return; }
    this.sending = true;
    this.error = '';
    try {
      await this.api.requestAccess(this.form);
      this.status = 'pending';
      this.askedCountry = this.form.country;
    } catch (e) {
      this.error = regionError(e);
    } finally {
      this.sending = false;
    }
  }

  async switchAccount() {
    await signOut(this.auth).catch(() => {});
    this.router.navigate(['/sign-in'], { queryParams: { next: '/admin-request' } });
  }
}
