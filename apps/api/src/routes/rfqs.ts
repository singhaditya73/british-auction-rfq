import { Router } from "express";
import { z } from "zod";
import {
  AUCTION_STATUSES,
  createRfqSchema,
  placeBidSchema,
  type AuctionStatus,
} from "@gavel/shared";
import {
  createRfq,
  getRfqDetail,
  listRfqs,
  listSuppliers,
} from "../services/rfqService";
import { placeBid } from "../services/bidService";
import { HttpError } from "../http/errors";
import { validateBody } from "../http/middleware";
import { pool } from "../db/pool";

export const apiRouter = Router();

const idSchema = z.string().uuid();

function parseId(value: unknown): string {
  if (typeof value !== "string") {
    throw new HttpError(400, "INVALID_ID", "That identifier is not valid.");
  }
  const result = idSchema.safeParse(value);
  if (!result.success) {
    throw new HttpError(400, "INVALID_ID", "That identifier is not valid.");
  }
  return result.data;
}

apiRouter.get("/health", async (_req, res) => {
  const { rows } = await pool.query<{ now: Date }>("SELECT now() AS now");
  res.json({
    data: {
      status: "ok",
      database: "up",
      time: rows[0]?.now.toISOString() ?? new Date().toISOString(),
    },
  });
});

apiRouter.get("/suppliers", async (_req, res) => {
  const suppliers = await listSuppliers();
  res.json({ data: suppliers });
});

apiRouter.get("/rfqs", async (req, res) => {
  const statusParam =
    typeof req.query.status === "string" ? req.query.status.toUpperCase() : null;

  if (
    statusParam !== null &&
    !AUCTION_STATUSES.includes(statusParam as AuctionStatus)
  ) {
    throw new HttpError(
      400,
      "INVALID_STATUS",
      "Unknown auction status filter.",
    );
  }

  const q =
    typeof req.query.q === "string" ? req.query.q.slice(0, 100).trim() : "";

  const result = await listRfqs({
    ...(statusParam ? { status: statusParam as AuctionStatus } : {}),
    ...(q ? { q } : {}),
  });

  res.json({ data: result.items, meta: result.meta });
});

apiRouter.post("/rfqs", validateBody(createRfqSchema), async (req, res) => {
  const rfq = await createRfq(req.body);
  res.status(201).json({ data: rfq });
});

apiRouter.get("/rfqs/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const rfq = await getRfqDetail(id);
  res.json({ data: rfq });
});

apiRouter.post(
  "/rfqs/:id/bids",
  validateBody(placeBidSchema),
  async (req, res) => {
    const id = parseId(req.params.id);
    const result = await placeBid(id, req.body);
    res.status(201).json({ data: result });
  },
);
