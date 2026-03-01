import { llmService } from './llm.service';
import { embeddingService } from './embedding.service';
import { analyticsService } from './analytics.service';
import { query } from '../database/connection';
import { logger } from '../logger';
import { AI_PROMPTS } from '../ai/prompts';

export class AIEngineService {
    // ── RAG Pipeline ──────────────────────────────────
    async chat(userQuery: string, projectId?: string): Promise<{
        answer: string;
        reasoning: string;
        sources: any[];
    }> {
        logger.info('AI chat query', { query: userQuery, projectId });

        // Step 1: Retrieve relevant context via semantic search
        const semanticResults = await embeddingService.searchSimilar(userQuery, 5);

        // Step 2: Gather structured context if project is specified
        let structuredContext = '';
        if (projectId) {
            const dashboard = await analyticsService.getProjectDashboard(projectId);
            structuredContext = `
## Structured Analytics Context
- Issues by status: ${JSON.stringify(dashboard.issuesByStatus)}
- Sprint velocity trend: ${JSON.stringify(dashboard.velocityTrend?.slice(0, 5))}
- Stale issues: ${dashboard.staleIssues?.length || 0} issues
- SLA breaches: ${dashboard.slaBreaches?.length || 0} breaches
- Team workload: ${JSON.stringify(dashboard.teamWorkload?.slice(0, 5))}
`;
        }

        // Step 3: Build augmented prompt
        const semanticContext = semanticResults
            .map((r, i) => `[${i + 1}] (${r.source_type}, similarity: ${(r.similarity * 100).toFixed(1)}%) ${r.content_preview}`)
            .join('\n');

        const augmentedPrompt = `
${AI_PROMPTS.chatSystem}

## Semantic Context (from similar documents)
${semanticContext || 'No relevant documents found.'}

${structuredContext}

## User Query
${userQuery}

Provide a detailed, actionable answer. Include a "Reasoning" section explaining your analysis.
`;

        // Step 4: Generate response
        const response = await llmService.generate(augmentedPrompt);

        // Parse reasoning from response
        const reasoningMatch = response.match(/(?:Reasoning|Analysis):?\s*([\s\S]*?)(?=\n##|\n\*\*|$)/i);
        const reasoning = reasoningMatch?.[1]?.trim() || 'Analysis based on available project data.';

        return {
            answer: response,
            reasoning,
            sources: semanticResults.map((r) => ({
                type: r.source_type,
                preview: r.content_preview,
                similarity: r.similarity,
            })),
        };
    }

    // ── Risk Prediction ───────────────────────────────
    async predictDeliveryRisk(projectId: string): Promise<any> {
        const [staleIssues, slaBreaches, recentTransitions] = await Promise.all([
            query(
                'SELECT COUNT(*) as count FROM issue_aging WHERE project_id = $1 AND is_stale = true',
                [projectId]
            ),
            query(
                'SELECT COUNT(*) as count FROM sla_breaches WHERE project_id = $1',
                [projectId]
            ),
            query(
                `SELECT i.jira_key, it.from_status, it.to_status, it.duration_seconds
         FROM issue_transitions it JOIN issues i ON it.issue_id = i.id
         WHERE i.project_id = $1 ORDER BY it.transitioned_at DESC LIMIT 50`,
                [projectId]
            ),
        ]);

        const contextData = {
            staleIssueCount: staleIssues.rows[0]?.count || 0,
            slaBreachCount: slaBreaches.rows[0]?.count || 0,
            recentTransitions: recentTransitions.rows,
        };

        const prompt = AI_PROMPTS.riskPrediction(contextData);
        const analysis = await llmService.generate(prompt);

        return {
            analysis,
            metrics: contextData,
            generatedAt: new Date().toISOString(),
        };
    }

    // ── Bottleneck Detection ──────────────────────────
    async detectBottlenecks(projectId: string): Promise<any> {
        const avgDurations = await query(
            `SELECT from_status, AVG(duration_seconds) as avg_duration,
              COUNT(*) as transition_count
       FROM issue_transitions it
       JOIN issues i ON it.issue_id = i.id
       WHERE i.project_id = $1 AND it.duration_seconds IS NOT NULL
       GROUP BY from_status ORDER BY avg_duration DESC`,
            [projectId]
        );

        const prompt = AI_PROMPTS.bottleneckDetection(avgDurations.rows);
        const analysis = await llmService.generate(prompt);

        return {
            analysis,
            statusDurations: avgDurations.rows,
            generatedAt: new Date().toISOString(),
        };
    }

    // ── Sprint Health ─────────────────────────────────
    async analyzeSprintHealth(sprintId: string): Promise<any> {
        const [sprint, velocity, issues] = await Promise.all([
            query('SELECT * FROM sprints WHERE id = $1', [sprintId]),
            query('SELECT * FROM sprint_velocity WHERE sprint_id = $1', [sprintId]),
            query(
                `SELECT status, COUNT(*) as count, SUM(story_points) as points
         FROM issues WHERE sprint_id = $1 GROUP BY status`,
                [sprintId]
            ),
        ]);

        const contextData = {
            sprint: sprint.rows[0],
            velocity: velocity.rows[0],
            issueBreakdown: issues.rows,
        };

        const prompt = AI_PROMPTS.sprintHealth(contextData);
        const analysis = await llmService.generate(prompt);

        return {
            analysis,
            metrics: contextData,
            generatedAt: new Date().toISOString(),
        };
    }

    // ── Productivity Insights ─────────────────────────
    async analyzeProductivity(projectId: string): Promise<any> {
        const workload = await query(
            `SELECT username, assigned_count, in_progress_count, completed_count,
              story_points, avg_cycle_time_hours
       FROM user_workload WHERE project_id = $1 ORDER BY assigned_count DESC`,
            [projectId]
        );

        const prompt = AI_PROMPTS.productivityInsights(workload.rows);
        const analysis = await llmService.generate(prompt);

        return {
            analysis,
            workloadData: workload.rows,
            generatedAt: new Date().toISOString(),
        };
    }
}

export const aiEngineService = new AIEngineService();
