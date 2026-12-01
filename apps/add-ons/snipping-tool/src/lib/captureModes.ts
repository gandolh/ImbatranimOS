export const DELAYS = [3, 5] as const;

export type LaunchMode = { kind: "region" } | { kind: "fullscreen" } | { kind: "delayed"; seconds: number };
