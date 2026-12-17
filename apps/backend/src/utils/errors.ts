export interface ErrorDetail {
  field: string;
  message: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details: ErrorDetail[];
  public readonly isOperational: boolean;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details: ErrorDetail[] = [],
    isOperational = true
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details: ErrorDetail[] = []) {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(code = 'AUTH_TOKEN_INVALID', message = 'Authentication required') {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(code = 'FORBIDDEN', message = 'You do not have permission to perform this action') {
    super(403, code, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(code = 'CONFLICT', message = 'Resource conflict') {
    super(409, code, message);
  }
}

export class LockedError extends AppError {
  constructor(message = 'Account is temporarily locked due to repeated failed attempts') {
    super(423, 'AUTH_ACCOUNT_LOCKED', message);
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests, please try again later') {
    super(429, 'RATE_LIMIT_EXCEEDED', message);
  }
}

export class UnprocessableEntityError extends AppError {
  constructor(code = 'UNPROCESSABLE_ENTITY', message = 'Business rule validation failed') {
    super(422, code, message);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'Uploaded payload exceeds maximum allowed size') {
    super(413, 'PAYLOAD_TOO_LARGE', message);
  }
}

