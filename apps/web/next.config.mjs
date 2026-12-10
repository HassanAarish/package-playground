import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The playground keeps one .env at its root, for both apps. Next.js only reads .env files
// next to this config, so load the root one here. Variables already set win.
const rootEnv = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

/** @type {import("next").NextConfig} */
const config = {};

export default config;
