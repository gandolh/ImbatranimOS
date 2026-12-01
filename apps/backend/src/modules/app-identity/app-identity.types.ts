export const APP_TOKEN_HEADER = "x-imbatranim-app-token";

export const SYSTEM_GROUP = "system";

export const APP_TOKEN_REFUSED = "APP_TOKEN_REFUSED";

export interface AppIdentity {
  readonly appId: string;
  readonly instanceId: string;
  readonly windowId: string | null;
  readonly groups: readonly string[];
}
