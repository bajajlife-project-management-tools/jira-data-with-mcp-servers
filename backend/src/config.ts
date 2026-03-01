import dotenv from 'dotenv';
dotenv.config();

export const config = {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '3000', 10),
    mcpServerPort: parseInt(process.env.MCP_SERVER_PORT || '3001', 10),

    db: {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        database: process.env.DB_NAME || 'jira_analytics',
        user: process.env.DB_USER || 'jirabot',
        password: process.env.DB_PASSWORD || 'jirabot_secret',
        connectionString: process.env.DATABASE_URL,
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 2000,
    },

    jira: {
        baseUrl: process.env.JIRA_BASE_URL || '',
        email: process.env.JIRA_EMAIL || '',
        apiToken: process.env.JIRA_API_TOKEN || '',
        syncCron: process.env.JIRA_SYNC_CRON || '0 */2 * * *',
        rateLimitMax: parseInt(process.env.JIRA_RATE_LIMIT_MAX || '100', 10),
        rateLimitWindowMs: parseInt(process.env.JIRA_RATE_LIMIT_WINDOW_MS || '60000', 10),
    },

    llm: {
        baseUrl: process.env.LLM_BASE_URL || 'http://localhost:11434',
        model: process.env.LLM_MODEL || 'mixtral:8x7b',
        apiKey: process.env.LLM_API_KEY || '',
    },

    embedding: {
        model: process.env.EMBEDDING_MODEL || 'nomic-embed-text',
        dimensions: parseInt(process.env.EMBEDDING_DIMENSIONS || '1536', 10),
    },

    jwt: {
        secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
        expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    },
};
