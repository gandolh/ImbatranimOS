import * as fs from "fs/promises";
import * as os from "os";
import { join } from "path";

const mockExeca = jest.fn();
jest.mock("execa", () => ({
  __esModule: true,
  execa: mockExeca,
}));

import { GitService } from "./git.service";
import { FilesService } from "../files/files.service";

type ExecaOpts = {
  shell?: boolean;
  cwd?: string;
  timeout?: number;
  maxBuffer?: number;
  env?: Record<string, string>;
};
type ExecaCall = [string, string[], ExecaOpts];

const calls = (): ExecaCall[] => mockExeca.mock.calls as ExecaCall[];

describe("GitService.exec (execa contract — no shell, array args)", () => {
  let service: GitService;
  let jail: string;
  const prevEnv = process.env.FILES_ROOT;

  beforeEach(async () => {
    jail = await fs.mkdtemp(join(os.tmpdir(), "imb-git-exec-"));
    process.env.FILES_ROOT = jail;
    mockExeca.mockReset();
    mockExeca.mockImplementation((_file: string, args: string[]) => {
      const stdout = args.includes("--show-toplevel") ? jail : "true";
      return Promise.resolve({ stdout, stderr: "", exitCode: 0 });
    });
    service = new GitService(new FilesService());
  });

  afterEach(async () => {
    process.env.FILES_ROOT = prevEnv;
    await fs.rm(jail, { recursive: true, force: true });
  });

  it('spawns "git" with an explicit array and never enables a shell', async () => {
    await service.exec("/some/repo", ["status", "--porcelain"]);

    expect(mockExeca).toHaveBeenCalledTimes(1);
    const [file, args, opts] = calls()[0];
    expect(file).toBe("git");
    expect(Array.isArray(args)).toBe(true);
    expect(args).toEqual(["status", "--porcelain"]);
    expect(opts.shell).toBe(false);
    expect(opts.cwd).toBe("/some/repo");
    expect(typeof opts.timeout).toBe("number");
    expect(typeof opts.maxBuffer).toBe("number");
    expect(opts.env?.GIT_LITERAL_PATHSPECS).toBe("1");
  });

  it("hands git the backend's environment without SETUP_TOKEN", async () => {
    process.env.SETUP_TOKEN = "test-secret";
    try {
      await service.exec("/some/repo", ["status", "--porcelain"]);
    } finally {
      delete process.env.SETUP_TOKEN;
    }
    const opts = calls()[0][2] as ExecaOpts & { extendEnv?: boolean };
    expect(opts.extendEnv).toBe(false);
    expect(opts.env?.SETUP_TOKEN).toBeUndefined();
    expect(opts.env?.PATH).toBe(process.env.PATH);
    expect(opts.env?.GIT_TERMINAL_PROMPT).toBe("0");
  });

  it("stage passes pathspecs after a `--` separator, even a `-`-leading one", async () => {
    const { entries } = await service.stage("home", ["-rf", "a.txt"], "");
    expect(Array.isArray(entries)).toBe(true);

    const addCall = calls().find((c) => c[1].includes("add"));
    expect(addCall).toBeDefined();
    const args = addCall![1];
    expect(args).toContain("--");
    expect(args.indexOf("--")).toBeLessThan(args.indexOf("-rf"));
    expect(args.indexOf("--")).toBeLessThan(args.indexOf("a.txt"));
    for (const call of calls()) {
      expect(typeof call[0]).toBe("string");
      expect(Array.isArray(call[1])).toBe(true);
    }
  });

  it("commit passes the message as a single `-m <msg>` array element", async () => {
    await service.commit("home", "hello; rm -rf ~", "");
    const commitCall = calls().find((c) => c[1].includes("commit"));
    expect(commitCall).toBeDefined();
    const args = commitCall![1];
    const mIdx = args.indexOf("-m");
    expect(mIdx).toBeGreaterThan(-1);
    expect(args[mIdx + 1]).toBe("hello; rm -rf ~");
  });
});
