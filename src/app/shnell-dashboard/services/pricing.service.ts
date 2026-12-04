import { Injectable } from '@angular/core';
import { DispatchConfig, PricingBand } from '../models/dashboard.models';

export interface MissionPriceInput {
  distanceKm: number;
  stopCount: number;
  parcelCount: number;
}

export interface MissionPriceResult {
  baseFee: number;
  distanceFee: number;
  stopFee: number;
  parcelFee: number;
  /** Flat total offered to the driver for the whole mission (spec §5, §10). */
  agreedPrice: number;
}

function feeForBand(bands: PricingBand[], value: number): number {
  for (const band of bands) {
    if (band.upTo === null || value <= band.upTo) return band.fee;
  }
  return bands.length ? bands[bands.length - 1].fee : 0;
}

/** Computes the flat transporter (driver) price for a mission from admin-configured
 *  settings/dispatch bands. Single source of truth — replaces the divergent pricing
 *  logic previously duplicated in partnerdash (flat payrate) and user-dashboard
 *  (Cloud Function + GlobalConfig fallback). */
@Injectable({ providedIn: 'root' })
export class PricingService {

  computeMissionPrice(input: MissionPriceInput, config: DispatchConfig): MissionPriceResult {
    const baseFee = config.pricing.baseFee;
    const distanceFee = feeForBand(config.pricing.distanceBands, input.distanceKm);
    const stopFee = feeForBand(config.pricing.stopBands, input.stopCount);
    const parcelFee = feeForBand(config.pricing.parcelBands, input.parcelCount);
    const agreedPrice = Number((baseFee + distanceFee + stopFee + parcelFee).toFixed(2));
    return { baseFee, distanceFee, stopFee, parcelFee, agreedPrice };
  }

  /** Commission rule of a country, same as the server (functions/lib/commission.js):
   *  settings/config.commission_percentage (default, fraction or percent; 15 when
   *  missing) and commission_by_country {CC: {percent, fixed}}. */
  commissionRuleFor(config: any, countryCode: string | undefined): { percent: number; fixed: number } {
    const raw = Number(config?.commission_percentage);
    const base = Number.isFinite(raw) && raw >= 0 && raw <= 100 ? (raw <= 1 ? raw * 100 : raw) : 15;
    const entry = (config?.commission_by_country || {})[String(countryCode || '').toUpperCase()];
    if (!entry) return { percent: base, fixed: 0 };
    const p = Number(entry.percent);
    const fixed = Number(entry.fixed);
    return {
      percent: entry.percent !== undefined && entry.percent !== null && Number.isFinite(p) && p >= 0 && p <= 100 ? p : base,
      fixed: Number.isFinite(fixed) && fixed > 0 ? fixed : 0,
    };
  }

  /** Commission the platform keeps for a given deal price: percent + fixed fee,
   *  never more than the price. The server bills it at trip end (processTripEnd). */
  computeCommission(agreedPrice: number, commissionPercentage: number, fixedFee = 0): { commissionAmount: number; driverAmount: number } {
    const raw = agreedPrice * (commissionPercentage / 100) + (agreedPrice > 0 ? fixedFee : 0);
    const commissionAmount = Number(Math.min(agreedPrice, raw).toFixed(2));
    return { commissionAmount, driverAmount: agreedPrice };
  }
}
