import readline from "node:readline";

/** Asks scripts/bench/rendering-agent.mjs, which starts the programs under test and reads what they used. */
export class Agent {
  #child;
  #waiting = new Map();
  #next = 1;

  constructor(child) {
    this.#child = child;
    child.stdin.on("error", () => undefined);
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      const { id, value, error } = JSON.parse(line);
      const { resolve, reject } = this.#waiting.get(id);
      this.#waiting.delete(id);
      if (error) reject(new Error(`the benchmark's agent: ${error}`));
      else resolve(value);
    });
    child.on("exit", () => {
      for (const { reject } of this.#waiting.values()) reject(new Error("the benchmark's agent ended"));
      this.#waiting.clear();
    });
  }

  get pid() {
    return this.#child.pid;
  }

  ask(command, args = {}) {
    if (this.#child.exitCode !== null) return Promise.reject(new Error("the benchmark's agent ended"));
    const id = this.#next++;
    return new Promise((resolve, reject) => {
      this.#waiting.set(id, { resolve, reject });
      this.#child.stdin.write(`${JSON.stringify({ id, command, ...args })}\n`);
    });
  }

  kill() {
    this.#child.kill();
  }
}
