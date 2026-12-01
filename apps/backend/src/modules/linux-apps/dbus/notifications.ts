import type { HandlerResult } from "./connection";
import type { Message } from "./wire";

export const NOTIFICATIONS = {
  name: "org.freedesktop.Notifications",
  path: "/org/freedesktop/Notifications",
  interface: "org.freedesktop.Notifications",
} as const;

export const CLOSED_EXPIRED = 1;
export const CLOSED_DISMISSED = 2;
export const CLOSED_BY_CALL = 3;

export const MAX_SUMMARY = 200;
export const MAX_BODY = 2000;

export type ShownNotification = {
  id: number;
  app: string;
  summary: string;
  body: string;
  hasDefault: boolean;
};

export type NotificationsTab = {
  show(n: ShownNotification): void;
  close(id: number): void;
};

export type SignalSender = (m: {
  path: string;
  interface: string;
  member: string;
  signature?: string;
  body?: unknown[];
}) => void;

const INTROSPECTION = `<!DOCTYPE node PUBLIC "-//freedesktop//DTD D-BUS Object Introspection 1.0//EN"
 "http://www.freedesktop.org/standards/dbus/1.0/introspect.dtd">
<node>
  <interface name="org.freedesktop.Notifications">
    <method name="GetCapabilities"><arg direction="out" type="as"/></method>
    <method name="Notify">
      <arg direction="in" type="s"/><arg direction="in" type="u"/><arg direction="in" type="s"/>
      <arg direction="in" type="s"/><arg direction="in" type="s"/><arg direction="in" type="as"/>
      <arg direction="in" type="a{sv}"/><arg direction="in" type="i"/><arg direction="out" type="u"/>
    </method>
    <method name="CloseNotification"><arg direction="in" type="u"/></method>
    <method name="GetServerInformation">
      <arg direction="out" type="s"/><arg direction="out" type="s"/>
      <arg direction="out" type="s"/><arg direction="out" type="s"/>
    </method>
    <signal name="NotificationClosed"><arg type="u"/><arg type="u"/></signal>
    <signal name="ActionInvoked"><arg type="u"/><arg type="s"/></signal>
  </interface>
  <interface name="org.freedesktop.DBus.Introspectable">
    <method name="Introspect"><arg direction="out" type="s"/></method>
  </interface>
  <interface name="org.freedesktop.DBus.Peer">
    <method name="Ping"/>
  </interface>
</node>
`;

const clip = (s: unknown, max: number) => (typeof s === "string" ? s.slice(0, max) : "");

export class NotificationsServer {
  private nextId = 1;
  private readonly open = new Map<number, boolean>();
  private readonly signal: SignalSender;
  private readonly tab: NotificationsTab;
  private readonly version: string;

  constructor(signal: SignalSender, tab: NotificationsTab, version: string) {
    this.signal = signal;
    this.tab = tab;
    this.version = version;
  }

  handle(call: Message): HandlerResult | undefined {
    if (call.path !== NOTIFICATIONS.path) return undefined;
    switch (`${call.interface ?? NOTIFICATIONS.interface}.${call.member}`) {
      case "org.freedesktop.Notifications.GetCapabilities":
        return { signature: "as", body: [["actions", "body"]] };
      case "org.freedesktop.Notifications.GetServerInformation":
        return {
          signature: "ssss",
          body: ["ImbatranimOS", "imbatranim", this.version, "1.2"],
        };
      case "org.freedesktop.Notifications.Notify":
        return this.notify(call);
      case "org.freedesktop.Notifications.CloseNotification":
        if (call.signature !== "u") return badArgs("CloseNotification", "u");
        this.closeByCall(call.body[0] as number);
        return {};
      case "org.freedesktop.DBus.Introspectable.Introspect":
        return { signature: "s", body: [INTROSPECTION] };
      case "org.freedesktop.DBus.Peer.Ping":
        return {};
      default:
        return undefined;
    }
  }

  private notify(call: Message): HandlerResult {
    if (call.signature !== "susssasa{sv}i") {
      return badArgs("Notify", "susssasa{sv}i");
    }
    const [app, replaces, , summary, body, actions] = call.body as [string, number, string, string, string, unknown];
    const hasDefault = Array.isArray(actions) && actions.some((k, i) => i % 2 === 0 && k === "default");
    // A replacement keeps its id, as the spec asks; an unknown one is new.
    const id = replaces > 0 && this.open.has(replaces) ? replaces : this.allocate();
    this.open.set(id, hasDefault);
    this.tab.show({
      id,
      app: clip(app, 100),
      summary: clip(summary, MAX_SUMMARY),
      body: clip(body, MAX_BODY),
      hasDefault,
    });
    return { signature: "u", body: [id] };
  }

  private allocate(): number {
    const id = this.nextId;
    this.nextId = this.nextId >= 0xffffffff ? 1 : this.nextId + 1;
    return id;
  }

  private closeByCall(id: number): void {
    if (!this.open.delete(id)) return;
    this.tab.close(id);
    this.closed(id, CLOSED_BY_CALL);
  }

  closedByUser(id: number): void {
    if (this.open.delete(id)) this.closed(id, CLOSED_DISMISSED);
  }

  actionByUser(id: number, key: string): void {
    if (key !== "default" || !this.open.has(id)) return;
    if (this.open.get(id)) {
      this.signal({
        path: NOTIFICATIONS.path,
        interface: NOTIFICATIONS.interface,
        member: "ActionInvoked",
        signature: "us",
        body: [id, key],
      });
    }
    this.closedByUser(id);
  }

  private closed(id: number, reason: number): void {
    this.signal({
      path: NOTIFICATIONS.path,
      interface: NOTIFICATIONS.interface,
      member: "NotificationClosed",
      signature: "uu",
      body: [id, reason],
    });
  }
}

function badArgs(member: string, signature: string): HandlerResult {
  return {
    error: "org.freedesktop.DBus.Error.InvalidArgs",
    message: `${member} takes (${signature})`,
  };
}
