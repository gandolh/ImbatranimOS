import { TERMINAL } from "./apps.mjs";

/** The desktop under test, wherever it runs: what its backend and its apps are started with, and how it is read. */
export class Place {
  agent = null;

  /**
   * `dir` is where our files lie as the desktop sees them, `run` the mark its processes carry, `path` where apps are
   * found, `places` the cgroup's folders, and `backend` its command, its folder and what only this place has to set.
   */
  constructor({ dir, port, run, path, places, backend }) {
    Object.assign(this, { dir, port, run, path, places, backend });
    this.runtimeDir = this.inside("run");
  }

  inside(name) {
    return `${this.dir}/${name}`;
  }

  get url() {
    return `http://${this.backend.host}:${this.port}`;
  }

  async startBackend() {
    this.freshHome();
    const env = {
      HOME: this.inside("home"),
      NODE_ENV: "production",
      PORT: String(this.port),
      FRONTEND_URL: this.url,
      BROWSER_PROXY_PORT: null,
      STATIC_ROOT: this.inside("public"),
      DB_PATH: this.inside("home/data/db.sqlite"),
      NOTES_DIR: this.inside("home/notes"),
      CONFIGS_DIR: this.inside("home/configs"),
      XDG_RUNTIME_DIR: this.runtimeDir,
      WAYLAND_HOST_BIN: this.inside("imbatranim-wayland-host"),
      BENCH_RUN: this.run,
      ...this.backend.env,
    };
    const { argv, cwd } = this.backend;
    return this.agent.ask("start", { name: "backend", argv, env, cwd, log: this.inside("logs/backend.log") });
  }

  startApp({ app, argv }, session) {
    const env = {
      HOME: this.inside("home"),
      XDG_RUNTIME_DIR: this.runtimeDir,
      WAYLAND_DISPLAY: `wayland-${session}`,
      DISPLAY: null,
      PATH: this.path,
      PS1: TERMINAL.prompt,
      BENCH_APP: app,
      BENCH_RUN: this.run,
    };
    const after = `${this.runtimeDir}/wayland-${session}`;
    return this.agent.ask("start", {
      name: app,
      argv,
      env,
      cwd: this.inside("home"),
      log: this.inside(`logs/${app}.log`),
      after,
    });
  }

  read(edge) {
    return this.agent.ask("read", { edge, runtimeDir: this.runtimeDir, places: this.places });
  }

  stopAll() {
    return this.agent.ask("stopAll", { run: this.run });
  }
}
