import { Response, NextFunction } from 'express';
import { query } from '../database/connection';
import { AuthRequest } from './auth.middleware';
import { logger } from '../logger';

export async function auditMiddleware(
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> {
    const startTime = Date.now();

    // Capture the original end method
    const originalEnd = res.end;
    res.end = function (this: Response, ...args: any[]): Response {
        const duration = Date.now() - startTime;

        // Log async — don't block the response
        query(
            `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, query_text, ip_address, user_agent, response_status, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
                req.user?.id || null,
                `${req.method} ${req.path}`,
                req.path.split('/')[2] || null,
                req.params?.id || null,
                req.body?.query || req.body?.jql || null,
                req.ip,
                req.headers['user-agent'],
                res.statusCode,
                JSON.stringify({ duration }),
            ]
        ).catch((err) => logger.error('Audit log failed', { error: err.message }));

        return originalEnd.apply(this, args as any);
    };

    next();
}
