import "dotenv/config";

function intFromEnv(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const config = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: intFromEnv(process.env.PORT, 4000),
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgres://gavel:gavel@localhost:5433/gavel",
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  autoMigrate: process.env.AUTO_MIGRATE !== "false",
  autoSeed: process.env.AUTO_SEED === "true",
  logLevel: process.env.LOG_LEVEL ?? "info",
};
