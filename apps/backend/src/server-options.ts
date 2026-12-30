import type { NestApplicationOptions } from "@nestjs/common";

/**
 * What the server is made with. A stop ends every open connection, in the middle of an answer and
 * WebSockets too: without that it waits for each, and a page that keeps asking never lets go of its own.
 */
export const serverOptions: NestApplicationOptions = { forceCloseConnections: true };
