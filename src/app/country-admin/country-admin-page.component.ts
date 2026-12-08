import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Auth, signOut } from '@angular/fire/auth';
import { CountryConsoleComponent } from '../shnell-dashboard/components/country-console/country-console.component';
import { RegionAdminService, regionError } from '../shared/region-admin.service';

/** The whole console of a country admin: one country, no other page. */
@Component({
  selector: 'app-country-admin-page',
  standalone: true,
  imports: [CommonModule, CountryConsoleComponent],
  template: `
    <div class="cap">
      <header class="cap-bar">
        <div class="cap-brand"><span class="cap-name">SHNELL</span><span class="cap-tag">Country admin</span></div>
        <div class="cap-me">
          <span class="cap-email">{{ email }}</span>
          <button class="cap-out" type="button" (click)="out()"><i class="bi bi-box-arrow-right"></i> Sign out</button>
        </div>
      </header>
      <main class="cap-main">
        <div *ngIf="error" class="cap-err" role="alert">{{ error }}</div>
        <div *ngIf="!country && !error" class="cap-wait">Loading…</div>
        <app-country-console *ngIf="country" [country]="country"></app-country-console>
      </main>
    </div>`,
  styles: [`
    .cap { min-height: 100vh; background: var(--sh-paper); }
    .cap-bar { display: flex; justify-content: space-between; align-items: center; padding: 12px 24px; background: var(--sh-card); border-bottom: 1px solid var(--sh-line); position: sticky; top: 0; z-index: 10; }
    .cap-brand { display: flex; align-items: baseline; gap: 8px; }
    .cap-name { font-family: var(--sh-font-display); font-weight: 900; letter-spacing: .04em; color: var(--sh-ink-900); }
    .cap-tag { font-size: .75rem; font-weight: 700; color: var(--sh-amber-700); background: var(--sh-amber-50); border-radius: 999px; padding: 2px 9px; }
    .cap-me { display: flex; align-items: center; gap: 12px; font-size: .82rem; color: var(--sh-ink-500); }
    .cap-out { border: 1px solid var(--sh-line-2); background: var(--sh-card); border-radius: 8px; padding: 6px 12px; font-weight: 650; color: var(--sh-ink-900); cursor: pointer; }
    .cap-main { max-width: 1280px; margin: 0 auto; padding: 22px 24px 60px; }
    .cap-err { background: var(--sh-danger-bg); color: var(--sh-danger); border: 1px solid var(--sh-danger-line); border-radius: 8px; padding: 12px 14px; }
    .cap-wait { color: var(--sh-ink-500); padding: 40px; text-align: center; }
    @media (max-width: 600px) { .cap-email { display: none; } .cap-main { padding: 16px 12px 40px; } }
  `],
})
export class CountryAdminPageComponent implements OnInit {
  private api = inject(RegionAdminService);
  private auth = inject(Auth);
  private router = inject(Router);

  country = '';
  error = '';
  get email() { return this.auth.currentUser?.email || ''; }

  async ngOnInit() {
    try {
      const me = await this.api.whoAmI();
      if (me.kind === 'super') { this.router.navigateByUrl('/home-admin?tab=countries'); return; }
      this.country = me.country;
    } catch (e) {
      this.error = regionError(e);
    }
  }

  async out() {
    await signOut(this.auth).catch(() => {});
    this.router.navigateByUrl('/sign-in');
  }
}
