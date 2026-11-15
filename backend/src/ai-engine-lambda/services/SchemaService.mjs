const fields = {
  documentId: { column: "d.id", type: "uuid" },
  fileName: { column: "d.file_name", type: "string" },
  contractId: { column: "dd.contract_id", type: "string" },
  contractName: { column: "dd.contract_name", type: "string" },
  customerName: { column: "dd.customer_name", type: "string" },
  language: { column: "dd.language", type: "string" },
  startDate: { column: "dd.start_date", type: "date" },
  expiryDate: { column: "dd.expiry_date", type: "date" },
  renewalDate: { column: "dd.renewal_date", type: "date" },
  autoRenewal: { column: "dd.auto_renewal", type: "boolean" },
  noticePeriodDays: { column: "dd.notice_period_days", type: "integer" },
  annualContractValue: { column: "dd.annual_contract_value", type: "number" },
};

const operators = {
  eq: "=", ne: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=",
  contains: "ILIKE", isNull: "IS NULL", isNotNull: "IS NOT NULL",
};
const aggregates = { count: "COUNT", sum: "SUM", avg: "AVG", min: "MIN", max: "MAX" };

function objectSchema(properties) {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

export class SchemaService {
  getField(name) {
    return typeof name === "string" && Object.hasOwn(fields, name) ? fields[name] : null;
  }

  getOperators() {
    return operators;
  }

  getAggregates() {
    return aggregates;
  }

  describe() {
    return {
      tables: "documents d LEFT JOIN document_details dd ON dd.document_id = d.id",
      scope: "Only documents with status INDEXED. Fields are extracted facts; null means unknown.",
      fields,
    };
  }

  getQueryPlanSchema() {
    const field = { type: "string", enum: Object.keys(fields) };
    return objectSchema({
      supported: { type: "boolean" },
      fields: { type: "array", items: field, uniqueItems: true },
      filters: {
        type: "array",
        items: objectSchema({
          field,
          operator: { type: "string", enum: Object.keys(operators) },
          value: { type: ["string", "number", "boolean", "null"] },
          relativeDays: { type: ["integer", "null"] },
        }),
      },
      filterMode: { type: "string", enum: ["and", "or"] },
      sort: {
        type: "array",
        items: objectSchema({
          field,
          direction: { type: "string", enum: ["asc", "desc"] },
        }),
      },
      limit: { type: ["integer", "null"], minimum: 1 },
      aggregate: objectSchema({
        operation: { type: "string", enum: ["none", ...Object.keys(aggregates)] },
        field: { type: ["string", "null"], enum: [null, ...Object.keys(fields)] },
      }),
    });
  }
}
