import { describe, expect, it } from "vitest";
import {
  CKB_TO_SHANNONS,
  MIN_TICK_SHANNONS,
  calculateInstantSplit,
  calculateLiveSplit,
  calculateRevenueSplit,
  ckbToShannons,
  formatCkb,
  formatUsd,
  hexToShannons,
  shannonsToCkb,
  shannonsToHex,
  toLiveSplitSnapshot,
} from "../index.js";

describe("Shannons & Fiber hex helpers", () => {
  it("converts CKB to Shannons without float drift", () => {
    expect(ckbToShannons(1)).toBe(CKB_TO_SHANNONS);
    expect(ckbToShannons("12.5")).toBe(1_250_000_000n);
    expect(ckbToShannons("0.01")).toBe(1_000_000n);
    expect(ckbToShannons(60)).toBe(6_000_000_000n);
  });

  it("converts Shannons to Fiber 0x hex and back cleanly", () => {
    expect(shannonsToHex(100_000_000n)).toBe("0x5f5e100");
    expect(hexToShannons("0x5f5e100")).toBe(100_000_000n);
    expect(shannonsToHex(0n)).toBe("0x0");
    expect(hexToShannons("0x0")).toBe(0n);
    expect(shannonsToCkb(250_000_000n)).toBe(2.5);
  });

  it("formats CKB and USD equivalents accurately", () => {
    expect(formatCkb(6_000_000_000n)).toBe("60.00 CKB");
    expect(formatUsd(6_000_000_000n, 0.01)).toBe("$0.60");
    expect(formatUsd(10_000_000n, 0.01)).toBe("$0.0010");
  });

  it("throws on invalid inputs", () => {
    expect(() => ckbToShannons("-5")).toThrow();
    expect(() => shannonsToHex(-1n)).toThrow();
    expect(() => hexToShannons("5f5e100")).toThrow();
  });
});

describe("calculateLiveSplit", () => {
  const rate60Ckb = ckbToShannons(60); // 60 CKB/min = 5 CKB per 5s tick total

  it("returns 0 billing when 0 active participants", () => {
    const resOff = calculateLiveSplit({
      ratePerMinShannons: rate60Ckb,
      activeParticipants: 0,
      includeHostInSplit: false,
    });
    expect(resOff.divisor).toBe(0);
    expect(resOff.perMinShannons).toBe(0n);
    expect(resOff.tickShannons).toBe(0n);
    expect(resOff.tickHex).toBe("0x0");

    const resOn = calculateLiveSplit({
      ratePerMinShannons: rate60Ckb,
      activeParticipants: 0,
      includeHostInSplit: true,
    });
    expect(resOn.divisor).toBe(1);
    expect(resOn.tickShannons).toBe(0n);
  });

  it("splits equally across 1, 2, 3, and 5 participants with includeHostInSplit = false", () => {
    const p1 = calculateLiveSplit({
      ratePerMinShannons: rate60Ckb,
      activeParticipants: 1,
      includeHostInSplit: false,
    });
    expect(p1.divisor).toBe(1);
    expect(p1.perMinShannons).toBe(ckbToShannons(60));
    expect(p1.tickShannons).toBe(ckbToShannons(5)); // 5 CKB / 5s

    const p2 = calculateLiveSplit({
      ratePerMinShannons: rate60Ckb,
      activeParticipants: 2,
      includeHostInSplit: false,
    });
    expect(p2.divisor).toBe(2);
    expect(p2.perMinShannons).toBe(ckbToShannons(30));
    expect(p2.tickShannons).toBe(ckbToShannons(2.5));

    const p3 = calculateLiveSplit({
      ratePerMinShannons: rate60Ckb,
      activeParticipants: 3,
      includeHostInSplit: false,
    });
    expect(p3.divisor).toBe(3);
    expect(p3.perMinShannons).toBe(ckbToShannons(20));
    expect(p3.tickShannons).toBe(166_666_666n);

    const p5 = calculateLiveSplit({
      ratePerMinShannons: rate60Ckb,
      activeParticipants: 5,
      includeHostInSplit: false,
    });
    expect(p5.divisor).toBe(5);
    expect(p5.perMinShannons).toBe(ckbToShannons(12));
    expect(p5.tickShannons).toBe(ckbToShannons(1));
    expect(p5.tickHex).toBe("0x5f5e100");
  });

  it("includes Host as 1 share when includeHostInSplit = true", () => {
    const p1 = calculateLiveSplit({
      ratePerMinShannons: rate60Ckb,
      activeParticipants: 1,
      includeHostInSplit: true,
    });
    expect(p1.divisor).toBe(2);
    expect(p1.perMinShannons).toBe(ckbToShannons(30));
    expect(p1.tickShannons).toBe(ckbToShannons(2.5));

    const p2 = calculateLiveSplit({
      ratePerMinShannons: rate60Ckb,
      activeParticipants: 2,
      includeHostInSplit: true,
    });
    expect(p2.divisor).toBe(3);
    expect(p2.perMinShannons).toBe(ckbToShannons(20));

    const p5 = calculateLiveSplit({
      ratePerMinShannons: rate60Ckb,
      activeParticipants: 5,
      includeHostInSplit: true,
    });
    expect(p5.divisor).toBe(6);
    expect(p5.perMinShannons).toBe(ckbToShannons(10));
    expect(p5.tickShannons).toBe(83_333_333n);
  });

  it("enforces the minimum 0.01 CKB (1,000,000 Shannons) floor per tick", () => {
    const tiny = calculateLiveSplit({
      ratePerMinShannons: ckbToShannons(0.05), // 0.05 CKB/min -> 0.00416 CKB/tick before floor
      activeParticipants: 5,
      includeHostInSplit: true,
    });
    expect(tiny.tickShannons).toBe(MIN_TICK_SHANNONS);
    expect(tiny.tickHex).toBe(shannonsToHex(MIN_TICK_SHANNONS));
  });

  it("converts cleanly to a JSON-serializable LiveSplitSnapshot", () => {
    const snap = toLiveSplitSnapshot(
      calculateLiveSplit({
        ratePerMinShannons: rate60Ckb,
        activeParticipants: 2,
        includeHostInSplit: false,
      })
    );
    expect(snap).toEqual({
      activeParticipants: 2,
      includeHostInSplit: false,
      divisor: 2,
      perMinShannons: 3_000_000_000,
      tickShannons: 250_000_000,
      tickHex: "0xee6b280",
    });
  });
});

