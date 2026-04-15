export class ChapterOperationError extends Error {
  readonly statusCode: number;
  readonly code?: string;

  constructor(message: string, statusCode: number, code?: string) {
    super(message);
    this.name = "ChapterOperationError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function isChapterOperationError(
  error: unknown
): error is ChapterOperationError {
  return error instanceof ChapterOperationError;
}
