import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { jiraClient } from './jira-client';
import { logger } from '../logger';

export function createMCPServer(): Server {
    const server = new Server(
        { name: 'jira-analytics-mcp', version: '1.0.0' },
        { capabilities: { tools: {} } }
    );

    // ── List available tools ──────────────────────────
    server.setRequestHandler(ListToolsRequestSchema, async () => ({
        tools: [
            {
                name: 'get_projects',
                description: 'Retrieve all Jira projects with metadata including lead and description',
                inputSchema: {
                    type: 'object' as const,
                    properties: {},
                    required: [],
                },
            },
            {
                name: 'get_issues_by_jql',
                description: 'Search Jira issues using JQL (Jira Query Language)',
                inputSchema: {
                    type: 'object' as const,
                    properties: {
                        jql: { type: 'string', description: 'JQL query string' },
                        maxResults: { type: 'number', description: 'Max results to return (default 50)' },
                        startAt: { type: 'number', description: 'Pagination offset' },
                    },
                    required: ['jql'],
                },
            },
            {
                name: 'get_issue_changelog',
                description: 'Get the changelog (transition history) for a specific Jira issue',
                inputSchema: {
                    type: 'object' as const,
                    properties: {
                        issueKey: { type: 'string', description: 'Jira issue key (e.g., PROJ-123)' },
                    },
                    required: ['issueKey'],
                },
            },
            {
                name: 'get_sprint_data',
                description: 'Get sprint details including issues, velocity, and burndown data',
                inputSchema: {
                    type: 'object' as const,
                    properties: {
                        boardId: { type: 'number', description: 'Jira board ID' },
                        state: { type: 'string', description: 'Sprint state filter: active, closed, future' },
                    },
                    required: ['boardId'],
                },
            },
            {
                name: 'get_transition_times',
                description: 'Calculate status transition durations for issues in a project',
                inputSchema: {
                    type: 'object' as const,
                    properties: {
                        projectKey: { type: 'string', description: 'Project key' },
                        maxIssues: { type: 'number', description: 'Max issues to analyze (default 100)' },
                    },
                    required: ['projectKey'],
                },
            },
            {
                name: 'get_user_workload',
                description: 'Get workload statistics for team members in a project',
                inputSchema: {
                    type: 'object' as const,
                    properties: {
                        projectKey: { type: 'string', description: 'Project key' },
                    },
                    required: ['projectKey'],
                },
            },
        ],
    }));

    // ── Handle tool calls ─────────────────────────────
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
        const { name, arguments: args } = request.params;
        logger.info('MCP tool called', { tool: name, args });

        try {
            let result: any;

            switch (name) {
                case 'get_projects':
                    result = await jiraClient.getProjects();
                    break;

                case 'get_issues_by_jql':
                    result = await jiraClient.searchIssues(
                        args?.jql as string,
                        undefined,
                        (args?.startAt as number) || 0,
                        (args?.maxResults as number) || 50
                    );
                    break;

                case 'get_issue_changelog':
                    result = await jiraClient.getIssueChangelog(args?.issueKey as string);
                    break;

                case 'get_sprint_data': {
                    const sprints = await jiraClient.getSprintsForBoard(
                        args?.boardId as number,
                        args?.state as string
                    );
                    result = sprints;
                    break;
                }

                case 'get_transition_times': {
                    const projectKey = args?.projectKey as string;
                    const maxIssues = (args?.maxIssues as number) || 100;
                    const searchResult = await jiraClient.searchIssues(
                        `project = ${projectKey} ORDER BY updated DESC`,
                        undefined,
                        0,
                        maxIssues
                    );

                    const transitionData: any[] = [];
                    for (const issue of searchResult.issues?.slice(0, 20) || []) {
                        try {
                            const changelog = await jiraClient.getIssueChangelog(issue.key);
                            const transitions = (changelog.values || [])
                                .filter((entry: any) =>
                                    entry.items?.some((item: any) => item.field === 'status')
                                )
                                .map((entry: any) => {
                                    const statusChange = entry.items.find((item: any) => item.field === 'status');
                                    return {
                                        issueKey: issue.key,
                                        from: statusChange.fromString,
                                        to: statusChange.toString,
                                        author: entry.author?.displayName,
                                        timestamp: entry.created,
                                    };
                                });
                            transitionData.push(...transitions);
                        } catch (e) {
                            logger.warn(`Failed to get changelog for ${issue.key}`);
                        }
                    }
                    result = { projectKey, transitions: transitionData };
                    break;
                }

                case 'get_user_workload': {
                    const pKey = args?.projectKey as string;
                    const workloadResult = await jiraClient.searchIssues(
                        `project = ${pKey} AND status != Done`,
                        ['assignee', 'status', 'issuetype', 'customfield_10016'],
                        0,
                        200
                    );

                    const workloadMap: Record<string, any> = {};
                    for (const issue of workloadResult.issues || []) {
                        const assignee = issue.fields?.assignee?.displayName || 'Unassigned';
                        if (!workloadMap[assignee]) {
                            workloadMap[assignee] = {
                                assignee,
                                totalIssues: 0,
                                inProgress: 0,
                                storyPoints: 0,
                                issueTypes: {},
                            };
                        }
                        workloadMap[assignee].totalIssues++;
                        if (['In Progress', 'In Review', 'In Development'].includes(issue.fields?.status?.name)) {
                            workloadMap[assignee].inProgress++;
                        }
                        const sp = issue.fields?.customfield_10016 || 0;
                        workloadMap[assignee].storyPoints += sp;
                        const issueType = issue.fields?.issuetype?.name || 'Unknown';
                        workloadMap[assignee].issueTypes[issueType] =
                            (workloadMap[assignee].issueTypes[issueType] || 0) + 1;
                    }

                    result = { projectKey: pKey, workload: Object.values(workloadMap) };
                    break;
                }

                default:
                    return {
                        content: [{ type: 'text', text: `Unknown tool: ${name}` }],
                        isError: true,
                    };
            }

            return {
                content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
            };
        } catch (error: any) {
            logger.error('MCP tool error', { tool: name, error: error.message });
            return {
                content: [{ type: 'text', text: `Error: ${error.message}` }],
                isError: true,
            };
        }
    });

    return server;
}

export async function startMCPServer(): Promise<void> {
    const server = createMCPServer();
    const transport = new StdioServerTransport();
    await server.connect(transport);
    logger.info('MCP Server started on stdio transport');
}
