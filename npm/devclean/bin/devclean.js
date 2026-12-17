#!/usr/bin/env node
"use strict";

const { spawnSync } = require("node:child_process");
const platforms = require("../platforms.json");

const key = `${process.platform}-${process.arch}`;
const entry = platforms.find((p) => `${p.os}-${p.cpu}` === key);

if (!entry) {
  const supported = platforms.map((p) => `${p.os}-${p.cpu}`).join(", ");
  console.error(
    `devclean: unsupported platform "${key}". Supported platforms: ${supported}.\n` +
      "You can build from source with Cargo: cargo install --git https://github.com/Diego22rct/devclean.git"
  );
  process.exit(1);
}

let binPath;
try {
  binPath = require.resolve(`${entry.pkg}/${entry.bin}`);
} catch {
  console.error(
    `devclean: missing optional dependency "${entry.pkg}" for ${key}.\n` +
      "Try reinstalling without --omit=optional, or download a prebuilt binary from:\n" +
      "https://github.com/Diego22rct/devclean/releases"
  );
  process.exit(1);
}

const result = spawnSync(binPath, process.argv.slice(2), { stdio: "inherit" });
if (result.error) {
  console.error(`devclean: failed to launch ${binPath}: ${result.error.message}`);
  process.exit(1);
}
if (result.signal) {
  process.kill(process.pid, result.signal);
}
process.exit(result.status ?? 1);
