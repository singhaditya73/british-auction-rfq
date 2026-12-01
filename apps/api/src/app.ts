import express from "express";
import cors from "cors";
import helmet from "helmet";
import { config } from "./config";
import { logger } from "./logger";
import { apiRouter } from "./routes/rfqs";
import { errorHandler } from "./http/middleware";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin:
        config.corsOrigin === "*"
          ? true
          : config.corsOrigin.split(",").map((origin) => origin.trim()),
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  app.use((req, res, next) => {
    const startedAt = performance.now();
    res.on("finish", () => {
      logger.info(
        {
          method: req.method,
          path: req.originalUrl,
          status: res.statusCode,
          durationMs: Math.round(performance.now() - startedAt),
        },
        "request",
      );
    });
    next();
  });

  app.use("/api", apiRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: "NOT_FOUND", message: "Route not found." },
    });
  });

  app.use(errorHandler);

  return app;
}
