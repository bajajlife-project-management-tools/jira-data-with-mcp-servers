import fs from 'fs';
import path from 'path';
import { pool } from './connection';
import { logger } from '../logger';

async function runMigrations(): Promise<void> {
    try {
        const initSql = fs.readFileSync(path.join(__dirname, 'init.sql'), 'utf8');
        await pool.query(initSql);
        logger.info('Extensions initialized');

        const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
        await pool.query(schemaSql);
        logger.info('Schema applied successfully');

        await pool.end();
        process.exit(0);
    } catch (error: any) {
        logger.error('Migration failed', { error: error.message });
        process.exit(1);
    }
}

runMigrations();
