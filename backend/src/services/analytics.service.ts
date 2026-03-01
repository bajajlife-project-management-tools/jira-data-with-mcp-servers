import { query } from '../database/connection';
import { logger } from '../logger';

export class AnalyticsService {
    // ── Cycle Time & Lead Time ────────────────────────
    async calculateCycleTimeMetrics(projectId: string): Promise<any[]> {
        const issues = await query(
            `SELECT i.id, i.jira_key, i.sprint_id, i.created_date, i.resolution_date
       FROM issues i WHERE i.project_id = $1 AND i.resolution_date IS NOT NULL`,
            [projectId]
        );

        const metrics: any[] = [];
        for (const issue of issues.rows) {
            const transitions = await query(
                `SELECT from_status, to_status, duration_seconds, transitioned_at
         FROM issue_transitions WHERE issue_id = $1 ORDER BY transitioned_at`,
                [issue.id]
            );

            let inProgressHours = 0;
            let reviewHours = 0;
            let testingHours = 0;

            for (const t of transitions.rows) {
                const hours = (t.duration_seconds || 0) / 3600;
                if (['In Progress', 'In Development'].includes(t.from_status)) inProgressHours += hours;
                if (['In Review', 'Code Review'].includes(t.from_status)) reviewHours += hours;
                if (['In QA', 'Testing', 'In Test'].includes(t.from_status)) testingHours += hours;
            }

            const leadTimeHours = issue.resolution_date
                ? (new Date(issue.resolution_date).getTime() - new Date(issue.created_date).getTime()) / 3600000
                : null;
            const cycleTimeHours = inProgressHours + reviewHours + testingHours;

            await query(
                `INSERT INTO cycle_time_metrics (issue_id, project_id, sprint_id, cycle_time_hours, lead_time_hours, in_progress_hours, review_hours, testing_hours)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
                [issue.id, projectId, issue.sprint_id, cycleTimeHours, leadTimeHours, inProgressHours, reviewHours, testingHours]
            );
            metrics.push({ issueKey: issue.jira_key, cycleTimeHours, leadTimeHours });
        }
        return metrics;
    }

    // ── Sprint Velocity ───────────────────────────────
    async calculateSprintVelocity(sprintId: string, projectId: string): Promise<any> {
        const result = await query(
            `SELECT
         COUNT(*) FILTER (WHERE true) as committed_count,
         COUNT(*) FILTER (WHERE resolution IS NOT NULL) as completed_count,
         COALESCE(SUM(story_points), 0) as committed_points,
         COALESCE(SUM(story_points) FILTER (WHERE resolution IS NOT NULL), 0) as completed_points
       FROM issues WHERE sprint_id = $1`,
            [sprintId]
        );

        const velocity = result.rows[0];
        await query(
            `INSERT INTO sprint_velocity (sprint_id, project_id, committed_points, completed_points, committed_count, completed_count)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (sprint_id) DO UPDATE SET
         committed_points = EXCLUDED.committed_points,
         completed_points = EXCLUDED.completed_points,
         committed_count = EXCLUDED.committed_count,
         completed_count = EXCLUDED.completed_count,
         calculated_at = NOW()`,
            [sprintId, projectId, velocity.committed_points, velocity.completed_points, velocity.committed_count, velocity.completed_count]
        );

        return velocity;
    }

    // ── Issue Aging ───────────────────────────────────
    async calculateIssueAging(projectId: string): Promise<any[]> {
        const issues = await query(
            `SELECT id, jira_key, status, created_date, updated_date
       FROM issues WHERE project_id = $1 AND resolution IS NULL`,
            [projectId]
        );

        const agingData: any[] = [];
        for (const issue of issues.rows) {
            const totalAgeDays = Math.floor(
                (Date.now() - new Date(issue.created_date).getTime()) / 86400000
            );
            const lastTransition = await query(
                `SELECT transitioned_at FROM issue_transitions
         WHERE issue_id = $1 ORDER BY transitioned_at DESC LIMIT 1`,
                [issue.id]
            );
            const lastTransitionDate = lastTransition.rows[0]?.transitioned_at || issue.updated_date;
            const daysInStatus = Math.floor(
                (Date.now() - new Date(lastTransitionDate).getTime()) / 86400000
            );

            const record = {
                issueKey: issue.jira_key,
                currentStatus: issue.status,
                daysInStatus,
                totalAgeDays,
                isStale: daysInStatus > 14,
            };

            await query(
                `INSERT INTO issue_aging (issue_id, project_id, current_status, days_in_status, total_age_days, is_stale)
         VALUES ($1,$2,$3,$4,$5,$6)`,
                [issue.id, projectId, issue.status, daysInStatus, totalAgeDays, record.isStale]
            );
            agingData.push(record);
        }
        return agingData;
    }

    // ── SLA Breach Detection ──────────────────────────
    async detectSLABreaches(projectId: string, slaHours: number = 72): Promise<any[]> {
        const issues = await query(
            `SELECT id, jira_key, status, priority, created_date
       FROM issues WHERE project_id = $1 AND resolution IS NULL`,
            [projectId]
        );

        const breaches: any[] = [];
        for (const issue of issues.rows) {
            const ageHours = (Date.now() - new Date(issue.created_date).getTime()) / 3600000;
            if (ageHours > slaHours) {
                await query(
                    `INSERT INTO sla_breaches (issue_id, project_id, breach_type, sla_target_hours, actual_hours, breached_at)
           VALUES ($1,$2,$3,$4,$5,NOW())`,
                    [issue.id, projectId, 'resolution_time', slaHours, ageHours]
                );
                breaches.push({
                    issueKey: issue.jira_key,
                    priority: issue.priority,
                    targetHours: slaHours,
                    actualHours: Math.round(ageHours),
                });
            }
        }
        return breaches;
    }

    // ── Dashboard Summaries ───────────────────────────
    async getProjectDashboard(projectId: string): Promise<any> {
        const [issueStats, velocityTrend, agingIssues, slaBreaches, workload] = await Promise.all([
            query(
                `SELECT status, COUNT(*) as count, SUM(story_points) as points
         FROM issues WHERE project_id = $1 GROUP BY status ORDER BY count DESC`,
                [projectId]
            ),
            query(
                `SELECT sv.*, s.name as sprint_name
         FROM sprint_velocity sv JOIN sprints s ON sv.sprint_id = s.id
         WHERE sv.project_id = $1 ORDER BY s.end_date DESC LIMIT 10`,
                [projectId]
            ),
            query(
                `SELECT * FROM issue_aging WHERE project_id = $1 AND is_stale = true
         ORDER BY total_age_days DESC LIMIT 20`,
                [projectId]
            ),
            query(
                `SELECT * FROM sla_breaches WHERE project_id = $1
         ORDER BY breached_at DESC LIMIT 20`,
                [projectId]
            ),
            query(
                `SELECT * FROM user_workload WHERE project_id = $1
         ORDER BY assigned_count DESC`,
                [projectId]
            ),
        ]);

        return {
            issuesByStatus: issueStats.rows,
            velocityTrend: velocityTrend.rows,
            staleIssues: agingIssues.rows,
            slaBreaches: slaBreaches.rows,
            teamWorkload: workload.rows,
        };
    }
}

export const analyticsService = new AnalyticsService();
