import type { Request, RequestHandler } from 'express';
import { ZodError } from 'zod';

class IntakeError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function fail(status: number, message: string): never {
  throw new IntakeError(status, message);
}

export function endpoint(handler: (req: Request, res: Parameters<RequestHandler>[1]) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    void handler(req, res).catch((error: unknown) => {
      if (error instanceof IntakeError) {
        res.status(error.status).json({ message: error.message });
        return;
      }
      if (error instanceof ZodError) {
        res.status(400).json({ message: 'Dữ liệu không hợp lệ. Kiểm tra nội dung và phiên bản hồ sơ.' });
        return;
      }
      next(error);
    });
  };
}
