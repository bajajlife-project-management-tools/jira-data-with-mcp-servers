import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { LRUCache } from 'lru-cache';
import { config } from '../config';
import { logger } from '../logger';

interface RateLimitState {
    tokens: number;
    lastRefill: number;
}

export class JiraClient {
    private client: AxiosInstance;
    private cache: LRUCache<string, any>;
    private rateLimit: RateLimitState;

    constructor() {
        this.client = axios.create({
            baseURL: `${config.jira.baseUrl}/rest/api/3`,
            headers: {
                'Accept': 'application/json',
                'Content-Type': 'application/json',
            },
            auth: {
                username: config.jira.email,
                password: config.jira.apiToken,
            },
            timeout: 30000,
        });

        this.cache = new LRUCache<string, any>({
            max: 500,
            ttl: 1000 * 60 * 5, // 5 min TTL
        });

        this.rateLimit = {
            tokens: config.jira.rateLimitMax,
            lastRefill: Date.now(),
        };

        this.client.interceptors.response.use(
            (response) => response,
            (error) => {
                if (error.response?.status === 429) {
                    logger.warn('Jira rate limit hit — backing off');
                }
                logger.error('Jira API error', {
                    status: error.response?.status,
                    url: error.config?.url,
                    message: error.message,
                });
                throw error;
            }
        );
    }

    private async throttle(): Promise<void> {
        const now = Date.now();
        const elapsed = now - this.rateLimit.lastRefill;
        if (elapsed > config.jira.rateLimitWindowMs) {
            this.rateLimit.tokens = config.jira.rateLimitMax;
            this.rateLimit.lastRefill = now;
        }
        if (this.rateLimit.tokens <= 0) {
            const waitMs = config.jira.rateLimitWindowMs - elapsed;
            logger.debug(`Rate limit: waiting ${waitMs}ms`);
            await new Promise((resolve) => setTimeout(resolve, waitMs));
            this.rateLimit.tokens = config.jira.rateLimitMax;
            this.rateLimit.lastRefill = Date.now();
        }
        this.rateLimit.tokens--;
    }

    private getCacheKey(method: string, url: string, params?: any): string {
        return `${method}:${url}:${JSON.stringify(params || {})}`;
    }

    async get<T = any>(url: string, params?: any, useCache = true): Promise<T> {
        const cacheKey = this.getCacheKey('GET', url, params);
        if (useCache) {
            const cached = this.cache.get(cacheKey);
            if (cached) {
                logger.debug('Cache hit', { url });
                return cached as T;
            }
        }

        await this.throttle();
        const response = await this.client.get<T>(url, { params });
        if (useCache) {
            this.cache.set(cacheKey, response.data);
        }
        return response.data;
    }

    // ── Jira API Methods ─────────────────────────────

    async getProjects(): Promise<any[]> {
        return this.get('/project', { expand: 'description,lead' });
    }

    async searchIssues(jql: string, fields?: string[], startAt = 0, maxResults = 50): Promise<any> {
        const defaultFields = [
            'summary', 'status', 'priority', 'assignee', 'reporter', 'issuetype',
            'created', 'updated', 'resolutiondate', 'resolution', 'labels',
            'components', 'description', 'duedate', 'timeoriginalestimate',
            'timespent', 'customfield_10016', // story points
        ];
        return this.get('/search', {
            jql,
            fields: (fields || defaultFields).join(','),
            startAt,
            maxResults,
        }, false);
    }

    async getIssueChangelog(issueIdOrKey: string, startAt = 0, maxResults = 100): Promise<any> {
        return this.get(`/issue/${issueIdOrKey}/changelog`, { startAt, maxResults }, false);
    }

    async getBoards(): Promise<any> {
        const agileClient = axios.create({
            baseURL: `${config.jira.baseUrl}/rest/agile/1.0`,
            headers: { Accept: 'application/json' },
            auth: { username: config.jira.email, password: config.jira.apiToken },
            timeout: 30000,
        });
        await this.throttle();
        const response = await agileClient.get('/board');
        return response.data;
    }

    async getSprintsForBoard(boardId: number, state?: string): Promise<any> {
        const agileClient = axios.create({
            baseURL: `${config.jira.baseUrl}/rest/agile/1.0`,
            headers: { Accept: 'application/json' },
            auth: { username: config.jira.email, password: config.jira.apiToken },
            timeout: 30000,
        });
        await this.throttle();
        const params: any = {};
        if (state) params.state = state;
        const response = await agileClient.get(`/board/${boardId}/sprint`, { params });
        return response.data;
    }

    async getSprintIssues(sprintId: number): Promise<any> {
        const agileClient = axios.create({
            baseURL: `${config.jira.baseUrl}/rest/agile/1.0`,
            headers: { Accept: 'application/json' },
            auth: { username: config.jira.email, password: config.jira.apiToken },
            timeout: 30000,
        });
        await this.throttle();
        const response = await agileClient.get(`/sprint/${sprintId}/issue`, {
            params: { maxResults: 200 },
        });
        return response.data;
    }

    async getIssueComments(issueIdOrKey: string): Promise<any> {
        return this.get(`/issue/${issueIdOrKey}/comment`);
    }

    clearCache(): void {
        this.cache.clear();
        logger.info('Jira client cache cleared');
    }
}

export const jiraClient = new JiraClient();
