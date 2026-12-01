import { UploadTooLargeError } from "./files";

export type FileFailureOptions = {
  appId: string;
  noun: string;
  name?: string;
};

function statusOf(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null || !("response" in err)) return undefined;
  return (err as { response?: { status?: number } }).response?.status;
}

function codeOf(err: unknown): unknown {
  if (typeof err !== "object" || err === null || !("response" in err)) return undefined;
  const data = (err as { response?: { data?: unknown } }).response?.data;
  return typeof data === "object" && data !== null ? (data as { code?: unknown }).code : undefined;
}

function serverMessage(err: unknown): string | undefined {
  if (typeof err !== "object" || err === null || !("response" in err)) return undefined;
  const data = (err as { response?: { data?: unknown } }).response?.data;
  if (typeof data !== "object" || data === null) return undefined;
  const message = (data as { message?: unknown }).message;
  if (typeof message === "string" && message.trim() && message.length < 300) return message;
  if (Array.isArray(message)) {
    const first = message.find((m) => typeof m === "string");
    if (typeof first === "string" && first.trim()) return first;
  }
  return undefined;
}

export function describeFileFailure(action: "open" | "save", err: unknown, noun: string): string {
  if (err instanceof UploadTooLargeError) return err.message;

  const status = statusOf(err);
  const fromServer = serverMessage(err);

  switch (status) {
    case 403:
      if (codeOf(err) === "FILE_NOT_GRANTED" && fromServer) return fromServer;
      return `You do not have permission to ${action} this ${noun}.`;
    case 404:
      return action === "open"
        ? `This ${noun} no longer exists.`
        : `The folder this ${noun} lives in no longer exists.`;
    case 413:
      return `This ${noun} is too large to save.`;
    case 503:
      return fromServer ?? `The OS could not ${action} this ${noun} right now.`;
    default:
      break;
  }

  if (fromServer) return fromServer;
  if (status === undefined) {
    return `Could not reach the OS to ${action} this ${noun}.`;
  }
  return `Could not ${action} this ${noun}.`;
}
