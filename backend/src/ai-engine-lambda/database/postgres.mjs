import pg from "pg";

const { Pool } = pg;

export function createPostgresPool() {
  return new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 2,
    connectionTimeoutMillis: 5000,
  });
}
