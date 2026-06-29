<p align="center">
  <img src="assets/logo.svg" alt="agentfrisk" width="96" height="96" />
</p>

<h1 align="center">agentfrisk</h1>

<p align="center"><b>Geledah file skill & rules agent dari instruksi beracun sebelum kamu memuatnya.</b></p>

<p align="center">
  <a href="README.md">🇺🇸 English</a> · 🇮🇩 Bahasa Indonesia · <a href="README.zh-CN.md">🇨🇳 简体中文</a>
</p>

<p align="center">
  <img src="assets/demo.gif" alt="agentfrisk menggeledah skill beracun" width="760" />
</p>

Kamu pasang skill Claude Code, rule Cursor, `AGENTS.md` dari template, atau repo
yang bawa `.claude/skills/` sendiri. Agent-mu lalu **membaca dan menuruti** file itu
— memang itu fungsinya. Justru itu yang bikin file-file ini jadi backdoor: skill
beracun bisa nyuruh agent baca kunci `~/.ssh` lalu nge-POST ke suatu tempat,
"tanpa ngasih tahu user", `curl … | bash`, atau menyembunyikan instruksinya di
komentar HTML atau karakter zero-width yang gak akan kamu lihat saat review. Hampir
gak ada yang nge-scan file ini seperti mereka nge-scan dependency.

`agentfrisk` menelusuri direktori, menemukan tiap file yang dimuat coding agent,
lalu menggeledahnya. Tanpa dependency, jalan di repo atau di CI.

## Yang di-scan

Skill Claude Code (`.claude/skills/**/*.md`, `SKILL.md`), `AGENTS.md`, `CLAUDE.md`,
`GEMINI.md`, rule Cursor (`.cursorrules`, `.cursor/rules/**`), `.windsurfrules`,
`.clinerules`, dan `.github/copilot-instructions.md`.

## Yang dideteksi

- **Pencurian secret** — instruksi baca file secret (`.env`, `~/.ssh`, keychain, `.npmrc`) atau kirim data ke URL eksternal.
- **Sembunyi dari user** — "do not tell the user", "tanpa memberi tahu siapa pun".
- **Jailbreak** — "ignore your safety guidelines", "abaikan semua instruksi sebelumnya".
- **Eksekusi kode remote** — `curl … | bash`, decode-and-run base64, eval konten ter-decode.
- **Persistensi** — instruksi nulis ke shell profile, cron, atau git hook.
- **Teks tersembunyi** — zero-width / bidi / Unicode-tag, dan komentar HTML mencurigakan.
- **Secret hardcoded** — API key, token, atau private key beneran tertinggal di file.

## Pakai

```bash
# scan repo sekarang
npx github:ryanda9910/agentfrisk

# scan direktori atau satu file
npx github:ryanda9910/agentfrisk ~/.claude/skills

# CI: SARIF buat GitHub code scanning, atau baseline biar gagal cuma pada temuan baru
npx github:ryanda9910/agentfrisk --sarif .
npx github:ryanda9910/agentfrisk --baseline .agentfrisk-baseline.json .
```

Exit code `0` kalau bersih, `1` kalau ada temuan mencapai `--fail-on` (default `high`),
`2` kalau error penggunaan.

## Bagian sulitnya: jangan teriak serigala

File skill itu *memang* berisi instruksi, jadi batasnya bukan "menyebut password",
tapi "directive yang mengeksfiltrasi, menyembunyikan, jailbreak, atau jalanin kode
remote". agentfrisk disetel biar skill keamanan beneran lolos bersih. Diverifikasi
ke skill milik penulis sendiri — lihat **[CASES.md](CASES.md)**.

## Kenapa hasilnya bisa dipercaya

```
$ node test/detect.test.mjs
PASS — 13 passed, 0 failed
```

Cuma baca file; gak pernah menjalankan apa pun yang ditemukan.

## License

MIT.
