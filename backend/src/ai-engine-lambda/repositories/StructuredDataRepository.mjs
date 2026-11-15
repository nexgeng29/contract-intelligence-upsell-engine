import { createPostgresPool } from "../database/postgres.mjs";

export class StructuredDataRepository {
  constructor({ pool = createPostgresPool() } = {}) {
    this.pool = pool;
  }

  async execute({ sql, params }) {
    const result = await this.pool.query(sql, params);
    console.log("Retrieved structured contracts", { count: result.rows.length });
    return result.rows;
  }
}
