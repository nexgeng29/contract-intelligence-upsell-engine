import { S3Service } from "./s3-service.mjs";
import { TextExtractor } from "./text-extractor.mjs";
import { TextChunker } from "./text-chunker.mjs";
import { EmbeddingService } from "./embedding-service.mjs";
import { LLMService } from "./llm-service.mjs";
import { StructuredDataExtractor } from "./structured-data-extractor.mjs";
import { DatabaseRepository } from "../repositories/database-repository.mjs";

export class ContractProcessingService {
  constructor({
    s3Service = new S3Service(),
    textExtractor = new TextExtractor(),
    textChunker = new TextChunker(),
    embeddingService = new EmbeddingService(),
    structuredDataExtractor = new StructuredDataExtractor(new LLMService()),
    repository = new DatabaseRepository(),
  } = {}) {
    this.s3Service = s3Service;
    this.textExtractor = textExtractor;
    this.textChunker = textChunker;
    this.embeddingService = embeddingService;
    this.structuredDataExtractor = structuredDataExtractor;
    this.repository = repository;
  }

  async processRecord(record) {
    console.log("Processing S3 record", { eventName: record.eventName });

    const bucket = record.s3.bucket.name;
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, " "));
    const versionId = record.s3.object.versionId || null;
    const fileName = key?.split("/").slice(2).join("/");
    const fileBuffer = await this.s3Service.downloadFile(bucket, key, versionId);
    const etag = record.s3.object.eTag || null;

    const documentId = await this.repository.upsertDocument(
      bucket,
      key,
      versionId,
      etag,
      fileName,
    );

    try {
      const pages = await this.textExtractor.extractFromPDF(fileBuffer);

      if (pages.length === 0) {
        throw new Error("No text extracted from document");
      }
      console.log("Going to extract structured data from pages");
      const { language, structuredData } =
        await this.structuredDataExtractor.extract(pages);

      console.log("Extracted structured data", { language, structuredData });
      const chunks = this.textChunker.chunk(pages);

      if (chunks.length === 0) {
        throw new Error("No chunks created from document");
      }

      const chunkTexts = chunks.map((chunk) => chunk.content);
      const embeddings =
        await this.embeddingService.generateEmbeddings(chunkTexts);

      console.log("Generated embeddings for chunks", {
        count: embeddings.length,
      });

      await this.repository.saveChunks(
        documentId,
        chunks,
        embeddings,
        language,
        structuredData,
      );

      console.log("Record processed successfully", {
        documentId,
        chunks: chunks.length,
      });

      return {
        success: true,
        documentId,
        fileName,
        chunks: chunks.length,
        language,
      };
    } catch (error) {
      await this.repository
        .markDocumentFailed(documentId, error)
        .catch((markError) => {
          console.error("Failed to update document status", {
            error: markError.message,
          });
        });
      throw error;
    }
  }
}
