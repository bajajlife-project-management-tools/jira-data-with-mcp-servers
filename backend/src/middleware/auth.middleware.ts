import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { query } from '../database/connection';
import { logger } from '../logger';

export interface AuthUser {
    id: string;
    email: string;
    fullName: string;
    roleId: string;
    roleName: string;
    permissions: string[];
}

export interface AuthRequest extends Request {
    user?: AuthUser;
}

export async function authMiddleware(
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
        res.status(401).json({ error: 'No authentication token provided' });
        return;
    }

    const token = authHeader.split(' ')[1];
    try {
        const decoded = jwt.verify(token, config.jwt.secret) as any;
        const userResult = await query(
            `SELECT u.id, u.email, u.full_name, u.role_id, r.name as role_name, r.permissions
       FROM users u JOIN roles r ON u.role_id = r.id
       WHERE u.id = $1 AND u.is_active = true`,
            [decoded.userId]
        );

        if (userResult.rows.length === 0) {
            res.status(401).json({ error: 'User not found or inactive' });
            return;
        }

        const user = userResult.rows[0];
        req.user = {
            id: user.id,
            email: user.email,
            fullName: user.full_name,
            roleId: user.role_id,
            roleName: user.role_name,
            permissions: user.permissions || [],
        };

        next();
    } catch (error: any) {
        logger.warn('Auth token invalid', { error: error.message });
        res.status(401).json({ error: 'Invalid or expired token' });
    }
}

export function requirePermission(...permissions: string[]) {
    return (req: AuthRequest, res: Response, next: NextFunction): void => {
        if (!req.user) {
            res.status(401).json({ error: 'Not authenticated' });
            return;
        }

        const userPerms = req.user.permissions;
        if (userPerms.includes('*')) {
            next();
            return;
        }

        const hasPermission = permissions.some((p) => userPerms.includes(p));
        if (!hasPermission) {
            res.status(403).json({ error: 'Insufficient permissions' });
            return;
        }

        next();
    };
}
