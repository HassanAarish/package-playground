// npm run dev: starts the API and the web app together, with each line prefixed by its name.
// Ctrl+C stops both.
import { spawn } from "node:child_process";

const windows = process.platform === "win32";

const apps = [
  { name: "api", color: "\x1b[36m", workspace: "apps/api" },
  { name: "web", color: "\x1b[35m", workspace: "apps/web" },
];

/** Prints whole lines only: a line split across two chunks of output is printed once, complete. */
function linePrinter(stream, prefix) {
  let partial = "";
  return {
    write(chunk) {
      const lines = (partial + chunk.toString()).split("\n");
      partial = lines.pop();
      for (const line of lines) if (line.trim()) stream.write(prefix + line + "\n");
    },
    flush() {
      if (partial.trim()) stream.write(prefix + partial + "\n");
      partial = "";
    },
  };
}

const children = apps.map(({ name, color, workspace }) => {
  const prefix = `${color}${name.padEnd(3)}\x1b[0m │ `;
  // On Windows, npm is npm.cmd, which needs a shell to run. Elsewhere each app gets its own
  // process group, so stopping it also stops what npm started (such as the Next.js server).
  const child = spawn("npm", ["run", "dev", "-w", workspace], {
    stdio: ["ignore", "pipe", "pipe"],
    env: process.env,
    shell: windows,
    detached: !windows,
  });
  const out = linePrinter(process.stdout, prefix);
  const err = linePrinter(process.stderr, prefix);
  child.stdout.on("data", (chunk) => out.write(chunk));
  child.stderr.on("data", (chunk) => err.write(chunk));
  child.on("error", (error) => {
    console.error(`${prefix}couldn't start: ${error.message}`);
    stop(1);
  });
  child.on("exit", (code) => {
    out.flush();
    err.flush();
    if (code) console.error(`${prefix}stopped with exit code ${code}`);
    stop(code ?? 0);
  });
  return child;
});

let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      if (windows) child.kill("SIGTERM");
      else process.kill(-child.pid, "SIGTERM"); // the whole group: npm and everything it started
    } catch {
      // Already stopped.
    }
  }
  process.exitCode = code;
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
