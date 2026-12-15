import {
  MIN_TICK_SHANNONS,
  TICKS_PER_MINUTE,
  shannonsToHex,
} from "./shannons.js";
import type { LiveSplitSnapshot } from "./types.js";

export interface SplitCalculationInput {
  ratePerMinShannons: bigint | number;
  activeParticipants: number;
  includeHostInSplit: boolean;
}

export interface SplitCalculationResult {
  activeParticipants: number;
  includeHostInSplit: boolean;
  divisor: number;
  perMinShannons: bigint;
  tickShannons: bigint;
  tickHex: string;
}

/**
 * Pure equal-split calculation for LiveSplit's 5-second Fiber billing ticks.
 *
 * Formula:
 *   divisor = activeParticipants + (includeHostInSplit ? 1 : 0)
 *   perMinShannons = ratePerMinShannons / divisor
 *   tickShannons = max(MIN_TICK_SHANNONS, perMinShannons / 12)
 */
export function calculateLiveSplit(
  input: SplitCalculationInput
): SplitCalculationResult {
  const rate =
    typeof input.ratePerMinShannons === "bigint"
      ? input.ratePerMinShannons
      : BigInt(Math.round(input.ratePerMinShannons));

  if (rate < 0n) {
    throw new Error("ratePerMinShannons cannot be negative");
  }

  const active = Math.max(0, Math.floor(input.activeParticipants));
  const hostShare = input.includeHostInSplit ? 1 : 0;
  const divisor = active + hostShare;

  if (active === 0 || rate === 0n) {
    return {
      activeParticipants: active,
      includeHostInSplit: input.includeHostInSplit,
      divisor,
      perMinShannons: 0n,
      tickShannons: 0n,
      tickHex: "0x0",
    };
  }

  const perMinShannons = rate / BigInt(divisor);
  const rawTickShannons = perMinShannons / TICKS_PER_MINUTE;
  const tickShannons =
    rawTickShannons < MIN_TICK_SHANNONS ? MIN_TICK_SHANNONS : rawTickShannons;

  return {
    activeParticipants: active,
    includeHostInSplit: input.includeHostInSplit,
    divisor,
    perMinShannons,
    tickShannons,
    tickHex: shannonsToHex(tickShannons),
  };
}

export interface InstantSplitInput {
  totalBillShannons: bigint | number;
  targetPayers: number;
  includeHostInSplit: boolean;
}

export interface InstantSplitResult {
  totalBillShannons: bigint;
  targetPayers: number;
  expectedParticipantPayers: number;
  perPersonShareShannons: bigint;
  perPersonShareHex: string;
}

/**
 * Pure equal-split calculation for one-time Instant Bill Split rooms
 * (restaurants, concerts, events, shared gym/tool subscriptions).
 */
export function calculateInstantSplit(
  input: InstantSplitInput
): InstantSplitResult {
  const total =
    typeof input.totalBillShannons === "bigint"
      ? input.totalBillShannons
      : BigInt(Math.round(input.totalBillShannons));

  if (total <= 0n) {
    throw new Error("totalBillShannons must be positive");
  }

  const targetPayers = Math.max(1, Math.floor(input.targetPayers));
  const perPersonShareShannons = total / BigInt(targetPayers);
  const expectedParticipantPayers = input.includeHostInSplit
    ? Math.max(1, targetPayers - 1)
    : targetPayers;

  return {
    totalBillShannons: total,
    targetPayers,
    expectedParticipantPayers,
    perPersonShareShannons,
    perPersonShareHex: shannonsToHex(perPersonShareShannons),
  };
}

/**
 * Convert SplitCalculationResult into a JSON-serializable LiveSplitSnapshot.
 */
export function toLiveSplitSnapshot(
  result: SplitCalculationResult
): LiveSplitSnapshot {
  return {
    activeParticipants: result.activeParticipants,
    includeHostInSplit: result.includeHostInSplit,
    divisor: result.divisor,
    perMinShannons: Number(result.perMinShannons),
    tickShannons: Number(result.tickShannons),
    tickHex: result.tickHex,
  };
}

export interface RevenueSplitResult {
  grossShannons: bigint;
  platformFeeShannons: bigint;
  hostPayoutShannons: bigint;
  feeBps: number;
  feePercent: number;
}

/**
 * Pure, deterministic BigInt revenue split between LiveSplit (platform fee)
 * and the room host (net payout).
 *
 * Guarantees zero rounding loss:
 *   platformFeeShannons + hostPayoutShannons === grossShannons
 */
export function calculateRevenueSplit(
  grossShannons: bigint | number,
  feeBps: number
): RevenueSplitResult {
  const gross =
    typeof grossShannons === "bigint"
      ? grossShannons
      : BigInt(Math.round(grossShannons));

  if (gross < 0n) {
    throw new Error("grossShannons cannot be negative");
  }
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 2000) {
    throw new Error("feeBps must be an integer between 0 and 2000");
  }

  const platformFeeShannons = (gross * BigInt(feeBps)) / 10_000n;
  const hostPayoutShannons = gross - platformFeeShannons;

  return {
    grossShannons: gross,
    platformFeeShannons,
    hostPayoutShannons,
    feeBps,
    feePercent: feeBps / 100,
  };
}
