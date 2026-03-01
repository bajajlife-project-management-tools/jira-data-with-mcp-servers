import { query } from '../database/connection';
import { logger } from '../logger';

export class GovernanceService {
    // Check for missing mandatory fields
    async detectMissingFields(projectId: string): Promise<any[]> {
        const mandatoryFields = ['priority', 'assignee', 'story_points', 'due_date'];
        const violations: any[] = [];

        for (const field of mandatoryFields) {
            const result = await query(
                `SELECT id, jira_key, issue_type, status
         FROM issues
         WHERE project_id = $1 AND ${field} IS NULL AND resolution IS NULL`,
                [projectId]
            );

            for (const issue of result.rows) {
                violations.push({
                    issueKey: issue.jira_key,
                    issueType: issue.issue_type,
                    violationType: 'missing_field',
                    field,
                    severity: field === 'assignee' ? 'high' : 'medium',
                    description: `Missing mandatory field: ${field}`,
                });

                await query(
                    `INSERT INTO governance_violations (issue_id, project_id, violation_type, severity, description)
           VALUES ($1,$2,$3,$4,$5)`,
                    [
                        issue.id,
                        projectId,
                        'missing_field',
                        field === 'assignee' ? 'high' : 'medium',
                        `Missing mandatory field: ${field}`,
                    ]
                );
            }
        }

        return violations;
    }

    // Detect improper status transitions
    async detectImproperTransitions(projectId: string): Promise<any[]> {
        // Valid transition paths
        const validTransitions: Record<string, string[]> = {
            'To Do': ['In Progress', 'Cancelled'],
            'In Progress': ['In Review', 'Done', 'Blocked', 'To Do'],
            'In Review': ['In Progress', 'Done', 'In QA'],
            'In QA': ['In Progress', 'Done'],
            'Blocked': ['In Progress', 'To Do'],
        };

        const transitions = await query(
            `SELECT it.*, i.jira_key
       FROM issue_transitions it
       JOIN issues i ON it.issue_id = i.id
       WHERE i.project_id = $1 AND it.from_status IS NOT NULL
       ORDER BY it.transitioned_at DESC`,
            [projectId]
        );

        const violations: any[] = [];
        for (const t of transitions.rows) {
            const allowed = validTransitions[t.from_status];
            if (allowed && !allowed.includes(t.to_status)) {
                violations.push({
                    issueKey: t.jira_key,
                    violationType: 'invalid_transition',
                    fromStatus: t.from_status,
                    toStatus: t.to_status,
                    severity: 'high',
                    description: `Invalid transition: ${t.from_status} → ${t.to_status}`,
                    transitionedAt: t.transitioned_at,
                    author: t.author,
                });

                await query(
                    `INSERT INTO governance_violations (issue_id, project_id, violation_type, severity, description)
           VALUES ($1,$2,$3,$4,$5)`,
                    [
                        t.issue_id,
                        projectId,
                        'invalid_transition',
                        'high',
                        `Invalid transition: ${t.from_status} → ${t.to_status}`,
                    ]
                );
            }
        }

        return violations;
    }

    // Get violation summary
    async getViolationSummary(projectId: string): Promise<any> {
        const [byType, bySeverity, recent] = await Promise.all([
            query(
                `SELECT violation_type, COUNT(*) as count
         FROM governance_violations WHERE project_id = $1 AND resolved_at IS NULL
         GROUP BY violation_type ORDER BY count DESC`,
                [projectId]
            ),
            query(
                `SELECT severity, COUNT(*) as count
         FROM governance_violations WHERE project_id = $1 AND resolved_at IS NULL
         GROUP BY severity ORDER BY
           CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END`,
                [projectId]
            ),
            query(
                `SELECT gv.*, i.jira_key
         FROM governance_violations gv
         JOIN issues i ON gv.issue_id = i.id
         WHERE gv.project_id = $1 AND gv.resolved_at IS NULL
         ORDER BY gv.detected_at DESC LIMIT 50`,
                [projectId]
            ),
        ]);

        return {
            violationsByType: byType.rows,
            violationsBySeverity: bySeverity.rows,
            recentViolations: recent.rows,
        };
    }
}

export const governanceService = new GovernanceService();
