import { decodeFileText, type SystemHandle } from "@imbatranim/ui";

/** The text of a subtitle file. The server's text has lost the bytes that are not UTF-8, so an old file is read again as bytes. */
export async function readSubtitles(
  { http, fs }: Pick<SystemHandle, "http" | "fs">,
  root: string,
  path: string,
): Promise<string> {
  const res = await http.get<{ content: string; utf8?: boolean }>("/files/content", { params: { root, path } });
  const { content, utf8 = true } = res.data;
  if (utf8) return content;
  const bytes = await fs.read(root, path).catch(() => null);
  return bytes === null ? content : decodeFileText(bytes).text;
}
