import { Router, Response } from 'express';
import { query } from '../database/connection';
import { authMiddleware, AuthRequest, requirePermission } from '../middleware/auth.middleware';
import { ingestionService } from '../services/ingestion.service';

const router = Router();

// GET /api/projects — list all synced projects
router.get('/', authMiddleware, requirePermission('read:projects'), async (req: AuthRequest, res: Response) => {
    try {
        const result = await query(
            `SELECT p.*, ss.last_sync_at, ss.sync_status, ss.issues_synced
       FROM projects p
       LEFT JOIN sync_state ss ON p.id = ss.project_id
       ORDER BY p.name`
        );
        res.json({ projects: result.rows });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/projects/:id — project details
router.get('/:id', authMiddleware, requirePermission('read:projects'), async (req: AuthRequest, res: Response) => {
    try {
        const result = await query('SELECT * FROM projects WHERE id = $1', [req.params.id]);
        if (result.rows.length === 0) {
            res.status(404).json({ error: 'Project not found' });
            return;
        }

        const issueStats = await query(
            `SELECT status, issue_type, COUNT(*) as count, SUM(story_points) as points
       FROM issues WHERE project_id = $1 GROUP BY status, issue_type`,
            [req.params.id]
        );

        res.json({ project: result.rows[0], issueStats: issueStats.rows });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/projects/sync — trigger a full Jira sync
router.post('/sync', authMiddleware, requirePermission('*'), async (req: AuthRequest, res: Response) => {
    try {
        // Async — don't block the response
        ingestionService.fullSync().catch(() => { });
        res.json({ message: 'Sync started in background' });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/projects/:id/issues — project issues
router.get('/:id/issues', authMiddleware, requirePermission('read:projects'), async (req: AuthRequest, res: Response) => {
    try {
        const { status, assignee, page = '1', limit = '50' } = req.query;
        const offset = (parseInt(page as string, 10) - 1) * parseInt(limit as string, 10);

        let where = 'WHERE project_id = $1';
        const params: any[] = [req.params.id];
        let pIdx = 2;

        if (status) {
            where += ` AND status = $${pIdx++}`;
            params.push(status);
        }
        if (assignee) {
            where += ` AND assignee = $${pIdx++}`;
            params.push(assignee);
        }

        const countResult = await query(`SELECT COUNT(*) FROM issues ${where}`, params);
        const result = await query(
            `SELECT * FROM issues ${where} ORDER BY updated_date DESC LIMIT $${pIdx++} OFFSET $${pIdx}`,
            [...params, parseInt(limit as string, 10), offset]
        );

        res.json({
            items: result.rows,
            total: parseInt(countResult.rows[0].count, 10),
            page: parseInt(page as string, 10),
            limit: parseInt(limit as string, 10),
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
