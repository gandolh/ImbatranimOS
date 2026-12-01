export function fileName(path: string, fallback = "file"): string {
  return path.split("/").pop() || fallback;
}

export class UploadTooLargeError extends Error {
  constructor(message = "File exceeds the maximum upload size.") {
    super(message);
    this.name = "UploadTooLargeError";
  }
}

export class FileConflictError extends Error {
  readonly current: string | null;
  constructor(current: string | null, message = "The file changed on disk since it was opened.") {
    super(message);
    this.name = "FileConflictError";
    this.current = current;
  }
}
