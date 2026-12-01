export const WAYLAND_PATH = "/api/wayland";

export const MAX_WAYLAND_SESSIONS = 8;

export const FRAME_ACK_LOW_WATER = 512 * 1024;
export const FRAME_ACK_POLL_MS = 50;

export const AUDIO_DROP_ABOVE = 1024 * 1024;

export const WAYLAND_REVOKE_SWEEP_MS = 30_000;

export const MAX_CLIENT_MESSAGE = 2 * 1024 * 1024;

export const MAX_CLIPBOARD_BYTES = 1024 * 1024;

/**
 * The most text a text-input message carries, in UTF-8 bytes: text-input-v3
 * caps surrounding text there, under the Wayland message size, and the host
 * refuses more. Deletes reach no further either.
 */
export const MAX_TEXT_INPUT_BYTES = 4000;

export const WAYLAND_GRACE_MS = 30_000;

export const WAYLAND_TAKEOVER_WAIT_MS = 2_000;

export const WAYLAND_KILL_AFTER_MS = 5_000;

export const CLOSE_SESSION_IN_USE = 4409;
export const CLOSE_UNAVAILABLE = 4503;
export const CLOSE_REVOKED = 4401;
export const CLOSE_SESSION_ENDING = 4410;

export const MAX_VIEWPORT = 16384;
export const MAX_RATIO = 8;
