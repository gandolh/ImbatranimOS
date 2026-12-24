const TEXT = "text-x-generic";
const SCRIPT = "text-x-script";
const IMAGE = "image-x-generic";
const ARCHIVE = "package-x-generic";
const AUDIO = "audio-x-generic";
const VIDEO = "video-x-generic";
const DOCUMENT = "x-office-document";
const SHEET = "x-office-spreadsheet";
const SLIDES = "x-office-presentation";
const OFFICE = "application-vnd.openxmlformats-officedocument";

/**
 * The icon names of a file by its extension: its exact type, by the name icon themes have for it, then the general one.
 * WebP has the general one only: Fluent and WhiteSur draw `image-webp` at large sizes alone, so in a list it would be
 * the one full-colour sheet among line drawings.
 */
const BY_EXTENSION: Record<string, readonly string[]> = {
  txt: ["text-plain", TEXT],
  md: ["text-markdown", TEXT],
  log: ["text-x-log", TEXT],
  pdf: ["application-pdf", DOCUMENT],
  docx: [`${OFFICE}.wordprocessingml.document`, DOCUMENT],
  xlsx: [`${OFFICE}.spreadsheetml.sheet`, SHEET],
  xls: ["application-vnd.ms-excel", SHEET],
  pptx: [`${OFFICE}.presentationml.presentation`, SLIDES],
  ppt: ["application-vnd.ms-powerpoint", SLIDES],
  png: ["image-png", IMAGE],
  jpg: ["image-jpeg", IMAGE],
  jpeg: ["image-jpeg", IMAGE],
  gif: ["image-gif", IMAGE],
  svg: ["image-svg+xml", IMAGE],
  webp: [IMAGE],
  zip: ["application-zip", ARCHIVE],
  tar: ["application-x-tar", ARCHIVE],
  gz: ["application-gzip", ARCHIVE],
  bz2: ["application-x-bzip", ARCHIVE],
  "7z": ["application-x-7z-compressed", ARCHIVE],
  ts: ["application-typescript", SCRIPT],
  tsx: ["application-typescript", SCRIPT],
  js: ["text-javascript", SCRIPT],
  jsx: ["text-javascript", SCRIPT],
  json: ["application-json", SCRIPT],
  py: ["text-x-python", SCRIPT],
  sh: ["application-x-shellscript", SCRIPT],
  css: ["text-css", SCRIPT],
  html: ["text-html", SCRIPT],
  mp3: ["audio-mpeg", AUDIO],
  wav: ["audio-x-wav", AUDIO],
  ogg: ["audio-x-vorbis+ogg", AUDIO],
  m4a: ["audio-mp4", AUDIO],
  flac: ["audio-flac", AUDIO],
  aac: ["audio-aac", AUDIO],
  mp4: ["video-mp4", VIDEO],
  m4v: ["video-mp4", VIDEO],
  webm: ["video-webm", VIDEO],
  mov: ["video-quicktime", VIDEO],
  ogv: ["video-x-theora+ogg", VIDEO],
};

const UNKNOWN: readonly string[] = ["application-octet-stream", TEXT];

const FOLDER: readonly string[] = ["folder", "inode-directory"];

/** The folders of a home that a theme draws with a sign of their own. */
const HOME_FOLDERS: Record<string, readonly string[]> = {
  Desktop: ["user-desktop", ...FOLDER],
  Documents: ["folder-documents", ...FOLDER],
  Downloads: ["folder-download", ...FOLDER],
  Music: ["folder-music", ...FOLDER],
  Pictures: ["folder-pictures", ...FOLDER],
  Videos: ["folder-videos", ...FOLDER],
};

/**
 * The names a file or folder's icon has in a Linux icon theme, in the order to
 * ask for them, by the freedesktop Icon Naming Specification: a file's come
 * from its extension, the exact type first and the general one after it.
 * `path` is the one inside its root (`notes/plan.md`): a folder called `Music`
 * is the music folder at the top of the home, and a plain one anywhere else.
 *
 * `system.appearance.fileIconUrl` takes them.
 */
export function fileIconNames(type: "file" | "directory", path: string): readonly string[] {
  if (type === "directory") return (Object.hasOwn(HOME_FOLDERS, path) && HOME_FOLDERS[path]) || FOLDER;
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  const extension = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  return (Object.hasOwn(BY_EXTENSION, extension) && BY_EXTENSION[extension]) || UNKNOWN;
}
