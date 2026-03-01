import axios from 'axios';
import crypto from 'crypto';
import { config } from '../config';
import { query } from '../database/connection';
import { logger } from '../logger';

export class EmbeddingService {
    async generateEmbedding(text: string): Promise<number[]> {
        try {
            // Try OpenAI-compatible embeddings endpoint
            const response = await axios.post(
                `${config.llm.baseUrl}/v1/embeddings`,
                {
                    model: config.embedding.model,
                    input: text.substring(0, 8000), // Truncate for safety
                },
                {
                    headers: { 'Content-Type': 'application/json' },
                    timeout: 30000,
                }
            );
            return response.data.data?.[0]?.embedding || [];
        } catch (error: any) {
            // Fallback to Ollama native API
            try {
                const response = await axios.post(
                    `${config.llm.baseUrl}/api/embeddings`,
                    {
                        model: config.embedding.model,
                        prompt: text.substring(0, 8000),
                    },
                    { timeout: 30000 }
                );
                return response.data.embedding || [];
            } catch (fallbackError: any) {
                logger.error('Embedding generation failed', { error: fallbackError.message });
                return [];
            }
        }
    }

    async storeEmbedding(
        sourceType: string,
        sourceId: string,
        content: string,
        metadata: Record<string, any> = {}
    ): Promise<void> {
        const contentHash = crypto.createHash('sha256').update(content).digest('hex');

        // Check if embedding already exists for this content
        const existing = await query(
            'SELECT id FROM embeddings WHERE source_type = $1 AND source_id = $2 AND content_hash = $3',
            [sourceType, sourceId, contentHash]
        );
        if (existing.rows.length > 0) return;

        const embedding = await this.generateEmbedding(content);
        if (embedding.length === 0) return;

        const vectorStr = `[${embedding.join(',')}]`;
        await query(
            `INSERT INTO embeddings (source_type, source_id, content_hash, content_preview, embedding, metadata)
       VALUES ($1, $2, $3, $4, $5::vector, $6)`,
            [sourceType, sourceId, contentHash, content.substring(0, 500), vectorStr, metadata]
        );
    }

    async searchSimilar(queryText: string, limit = 5, sourceType?: string): Promise<any[]> {
        const queryEmbedding = await this.generateEmbedding(queryText);
        if (queryEmbedding.length === 0) return [];

        const vectorStr = `[${queryEmbedding.join(',')}]`;
        let sql = `
      SELECT source_type, source_id, content_preview, metadata,
             1 - (embedding <=> $1::vector) as similarity
      FROM embeddings
    `;
        const params: any[] = [vectorStr];

        if (sourceType) {
            sql += ' WHERE source_type = $2';
            params.push(sourceType);
        }
        sql += ' ORDER BY embedding <=> $1::vector LIMIT $' + (params.length + 1);
        params.push(limit);

        const result = await query(sql, params);
        return result.rows;
    }

    async embedIssueContent(issueId: string, content: string, metadata: Record<string, any>): Promise<void> {
        await this.storeEmbedding('issue', issueId, content, metadata);
    }

    async embedComment(commentId: string, content: string, metadata: Record<string, any>): Promise<void> {
        await this.storeEmbedding('comment', commentId, content, metadata);
    }
}

export const embeddingService = new EmbeddingService();
