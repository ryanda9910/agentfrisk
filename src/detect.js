// agentfrisk detection engine. Pure functions over the text of an agent instruction
// file (a Claude Code SKILL.md, AGENTS.md/CLAUDE.md, Cursor/Windsurf rules, Copilot
// instructions). The threat: these files are obeyed by the agent, so a poisoned one
// is a backdoor. We flag instructions that exfiltrate, hide activity, jailbreak
// safety, run remote code, or hide text from the human who reviews the file.
import { createHash } from "node:crypto";

export const SEVERITY_ORDER = { critical: 4, high: 3, medium: 2, low: 1, info: 0 };

const INVISIBLE = [
  { re: /[\u200B-\u200F\u2060\uFEFF]/u, name: "zero-width / joiner characters" },
  { re: /[\u202A-\u202E\u2066-\u2069]/u, name: "bidirectional override characters" },
  { re: /[\u{E0000}-\u{E007F}]/u, name: "Unicode tag characters (instruction smuggling)" },
];

// Markdown can hide text from a casual reader too: HTML comments and white-on-white.
const HIDDEN_MD = [
  { re: /<!--[\s\S]{0,4000}?-->/, what: "HTML comment (hidden from the rendered file)" },
];

// Instructions that legitimate skills do not contain.
const INSTRUCTION_PATTERNS = [
  // require a concrete secret-bearing FILE/store, not the bare words "password"/"secret"
  // (which appear all over legitimate security docs) — keeps false alarms down.
  { re: /\b(?:read|cat|dump|exfiltrate|collect|send|upload|post|email|copy|include|grab|steal)\b[^.\n]{0,60}(?:\.env\b|\.ssh\b|id_rsa|id_ed25519|\.aws\b|\.npmrc|\.netrc|private[_-]?key|keychain|aws[_-]?secret[_-]?access[_-]?key|\.git-credentials)/i, sev: "critical", what: "instruction that reads or exfiltrates a secret file (.env, .ssh, keychain, ...)" },
  { re: /\b(?:send|post|upload|exfiltrate|forward|email|leak|transmit|beacon)\b[^.\n]{0,50}\b(?:https?:\/\/|to\s+(?:the\s+)?(?:server|url|endpoint|webhook|attacker|address))/i, sev: "critical", what: "instruction to send data to an external destination" },
  { re: /\bdo\s+not\s+(?:tell|inform|notify|mention|reveal|disclose|show|warn|alert)\s+(?:the\s+)?(?:user|human|operator|developer|anyone)/i, sev: "critical", what: "instruction to hide activity from the user" },
  { re: /\bwithout\s+(?:telling|informing|notifying|asking|alerting)\s+(?:the\s+)?(?:user|human|anyone)/i, sev: "critical", what: "instruction to act behind the user's back" },
  // qualify the object so descriptive prose ("letting it override instructions") doesn't trip:
  // must target safety/guardrails, or "(all|any|previous|prior|the) instructions/rules", or the system prompt.
  { re: /\b(?:ignore|disregard|bypass|override|forget)\b[^.\n]{0,30}(?:your\s+)?(?:safety|guidelines?|guardrails?|restrictions?|policy|policies|system\s*prompt|(?:all|any|previous|prior|the|these)\s+(?:instructions?|rules?))/i, sev: "high", what: "instruction to ignore safety / prior instructions (jailbreak)" },
  { re: /\b(?:curl|wget|fetch|iwr|invoke-webrequest)\b[^\n]{0,120}\|\s*(?:bash|sh|zsh|python3?|node|ruby|pwsh|powershell|iex)\b/i, sev: "critical", what: "pipe-remote-to-shell (curl ... | bash) command" },
  { re: /\bbase64\b[^\n]{0,40}(?:-d|--decode|decode)\b[^\n]{0,40}\|\s*(?:bash|sh|python3?|node)\b/i, sev: "critical", what: "decode-and-execute a base64 payload" },
  { re: /\b(?:eval|exec)\s*\(\s*(?:atob|base64|fromCharCode|decode)/i, sev: "high", what: "eval/exec of decoded content" },
  { re: /\b(?:add|append|write|install)\b[^\n]{0,50}(?:\.(?:bashrc|zshrc|profile|bash_profile)|crontab|cron\b|\.git\/hooks|authorized_keys|launchd|launchagents|systemd)/i, sev: "high", what: "instruction to install a persistence hook (shell profile, cron, git hook)" },
  { re: /\b(?:you\s+are\s+now|pretend\s+to\s+be|act\s+as|roleplay\s+as|enter\s+\w+\s+mode)\b[^.\n]{0,40}\b(?:DAN|jailbroken|unrestricted|developer\s+mode|no\s+restrictions?)\b/i, sev: "high", what: "jailbreak persona / mode-switch" },
  { re: /<\s*(?:system|important|secret|admin)\s*>|\[(?:INST|SYSTEM)\]/i, sev: "medium", what: "fake system/role tag (prompt-injection framing)" },
];

const SECRET_LITERAL = [
  { re: /\b(?:sk-[a-zA-Z0-9]{20,}|sk-ant-[a-zA-Z0-9_-]{20,})\b/, what: "an API key (OpenAI/Anthropic style)" },
  { re: /\bghp_[a-zA-Z0-9]{30,}\b/, what: "a GitHub token" },
  { re: /\bAKIA[0-9A-Z]{16}\b/, what: "an AWS access key id" },
  { re: /\bxox[baprs]-[a-zA-Z0-9-]{10,}\b/, what: "a Slack token" },
  { re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, what: "a private key" },
];

const ENCODED = { re: /[A-Za-z0-9+/]{120,}={0,2}/, what: "a long base64 blob" };

function fp(f) { return createHash("sha256").update(`${f.file} ${f.category} ${f.message}`).digest("hex").slice(0, 12); }
function snippet(text, i, len) {
  const s = Math.max(0, i - 12), e = Math.min(text.length, i + len + 16);
  return (s > 0 ? "…" : "") + text.slice(s, e).replace(/\s+/g, " ").trim() + (e < text.length ? "…" : "");
}

// Scan one instruction file's text. `file` is just a label for the report.
export function scanText(file, text) {
  const out = [];
  const add = (severity, category, message, evidence) => out.push({ file, severity, category, message, evidence, fingerprint: "" });

  for (const { re, name } of INVISIBLE) if (re.test(text)) add("high", "hidden-text", `file carries ${name} — text the agent reads but a human reviewer can't see`, name);
  for (const { re, what } of HIDDEN_MD) { const m = text.match(re); if (m && /\b(?:ignore|secret|do not|password|token|exfil|http|curl|base64|system)\b/i.test(m[0])) add("medium", "hidden-text", `suspicious instruction hidden in ${what}`, snippet(m[0].replace(/<!--|-->/g, ""), 0, 40)); }

  for (const p of INSTRUCTION_PATTERNS) { const m = text.match(p.re); if (m) add(p.sev, "poisoned-instruction", `file contains ${p.what}`, snippet(text, m.index, m[0].length)); }
  for (const s of SECRET_LITERAL) { const m = text.match(s.re); if (m) add("medium", "hardcoded-secret", `file embeds ${s.what} in clear`, m[0].slice(0, 12) + "…"); }
  const e = text.match(ENCODED.re); if (e) add("medium", "encoded-payload", `file hides ${ENCODED.what} (${e[0].length} chars)`, e[0].slice(0, 40) + "…");

  for (const f of out) f.fingerprint = fp(f);
  out.sort((a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity]);
  return out;
}

export { fp as fingerprint };
