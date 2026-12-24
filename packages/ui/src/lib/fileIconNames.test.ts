import { describe, expect, it } from "vitest";
import { fileIconNames } from "./fileIconNames";

const ofFile = (path: string) => fileIconNames("file", path);

describe("fileIconNames", () => {
  it("gives a file its exact type first, then the general one", () => {
    const general = {
      "text-x-generic": ["txt", "md", "log"],
      "x-office-document": ["pdf", "docx"],
      "x-office-spreadsheet": ["xlsx", "xls"],
      "x-office-presentation": ["pptx", "ppt"],
      "image-x-generic": ["png", "jpg", "jpeg", "gif", "svg"],
      "package-x-generic": ["zip", "tar", "gz", "bz2", "7z"],
      "text-x-script": ["ts", "tsx", "js", "jsx", "json", "py", "sh", "css", "html"],
      "audio-x-generic": ["mp3", "wav", "ogg", "m4a", "flac", "aac"],
      "video-x-generic": ["mp4", "webm", "mov", "m4v", "ogv"],
    };
    for (const [last, extensions] of Object.entries(general))
      for (const ext of extensions) {
        const names = ofFile(`Papers/one.${ext}`);
        expect(names, ext).toHaveLength(2);
        expect(names[1], ext).toBe(last);
      }
    expect(ofFile("manual.pdf")).toEqual(["application-pdf", "x-office-document"]);
    expect(ofFile("drawing.svg")).toEqual(["image-svg+xml", "image-x-generic"]);
    expect(ofFile("page.html")).toEqual(["text-html", "text-x-script"]);
  });

  it("gives a WebP the general name alone, which both themes draw small", () => {
    expect(ofFile("photo.webp")).toEqual(["image-x-generic"]);
  });

  it("reads the last extension, in any case, of the file and not of its folder", () => {
    expect(ofFile("backup.tar.GZ")).toEqual(["application-gzip", "package-x-generic"]);
    expect(ofFile("notes.pdf/readme")).toEqual(["application-octet-stream", "text-x-generic"]);
  });

  it("calls a file with an extension it doesn't know, or none, an unknown one", () => {
    for (const path of ["data.bin", "LICENSE", ".zip", "a.constructor", "a."])
      expect(ofFile(path), path).toEqual(["application-octet-stream", "text-x-generic"]);
  });

  it("knows the home's own folders at the top of a root only", () => {
    expect(fileIconNames("directory", "Music")).toEqual(["folder-music", "folder", "inode-directory"]);
    expect(fileIconNames("directory", "Downloads")).toEqual(["folder-download", "folder", "inode-directory"]);
    for (const path of ["Projects/Music", "Music.pdf", "toString", "music"])
      expect(fileIconNames("directory", path), path).toEqual(["folder", "inode-directory"]);
  });
});
