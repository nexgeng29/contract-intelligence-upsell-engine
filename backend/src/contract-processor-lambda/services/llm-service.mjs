export class LLMService {
  constructor() {
    this.ollamaUrl = process.env.OLLAMA_URL;
    this.model = process.env.LLM_MODEL;
  }

  async chat(messages, options = {}) {
    const { format, ...modelOptions } = options;
    const startTime = performance.now();
    try {
      const response = await fetch(`${this.ollamaUrl}/api/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          stream: false,
          ...(format ? { format } : {}),
          options: {
            temperature: modelOptions.temperature ?? 0.1,
            ...modelOptions,
          },
        }),
        signal: AbortSignal.timeout(120000),
      });

      if (!response.ok) {
        throw new Error(
          `Ollama chat error: ${response.status} ${await response.text()}`,
        );
      }

      const result = await response.json();

      return result.message?.content ?? "";
    } finally {
      console.log("Ollama chat duration", {
        model: this.model,
        durationMs: Math.round(performance.now() - startTime),
      });
    }
  }
}
