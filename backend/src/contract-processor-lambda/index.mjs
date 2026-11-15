import { ContractProcessingService } from "./services/contract-processing-service.mjs";

const contractProcessingService = new ContractProcessingService();

export const handler = async (event) => {
  console.log("Lambda handler invoked", {
    records: event.Records?.length || 0,
  });
  const results = [];

  try {
    for (const record of event?.Records || []) {
      try {
        const result = await contractProcessingService.processRecord(record);
        results.push(result);
      } catch (error) {
        console.error("Record processing failed", { error: error.message });
        results.push({ success: false, error: error.message });
      }
    }
  } catch (error) {
    console.error("Unexpected error in handler", { error: error.message });
    return formatResponse([
      { success: false, error: "Handler failed: " + error.message },
    ]);
  }

  console.log("Lambda handler completed", {
    total: results.length,
    succeeded: results.filter((r) => r.success).length,
  });

  return formatResponse(results);
};

const formatResponse = (results) => {
  const summary = {
    total: results.length,
    succeeded: results.filter((r) => r.success).length,
    failed: results.filter((r) => !r.success).length,
  };

  return {
    statusCode: summary.failed > 0 ? 207 : 200,
    body: JSON.stringify({ summary, results }),
  };
};

