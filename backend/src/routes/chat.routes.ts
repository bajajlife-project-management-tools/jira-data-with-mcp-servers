import { Router, Response } from 'express';
import { authMiddleware, AuthRequest, requirePermission } from '../middleware/auth.middleware';
import { aiEngineService } from '../services/ai-engine.service';

const router = Router();

// POST /api/chat — AI chat assistant
router.post('/', authMiddleware, requirePermission('use:chat'), async (req: AuthRequest, res: Response) => {
    try {
        const { query: userQuery, projectId } = req.body;
        if (!userQuery) {
            res.status(400).json({ error: 'query is required' });
            return;
        }

        const result = await aiEngineService.chat(userQuery, projectId);
        res.json(result);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
