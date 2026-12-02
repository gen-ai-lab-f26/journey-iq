import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiResponse } from '../../shared/api.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const validateEmptyRequest: RequestHandler = (request, _response, next) => {
  if (Object.keys(request.query).length || request.headers['transfer-encoding']
      || Number(request.headers['content-length'] ?? 0) !== 0) {
    next(new ApiError(400, 'INVALID_REQUEST', 'This endpoint accepts no query parameters or body.'));
    return;
  }
  next();
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  const failure = error instanceof ApiError
    ? error
    : new ApiError(500, 'INTERNAL_ERROR', 'The server could not complete this request.');
  const body: ApiResponse<never> = {
    ok: false,
    error: { code: failure.code, message: failure.message },
  };
  response.status(failure.status).json(body);
};
