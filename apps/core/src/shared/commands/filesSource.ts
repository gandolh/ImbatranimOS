import { api } from "../../lib/axios";
import { openApp } from "../intents/openApp";
import { launcherApp, useDesktopFolderStore } from "../components/desktop/desktopFolder";
import { getEnabledApps } from "../registry/enabledApps";
import type { CommandSource, CommandItem } from "./CommandSourcesRegistry";

const GROUP = "Files";
const SEARCH_ROOT = "home";

type SearchHit = {
  name: string;
  path: string;
  type: "file" | "directory";
};

type SearchResponse = {
  items: SearchHit[];
  truncated: boolean;
};

function encodeId(hit: SearchHit): string {
  return `file:${SEARCH_ROOT}:${hit.type}:${hit.path}`;
}

/** The file or folder a result stands for. */
export function decodeId(id: string): { root: string; type: string; path: string } {
  const rest = id.slice("file:".length);
  const firstColon = rest.indexOf(":");
  const root = rest.slice(0, firstColon);
  const afterRoot = rest.slice(firstColon + 1);
  const secondColon = afterRoot.indexOf(":");
  const type = afterRoot.slice(0, secondColon);
  const path = afterRoot.slice(secondColon + 1);
  return { root, type, path };
}

/**
 * Whether the desktop hides this file. It knows the launchers that lie straight in its folder, by their path. One it hasn't
 * read, and any other file, isn't hidden.
 */
function isHiddenLauncher(path: string): boolean {
  const { launchers } = useDesktopFolderStore.getState();
  return path in launchers && launcherApp(launchers[path], getEnabledApps()) === undefined;
}

/**
 * Command-palette source backed by the jailed backend FS search. Debounce is
 * handled by the palette input, so this stays a thin fetch. Any failure returns
 * [] so a down/erroring backend just drops this source (existing behavior).
 */
export const filesSource: CommandSource = {
  group: GROUP,

  async search(query: string): Promise<CommandItem[]> {
    const q = query.trim();
    if (!q) return [];
    try {
      const { data } = await api.get<SearchResponse>("/files/search", {
        params: { root: SEARCH_ROOT, query: q },
      });
      return data.items
        .filter((hit) => !isHiddenLauncher(hit.path))
        .map((hit) => ({
          id: encodeId(hit),
          label: hit.name,
          subtitle: hit.path,
          group: GROUP,
        }));
    } catch {
      return [];
    }
  },

  activate(item: CommandItem): void {
    const { root, type, path } = decodeId(item.id);
    const dir = type === "directory" ? path : path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    openApp("file-manager", { navigatePath: dir, root });
  },
};
