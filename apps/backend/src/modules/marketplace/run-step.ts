import { spawn } from "child_process";
import { StringDecoder } from "string_decoder";

export const LOG_TAIL_BYTES = 64 * 1024;

export interface StepResult {
  ok: boolean;
  reason?: string;
  timedOut?: boolean;
  stopped?: boolean;
  output: string;
}

export interface StepOptions {
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
  onStdout?: (chunk: Buffer) => boolean;
}

export function runStep(command: readonly string[], options: StepOptions): Promise<StepResult> {
  return new Promise((resolve) => {
    let tail = Buffer.alloc(0);
    const keep = (chunk: Buffer) => {
      tail = Buffer.concat([tail, chunk]);
      if (tail.length > LOG_TAIL_BYTES) {
        tail = tail.subarray(tail.length - LOG_TAIL_BYTES);
      }
    };
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(command[0], command.slice(1), {
        cwd: options.cwd,
        env: options.env,
        detached: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (err) {
      resolve({ ok: false, reason: (err as Error).message, output: "" });
      return;
    }
    let timedOut = false;
    let stopped = false;
    const killGroup = () => {
      try {
        if (child.pid) process.kill(-child.pid, "SIGKILL");
      } catch {
        // already gone
      }
    };
    const { onStdout } = options;
    child.stdout?.on(
      "data",
      onStdout
        ? (chunk: Buffer) => {
            if (stopped) return;
            if (!onStdout(chunk)) {
              stopped = true;
              killGroup();
            }
          }
        : keep,
    );
    child.stderr?.on("data", keep);
    const timer = setTimeout(() => {
      timedOut = true;
      killGroup();
    }, options.timeoutMs);

    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        ok: false,
        reason: err.message,
        output: tail.toString("utf8"),
      });
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      killGroup();
      const output = tail.toString("utf8");
      if (stopped) {
        resolve({ ok: true, stopped: true, output });
      } else if (timedOut) {
        resolve({
          ok: false,
          timedOut: true,
          reason: `${command.join(" ")} took longer than ${Math.round(options.timeoutMs / 1000)} s`,
          output,
        });
      } else if (code === 0) {
        resolve({ ok: true, output });
      } else {
        resolve({
          ok: false,
          reason: `${command.join(" ")} exited with ${code ?? signal}`,
          output,
        });
      }
    });
  });
}

export const MAX_LINE_LENGTH = 64 * 1024;

export function eachLine(onLine: (line: string) => void): {
  onStdout: (chunk: Buffer) => boolean;
  end: () => void;
} {
  const decoder = new StringDecoder("utf8");
  let partial = "";
  return {
    onStdout: (chunk) => {
      const lines = (partial + decoder.write(chunk)).split("\n");
      partial = lines.pop() ?? "";
      for (const line of lines) onLine(line);
      return partial.length <= MAX_LINE_LENGTH;
    },
    end: () => {
      const last = partial + decoder.end();
      partial = "";
      if (last !== "") onLine(last);
    },
  };
}
