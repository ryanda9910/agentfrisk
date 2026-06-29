// Find agent instruction files in a directory tree, and scan each. These are the
// files coding agents load and obey: skills, rules, and instruction docs.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, basename, sep } from "node:path";
import { scanText } from "./detect.js";

const EXACT = new Set([
  "AGENTS.md", "CLAUDE.md", "GEMINI.md", "SKILL.md",
  ".cursorrules", ".windsurfrules", ".clinerules", "copilot-instructions.md",
]);
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next", "vendor", ".venv"]);

function isInstructionFile(path) {
  const b = basename(path);
  if (EXACT.has(b)) return true;
  const p = sep + path.split(sep).join(sep) + sep;
  // skills live under .claude/skills/**, cursor rules under .cursor/rules/**
  if (/[\\/]\.claude[\\/]skills[\\/].*\.(md|markdown)$/i.test(path)) return true;
  if (/[\\/]\.cursor[\\/]rules[\\/].*\.(md|mdc)$/i.test(path)) return true;
  return false;
}

export function findInstructionFiles(root, { maxFiles = 2000 } = {}) {
  const out = [];
  const walk = (dir) => {
    if (out.length >= maxFiles) return;
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(full); }
      else if (e.isFile() && isInstructionFile(full)) out.push(full);
    }
  };
  const st = (() => { try { return statSync(root); } catch { return null; } })();
  if (!st) throw new Error(`no such path: ${root}`);
  if (st.isFile()) return [root];
  walk(root);
  return out;
}

// Scan a directory (or a single file). Returns [{ file, findings }].
export function scanPath(root, opts) {
  const files = findInstructionFiles(root, opts);
  return files.map((file) => {
    let text;
    try { text = readFileSync(file, "utf8"); } catch (e) { return { file, error: e.message, findings: [] }; }
    return { file, findings: scanText(file, text) };
  });
}
