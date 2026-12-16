import { mkdirSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

// Keep esbuild's temporary files inside the project. On some Windows hosts the
// system temp directory denies the post-build cleanup, which makes Vite fail
// after compiling successfully. Using a project-local temp directory works on
// Windows and Linux/Vercel.
const root = path.resolve(process.cwd());
const tmp = path.join(root, ".tmp");
mkdirSync(tmp, { recursive: true });

const vite = path.join(root, "node_modules", "vite", "bin", "vite.js");
const result = spawnSync(process.execPath, [vite, "build", ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit",
  env: {
    ...process.env,
    TEMP: tmp,
    TMP: tmp,
    TMPDIR: tmp,
  },
});

process.exit(result.status ?? 1);
