import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type EmbeddingResult = {
  model: string;
  vectors: number[][];
};

@Injectable()
export class KnowledgeEmbeddingService {
  private readonly logger = new Logger(KnowledgeEmbeddingService.name);

  constructor(private readonly config: ConfigService) {}

  get model(): string {
    return (
      this.config.get<string>('KNOWLEDGE_EMBEDDING_MODEL')?.trim() ||
      'text-embedding-3-small'
    );
  }

  isConfigured(): boolean {
    return Boolean(this.config.get<string>('OPENAI_API_KEY')?.trim());
  }

  async embedTexts(texts: string[]): Promise<EmbeddingResult | null> {
    const apiKey = this.config.get<string>('OPENAI_API_KEY')?.trim();
    if (!apiKey || texts.length === 0) return null;

    const model = this.model;
    const batch = texts.map((t) => t.slice(0, 8000));

    try {
      const res = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model, input: batch }),
      });
      if (!res.ok) {
        const body = await res.text();
        this.logger.warn(`OpenAI embeddings failed: ${res.status} ${body.slice(0, 200)}`);
        return null;
      }
      const json = (await res.json()) as {
        data: Array<{ embedding: number[]; index: number }>;
      };
      const vectors = json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
      return { model, vectors };
    } catch (e) {
      this.logger.warn(`embedTexts error: ${e instanceof Error ? e.message : e}`);
      return null;
    }
  }
}
