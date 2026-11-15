import { SchemaService } from "./SchemaService.mjs";
import { SqlValidationService } from "./SqlValidationService.mjs";

export class SqlGenerationService {
  constructor({
    schemaService = new SchemaService(),
    validationService = new SqlValidationService({ schemaService }),
  } = {}) {
    this.schemaService = schemaService;
    this.validationService = validationService;
  }

  generate(rawPlan, question, maxResults) {
    const plan = this.validationService.validate(rawPlan, question);
    if (!Number.isSafeInteger(maxResults) || maxResults < 1) {
      throw new Error("Query result limit must be a positive integer");
    }
    const isAggregate = plan.aggregate.operation !== "none";
    const resultLimit = Math.min(plan.limit ?? maxResults, maxResults);
    const params = [];
    const definition = this.schemaService.getField(plan.aggregate.field);
    const column = definition?.column ?? "*";
    const selectedFields = [...new Set(["documentId", "fileName", "contractId", ...plan.fields])];
    const selection = isAggregate
      ? `${this.schemaService.getAggregates()[plan.aggregate.operation]}(${column})::text AS "value",
         COUNT(*)::text AS "matchedDocuments", COUNT(${column})::text AS "knownValues"`
      : selectedFields.map((field) => {
        const item = this.schemaService.getField(field);
        return `${item.column}${item.type === "date" ? "::text" : ""} AS "${field}"`;
      }).join(", ");
    let sql = `SELECT ${selection}
      FROM documents d LEFT JOIN document_details dd ON dd.document_id = d.id
      WHERE d.status = 'INDEXED'`;
    const conditions = plan.filters.map((filter) => {
      const field = this.schemaService.getField(filter.field);
      const operator = this.schemaService.getOperators()[filter.operator];
      if (["isNull", "isNotNull"].includes(filter.operator)) return `${field.column} ${operator}`;
      if (filter.relativeDays !== null) {
        params.push(filter.relativeDays);
        return `${field.column} ${operator} ((CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date + $${params.length}::integer)`;
      }
      params.push(filter.operator === "contains"
        ? `%${filter.value.replace(/[\\%_]/g, "\\$&")}%` : filter.value);
      return `${field.column} ${operator} $${params.length}`;
    });
    if (conditions.length > 0) {
      sql += ` AND (${conditions.join(plan.filterMode === "or" ? " OR " : " AND ")})`;
    }
    if (!isAggregate) {
      const order = plan.sort.map((sort) =>
        `${this.schemaService.getField(sort.field).column} ${sort.direction === "desc" ? "DESC" : "ASC"} NULLS LAST`);
      sql += ` ORDER BY ${[...order, "d.id"].join(", ")}`;
      params.push(resultLimit + 1);
      sql += ` LIMIT $${params.length}`;
    }
    return { sql, params, plan, isAggregate, resultLimit };
  }
}
