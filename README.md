# Dayboard

Study command center pribadi untuk Windows: focus timer 45/15, deadline LMS Moodle, agenda Google Calendar, quick access file TA, dan bot Telegram sebagai remote di HP.

> Status: **Phase 0 (validasi)**. Rencana lengkap ada di [PROJECT_PLAN.md](PROJECT_PLAN.md), dan konvensi pengembangan ada di [CLAUDE.md](CLAUDE.md).

## Struktur

```
apps/desktop     # Tauri v2 + React (dibuat di P0.3)
apps/bot         # Cloudflare Worker + D1 (Phase 2)
packages/shared  # logika murni bersama desktop & bot
docs/spikes      # hasil validasi Phase 0
```

## Setup

Butuh Node 22+ dan pnpm 10. Untuk desktop juga butuh Rust stable dan Visual Studio Build Tools (lihat P0.3).

```bash
pnpm i
pnpm test
pnpm typecheck
```
