import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ShnellUser, DriverRTDBLocation } from '../../models/dashboard.models';
import { DashboardDataService } from '../../services/dashboard-data.service';
import { AdminHubService } from '../../services/admin-hub.service';
import { confirmAction, toastSuccess, toastError } from '../../../shared/swal';
import { walletBalances } from '../../services/wallet';
import { WalletMovementComponent } from '../wallet-movement/wallet-movement.component';
import { Observable, firstValueFrom } from 'rxjs';
import { vehicleImage, onVehicleImgError } from '../../../shared/vehicle-assets';

/** What the details row shows of one account (drivers: identity + vehicles). */
interface UserDetail {
  loading: boolean;
  driverFile: any;
  vehicles: any[];
  identity: any;
  papers: Record<string, any>;
}

const VEHICLE_NAMES: Record<string, string> = {
  super_light: 'Scooter', personal_car: 'Personal car', light: 'Small van', light_medium: 'Pick-up',
  medium: 'Large van', medium_heavy: 'Flatbed truck', heavy: 'Box truck', super_heavy: 'Semi-trailer', tow_truck: 'Tow truck',
};

/** Profile fields shown in the details row, in this order (missing ones are skipped). */
const PROFILE_FIELDS: [string, string][] = [
  ['phone', 'Phone'], ['email', 'Email'], ['role', 'Role'], ['accType', 'Account type'],
  ['countryCode', 'Country'], ['language', 'Language'], ['platform', 'Platform'], ['appVersion', 'App version'],
  ['isPhoneVerified', 'Phone verified'], ['isVerified', 'Identity verified'], ['completedTrips', 'Trips completed'],
  ['ratingAvg', 'Rating'], ['business', 'Shnell Business'], ['bizTier', 'Business offer'],
  ['createdAt', 'Signed up'], ['lastSeen', 'Last seen'],
];

@Component({
  selector: 'app-users-tab',
  standalone: true,
  imports: [CommonModule, FormsModule, WalletMovementComponent],
  templateUrl: './users-tab.component.html',
  styleUrls: ['./users-tab.component.css']
})
export class UsersTabComponent implements OnInit {
  @Input() users: ShnellUser[] = [];
  @Input() driverLocations: DriverRTDBLocation[] = [];

  @Output() selectUserForNotification = new EventEmitter<ShnellUser>();
  /** Opens Account 360 (any role). */
  @Output() inspectDriver = new EventEmitter<string>();
  @Output() navigateTab = new EventEmitter<string>();

  searchTerm: string = '';
  roleFilter: string = 'all';

  /** Account the credit / debit form is open for. */
  rechargeUserTarget: ShnellUser | null = null;
  /** Recharges above the threshold, waiting for a SECOND admin (approved in Finance). */
  pendingRecharges$!: Observable<any[]>;
  config$!: Observable<any>;
  readonly walletBalances = walletBalances;

  processingBanId: string | null = null;

  /** The account whose details row is open (one at a time). */
  expandedId: string | null = null;
  private details: Record<string, UserDetail> = {};
  /** Inline rename. */
  editingNameId: string | null = null;
  nameDraft = '';
  savingName = false;
  readonly vehicleImage = vehicleImage;
  readonly onImgError = onVehicleImgError;
  updatingAccTypeId: string | null = null;

  constructor(private dashboardDataService: DashboardDataService, private hub: AdminHubService) {}

  ngOnInit(): void {
    this.pendingRecharges$ = this.hub.pendingRecharges$;
    this.config$ = this.hub.config$;
  }

  get filteredUsers(): ShnellUser[] {
    const q = this.searchTerm.toLowerCase();
    return this.users.filter(user => {
      const matchesSearch = !q ||
        user.name?.toLowerCase().includes(q) ||
        user.email?.toLowerCase().includes(q) ||
        user.phone?.includes(this.searchTerm) ||
        (user.uid || user.id || '').toLowerCase().includes(q);

      const matchesRole = this.roleFilter === 'all' || user.role === this.roleFilter;

      return matchesSearch && matchesRole;
    });
  }

  isOnline(user: ShnellUser): boolean {
    const userId = user.uid || user.id;
    if (!userId) return false;
    const loc = this.driverLocations.find(l => l.driverId === userId);
    return !!loc && (loc.isOnline ?? true);
  }

  openUserDetails(user: ShnellUser): void {
    this.inspectDriver.emit(user.uid || user.id || '');
  }

