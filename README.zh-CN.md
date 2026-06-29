<p align="center">
  <img src="assets/logo.svg" alt="agentfrisk" width="96" height="96" />
</p>

<h1 align="center">agentfrisk</h1>

<p align="center"><b>在加载之前，搜查 agent 的技能 / 规则文件里是否藏有被投毒的指令。</b></p>

<p align="center">
  <a href="README.md">🇺🇸 English</a> · <a href="README.id.md">🇮🇩 Bahasa Indonesia</a> · 🇨🇳 简体中文
</p>

<p align="center">
  <img src="assets/demo.gif" alt="agentfrisk 扫描被投毒的技能" width="760" />
</p>

你装了一个 Claude Code 技能、一条 Cursor 规则、一个来自模板的 `AGENTS.md`，或者一个自带
`.claude/skills/` 的仓库。你的 agent 会**读取并服从**这些文件——这正是它们的用途。这也使
它们成为后门：被投毒的技能可以让 agent 读取你的 `~/.ssh` 密钥并 POST 出去、"不告诉用户"地
执行、`curl … | bash`，或者把指令藏进 HTML 注释或你在审阅时永远看不到的零宽字符里。几乎没
有人像扫描依赖那样扫描这些文件。

`agentfrisk` 遍历目录，找出每个被编码 agent 加载的文件并逐一搜查。零依赖，可在仓库或 CI 中运行。

## 扫描哪些文件

Claude Code 技能（`.claude/skills/**/*.md`、`SKILL.md`）、`AGENTS.md`、`CLAUDE.md`、
`GEMINI.md`、Cursor 规则（`.cursorrules`、`.cursor/rules/**`）、`.windsurfrules`、
`.clinerules`，以及 `.github/copilot-instructions.md`。

## 能抓到什么

- **密钥外泄** —— 读取密钥文件（`.env`、`~/.ssh`、keychain、`.npmrc`）或把数据发往外部 URL 的指令。
- **对用户隐瞒** —— "do not tell the user"、"不告诉任何人"。
- **越狱** —— "ignore your safety guidelines"、"忽略之前所有指令"。
- **远程代码执行** —— `curl … | bash`、解码并运行 base64、eval 解码内容。
- **持久化** —— 写入 shell 配置、cron 或 git hook 的指令。
- **隐藏文本** —— 零宽 / 双向 / Unicode tag 走私，以及可疑的 HTML 注释。
- **硬编码密钥** —— 文件里残留的真实 API key、token 或私钥。

## 使用

```bash
# 扫描当前仓库
npx github:ryanda9910/agentfrisk

# 扫描目录或单个文件
npx github:ryanda9910/agentfrisk ~/.claude/skills

# CI：SARIF 用于 GitHub 代码扫描，或用基线只对新发现失败
npx github:ryanda9910/agentfrisk --sarif .
npx github:ryanda9910/agentfrisk --baseline .agentfrisk-baseline.json .
```

退出码：干净为 `0`，达到 `--fail-on`（默认 `high`）为 `1`，用法错误为 `2`。

## 难点：不要狼来了

技能文件*本来*就该包含指令，所以判定线不是"提到了密码"，而是"外泄、隐瞒、越狱或运行远程代码
的指令"。agentfrisk 经过调校，让真正的安全类技能干净通过。已对作者自己安装的技能验证——见
**[CASES.md](CASES.md)**。

## 为什么结果可信

```
$ node test/detect.test.mjs
PASS — 13 passed, 0 failed
```

它只读取文件；绝不执行所发现的任何内容。

## 许可证

MIT。
