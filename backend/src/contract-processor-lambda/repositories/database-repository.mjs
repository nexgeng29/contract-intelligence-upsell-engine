// database-repository.mjs
import pg from "pg";

const { Pool } = pg;

export class DatabaseRepository {
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    console.log("Using connection string", connectionString);
    this.pool = new Pool({
      connectionString: connectionString,
      max: 2,
      connectionTimeoutMillis: 5000,
    });

    console.log("Database pool created", {
      connectionString: connectionString?.split("@")[1] || "unknown",
    });
  }

  async upsertDocument(bucket, key, versionId, etag, fileName) {
    console.log("Upserting document", { fileName });
    console.log("Connection string used for upsert", process.env.DATABASE_URL);
    const result = await this.pool.query(
      `INSERT INTO documents (bucket, object_key, version_id, etag, file_name, status)
       VALUES ($1, $2, $3, $4, $5, 'PROCESSING')
       ON CONFLICT (bucket, object_key, version_id)
       DO UPDATE SET 
         etag = EXCLUDED.etag,
         file_name = EXCLUDED.file_name,
         status = 'PROCESSING'
       RETURNING id`,
      [bucket, key, versionId, etag, fileName],
    );

    const documentId = result.rows[0].id;
    console.log("Document upserted", { documentId });

    return documentId;
  }

  async saveChunks(documentId, chunks, embeddings, language, structuredData) {
    console.log("Saving chunks to database", {
      documentId,
      chunks: chunks.length,
    });

    if (chunks.length !== embeddings.length) {
      throw new Error(
        `Chunks (${chunks.length}) and embeddings (${embeddings.length}) count mismatch`,
      );
    }

    const client = await this.pool.connect();
    let transactionOpen = false;

    try {
      await client.query("BEGIN");
      transactionOpen = true;

      // Delete existing chunks for re-indexing
      await client.query("DELETE FROM document_chunks WHERE document_id = $1", [
        documentId,
      ]);

      // Insert new chunks with embeddings
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const embedding = embeddings[i];
        const vector = `[${embedding.join(",")}]`;

        await client.query(
          `INSERT INTO document_chunks (document_id, page_number, chunk_index, content, embedding)
           VALUES ($1, $2, $3, $4, $5::vector)`,
          [
            documentId,
            chunk.pageNumber,
            chunk.chunkIndex,
            chunk.content,
            vector,
          ],
        );
      }

      await client.query(
        `INSERT INTO document_details (
           document_id, contract_id, language, contract_name, customer_name,
           start_date, expiry_date, renewal_date, auto_renewal, notice_period_days,
           annual_contract_value
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (document_id) DO UPDATE SET
           contract_id = EXCLUDED.contract_id,
           language = EXCLUDED.language,
           contract_name = EXCLUDED.contract_name,
           customer_name = EXCLUDED.customer_name,
           start_date = EXCLUDED.start_date,
           expiry_date = EXCLUDED.expiry_date,
           renewal_date = EXCLUDED.renewal_date,
           auto_renewal = EXCLUDED.auto_renewal,
           notice_period_days = EXCLUDED.notice_period_days,
           annual_contract_value = EXCLUDED.annual_contract_value`,
        [
          documentId,
          structuredData.contractId ?? null,
          language,
          structuredData.contractName ?? null,
          structuredData.customerName ?? null,
          structuredData.startDate ?? null,
          structuredData.expiryDate ?? null,
          structuredData.renewalDate ?? null,
          structuredData.autoRenewal ?? null,
          structuredData.noticePeriodDays ?? null,
          structuredData.annualContractValue ?? null,
        ],
      );

      await client.query(
        "UPDATE documents SET status = $1, indexed_at = NOW() WHERE id = $2",
        ["INDEXED", documentId],
      );

      await client.query("COMMIT");
      transactionOpen = false;

      console.log("Chunks saved successfully", {
        documentId,
        chunks: chunks.length,
      });
    } catch (error) {
      if (transactionOpen) {
        await client.query("ROLLBACK").catch(() => {});
      }

      console.error("Error saving chunks", { error: error.message });
      throw error;
    } finally {
      client.release();
    }
  }

  async markDocumentFailed(documentId, error) {
    console.error("Marking document as FAILED", {
      documentId,
      error: error.message,
    });

    await this.pool.query("UPDATE documents SET status = $1 WHERE id = $2", [
      "FAILED",
      documentId,
    ]);
  }

  async close() {
    console.log("Closing database pool");
    await this.pool.end();
  }
}
