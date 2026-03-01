import app from './app';
import { config } from './config';
import { logger } from './logger';
import { ingestionService } from './services/ingestion.service';

async function bootstrap(): Promise<void> {
    try {
        // Start the Express API server
        app.listen(config.port, () => {
            logger.info(`API Server running on port ${config.port}`);
            logger.info(`Environment: ${config.nodeEnv}`);
        });

        // Start scheduled Jira sync if credentials are configured
        if (config.jira.baseUrl && config.jira.apiToken) {
            ingestionService.startScheduledSync();
            logger.info('Jira sync scheduler started');
        } else {
            logger.warn('Jira credentials not configured — sync disabled');
        }

        logger.info('Jira Analytics Platform started successfully');
    } catch (error: any) {
        logger.error('Failed to start server', { error: error.message });
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGTERM', () => {
    logger.info('SIGTERM received — shutting down…');
    process.exit(0);
});

process.on('SIGINT', () => {
    logger.info('SIGINT received — shutting down…');
    process.exit(0);
});

bootstrap();
