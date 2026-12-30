import { fetchFailure } from "./fetch-failure";
import type { StepResult } from "./run-step";

const REPO = "https://example.com/o/r";

function failed(output: string, more: Partial<StepResult> = {}): StepResult {
  return { ok: false, reason: "git fetch -q exited with 128", output, ...more };
}

describe("fetchFailure", () => {
  it("says a command that ran past its deadline took too long, whatever it printed", () => {
    expect(fetchFailure("Fetching the source", failed("remote: Counting", { timedOut: true }), REPO)).toBe(
      "Fetching the source from https://example.com/o/r took too long. Try again later.",
    );
  });

  it.each([
    "fatal: could not read Username for 'https://example.com': terminal prompts disabled\n",
    "remote: Repository not found.\nfatal: repository 'https://example.com/o/r/' not found\n",
    "fatal: '/no/such' does not appear to be a git repository\nfatal: Could not read from remote repository.\n",
  ])("says a private or missing repository is not there", (output) => {
    expect(fetchFailure("Fetching the source", failed(output), REPO)).toBe(
      "https://example.com/o/r was not found, or it is private. Only public repositories can be installed.",
    );
  });

  it("ends with git's last line when the server does not answer", () => {
    const output =
      "warning: slow\nfatal: unable to access 'https://example.com/o/r/': Failed to connect to example.com\n";
    expect(fetchFailure("Fetching the source", failed(output), REPO)).toBe(
      "Fetching the source from https://example.com/o/r failed: fatal: unable to access 'https://example.com/o/r/': Failed to connect to example.com",
    );
  });

  it("ends with git's last line when the commit is not there", () => {
    const output = "fatal: remote error: upload-pack: not our ref ffffffff\n";
    expect(fetchFailure("Fetching the source", failed(output), REPO)).toBe(
      "Fetching the source from https://example.com/o/r failed: fatal: remote error: upload-pack: not our ref ffffffff",
    );
  });

  it("falls back to the reason of a command without any output, and to git failed without one", () => {
    expect(fetchFailure("git init", failed("", { reason: "spawn git ENOENT" }), REPO)).toBe(
      "git init from https://example.com/o/r failed: spawn git ENOENT",
    );
    expect(fetchFailure("git init", failed("\n", { reason: undefined }), REPO)).toBe(
      "git init from https://example.com/o/r failed: git failed",
    );
  });
});
