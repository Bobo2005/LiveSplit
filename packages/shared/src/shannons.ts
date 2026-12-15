export const CKB_TO_SHANNONS = 100_000_000n;
export const MIN_TICK_SHANNONS = 1_000_000n; // 0.01 CKB floor per 5s tick
export const TICKS_PER_MINUTE = 12n; // 60s / 5s = 12 ticks/min
export const TICK_INTERVAL_MS = 5_000;
export const DEFAULT_CKB_USD_RATE = 0.01;

/**
 * Convert a CKB amount (number or decimal string) into exact integer Shannons (bigint).
 * Avoids floating-point precision errors by parsing decimal places as strings.
 */
export function ckbToShannons(ckb: number | string): bigint {
  const raw = typeof ckb === "number" ? ckb.toFixed(8) : ckb.trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) {
    throw new Error(`Invalid CKB amount: "${ckb}"`);
  }
  const [wholePart, fracPart = ""] = raw.split(".");
  const paddedFrac = fracPart.slice(0, 8).padEnd(8, "0");
  return BigInt(wholePart) * CKB_TO_SHANNONS + BigInt(paddedFrac);
}

/**
 * Convert Shannons (bigint or number) into a CKB floating-point number for display.
 */
export function shannonsToCkb(shannons: bigint | number): number {
  const value = typeof shannons === "bigint" ? shannons : BigInt(Math.round(shannons));
  return Number(value) / Number(CKB_TO_SHANNONS);
}

/**
 * Convert Shannons into the 0x-prefixed hex string required by Fiber Network JSON-RPC.
 */
export function shannonsToHex(shannons: bigint | number): string {
  const value = typeof shannons === "bigint" ? shannons : BigInt(Math.round(shannons));
  if (value < 0n) {
    throw new Error(`Shannons cannot be negative: ${value.toString()}`);
  }
  return `0x${value.toString(16)}`;
}

/**
 * Parse a 0x-prefixed hex Shannon string from Fiber Network JSON-RPC into bigint.
 */
export function hexToShannons(hex: string): bigint {
  const normalized = hex.trim().toLowerCase();
  if (!/^0x[0-9a-f]+$/.test(normalized)) {
    throw new Error(`Invalid hex Shannons string: "${hex}"`);
  }
  return BigInt(normalized);
}

/**
 * Format Shannons as a human-readable CKB string (e.g., "12.50 CKB").
 */
export function formatCkb(shannons: bigint | number, decimals = 2): string {
  const ckb = shannonsToCkb(shannons);
  return `${ckb.toFixed(decimals)} CKB`;
}

/**
 * Format Shannons as an approximate USD string using the configured CKB/USD rate.
 */
export function formatUsd(
  shannons: bigint | number,
  ckbUsdRate = DEFAULT_CKB_USD_RATE
): string {
  const usd = shannonsToCkb(shannons) * ckbUsdRate;
  if (usd > 0 && usd < 0.01) {
    return `$${usd.toFixed(4)}`;
  }
  return `$${usd.toFixed(2)}`;
}
