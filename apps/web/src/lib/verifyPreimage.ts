import type { PaymentTick } from "@livesplit/shared";

function hexToBytes(hex: string): Uint8Array | null {
  const clean = hex.trim().replace(/^0x/i, "");
  if (!/^[0-9a-f]{64}$/i.test(clean)) return null;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Independently verifies SHA-256(preimage) === payment_hash using WebCrypto in the browser.
 */
export async function verifyPreimageBrowser(
  preimageHex: string,
  paymentHashHex: string
): Promise<boolean> {
  if (typeof window === "undefined" || !window.crypto?.subtle) {
    return false;
  }
  const bytes = hexToBytes(preimageHex);
  const expected = paymentHashHex.trim().replace(/^0x/i, "").toLowerCase();
  if (!bytes || !/^[0-9a-f]{64}$/.test(expected)) {
    return false;
  }
  const digest = await window.crypto.subtle.digest(
    "SHA-256",
    bytes.buffer as ArrayBuffer
  );
  return bytesToHex(digest) === expected;
}

export async function verifyAllTicksBrowser(
  ticks: PaymentTick[]
): Promise<Record<string, boolean>> {
  const results: Record<string, boolean> = {};
  await Promise.all(
    ticks.map(async (tick) => {
      if (tick.status !== "success") {
        results[tick.id] = false;
        return;
      }
      results[tick.id] = await verifyPreimageBrowser(
        tick.paymentPreimage,
        tick.paymentHash
      );
    })
  );
  return results;
}
