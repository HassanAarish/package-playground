import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// The playground keeps one .env at its root, for both apps. Loaded here (not with
// `--env-file`) because `node --watch` fails when that file doesn't exist.
// Variables already set in the shell win. Import this module first.
const rootEnv = fileURLToPath(new URL("../../../.env", import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
