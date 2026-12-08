import { NgModule } from '@angular/core';
import { RouterModule, Routes, } from '@angular/router';
import { WelcomePageComponent } from './components/welcome-page/welcome-page.component';
import { DownloadRedirectComponent } from './components/download-redirect/download-redirect.component';
import { UserResolver } from './services/user.resolver';
import { HomeComponent } from './components/home/home.component';
import { AboutComponent } from './components/about/about.component';
import { ServiceComponent } from './components/service/service.component';
import { ContactComponent } from './components/contact/contact.component';
import { BlogComponent } from './components/blog/blog.component';
import { PrivacyPolicyComponent } from './components/privacy-policy/privacy-policy.component';
import { DeleteAccountComponent } from './components/delete-account/delete-account.component';
import { SidebarComponent } from './components/sidebar/sidebar.component';
import { ProfileComponent } from './components/profile/profile.component';
// import { PartnerdashComponent } from './components/partnerdash/partnerdash.component';   // PARTNERS HIDDEN
import { SignInComponent } from './components/auth/sign-in/sign-in.component';
// import { SignUpComponent } from './components/auth/sign-up/sign-up.component';   // PARTNERS HIDDEN
import { PublicLayoutComponent } from './public-layout/public-layout.component';
import { AdminGuard, AuthedGuard, CountryAdminGuard } from './roleguard';
import { CountryAdminPageComponent } from './country-admin/country-admin-page.component';
import { AdminRequestPageComponent } from './country-admin/admin-request-page.component';   // + ApprovedCompanyGuard when partners return
import { UpdateStopLocationComponent } from './update-stop-location/update-stop-location.component';
import { ShnellDashboardComponent } from './shnell-dashboard/shnell-dashboard.component';
import { UserDashboardComponent } from './user-dashboard/user-dashboard.component';
// import { PendingApprovalComponent } from './components/pending-approval/pending-approval.component';   // PARTNERS HIDDEN

const routes: Routes = [
  // Default route
  {
    path: 'download',
    component: DownloadRedirectComponent 
  },

  { path: 'home', redirectTo: '', pathMatch: 'full' }, 

  // Shnell Business — the professional console (trips, live board, history, API).
  { path: 'app', component: UserDashboardComponent, canActivate: [AuthedGuard] },
  // Country admins: their own console, and the page to ask for it.
  { path: 'country-admin', component: CountryAdminPageComponent, canActivate: [CountryAdminGuard] },
  { path: 'admin-request', component: AdminRequestPageComponent },

  // Professional partner console — bulk stop dispatch, smart filters, driver
  // assignment. Gated on `users/{uid}.role === 'company'`, which only an
  // admin can set (see AdminCompanyManagementComponent) after reviewing the
  // CIN + company-paper verification docs submitted at sign-up. Previously
  // this route lived inside the admin-only sidebar group below, which meant
  // no professional account (only 'admin') could ever actually reach it.
  // PARTNERS HIDDEN (custom partnerships for now) — restore by uncommenting
  // these two routes, the sign-up route below and the "Espace pro" links
  // (header, home, footer).
  // { path: 'stops-management', component: PartnerdashComponent, canActivate: [ApprovedCompanyGuard] },
  // { path: 'pending-approval', component: PendingApprovalComponent, canActivate: [AuthedGuard] },
  // Old links land on the home page meanwhile (remove these three when restoring).
  { path: 'stops-management', redirectTo: '', pathMatch: 'full' },
  { path: 'pending-approval', redirectTo: '', pathMatch: 'full' },
  { path: 'sign-up', redirectTo: '', pathMatch: 'full' },



  // we wanna display the header , <route> , footer if no login is hapened , and solve the dashboard internal page reload problem
  // app-header , and app-footer
  // Public pages
{
  path: '',
  component: PublicLayoutComponent,
  children: [

    { path: '', redirectTo: '', pathMatch: 'full' },
    { path: 'welcome', component: WelcomePageComponent },
    { path: 'update-stop', component: UpdateStopLocationComponent },
    { path: 'home', component: HomeComponent },
    { path: '', component: HomeComponent },
    { path: 'about', component: AboutComponent },
    { path: 'service', component: ServiceComponent },
    { path: 'contact', component: ContactComponent },
    // Book a truck without the app (WhatsApp code at the last step).
    { path: 'reserver', loadComponent: () => import('./components/book/book.component').then((m) => m.BookComponent) },
    { path: 'book', redirectTo: 'reserver' },
    { path: 'sign-in', component: SignInComponent },
    { path: 'blog', component: BlogComponent },
    { path: 'privacy-policy', component: PrivacyPolicyComponent },
    { path: 'delete-account', component: DeleteAccountComponent },
    { path: 'data-deletion', component: DeleteAccountComponent },
    { path: 'developers', redirectTo: 'sign-in' },
  ]
},



  // Auth pages
    // PARTNERS HIDDEN: partner self sign-up is off for now.
    // { path: 'sign-up', component: SignUpComponent },



  // Dashboard with sidebar
  {
    path: '',
    component: SidebarComponent, // sidebar stays visible
    canActivate: [AdminGuard],
   // resolve: { user: UserResolver },
    children: [
      // The admin console is ONE hub (home-admin?tab=…); every write goes through an
      // audited Cloud Function. The old pages wrote bans, approvals and accType from
      // the browser and read pre-v2 data: their URLs now open the hub screen that
      // replaced them (old bookmarks keep working).
      { path: 'admin-driver-management/details', redirectTo: '/home-admin?tab=account&uid=:id', pathMatch: 'full' },
      { path: 'analytics/driver-details', redirectTo: '/home-admin?tab=account&uid=:id', pathMatch: 'full' },
      { path: 'analytics', redirectTo: '/home-admin?tab=overview', pathMatch: 'full' },
      { path: 'expired-orders', redirectTo: '/home-admin?tab=unmatched', pathMatch: 'full' },
      // Partner (company) program is parked — see "PARTNERS HIDDEN" above.
      { path: 'admin-company-management', redirectTo: '/home-admin?tab=business', pathMatch: 'full' },
      { path: 'retour-payment', redirectTo: '/home-admin?tab=finance', pathMatch: 'full' },
      { path: 'profile', component: ProfileComponent },
      { path: 'home-admin', component: ShnellDashboardComponent },
      { path: '', redirectTo: 'home-admin', pathMatch: 'full' },
    ]
  },

   // { path: ':stopID', component: GlobemapboxComponent },


  // Catch-all route
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
