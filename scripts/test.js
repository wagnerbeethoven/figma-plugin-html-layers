const esbuild = require("esbuild");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, ".tmp-tests");
const outfile = path.join(outDir, "core.test.cjs");

fs.mkdirSync(outDir, { recursive: true });

esbuild.buildSync({
  entryPoints: [path.join(root, "tests", "core.test.ts")],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  outfile,
  sourcemap: "inline",
  external: ["node:test", "node:assert/strict"]
});

esbuild.buildSync({
  entryPoints: [path.join(root, "src", "shared", "i18n.ts")],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node20",
  outfile: path.join(outDir, "i18n.cjs")
});

const result = spawnSync(process.execPath, ["--test", outfile, path.join(root, "tests", "backend.test.cjs"), path.join(root, "tests", "ui.test.cjs"), path.join(root, "tests", "ui-flow.test.cjs")], {
  cwd: root,
  stdio: "inherit"
});

process.exit(result.status ?? 1);
