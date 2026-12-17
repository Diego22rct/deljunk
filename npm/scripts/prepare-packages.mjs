#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const npmSrcDir = path.join(repoRoot, "npm/devclean");
const platformsPath = path.join(npmSrcDir, "platforms.json");
const basePkgPath = path.join(npmSrcDir, "package.json");

function parseArgs(argv) {
  const opts = { version: null, artifacts: null, localWin32: null, out: path.join(repoRoot, "dist/npm") };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--version" && argv[i + 1]) {
      opts.version = argv[++i].replace(/^v/, "");
    } else if (arg === "--artifacts" && argv[i + 1]) {
      opts.artifacts = path.resolve(argv[++i]);
    } else if (arg === "--local-win32" && argv[i + 1]) {
      opts.localWin32 = path.resolve(argv[++i]);
    } else if (arg === "--out" && argv[i + 1]) {
      opts.out = path.resolve(argv[++i]);
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }
  return opts;
}

function resolveBinary(entry, opts) {
  if (entry.os === "win32" && entry.cpu === "x64" && opts.localWin32) {
    if (!fs.existsSync(opts.localWin32)) {
      throw new Error(`Local win32 binary not found: ${opts.localWin32}`);
    }
    return opts.localWin32;
  }
  if (!opts.artifacts) {
    return null;
  }
  const binName = path.basename(entry.bin);
  const candidate = path.join(opts.artifacts, entry.target, binName);
  if (!fs.existsSync(candidate)) {
    throw new Error(`Missing binary for ${entry.pkg} (${entry.target}): expected ${candidate}`);
  }
  return candidate;
}

const opts = parseArgs(process.argv.slice(2));
if (!opts.artifacts && !opts.localWin32) {
  throw new Error("Provide either --artifacts <dir> or --local-win32 <path>");
}

const platforms = JSON.parse(fs.readFileSync(platformsPath, "utf8"));
const basePkg = JSON.parse(fs.readFileSync(basePkgPath, "utf8"));
const version = opts.version ?? basePkg.version;
if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  throw new Error(`Invalid semver version: "${version}"`);
}

fs.rmSync(opts.out, { recursive: true, force: true });
fs.mkdirSync(opts.out, { recursive: true });

const licenseSrc = path.join(repoRoot, "LICENSE");
const readmeSrc = path.join(repoRoot, "README.md");

for (const entry of platforms) {
  const binSrc = resolveBinary(entry, opts);
  if (!binSrc) continue;

  const pkgDir = path.join(opts.out, entry.pkg);
  const binDest = path.join(pkgDir, entry.bin);
  fs.mkdirSync(path.dirname(binDest), { recursive: true });
  fs.copyFileSync(binSrc, binDest);
  if (entry.os !== "win32") {
    fs.chmodSync(binDest, 0o755);
  }

  const pkgJson = {
    name: entry.pkg,
    version,
    description: `Platform binary (${entry.os}-${entry.cpu}) for devclean`,
    license: basePkg.license,
    repository: basePkg.repository,
    os: [entry.os],
    cpu: [entry.cpu],
    files: ["bin/"],
    preferUnplugged: true,
  };
  fs.writeFileSync(path.join(pkgDir, "package.json"), JSON.stringify(pkgJson, null, 2) + "\n");
  fs.copyFileSync(licenseSrc, path.join(pkgDir, "LICENSE"));
  fs.writeFileSync(
    path.join(pkgDir, "README.md"),
    `# ${entry.pkg}\n\nPlatform-specific binary for [${basePkg.name}](https://www.npmjs.com/package/${basePkg.name}). Install \`${basePkg.name}\` instead.\n`
  );
  console.log(`Prepared ${entry.pkg}@${version} -> ${pkgDir}`);
}

const mainDir = path.join(opts.out, basePkg.name);
fs.mkdirSync(path.join(mainDir, "bin"), { recursive: true });
fs.copyFileSync(path.join(npmSrcDir, "bin/devclean.js"), path.join(mainDir, "bin/devclean.js"));
fs.chmodSync(path.join(mainDir, "bin/devclean.js"), 0o755);
fs.copyFileSync(platformsPath, path.join(mainDir, "platforms.json"));
fs.copyFileSync(readmeSrc, path.join(mainDir, "README.md"));
fs.copyFileSync(licenseSrc, path.join(mainDir, "LICENSE"));

const syncedPkg = {
  ...basePkg,
  version,
  optionalDependencies: Object.fromEntries(platforms.map((p) => [p.pkg, version])),
};
fs.writeFileSync(path.join(mainDir, "package.json"), JSON.stringify(syncedPkg, null, 2) + "\n");
console.log(`Prepared ${basePkg.name}@${version} -> ${mainDir}`);
