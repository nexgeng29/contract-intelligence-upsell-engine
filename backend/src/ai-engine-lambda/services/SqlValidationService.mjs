import { SchemaService } from "./SchemaService.mjs";

export class SqlValidationService {
  constructor({ schemaService = new SchemaService() } = {}) {
    this.schemaService = schemaService;
  }

  validFilter(filter) {
    const definition = this.schemaService.getField(filter?.field);
    if (!definition || typeof filter.operator !== "string" ||
      !Object.hasOwn(this.schemaService.getOperators(), filter.operator)) return false;
    if (["isNull", "isNotNull"].includes(filter.operator)) {
      return filter.value === null && filter.relativeDays === null;
    }
    const { type } = definition;
    if (filter.relativeDays !== null) {
      return type === "date" && filter.value === null &&
        Number.isInteger(filter.relativeDays) &&
        filter.relativeDays >= -2147483648 && filter.relativeDays <= 2147483647 &&
        filter.operator !== "contains";
    }
    if (type === "date") {
      if (typeof filter.value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(filter.value)) return false;
      const date = new Date(`${filter.value}T00:00:00Z`);
      return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === filter.value && filter.operator !== "contains";
    }
    if (["integer", "number"].includes(type)) {
      return typeof filter.value === "number" && Number.isFinite(filter.value) &&
        (type !== "integer" || (Number.isInteger(filter.value) &&
          filter.value >= -2147483648 && filter.value <= 2147483647)) &&
        filter.operator !== "contains";
    }
    if (type === "boolean") {
      return typeof filter.value === "boolean" && ["eq", "ne"].includes(filter.operator);
    }
    if (type === "uuid") {
      return typeof filter.value === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(filter.value) &&
        ["eq", "ne"].includes(filter.operator);
    }
    return typeof filter.value === "string" && filter.value.trim().length > 0 &&
      ["eq", "ne", "contains"].includes(filter.operator);
  }

  validate(plan, question) {
    if (plan?.supported === false) {
      throw new Error("Only structured-data questions are supported; clause and vector search are not enabled");
    }
    const definition = this.schemaService.getField(plan?.aggregate?.field);
    const operation = plan?.aggregate?.operation;
    if (
      !plan || plan.supported !== true ||
      !Array.isArray(plan.fields) || plan.fields.some((field) => !this.schemaService.getField(field)) ||
      !Array.isArray(plan.filters) || !plan.filters.every((filter) => this.validFilter(filter)) ||
      !["and", "or"].includes(plan.filterMode) ||
      !Array.isArray(plan.sort) ||
      plan.sort.some((sort) => !this.schemaService.getField(sort?.field) ||
        !["asc", "desc"].includes(sort.direction)) ||
      (plan.limit !== null && (!Number.isSafeInteger(plan.limit) || plan.limit < 1)) ||
      !["none", ...Object.keys(this.schemaService.getAggregates())].includes(operation) ||
      (plan.aggregate.field !== null && !definition) ||
      (operation === "none" && plan.aggregate.field !== null) ||
      (["sum", "avg"].includes(operation) && !["number", "integer"].includes(definition?.type)) ||
      (["min", "max"].includes(operation) && !["number", "integer", "date", "string"].includes(definition?.type)) ||
      (operation !== "none" && (plan.sort.length > 0 || plan.limit !== null)) ||
      (operation === "none" && plan.fields.length === 0 && plan.filters.length === 0 && plan.sort.length === 0)
    ) {
      throw new Error("LLM returned an invalid structured query plan");
    }
    if (plan.filters.some((filter) =>
      filter.field === "contractId" && typeof filter.value === "string" &&
      !question.includes(filter.value))) {
      throw new Error("Contract identifiers must be copied from the question");
    }
    return {
      ...plan,
      fields: [...new Set([
        ...plan.fields,
        ...plan.filters.map((filter) => filter.field),
        ...plan.sort.map((sort) => sort.field),
        ...(plan.aggregate.field !== null ? [plan.aggregate.field] : []),
      ])],
    };
  }
}
