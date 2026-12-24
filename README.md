# Dayboard

A desktop app for Windows that puts my study day on one screen: a focus timer, assignments from the university's LMS, my Google Calendar, tasks, and one-click access to thesis files. A Telegram bot covers the phone.

I built it for myself, so it has one user and no sign-up. The [case study](https://hilmizikri.dev/projects/dayboard/) explains the decisions behind it.

![The Today page in the morning, with sample data](docs/images/today.webp)

|                                                       |                                                                |
| ----------------------------------------------------- | -------------------------------------------------------------- |
| ![A running focus session](docs/images/timer.webp) | ![Deadlines grouped by course](docs/images/deadlines.webp) |

All screenshots use sample data.

## What it does

- **Today:** agenda, nearest deadlines, tasks, and focus time in one view.
- **Focus timer:** 45 minutes of work and 15 of rest by default. A session can belong to a task or a deadline, and it survives a closed app or a sleeping laptop.
- **Deadlines:** read from Moodle, with a badge for new and changed ones. With a Moodle token, submitted assignments are marked as done.
- **Calendar, tasks, and stats:** a day and week timeline, subtasks, and focus time per day, project, and course.
- **Telegram bot:** a morning brief, reminders from seven days to one hour before a deadline, and the commands `/today`, `/deadline`, and `/add`.
- **Kala:** a mascot whose mood follows the timer, the deadlines, and the time of day.

## How it works

```mermaid
flowchart TB
  LMS[Moodle LMS] --> Rust
  GCal[Google Calendar] --> Rust
  %% Blank characters move the label off the arrows. GitHub trims normal spaces.
  subgraph Laptop["⠀⠀⠀⠀⠀Laptop"]
    Rust[Rust: requests, tokens, alarm] --> React[React interface]
    React --> SQLite[(SQLite)]
  end
  Rust -- snapshot --> Worker[Cloudflare Worker]
  Worker -- waiting commands --> Rust
  Worker --> D1[(D1)]
  Worker <--> Telegram
```

- **The laptop is the only writer.** The cloud holds a copy to read, and commands that wait until the laptop applies them. There are no conflicts to resolve.
- **Requests leave from the laptop,** because the LMS refuses cloud servers.
- **Tokens stay in Windows Credential Manager.** The interface can save or delete a token, but it can't read one back.
- **The alarm compares with the system clock** instead of counting down, so it is still right after the laptop has been asleep.

## Stack

| Part         | Built with                                                        |
| ------------ | ----------------------------------------------------------------- |
| Desktop      | Tauri 2, Rust, React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Local data   | SQLite                                                            |
| Bot          | Cloudflare Workers, D1, Telegram Bot API                          |
| Shared logic | TypeScript package used by both sides                             |
| Tests        | Vitest                                                            |

## Structure

```
apps/desktop     Tauri app: React in src/, Rust in src-tauri/
apps/bot         Cloudflare Worker with its D1 migrations
packages/shared  Types, reminder rules, and message format
docs/spikes      What I tested before building on it
```

## Run it

You need Windows, Node 22 or newer, pnpm 10, stable Rust, and the C++ workload of Visual Studio Build Tools.

```bash
pnpm install
pnpm -F desktop tauri dev     # run the app
pnpm -F desktop tauri build   # build the installer
pnpm test                     # tests in all packages
pnpm typecheck
```

Notifications only show the app's own name in an installed build.

Add your own calendar addresses and tokens in Settings. The LMS address is set to my university in `apps/desktop/src-tauri/src/fetch.rs` and `apps/desktop/src/lib/sources/moodleWs.ts`.

The bot is optional. For local work, copy `apps/bot/.dev.vars.example` to `apps/bot/.dev.vars`, fill it in, and run `pnpm -F bot dev`.

## Status

Installed on my laptop, with the bot live since November 2026. Next for the bot: marking a task as done from Telegram.

The [project plan](PROJECT_PLAN.md) and the code comments are in Indonesian.
