import type { SystemData, SystemHttp } from "./system";

export type CommandItem = {
  id: string;
  label: string;
  subtitle?: string;
  group: string;
};

export type CommandSourceContext = { http: SystemHttp; data?: SystemData };

export type CommandSource = {
  group: string;
  search(query: string, ctx: CommandSourceContext): Promise<CommandItem[]>;
  activate(item: CommandItem): void;
};
