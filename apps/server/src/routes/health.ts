import { Router } from "express";
import type { AppContext } from "../context.js";

export function createHealthRouter(ctx: AppContext): Router {
  const router = Router();

  router.get("/", async (_req, res, next) => {
    try {
      await ctx.pool.refreshClusterHealth();
      const status = ctx.pool.getClusterStatus();
      res.json(status);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
