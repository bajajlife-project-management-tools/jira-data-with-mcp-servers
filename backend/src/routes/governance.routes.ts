import { Router, Response } from 'express';
import { authMiddleware, AuthRequest, requirePermission } from '../middleware/auth.middleware';
import { governanceService } from '../services/governance.service';

const router = Router();

// GET /api/governance/summary/:projectId
router.get('/summary/:projectId', authMiddleware, requirePermission('read:governance'), async (req: AuthRequest, res: Response) => {
    try {
        const summary = await governanceService.getViolationSummary(req.params.projectId);
        res.json(summary);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

// POST /api/governance/scan/:projectId — trigger compliance scan
router.post('/scan/:projectId', authMiddleware, requirePermission('read:governance'), async (req: AuthRequest, res: Response) => {
    try {
        const [missingFields, improperTransitions] = await Promise.all([
            governanceService.detectMissingFields(req.params.projectId),
            governanceService.detectImproperTransitions(req.params.projectId),
        ]);

        res.json({
            missingFields: { count: missingFields.length, violations: missingFields },
            improperTransitions: { count: improperTransitions.length, violations: improperTransitions },
            totalViolations: missingFields.length + improperTransitions.length,
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

export default router;
