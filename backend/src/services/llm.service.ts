import axios from 'axios';
import { config } from '../config';
import { logger } from '../logger';

export class LLMService {
    private baseUrl: string;
    private model: string;

    constructor() {
        this.baseUrl = config.llm.baseUrl;
        this.model = config.llm.model;
    }

    async generate(prompt: string, systemPrompt?: string, temperature = 0.3): Promise<string> {
        try {
            // Try OpenAI-compatible chat completions first (works with Ollama, vLLM, LocalAI)
            const response = await axios.post(
                `${this.baseUrl}/v1/chat/completions`,
                {
                    model: this.model,
                    messages: [
                        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
                        { role: 'user', content: prompt },
                    ],
                    temperature,
                    max_tokens: 2048,
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        ...(config.llm.apiKey ? { Authorization: `Bearer ${config.llm.apiKey}` } : {}),
                    },
                    timeout: 120000,
                }
            );

            return response.data.choices?.[0]?.message?.content || '';
        } catch (error: any) {
            // Fallback to Ollama native API
            if (error.response?.status === 404) {
                return this.generateOllama(prompt, systemPrompt, temperature);
            }
            logger.error('LLM generation failed', { error: error.message });
            throw new Error(`LLM generation failed: ${error.message}`);
        }
    }

    private async generateOllama(prompt: string, systemPrompt?: string, temperature = 0.3): Promise<string> {
        const response = await axios.post(
            `${this.baseUrl}/api/generate`,
            {
                model: this.model,
                prompt: systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt,
                stream: false,
                options: { temperature },
            },
            { timeout: 120000 }
        );
        return response.data.response || '';
    }

    async isAvailable(): Promise<boolean> {
        try {
            await axios.get(`${this.baseUrl}/api/tags`, { timeout: 5000 });
            return true;
        } catch {
            try {
                await axios.get(`${this.baseUrl}/v1/models`, { timeout: 5000 });
                return true;
            } catch {
                return false;
            }
        }
    }
}

export const llmService = new LLMService();
