import { Injectable, inject } from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';

/**
 * Country admins (server: functions/lib/region_admin.js).
 *   super admin   role "admin": the whole console, every country
 *   country admin role "country_admin": one country, only through these
 *                 callables (the server checks the account on every call)
 */
export interface WhoAmI { kind: 'super' | 'country'; country: string; }

export interface RegionDriver {
  uid: string; name: string; phone: string; email: string;
  isVerified: boolean; online: boolean; isBanned: boolean; accType: string;
  ratingAvg: number; completedTrips: number; appVersion: string; createdAt: number;
  balance: number; currency: string;
  vehicles: { id: string; type: string; plate: string; approved: boolean }[];
}

export interface MoneyRow { commission: number; recharge: number; adjustment: number; lines: number; }

export interface RegionOverview {
  country: string; currency: string;
  drivers: { total: number; verified: number; online: number; banned: number; vehiclesToCheck: number; byVehicle: Record<string, number> };
  orders: {
    total: number; accepted: number; canceled: number; waiting: number;
    /** Deals of those orders: delivered, on the way, canceled. */
    trips?: { completed: number; inProgress: number; canceled: number };
    /** Value of the delivered trips at the billed price, per currency (never summed across currencies). */
    gmvByCurrency?: Record<string, number>;
    gmv: number; byVehicle: Record<string, number>; perDay: Record<string, number>;
  };
  money: Record<string, MoneyRow>;
  services: Record<string, boolean>;
}

export interface RegionTransactions {
  country: string; currency: string; totals: Record<string, MoneyRow>;
  lines: { id: string; uid: string; name: string; kind: string; delta: number; currency: string; balanceAfter: number; orderId: string; reference: string; time: number }[];
  pendingTopUps: { id: string; uid: string; name: string; amount: number; currency: string; reference: string; createdAt: number }[];
}

export interface RegionPin {
  uid: string; name: string; phone: string; online: boolean; lat: number; lng: number; ts: number;
  vehicleTypes: string[]; ratingAvg: number; completedTrips: number;
}

export interface AdminRow { uid: string; name: string; email: string; kind: 'super' | 'country'; country: string; }
export interface AdminRequestRow {
  uid: string; name: string; email: string; phone: string; country: string; note: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked' | 'banned'; createdAt: number; decidedAt: number;
}

export type AdminAction = 'approve' | 'reject' | 'revoke' | 'ban' | 'unban' | 'set_country';

@Injectable({ providedIn: 'root' })
export class RegionAdminService {
  private fns = inject(Functions);

  private async call<T>(name: string, data: any = {}): Promise<T> {
    return (await httpsCallable<any, T>(this.fns, name)(data)).data;
  }

  whoAmI() { return this.call<WhoAmI>('adminWhoAmI'); }

  overview(country: string) { return this.call<RegionOverview>('regionData', { section: 'overview', country }); }
  drivers(country: string) { return this.call<{ country: string; drivers: RegionDriver[] }>('regionData', { section: 'drivers', country }); }
  transactions(country: string) { return this.call<RegionTransactions>('regionData', { section: 'transactions', country }); }
  map(country: string) { return this.call<{ country: string; drivers: RegionPin[] }>('regionData', { section: 'map', country }); }
  services(country: string) { return this.call<{ country: string; services: Record<string, boolean> }>('regionData', { section: 'services', country }); }
  saveServices(country: string, services: Record<string, boolean>) {
    return this.call<{ country: string; services: Record<string, boolean> }>('regionSaveServices', { country, services });
  }
  ask(country: string, question: string, history: { role: string; text: string }[]) {
    return this.call<{ answer: string }>('regionAssistant', { country, question, history });
  }

  requestAccess(data: { country: string; name: string; phone: string; note: string }) {
    return this.call<{ ok: boolean; status: string }>('requestAdminAccess', data);
  }
  myRequest() { return this.call<{ status: string; country?: string; createdAt?: number }>('myAdminRequest'); }

  listAdmins() { return this.call<{ admins: AdminRow[]; requests: AdminRequestRow[] }>('listAdmins'); }
  manage(uid: string, action: AdminAction, country?: string) {
    return this.call<{ ok: boolean; status: string; country: string }>('manageAdmin', { uid, action, country });
  }
}

/** Plain-language message for a callable error. */
export function regionError(e: any): string {
  const m = String(e?.message || e || '');
  const map: Record<string, string> = {
    already_admin: 'This account is already an admin.',
    banned: 'This account may not ask for admin access.',
    account_banned: 'This account is blocked.',
    country_required: 'Choose a country first.',
    is_super_admin: 'A super admin cannot be changed here.',
    not_admin: 'This account is not an admin.',
  };
  for (const [k, v] of Object.entries(map)) if (m.includes(k)) return v;
  if (/permission|Admins only|Super admin only/i.test(m)) return 'You do not have access to this.';
  return m.replace(/^FirebaseError:\s*/, '') || 'Something went wrong. Try again.';
}
