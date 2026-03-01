import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { logger } from './logger';
import { healthCheck } from './database/connection';
import { llmService } from './services/llm.service';
import { auditMiddleware } from './middleware/audit.middleware';
import { dataMaskingMiddleware } from './middleware/data-masking.middleware';

import authRoutes from './routes/auth.routes';
import projectsRoutes from './routes/projects.routes';
import analyticsRoutes from './routes/analytics.routes';
import chatRoutes from './routes/chat.routes';
import governanceRoutes from './routes/governance.routes';

const app = express();

// ── Global Middleware ───────────────────────────────
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
app.use(
    '/api/',
    rateLimit({
        windowMs: 60 * 1000,
        max: 200,
        message: { error: 'Too many requests, please try again later' },
    })
);

// Audit & data masking
app.use(auditMiddleware);
app.use(dataMaskingMiddleware);

// ── Health Check ────────────────────────────────────
app.get('/api/health', async (_req, res) => {
    const dbHealthy = await healthCheck();
    const llmAvailable = await llmService.isAvailable();

    res.status(dbHealthy ? 200 : 503).json({
        status: dbHealthy ? 'healthy' : 'degraded',
        timestamp: new Date().toISOString(),
        services: {
            database: dbHealthy ? 'connected' : 'disconnected',
            llm: llmAvailable ? 'available' : 'unavailable',
        },
    });
});

// ── API Routes ──────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/governance', governanceRoutes);

// ── 404 Handler ─────────────────────────────────────
app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

// ── Error Handler ───────────────────────────────────
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error('Unhandled error', { error: err.message, stack: err.stack });
    res.status(500).json({ error: 'Internal server error' });
});

export default app;
