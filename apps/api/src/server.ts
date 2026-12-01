import { createApp } from "./app";
import { config } from "./config";
import { logger } from "./logger";
import { runMigrations } from "./db/migrate";
import { seedDatabase } from "./db/seed";
import { pool } from "./db/pool";

async function main(): Promise<void> {
  if (config.autoMigrate) {
    await runMigrations();
  }

  if (config.autoSeed) {
    const seeded = await seedDatabase();
    logger.info(seeded ? "Demo data seeded" : "Existing data kept");
  }

  const app = createApp();
  const server = app.listen(config.port, () => {
    logger.info(
      { port: config.port, env: config.nodeEnv },
      "Gavel API listening",
    );
  });

  const shutdown = (signal: string) => {
    logger.info({ signal }, "Shutting down");
    server.close(() => {
      void pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch(async (error) => {
  logger.error({ err: error }, "Failed to start API");
  await pool.end().catch(() => undefined);
  process.exitCode = 1;
});
