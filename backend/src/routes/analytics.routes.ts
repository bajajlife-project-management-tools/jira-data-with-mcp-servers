import { Router, Response } from 'express';
import { authMiddleware, AuthRequest, requirePermission } from '../middleware/auth.middleware';
import { analyticsService } from '../services/analytics.service';
import { aiEngineService } from '../services/ai-engine.service';

const router = Router();

// GET /api/analytics/dashboard/:projectId
router.get('/dashboard/:projectId', authMiddleware, requirePermission('read:analytics'), async (req: AuthRequest, res: Response) => {
    try {
        const dashboard = await analyticsService.getProjectDashboard(req.params.projectId);
        res.json(dashboard);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/analytics/calculate/cycle-time/:projectId
router.post('/calculate/cycle-time/:projectId', authMiddleware, requirePermission('read:analytics'), async (req: AuthRequest, res: Response) => {
    try {
        const metrics = await analyticsService.calculateCycleTimeMetrics(req.params.projectId);
        res.json({ metrics, count: metrics.length });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/analytics/calculate/sla/:projectId
router.post('/calculate/sla/:projectId', authMiddleware, requirePermission('read:analytics'), async (req: AuthRequest, res: Response) => {
    try {
        const slaHours = req.body.slaHours || 72;
        const breaches = await analyticsService.detectSLABreaches(req.params.projectId, slaHours);
        res.json({ breaches, count: breaches.length });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/analytics/risk/:projectId — AI risk prediction
router.get('/risk/:projectId', authMiddleware, requirePermission('read:analytics'), async (req: AuthRequest, res: Response) => {
    try {
        const risk = await aiEngineService.predictDeliveryRisk(req.params.projectId);
        res.json(risk);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/analytics/bottlenecks/:projectId — AI bottleneck detection
router.get('/bottlenecks/:projectId', authMiddleware, requirePermission('read:analytics'), async (req: AuthRequest, res: Response) => {
    try {
        const bottlenecks = await aiEngineService.detectBottlenecks(req.params.projectId);
        res.json(bottlenecks);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/analytics/sprint-health/:sprintId — AI sprint analysis
router.get('/sprint-health/:sprintId', authMiddleware, requirePermission('read:analytics'), async (req: AuthRequest, res: Response) => {
    try {
        const health = await aiEngineService.analyzeSprintHealth(req.params.sprintId);
        res.json(health);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// GET /api/analytics/productivity/:projectId — AI productivity insights
router.get('/productivity/:projectId', authMiddleware, requirePermission('read:analytics'), async (req: AuthRequest, res: Response) => {
    try {
        const insights = await aiEngineService.analyzeProductivity(req.params.projectId);
        res.json(insights);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
