export class OllamaService {
  constructor({
    ollamaUrl = process.env.OLLAMA_URL,
    model = process.env.LLM_MODEL,
  } = {}) {
    this.ollamaUrl = ollamaUrl;
    this.model = model;
  }

  async chat(messages, options = {}) {
    const { format, ...modelOptions } = options;
    const response = await fetch(`${this.ollamaUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
      throw new Error(`Ollama chat error: ${response.status} ${await response.text()}`);
    }
    const result = await response.json();
    if (typeof result.message?.content !== "string" || !result.message.content.trim()) {
      throw new Error("Ollama returned an empty chat response");
    }
    return result.message.content;
  }
}
