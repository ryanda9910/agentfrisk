#!/usr/bin/env node
// agentfrisk — frisk agent skill / rules files for poisoned instructions.
import { readFileSync, writeFileSync } from "node:fs";
import { scanPath } from "../src/scan.js";
import { formatReport, formatSarif, countBlocking } from "../src/report.js";

const VERSION = "0.1.0";
const HELP = `agentfrisk ${VERSION} — frisk agent skill / rules files for poisoned instructions

USAGE
  agentfrisk [path]            scan a directory (default: current directory) or a single file

WHAT IT SCANS
  Claude Code skills (.claude/skills/**/*.md, SKILL.md), AGENTS.md, CLAUDE.md, GEMINI.md,
  Cursor rules (.cursorrules, .cursor/rules/**), .windsurfrules, .clinerules,
  .github/copilot-instructions.md — the files a coding agent loads and obeys.

OPTIONS
  --json               machine-readable output
  --sarif              SARIF 2.1.0 output for GitHub code scanning
  --baseline <file>    suppress findings listed in this baseline (fail only on new ones)
  --write-baseline <f> write current findings to a baseline file and exit
  --fail-on <sev>      exit non-zero at/above this severity (default: high)
  --no-color
  -h, --help / -v, --version

EXIT CODE
  0  clean   1  blocking finding   2  usage error`;

function parseArgs(argv) {
  const o = { failOn: "high", path: "." };
  let gotPath = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") o.json = true;
    else if (a === "--sarif") o.sarif = true;
    else if (a === "--no-color") process.env.NO_COLOR = "1";
    else if (a === "--baseline") o.baselineFile = argv[++i];
    else if (a === "--write-baseline") o.writeBaseline = argv[++i];
    else if (a === "--fail-on") o.failOn = argv[++i];
    else if (a === "-h" || a === "--help") o.help = true;
    else if (a === "-v" || a === "--version") o.version = true;
    else if (a.startsWith("-")) { o.error = `unknown option: ${a}`; return o; }
    else if (!gotPath) { o.path = a; gotPath = true; }
  }
  return o;
}

function loadBaseline(file) { const p = JSON.parse(readFileSync(file, "utf8")); return new Set(Array.isArray(p) ? p : p.fingerprints || []); }

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { console.log(HELP); return 0; }
  if (o.version) { console.log(VERSION); return 0; }
  if (o.error) { console.error(o.error + "\n\n" + HELP); return 2; }
  if (!["critical", "high", "medium", "low", "info"].includes(o.failOn)) { console.error("--fail-on must be one of: critical high medium low info"); return 2; }

  let baseline = null;
  if (o.baselineFile) { try { baseline = loadBaseline(o.baselineFile); } catch (e) { console.error(`agentfrisk: could not read baseline ${o.baselineFile}: ${e.message}`); return 2; } }

  let items;
  try { items = scanPath(o.path); } catch (e) { console.error(`agentfrisk: ${e.message}`); return 2; }

  if (o.writeBaseline) {
    const fps = [...new Set(items.flatMap((i) => i.findings.map((f) => f.fingerprint)))];
    writeFileSync(o.writeBaseline, JSON.stringify({ generated: "agentfrisk", fingerprints: fps }, null, 2) + "\n");
    console.log(`wrote ${fps.length} fingerprint(s) to ${o.writeBaseline}`);
    return 0;
  }

  if (o.sarif) console.log(formatSarif(items));
  else if (o.json) console.log(JSON.stringify({ files: items }, null, 2));
  else console.log(formatReport(items, { failOn: o.failOn, baseline }));

  return countBlocking(items, o.failOn, baseline) ? 1 : 0;
}

process.exit(main());
