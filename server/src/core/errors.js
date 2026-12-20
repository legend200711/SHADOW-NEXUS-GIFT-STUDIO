export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const badRequest = (msg, details) => new AppError(400, 'bad_request', msg, details);
export const unauthorized = (msg = 'Please sign in.') => new AppError(401, 'unauthorized', msg);
export const forbidden = (msg = 'You do not have permission to do that.') => new AppError(403, 'forbidden', msg);
export const notFound = (what = 'Resource') => new AppError(404, 'not_found', `${what} not found.`);
export const conflict = (msg, code = 'conflict') => new AppError(409, code, msg);

export function errorHandler(err, req, res, _next) {
  if (err?.code === 'LIMIT_FILE_SIZE') err = badRequest(req.baseUrl?.startsWith('/api/assets') || req.baseUrl?.startsWith('/api/projects') ? 'File is too large for the studio upload limit.' : 'File is too large (max 5 MB).');
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'bad_json', message: 'Malformed JSON body.' } });
  }
  console.error('[studio] unexpected error', err);
  res.status(500).json({ error: { code: 'internal', message: 'Something went wrong.' } });
}

// Wrap async route handlers so thrown errors reach errorHandler.
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
