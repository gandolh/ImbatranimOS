import type { StepResult } from "./run-step";

/** Why a git command that reads `repo` failed, in a sentence for a person. The command itself belongs to the log. */
export function fetchFailure(label: string, result: StepResult, repo: string): string {
  if (result.timedOut) return `${label} from ${repo} took too long. Try again later.`;
  const lines = result.output.trim().split("\n");
  const last = lines[lines.length - 1]?.trim().slice(0, 300);
  if (
    /could not read Username|terminal prompts disabled|repository not found|does not appear to be a git repository/i.test(
      result.output,
    )
  ) {
    return `${repo} was not found, or it is private. Only public repositories can be installed.`;
  }
  return `${label} from ${repo} failed: ${last || result.reason || "git failed"}`;
}
