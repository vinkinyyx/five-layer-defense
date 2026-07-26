/**
 * memory/embedding-provider.ts
 * Embedding 提供方抽象，支持多种模型后端
 */
import OpenAI from 'openai';

export interface EmbeddingProvider {
  embed(text: string): Promise<number[]>;
  dimensions: number;
}

class OpenAIEmbeddingProvider implements EmbeddingProvider {
  dimensions = 1536;
  private client: OpenAI;

  constructor() {
    this.client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }

  async embed(text: string): Promise<number[]> {
    const response = await this.client.embeddings.create({
      model: 'text-embedding-3-small',
      input: text.slice(0, 8000), // 限长
    });
    return response.data[0].embedding;
  }
}

// 也可替换为本地 sentence-transformers / bge-m3 等
export const embeddingProvider: EmbeddingProvider = new OpenAIEmbeddingProvider();