/**
 * npm run test:rules: starts the Firestore emulator (demo project, offline) and runs scripts/test-rules.ts in it.
 * Uses a portable Java 21 from .tools/jdk-* when present (the emulator needs Java 21+), otherwise Java on PATH.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const env = { ...process.env };
const tools = join(root, ".tools");
const jdk = existsSync(tools) && readdirSync(tools).find((d) => d.startsWith("jdk-"));
if (jdk) {
  env.JAVA_HOME = join(tools, jdk);
  env.PATH = join(env.JAVA_HOME, "bin") + delimiter + (env.PATH ?? env.Path ?? "");
  delete env.Path;
}
const r = spawnSync(`npx firebase emulators:exec --only firestore --project demo-tidewell "node scripts/test-rules.ts"`, {
  cwd: root, env, stdio: "inherit", shell: true,
});
process.exit(r.status ?? 1);
