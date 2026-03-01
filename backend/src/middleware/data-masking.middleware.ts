import { Request, Response, NextFunction } from 'express';

// Fields that should be masked in API responses
const SENSITIVE_FIELDS = ['password', 'password_hash', 'api_token', 'secret', 'apiToken'];
const EMAIL_PATTERN = /([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;

function maskValue(key: string, value: any): any {
    if (typeof value === 'string' && SENSITIVE_FIELDS.some((f) => key.toLowerCase().includes(f))) {
        return '***REDACTED***';
    }
    return value;
}

function maskObject(obj: any): any {
    if (obj === null || obj === undefined) return obj;
    if (Array.isArray(obj)) return obj.map((item) => maskObject(item));
    if (typeof obj !== 'object') return obj;

    const masked: any = {};
    for (const [key, value] of Object.entries(obj)) {
        if (typeof value === 'object' && value !== null) {
            masked[key] = maskObject(value);
        } else {
            masked[key] = maskValue(key, value);
        }
    }
    return masked;
}

export function dataMaskingMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const originalJson = res.json;

    res.json = function (this: Response, body: any): Response {
        const maskedBody = maskObject(body);
        return originalJson.call(this, maskedBody);
    };

    next();
}
