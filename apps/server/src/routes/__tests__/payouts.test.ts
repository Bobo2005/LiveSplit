import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ckbToShannons } from "@livesplit/shared";
import { createApp } from "../../app.js";
import type { TreasuryProvider } from "../../ckb/TreasuryService.js";
import type { AppContext } from "../../context.js";
import {
  AiMessageRepository,
  BalanceRepository,
  DepositRepository,
  ParticipantRepository,
  PaymentTickRepository,
  PayoutRepository,
  RoomRepository,
  createDatabase,
  type SqliteDb,
} from "../../db/index.js";
import { NodePoolManager } from "../../fiber/NodePoolManager.js";

describe("Wallet Top-Up, Balance Safety & Host Revenue Split Withdrawals", () => {
  let db: SqliteDb;
  let server: http.Server;
  let ctx: AppContext;
  let baseUrl: string;
  let sentPayouts: Array<{ toAddress: string; amountShannons: bigint }>;

  const fakeTreasuryAddress = "ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqt000000000000000000000000000000000";
  const fakeHostAddress = "ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqh111111111111111111111111111111111";
  const fakeMerchantAddress = "ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqm222222222222222222222222222222222";
  const fakeDepositHash = "0x" + "a".repeat(64);
  const fakePayoutHash = "0x" + "b".repeat(64);

  beforeEach(async () => {
    db = createDatabase(":memory:");
    sentPayouts = [];

    const mockTreasury: TreasuryProvider = {
      getTreasuryAddress: async () => fakeTreasuryAddress,
      verifyDepositTx: async (txHash) => ({
        txHash,
        amountShannons: Number(ckbToShannons(200)),
        status: "committed",
      }),
      sendCkbPayout: async (toAddress, amountShannons) => {
        sentPayouts.push({ toAddress, amountShannons });
        return {
          txHash: fakePayoutHash,
          explorerUrl: `https://pudge.explorer.nervos.org/transaction/${fakePayoutHash}`,
        };
      },
    };

    ctx = {
      db,
      rooms: new RoomRepository(db),
      participants: new ParticipantRepository(db),
      ticks: new PaymentTickRepository(db),
      aiMessages: new AiMessageRepository(db),
      balances: new BalanceRepository(db),
      deposits: new DepositRepository(db),
      payouts: new PayoutRepository(db),
      treasury: mockTreasury,
      platformFeeBps: 500, // 5% platform fee / 95% host payout
      pool: new NodePoolManager({ poolRpcUrls: [] }),
      ckbUsdRate: 0.01,
      frontendOrigin: "http://localhost:3000",
    };

    const app = createApp(ctx);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    const port = (server.address() as AddressInfo).port;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it("credits a verified deposit once and rejects duplicate txHash replay with HTTP 409", async () => {
    const first = await fetch(`${baseUrl}/api/wallet/deposit/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        walletAddress: fakeHostAddress,
        txHash: fakeDepositHash,
      }),
    });
    expect(first.status).toBe(201);
    const body1 = (await first.json()) as {
      balance: { availableShannons: number };
    };
    expect(body1.balance.availableShannons).toBe(Number(ckbToShannons(200)));

    const replay = await fetch(`${baseUrl}/api/wallet/deposit/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        walletAddress: fakeHostAddress,
        txHash: fakeDepositHash,
      }),
    });
    expect(replay.status).toBe(409);
  });

  it("prevents overdraft when deducting from user balance", () => {
    ctx.balances!.credit(fakeHostAddress, Number(ckbToShannons(50)));
    const ok = ctx.balances!.deductIfSufficient(
      fakeHostAddress,
      Number(ckbToShannons(30))
    );
    expect(ok.ok).toBe(true);
    expect(ok.balance.availableShannons).toBe(Number(ckbToShannons(20)));

    const overdraft = ctx.balances!.deductIfSufficient(
      fakeHostAddress,
      Number(ckbToShannons(25))
    );
    expect(overdraft.ok).toBe(false);
    expect(overdraft.balance.availableShannons).toBe(Number(ckbToShannons(20)));
  });

  it("computes 95% / 5% revenue split, pays out once, and blocks duplicate withdrawal with HTTP 409", async () => {
    const room = ctx.rooms.create({
      id: "room-payout-1",
      title: "Friday Dinner Split",
      roomType: "instant_split",
      ratePerMinShannons: 0,
      totalBillShannons: Number(ckbToShannons(300)),
      targetPayers: 3,
      includeHostInSplit: true,
      maxParticipants: 5,
      passwordHash: null,
      resourceUrl: null,
      resourceNotes: null,
      hostName: "Alice",
      hostWalletAddress: fakeHostAddress,
      hostToken: "host-secret-token",
    });

    const p1 = ctx.participants.create({
      id: "p-1",
      roomId: room.id,
      displayName: "Bob",
      walletMode: "guest_pool",
      ckbAddress: null,
      fiberNodeId: "0xnode1",
      poolSlot: "slot-1",
      byonRpcUrl: null,
      sessionToken: "sess-1",
    });

    ctx.ticks.insertTick({
      id: "tick-1",
      roomId: room.id,
      participantId: p1.id,
      tickNumber: 1,
      activeDivisor: 3,
      amountShannons: Number(ckbToShannons(200)),
      invoiceAddress: "fibt1invoice",
      paymentHash: "0xhash1",
      paymentPreimage: "0xpre1",
      status: "success",
      latencyMs: 210,
    });

    const summaryRes = await fetch(`${baseUrl}/api/rooms/${room.id}/payout-summary`);
    expect(summaryRes.status).toBe(200);
    const summary = (await summaryRes.json()) as {
      grossCollectedShannons: number;
      platformFeeShannons: number;
      hostNetPayoutShannons: number;
      alreadyWithdrawn: boolean;
      canWithdraw: boolean;
    };
    expect(summary.grossCollectedShannons).toBe(Number(ckbToShannons(200)));
    expect(summary.platformFeeShannons).toBe(Number(ckbToShannons(10))); // 5%
    expect(summary.hostNetPayoutShannons).toBe(Number(ckbToShannons(190))); // 95%
    expect(summary.alreadyWithdrawn).toBe(false);
    expect(summary.canWithdraw).toBe(true);

    // Withdraw to merchant address
    const withdrawRes = await fetch(`${baseUrl}/api/rooms/${room.id}/withdraw`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-host-token": "host-secret-token",
      },
      body: JSON.stringify({
        merchantAddress: fakeMerchantAddress,
        merchantLabel: "Pizza Place",
      }),
    });
    expect(withdrawRes.status).toBe(200);
    const withdrawBody = (await withdrawRes.json()) as {
      txHash: string;
      explorerUrl: string;
      payout: { recipientAddress: string; recipientLabel: string; status: string };
    };
    expect(withdrawBody.txHash).toBe(fakePayoutHash);
    expect(withdrawBody.explorerUrl).toContain(fakePayoutHash);
    expect(withdrawBody.payout.recipientAddress).toBe(fakeMerchantAddress);
    expect(withdrawBody.payout.recipientLabel).toBe("Pizza Place");
    expect(sentPayouts).toHaveLength(1);
    expect(sentPayouts[0].amountShannons).toBe(ckbToShannons(190));

    // Duplicate withdrawal must be blocked with HTTP 409
    const dupRes = await fetch(`${baseUrl}/api/rooms/${room.id}/withdraw`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-host-token": "host-secret-token",
      },
      body: JSON.stringify({}),
    });
    expect(dupRes.status).toBe(409);
    expect(sentPayouts).toHaveLength(1);
  });
});
