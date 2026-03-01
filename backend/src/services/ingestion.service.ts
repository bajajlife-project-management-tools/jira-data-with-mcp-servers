import cron from 'node-cron';
import { jiraClient } from '../mcp-server/jira-client';
import { query, transaction } from '../database/connection';
import { config } from '../config';
import { logger } from '../logger';

export class IngestionService {
    private isRunning = false;

    startScheduledSync(): void {
        logger.info(`Scheduling Jira sync: ${config.jira.syncCron}`);
        cron.schedule(config.jira.syncCron, () => {
            this.fullSync().catch((err) =>
                logger.error('Scheduled sync failed', { error: err.message })
            );
        });
    }

    async fullSync(): Promise<void> {
        if (this.isRunning) {
            logger.warn('Sync already in progress — skipping');
            return;
        }
        this.isRunning = true;
        logger.info('Starting full Jira sync…');

        try {
            await this.syncProjects();
            const projects = await query('SELECT id, jira_key FROM projects');
            for (const project of projects.rows) {
                await this.syncProjectIssues(project.jira_key, project.id);
            }
            logger.info('Full sync completed');
        } catch (error: any) {
            logger.error('Sync failed', { error: error.message });
        } finally {
            this.isRunning = false;
        }
    }

    async syncProjects(): Promise<void> {
        const projects = await jiraClient.getProjects();
        for (const p of projects) {
            await query(
                `INSERT INTO projects (jira_id, jira_key, name, description, lead, project_type, last_synced_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (jira_id) DO UPDATE SET
           name = EXCLUDED.name,
           description = EXCLUDED.description,
           lead = EXCLUDED.lead,
           last_synced_at = NOW(),
           updated_at = NOW()`,
                [
                    p.id,
                    p.key,
                    p.name,
                    p.description || null,
                    p.lead?.displayName || null,
                    p.projectTypeKey || null,
                ]
            );
        }
        logger.info(`Synced ${projects.length} projects`);
    }

    async syncProjectIssues(projectKey: string, projectId: string): Promise<void> {
        let startAt = 0;
        const maxResults = 100;
        let total = 0;

        // Get last sync time for incremental updates
        const syncState = await query(
            'SELECT last_issue_updated FROM sync_state WHERE project_id = $1',
            [projectId]
        );
        const lastUpdated = syncState.rows[0]?.last_issue_updated;
        let jql = `project = ${projectKey} ORDER BY updated DESC`;
        if (lastUpdated) {
            const ts = new Date(lastUpdated).toISOString().split('T')[0];
            jql = `project = ${projectKey} AND updated >= "${ts}" ORDER BY updated DESC`;
        }

        do {
            const result = await jiraClient.searchIssues(jql, undefined, startAt, maxResults);
            total = result.total || 0;

            for (const issue of result.issues || []) {
                await this.upsertIssue(issue, projectId);
            }

            startAt += maxResults;
            logger.debug(`Synced ${Math.min(startAt, total)}/${total} issues for ${projectKey}`);
        } while (startAt < total);

        // Update sync state
        await query(
            `INSERT INTO sync_state (project_id, last_sync_at, last_issue_updated, sync_status, issues_synced)
       VALUES ($1, NOW(), NOW(), 'completed', $2)
       ON CONFLICT (project_id) DO UPDATE SET
         last_sync_at = NOW(),
         last_issue_updated = NOW(),
         sync_status = 'completed',
         issues_synced = $2,
         updated_at = NOW()`,
            [projectId, total]
        );

        logger.info(`Synced ${total} issues for project ${projectKey}`);
    }

    private async upsertIssue(issue: any, projectId: string): Promise<void> {
        const fields = issue.fields || {};
        await query(
            `INSERT INTO issues (
        jira_id, jira_key, project_id, issue_type, summary, description,
        status, priority, assignee, reporter, labels, components,
        story_points, original_estimate, time_spent,
        resolution, resolution_date, created_date, updated_date, due_date
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
      ON CONFLICT (jira_id) DO UPDATE SET
        status = EXCLUDED.status,
        summary = EXCLUDED.summary,
        description = EXCLUDED.description,
        priority = EXCLUDED.priority,
        assignee = EXCLUDED.assignee,
        story_points = EXCLUDED.story_points,
        time_spent = EXCLUDED.time_spent,
        resolution = EXCLUDED.resolution,
        resolution_date = EXCLUDED.resolution_date,
        updated_date = EXCLUDED.updated_date,
        updated_at = NOW()`,
            [
                issue.id,
                issue.key,
                projectId,
                fields.issuetype?.name || 'Unknown',
                fields.summary || '',
                typeof fields.description === 'string'
                    ? fields.description
                    : JSON.stringify(fields.description),
                fields.status?.name || 'Unknown',
                fields.priority?.name || null,
                fields.assignee?.displayName || null,
                fields.reporter?.displayName || null,
                fields.labels || [],
                (fields.components || []).map((c: any) => c.name),
                fields.customfield_10016 || null,
                fields.timeoriginalestimate || null,
                fields.timespent || null,
                fields.resolution?.name || null,
                fields.resolutiondate || null,
                fields.created,
                fields.updated,
                fields.duedate || null,
            ]
        );
    }
}

export const ingestionService = new IngestionService();