  openRechargeModal(user: ShnellUser): void {
    this.rechargeUserTarget = user;
  }

  async toggleBan(user: ShnellUser): Promise<void> {
    const userId = user.uid || user.id;
    if (!userId) return;

    const currentBan = user.isBanned || false;
    const ok = await confirmAction({
      title: currentBan ? `Débannir ${user.name} ?` : `Bannir ${user.name} ?`,
      text: currentBan
        ? 'Ce compte pourra de nouveau se connecter et utiliser la plateforme.'
        : 'Ce compte sera immédiatement bloqué.',
      confirmText: currentBan ? 'Débannir' : 'Bannir',
      danger: !currentBan,
    });
    if (!ok) return;

    this.processingBanId = userId;
    try {
      const newBanState = await this.dashboardDataService.toggleUserBan(userId, currentBan);
      user.isBanned = newBanState;
      toastSuccess(newBanState ? 'Compte banni' : 'Compte débanni');
    } catch (err: any) {
      console.error('Failed to toggle ban state:', err);
      toastError(err?.message || 'Erreur lors de la mise à jour du statut');
    } finally {
      this.processingBanId = null;
    }
  }

  async updateAccType(user: ShnellUser, newType: 'pro' | 'eco'): Promise<void> {
    const userId = user.uid || user.id;
    if (!userId) return;
    if (user.accType === newType) return;

    this.updatingAccTypeId = userId;
    try {
      await this.dashboardDataService.updateUserAccType(userId, newType);
      user.accType = newType as any;
      toastSuccess(`Palier mis à jour : ${String(newType).toUpperCase()}`);
    } catch (err: any) {
      console.error('Failed to update account type:', err);
      toastError(err?.message || 'Erreur lors de la mise à jour du palier');
    } finally {
      this.updatingAccTypeId = null;
    }
  }

  idOf(u: ShnellUser): string { return u.uid || u.id || ''; }

  detail(u: ShnellUser): UserDetail | null { return this.details[this.idOf(u)] || null; }

  /** Opens (or closes) the details row; loads the driver file, vehicles and papers once. */
  async toggleDetails(u: ShnellUser): Promise<void> {
    const uid = this.idOf(u);
    if (!uid) return;
    if (this.expandedId === uid) { this.expandedId = null; return; }
    this.expandedId = uid;
    if (this.details[uid] && !this.details[uid].loading) return;
    const d: UserDetail = this.details[uid] = { loading: true, driverFile: null, vehicles: [], identity: null, papers: {} };
    try {
      const [driverFile, vehicles] = await Promise.all([
        firstValueFrom(this.hub.driverFile$(uid)),
        firstValueFrom(this.hub.vehicles$(uid)),
      ]);
      d.driverFile = driverFile;
      d.vehicles = vehicles || [];
      if (driverFile || d.vehicles.length || u.role === 'driver') {
        const papers = await this.hub.driverPapers(uid, d.vehicles.map(v => v.id));
        d.identity = papers.identity;
        d.papers = papers.papers;
      }
    } catch (err: any) {
      console.error('details load failed', err);
      toastError(err?.message || 'Could not load the details');
    } finally {
      d.loading = false;
    }
  }

  profileRows(u: ShnellUser): { label: string; value: string }[] {
    const rec = u as any;
    return PROFILE_FIELDS
      .map(([k, label]) => ({ label, value: this.show(rec[k]) }))
      .filter(r => r.value !== '');
  }

  /** Identity documents of a driver (drivers/{uid}), only those uploaded. */
  idDocs(d: UserDetail): { label: string; url: string }[] {
    const f = d.driverFile || {};
    return ([
      ['cinFrontUrl', 'ID card · front'], ['cinBackUrl', 'ID card · back'],
      ['drivingLicenseFrontUrl', 'Licence · front'], ['drivingLicenseBackUrl', 'Licence · back'],
      ['permitFrontUrl', 'Permit · front'], ['permitBackUrl', 'Permit · back'],
    ] as [string, string][]).filter(([k]) => !!f[k]).map(([k, label]) => ({ label, url: f[k] }));
  }

