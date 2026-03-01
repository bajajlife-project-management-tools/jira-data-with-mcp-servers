import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { query } from '../database/connection';
import { config } from '../config';
import { authMiddleware, AuthRequest, requirePermission } from '../middleware/auth.middleware';

const router = Router();

// POST /api/auth/register
router.post('/register', async (req: Request, res: Response) => {
    try {
        const { email, password, fullName } = req.body;
        if (!email || !password || !fullName) {
            res.status(400).json({ error: 'email, password, and fullName are required' });
            return;
        }

        const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
        if (existing.rows.length > 0) {
            res.status(409).json({ error: 'Email already registered' });
            return;
        }

        const hash = await bcrypt.hash(password, 12);
        const viewerRole = await query("SELECT id FROM roles WHERE name = 'viewer'");
        const roleId = viewerRole.rows[0]?.id;

        const result = await query(
            `INSERT INTO users (email, password_hash, full_name, role_id)
       VALUES ($1, $2, $3, $4) RETURNING id, email, full_name`,
            [email, hash, fullName, roleId]
        );

        const user = result.rows[0];
        const signOptions: SignOptions = { expiresIn: 86400 };
        const token = jwt.sign({ userId: user.id }, config.jwt.secret, signOptions);

        res.status(201).json({ token, user: { id: user.id, email: user.email, fullName: user.full_name } });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;
        const result = await query(
            `SELECT u.*, r.name as role_name, r.permissions
       FROM users u JOIN roles r ON u.role_id = r.id
       WHERE u.email = $1 AND u.is_active = true`,
            [email]
        );

        if (result.rows.length === 0) {
            res.status(401).json({ error: 'Invalid credentials' });
            return;
        }

        const user = result.rows[0];
        const valid = await bcrypt.compare(password, user.password_hash);
        if (!valid) {
            res.status(401).json({ error: 'Invalid credentials' });
            return;
        }

        const signOptions: SignOptions = { expiresIn: 86400 };
        const token = jwt.sign({ userId: user.id }, config.jwt.secret, signOptions);

        res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                fullName: user.full_name,
                role: user.role_name,
                permissions: user.permissions,
            },
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/auth/me
router.get('/me', authMiddleware, (req: AuthRequest, res: Response) => {
    res.json({ user: req.user });
});

export default router;
