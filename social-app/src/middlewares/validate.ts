import { RequestHandler } from 'express';
import { ZodTypeAny } from 'zod';
import { ApiError } from '../utils/ApiError';

type Schemas = { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny };

export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, _res, next) => {
    const issues: { field: string; message: string }[] = [];
    for (const key of ['body', 'query', 'params'] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key]);
      if (!result.success) {
        issues.push(
          ...result.error.issues.map((i) => ({ field: [key, ...i.path].join('.'), message: i.message })),
        );
      } else {
        (req as any)[key] = result.data;
      }
    }
    if (issues.length) return next(new ApiError(422, 'VALIDATION_ERROR', 'Validation failed', issues));
    next();
  };
