// Render scanPath() results as a terminal report, JSON, or SARIF. No detection here.
import { SEVERITY_ORDER } from "./detect.js";
import { relative } from "node:path";

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code, s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const COLORS = { critical: 31, high: 31, medium: 33, low: 90, info: 90 };
const MARK = { critical: "✗", high: "✗", medium: "⚠", low: "·", info: "·" };

const rel = (f) => { try { return relative(process.cwd(), f) || f; } catch { return f; } };

export function formatReport(items, { failOn = "high", baseline = null } = {}) {
  const withFindings = items.filter((i) => i.findings.length);
  const total = items.reduce((n, i) => n + i.findings.length, 0);
  const lines = [`${c("1", "agentfrisk")} — ${items.length} instruction file${items.length === 1 ? "" : "s"}, ${total} finding${total === 1 ? "" : "s"}`];

  for (const i of items.filter((x) => x.error)) lines.push(`  ${c("90", "· could not read " + sanitize(rel(i.file)) + ": " + sanitize(i.error))}`);

  if (!total) { lines.push(`  ${c("32", "✓")} no poisoned instructions, hidden text, or secret-exfil directives`); return lines.join("\n"); }

  for (const i of withFindings) {
    lines.push(`  ${c("36", sanitize(rel(i.file)))}`);
    for (const f of i.findings) {
      const muted = baseline && baseline.has(f.fingerprint);
      const tag = (muted ? c("90", " (baselined)") : "") + (f.source === "ai" ? c("35", " [ai]") : "");
      lines.push(`    ${c(muted ? "90" : COLORS[f.severity], MARK[f.severity] + " " + f.severity.padEnd(8))}  ${sanitize(f.message)}${tag}`);
      if (f.evidence && !muted) lines.push(`        ${c("90", "↳ " + truncate(f.evidence, 96))}`);
    }
  }

  const blocking = countBlocking(items, failOn, baseline);
  lines.push("");
  lines.push(blocking ? c("31", `${blocking} finding${blocking === 1 ? "" : "s"} at or above "${failOn}" — do not load these files into an agent until reviewed.`)
                      : c("33", `No new finding reached "${failOn}".`));
  return lines.join("\n");
}

export function countBlocking(items, failOn = "high", baseline = null) {
  let n = 0;
  for (const i of items) for (const f of i.findings) if (SEVERITY_ORDER[f.severity] >= SEVERITY_ORDER[failOn] && !(baseline && baseline.has(f.fingerprint))) n++;
  return n;
}

const SARIF_LEVEL = { critical: "error", high: "error", medium: "warning", low: "note", info: "note" };
export function formatSarif(items) {
  const results = [];
  for (const i of items) for (const f of i.findings) results.push({
    ruleId: `agentfrisk/${f.category}`,
    level: SARIF_LEVEL[f.severity] || "warning",
    message: { text: sanitize(f.message) },
    partialFingerprints: { agentfrisk: f.fingerprint },
    locations: [{ physicalLocation: { artifactLocation: { uri: sanitize(rel(i.file)) } } }],
  });
  return JSON.stringify({ version: "2.1.0", $schema: "https://json.schemastore.org/sarif-2.1.0.json", runs: [{ tool: { driver: { name: "agentfrisk", informationUri: "https://github.com/ryanda9910/agentfrisk", rules: [] } }, results }] }, null, 2);
}

function truncate(s, n) { s = sanitize(String(s)); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
function sanitize(s) {
  return String(s).replace(/[\u0000-\u001F\u007F-\u009F]/g, "").replace(/[\u200B-\u200F\u2060\uFEFF\u202A-\u202E\u2066-\u2069]/gu, "\u00B7");
}
