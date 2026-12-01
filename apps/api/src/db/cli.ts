import { logger } from "../logger";
import { runMigrations } from "./migrate";
import { pool } from "./pool";
import { seedDatabase } from "./seed";

/**
 * Database CLI entry point. Kept separate from the modules it calls because a
 * bundled build (`tsup`) collapses every module into `dist/server.js`; an
 * `import.meta.url === process.argv[1]` guard inside `seed.ts`/`migrate.ts`
 * would therefore fire when the server merely imports them and close the pool.
 */
async function main(): Promise<void> {
  const command = process.argv[2];

  if (command === "migrate") {
    await runMigrations();
    logger.info("Migrations are up to date");
    return;
  }

  if (command === "seed") {
    await runMigrations();
    const reset = process.argv.includes("--reset");
    const seeded = await seedDatabase({ reset, force: reset });
    logger.info(
      seeded ? "Seed data loaded" : "Database already has auctions; skipped",
    );
    return;
  }

  throw new Error("Usage: cli.ts <migrate|seed> [--reset]");
}

main()
  .then(async () => {
    await pool.end();
  })
  .catch(async (error) => {
    logger.error({ err: error }, "Database command failed");
    await pool.end();
    process.exitCode = 1;
  });