  /** What the AI read on the ID papers (drivers/{uid}/private/identity). */
  idFields(d: UserDetail): { label: string; value: string }[] {
    const i = d.identity || {};
    const src = i.extracted || i.fields || i;
    return ([
      ['fullName', 'Name on ID'], ['firstName', 'First name'], ['lastName', 'Last name'], ['cinNumber', 'ID number'],
      ['birthDate', 'Birth date'], ['licenseNumber', 'Licence number'], ['licenseCategories', 'Licence categories'],
      ['licenseExpiry', 'Licence expiry'],
    ] as [string, string][]).map(([k, label]) => ({ label, value: this.show(src[k] ?? i[k]) })).filter(r => r.value !== '');
  }

  identityStatus(d: UserDetail): string {
    const f = d.driverFile || {};
    if (f.isVerified === true) return 'Verified';
    return f.verificationStatus ? String(f.verificationStatus).replace(/_/g, ' ') : 'No documents yet';
  }

  vehicleName(t: string): string { return VEHICLE_NAMES[t] || t || 'Type not set'; }

  vehicleStatus(v: any): { label: string; tone: string } {
    if (v.isAdminApproved === true) return { label: 'Approved', tone: 'success' };
    const st = String(v.reviewStatus || '');
    if (st === 'rejected' || st === 'suspended') return { label: st === 'rejected' ? 'Refused' : 'Suspended', tone: 'error' };
    return { label: st ? st.replace(/_/g, ' ') : 'Waiting for review', tone: 'warning' };
  }

  vehiclePhotos(v: any): string[] {
    return Array.from(new Set([v.vehicleAssetUrl, ...(Array.isArray(v.allAssets) ? v.allAssets : [])].filter(Boolean)));
  }

  vehicleFields(v: any, d: UserDetail): { label: string; value: string }[] {
    const p = d.papers[v.id] || {};
    return ([
      ['Plate', v.licensePlate || v.plate || p.plate || p.plateNumber],
      ['Country', v.countryCode],
      ['Active', v.isActive],
      ['Photos approved', v.isAssetsApproved],
      ['Type set by', v.typeSource === 'admin' ? 'Admin' : v.typeSource ? 'AI' : ''],
      ['Refusal reasons', Array.isArray(v.rejectionCodes) ? v.rejectionCodes.join(', ') : ''],
      ['Added', v.createdAt],
    ] as [string, any][]).map(([label, val]) => ({ label, value: this.show(val) })).filter(r => r.value !== '');
  }

  vehiclePapers(v: any, d: UserDetail): { label: string; url: string }[] {
    const p = d.papers[v.id] || {};
    return [
      { label: 'Carte grise · front', url: p.carteGriseFrontUrl },
      { label: 'Carte grise · back', url: p.carteGriseBackUrl },
    ].filter(x => !!x.url);
  }

  /** Readable value: '' when there is nothing to show. */
  private show(v: any): string {
    if (v === undefined || v === null || v === '') return '';
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    if (typeof v?.toDate === 'function') return v.toDate().toLocaleString();
    if (typeof v === 'object' && typeof v.seconds === 'number') return new Date(v.seconds * 1000).toLocaleString();
    if (Array.isArray(v)) return v.join(', ');
    if (typeof v === 'number' && !Number.isInteger(v)) return v.toFixed(1);
    return String(v);
  }

  /* ---------------- rename ---------------- */

  startRename(u: ShnellUser): void {
    this.editingNameId = this.idOf(u);
    this.nameDraft = u.name || '';
  }

  cancelRename(): void {
    this.editingNameId = null;
    this.nameDraft = '';
  }

  /** Saved through the audited adminUpdateAccount (admin log: rename_user). */
  async saveRename(u: ShnellUser): Promise<void> {
    const uid = this.idOf(u);
    const name = this.nameDraft.replace(/\s+/g, ' ').trim();
    if (!uid || this.savingName) return;
    if (name.length < 2 || name.length > 80) { toastError('The name must be 2 to 80 characters.'); return; }
    if (name === (u.name || '')) { this.cancelRename(); return; }
    this.savingName = true;
    try {
      await this.hub.updateAccount({ userId: uid, name });
      u.name = name;
      toastSuccess('Name updated');
      this.cancelRename();
    } catch (err: any) {
      console.error('rename failed', err);
      toastError(err?.message || 'Could not rename this account');
    } finally {
      this.savingName = false;
    }
  }

  onSendNotify(user: ShnellUser): void {
    this.selectUserForNotification.emit(user);
  }

  onInspectDriverClick(user: ShnellUser): void {
    this.inspectDriver.emit(user.uid || user.id || '');
  }
}
