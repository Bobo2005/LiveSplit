import { describe, expect, it } from "vitest";
import {
  ByonValidationError,
  NodePoolManager,
  PoolExhaustedError,
} from "../NodePoolManager.js";

describe("NodePoolManager", () => {
  it("blocks internal / loopback SSRF URLs for BYON in production", async () => {
    const manager = new NodePoolManager({
      isProduction: true,
      poolRpcUrls: [],
    });

    await expect(
      manager.validateByonRpc("http://127.0.0.1:8227")
    ).rejects.toThrow(ByonValidationError);
    await expect(
      manager.validateByonRpc("http://localhost:8227")
    ).rejects.toThrow(ByonValidationError);
    await expect(
      manager.validateByonRpc("http://172.28.0.10:8227")
    ).rejects.toThrow(ByonValidationError);
    await expect(
      manager.validateByonRpc("http://fnn-host:8227")
    ).rejects.toThrow(ByonValidationError);
    await expect(
      manager.validateByonRpc("ftp://example.com:8227")
    ).rejects.toThrow(ByonValidationError);
  });

  it("throws PoolExhaustedError when no healthy slots are available", () => {
    const manager = new NodePoolManager({
      poolRpcUrls: ["http://127.0.0.1:19999"],
    });
    expect(() => manager.allocateSlot("p-1")).toThrow(PoolExhaustedError);
  });
});
