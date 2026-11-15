import { OllamaService } from "./services/OllamaService.mjs";
import { SchemaService } from "./services/SchemaService.mjs";
import { QueryUnderstandingService } from "./services/QueryUnderstandingService.mjs";
import { SqlGenerationService } from "./services/SqlGenerationService.mjs";
import { StructuredDataRepository } from "./repositories/StructuredDataRepository.mjs";
import { AnswerGenerationService } from "./services/AnswerGenerationService.mjs";

export class QueryOrchestrator {
  constructor({
    ollamaService = new OllamaService(),
    schemaService = new SchemaService(),
    understandingService = new QueryUnderstandingService({
      ollamaService,
      schemaService,
    }),
    sqlGenerationService = new SqlGenerationService({ schemaService }),
    repository = new StructuredDataRepository(),
    answerGenerationService = new AnswerGenerationService({ ollamaService }),
    maxResults = Number(process.env.QUERY_TOP_K || "10"),
  } = {}) {
    if (!Number.isSafeInteger(maxResults) || maxResults < 1) {
      throw new Error("QUERY_TOP_K must be a positive integer");
    }
    this.understandingService = understandingService;
    this.sqlGenerationService = sqlGenerationService;
    this.repository = repository;
    this.answerGenerationService = answerGenerationService;
    this.maxResults = maxResults;
  }

  async query(question) {
    if (typeof question !== "string" || !question.trim())
      throw new Error("Question is required");
    const startTime = Date.now();
    const understanding = await this.understandingService.understand(question);
    console.log(
      "Query understanding completed",
      JSON.stringify({
        understanding,
      }),
    );
    const query = this.sqlGenerationService.generate(
      understanding,
      question,
      this.maxResults,
    );
    console.log(
      "SQL generation completed",
      JSON.stringify({
        query,
      }),
    );
    const rows = await this.repository.execute(query);
    const truncated = !query.isAggregate && rows.length > query.resultLimit;
    const data = query.isAggregate ? rows : rows.slice(0, query.resultLimit);
    const answer = await this.answerGenerationService.generate(question, data, {
      plan: query.plan,
      truncated,
    });
    console.log("Structured query completed", {
      count: data.length,
      truncated,
    });
    return {
      question,
      intent: "STRUCTURED_SEARCH",
      timing: { totalMs: Date.now() - startTime },
      retrieval: { structuredTruncated: truncated },
      answer,
      data,
      evidence: data.map((row) => ({
        source: "structured",
        contractId: row.contractId ?? null,
        documentId: row.documentId ?? null,
        fileName: row.fileName ?? null,
        pageNumber: null,
      })),
    };
  }
}
