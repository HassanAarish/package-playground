// npm run dev: starts the API and the web app together, with each line prefixed by its name.
// Ctrl+C stops both.
import { spawn } from "node:child_process";

const apps = [
  { name: "api", color: "\x1b[36m", workspace: "apps/api" },
  { name: "web", color: "\x1b[35m", workspace: "apps/web" },
];

const children = apps.map(({ name, color, workspace }) => {
  const child = spawn("npm", ["run", "dev", "-w", workspace], { stdio: ["ignore", "pipe", "pipe"], env: process.env });
  const prefix = `${color}${name.padEnd(3)}\x1b[0m │ `;
  const print = (stream) => (chunk) => {
    for (const line of chunk.toString().split("\n")) if (line.trim()) stream.write(prefix + line + "\n");
  };
  child.stdout.on("data", print(process.stdout));
  child.stderr.on("data", print(process.stderr));
  child.on("exit", (code) => {
    if (code) console.error(`${prefix}stopped with exit code ${code}`);
    stop(code ?? 0);
  });
  return child;
});

let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill("SIGTERM");
  process.exitCode = code;
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
