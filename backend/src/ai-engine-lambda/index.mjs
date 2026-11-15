import { QueryOrchestrator } from "./QueryOrchestrator.mjs";

const orchestrator = new QueryOrchestrator();

export const handler = async (event) => {
  console.log("Contract Query Lambda handler invoked", {
    question: event?.question,
  });
  try {
    if (typeof event?.question !== "string" || !event.question.trim()) {
      throw new Error("Missing required field: question");
    }
    const result = await orchestrator.query(event.question);
    return formatResponse({ success: true, ...result });
  } catch (error) {
    console.error("Lambda handler error", { error: error.message });
    return formatResponse({ error: error.message }, 400);
  }
};

const formatResponse = (data, statusCode = 200) => ({
  statusCode,
  body: JSON.stringify(data),
  headers: { "Content-Type": "application/json" },
});