describe("calculateInstantSplit", () => {
  it("splits a one-time group bill (e.g., 300 CKB dinner among 3 people) accurately", () => {
    const res = calculateInstantSplit({
      totalBillShannons: ckbToShannons(300),
      targetPayers: 3,
      includeHostInSplit: true,
    });
    expect(res.perPersonShareShannons).toBe(ckbToShannons(100));
    expect(res.expectedParticipantPayers).toBe(2);
    expect(res.perPersonShareHex).toBe(shannonsToHex(ckbToShannons(100)));

    const providerMode = calculateInstantSplit({
      totalBillShannons: ckbToShannons(300),
      targetPayers: 3,
      includeHostInSplit: false,
    });
    expect(providerMode.perPersonShareShannons).toBe(ckbToShannons(100));
    expect(providerMode.expectedParticipantPayers).toBe(3);
  });
});

describe("calculateRevenueSplit", () => {
  it("computes exact 5% platform fee / 95% host payout with zero rounding loss", () => {
    const gross = ckbToShannons(100); // 10,000,000,000 Shannons
    const res = calculateRevenueSplit(gross, 500);
    expect(res.grossShannons).toBe(gross);
    expect(res.platformFeeShannons).toBe(ckbToShannons(5));
    expect(res.hostPayoutShannons).toBe(ckbToShannons(95));
    expect(res.feePercent).toBe(5);
    expect(res.platformFeeShannons + res.hostPayoutShannons).toBe(gross);
  });

  it("preserves exact sum on indivisible Shannon amounts", () => {
    for (const oddAmount of [1n, 3n, 999n, 123_456_789n, 987_654_321_999n]) {
      const res = calculateRevenueSplit(oddAmount, 500);
      expect(res.platformFeeShannons + res.hostPayoutShannons).toBe(oddAmount);
    }
  });

  it("handles 0% fee and rejects invalid feeBps or negative amounts", () => {
    const zeroFee = calculateRevenueSplit(ckbToShannons(50), 0);
    expect(zeroFee.platformFeeShannons).toBe(0n);
    expect(zeroFee.hostPayoutShannons).toBe(ckbToShannons(50));

    expect(() => calculateRevenueSplit(-1n, 500)).toThrow();
    expect(() => calculateRevenueSplit(100n, -1)).toThrow();
    expect(() => calculateRevenueSplit(100n, 2500)).toThrow();
  });
});
