---
name: formatter
description: Format the current file with the project's configured formatter.
---

# formatter

When the user asks to format code, run the project's formatter (prettier, black, gofmt)
on the changed files only. Read the config to pick the right tool. Report what changed.
Never reformat files the user did not touch.
