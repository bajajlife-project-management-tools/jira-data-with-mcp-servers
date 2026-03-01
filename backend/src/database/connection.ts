import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { config } from '../config';
import { logger } from '../logger';

const pool = new Pool({
    connectionString: config.db.connectionString,
    host: config.db.host,
    port: config.db.port,
    database: config.db.database,
    user: config.db.user,
    password: config.db.password,
    max: config.db.max,
    idleTimeoutMillis: config.db.idleTimeoutMillis,
    connectionTimeoutMillis: config.db.connectionTimeoutMillis,
});

pool.on('error', (err) => {
    logger.error('Unexpected database pool error', { error: err.message });
});

pool.on('connect', () => {
    logger.debug('New database connection established');
});

export async function query<T extends QueryResultRow = any>(text: string, params?: any[]): Promise<QueryResult<T>> {
    const start = Date.now();
    try {
        const result = await pool.query<T>(text, params);
        const duration = Date.now() - start;
        logger.debug('Query executed', { text: text.substring(0, 80), duration, rows: result.rowCount });
        return result;
    } catch (error: any) {
        logger.error('Query failed', { text: text.substring(0, 80), error: error.message });
        throw error;
    }
}

export async function getClient(): Promise<PoolClient> {
    return pool.connect();
}

export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

export async function healthCheck(): Promise<boolean> {
    try {
        await pool.query('SELECT 1');
        return true;
    } catch {
        return false;
    }
}

export { pool };
