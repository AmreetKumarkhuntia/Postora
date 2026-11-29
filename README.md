# Postora

Schedule YouTube Shorts and Instagram Reels from a dashboard on your own PC, or from an agent over MCP. Postora stays running, posts each video when it is due, and after any downtime posts whatever it missed.

Posting goes through [sociocon](https://github.com/AmreetKumarkhuntia/sociocon), used as a library. Postora shares sociocon's accounts and app keys, so anything connected through the sociocon MCP server already works here.

## Install

**Windows installer:** download `Postora-Setup-<version>.exe` from the [releases page](https://github.com/AmreetKumarkhuntia/Postora/releases) and run it. It installs for your user only (no admin rights), brings its own Node.js, and can start Postora when you sign in. Windows shows an "unknown publisher" warning because the installer is not code-signed: choose *More info → Run anyway*.

The Start Menu gets two entries: **Postora**, and **Set up app keys** for pasting the Google and Meta app keys once (see the sociocon README for creating those apps).

**From source** (Node.js 22.13 or newer):

```sh
npm install
npm run build
npm start
```

On Windows you can double-click `postora.cmd` instead of `npm start`. App keys are saved once with `npx sociocon setup`.

Either way the dashboard is at <http://localhost:7496> and opens in its own window. Starting Postora a second time only brings the window up. It appears as a minimised console window called Postora; closing that window stops it.

## Using the dashboard

**Queue** (the page you land on)

- *Schedule videos*: drop or choose videos, or tick videos from the watched folder. Tick the accounts, write a caption, set when the first one goes out and the gap to the next. Each video shows the time it will get. Every video becomes one post per account.
- *Needs attention*: posts that failed for good, with the reason and a Retry button.
- *Upcoming*: grouped by day. Open *Edit* on a post to change its title, caption or time, to post it now, or to delete it.
- *Posted*: the latest 50, with links.

**Publishing / Staging switch** (top right, on every page)

- *Publishing*: the queue runs; posts go out when due.
- *Staging*: the whole queue is on hold. Nothing is posted, even when due or when you press *Post now*. Switch back and everything overdue goes out, oldest first. The choice is kept across restarts.

**Settings**

- Connect or disconnect YouTube and Instagram accounts. The login opens in a browser tab on this PC.
- Set the watched folder: videos in it can be scheduled without uploading. Postora never changes or deletes them.
- The command to add Postora to an agent.

## Use from an agent (MCP)

While Postora runs it is also an MCP server (Streamable HTTP) at `http://localhost:7496/mcp`:

```sh
claude mcp add --transport http postora http://localhost:7496/mcp
```

| Tool | Inputs | Does |
|---|---|---|
| `accounts_list` | | Connected accounts and their ids |
| `media_list` | | Videos in the watched folder, and whether each is scheduled |
| `posts_list` | `show?` (`upcoming` / `failed` / `posted` / `all`) | The queue |
| `posts_schedule` | `file_path`, `account_ids`, `title?`, `caption?`, `scheduled_at?` | One post per account. Without `scheduled_at` it is published right away |
| `posts_update` | `post_id` + any of `title`, `caption`, `scheduled_at` | Edits a post that has not gone out |
| `posts_run_now` | `post_id` | Publishes now, or retries a failed post |
| `posts_delete` | `post_id` | Removes a post from the queue or history |

Times are ISO 8601 with an offset, e.g. `2026-12-01T18:00:00+05:30`. Agents and the dashboard go through the same rules and the same queue. Results carry `queue: "staging"` while the queue is on hold; an agent cannot change that switch.

## How posting works

- Every 30 seconds Postora publishes whatever is due, one post at a time, oldest first. YouTube videos are uploaded as **public** at that moment; a vertical video up to 3 minutes becomes a Short.
- **Missed posts:** after the PC was off or asleep, everything overdue goes out as soon as Postora is back, oldest first.
- **Retries:** a failed post is tried again after 1 min, 5 min, 30 min, 2 h and 6 h, then moves to *Needs attention*. A missing video file or invalid text fails at once.
- **No double posts:** before any retry, and after a crash in the middle of a post, Postora looks at the account's latest uploads for the same title (YouTube) or caption (Instagram) and marks the post as done if it is already there.
- **Uploaded copies** are deleted once every post that uses them has gone out. Uploads never scheduled are removed after a day.

## Limits

- The PC must be on and Postora running for a post to go out on time.
- Instagram logins end after about 60 days. The dashboard warns a week ahead; reconnect in Settings.
- Platform quotas apply: about 100 YouTube uploads a day per Google Cloud project, 50 to 100 Instagram API posts per 24 hours per account.
- Two posts with identical text to the same account within the same retry window can be mistaken for each other by the double-post check.
- No login on the dashboard: it only listens on `127.0.0.1` and refuses requests addressed to any other host.

## Data and settings

Everything is in `~/.postora/`: `postora.db` (queue, history, settings) and `media/` (uploaded copies). Accounts and tokens stay in sociocon's `~/.sociocon/` and the OS keychain. Uninstalling leaves all of this in place.

| Environment variable | Default | Meaning |
|---|---|---|
| `PORT` | `7496` | Port of the dashboard and MCP endpoint |
| `POSTORA_DATA_DIR` | `~/.postora` | Where the database and uploads live |
| `POSTORA_DRY_RUN` | | `1`: go through the whole queue without posting anything |
| `POSTORA_NO_OPEN` | | `1`: do not open the window on start |

Only one Postora can use a data folder at a time; a second one stops with "already running".

## Development

```sh
npm run dev      # dashboard with hot reload (restart it after changing anything under src/lib/server)
npm test         # tests in test/
npm run check    # type check
```

Do not run `npm run dev` while the built app is running on the same data folder.

### Layout

Each module keeps its contracts in its own `types.ts` and depends on other modules only through those, so a part can be changed or replaced on its own.

```
src/lib/server/
  core/         types.ts (Post, PostQueue, Publisher, Scheduler), errors.ts,
                scheduler.ts: what is due, retries, crash recovery, pause. Knows a queue and a publisher, nothing else
  store/        types.ts (PostStore, Settings), sqlite.ts: the store on node:sqlite
  platforms/    types.ts (Account, Accounts), sociocon.ts: how a post becomes a Short or a Reel
  media/        types.ts (Media), media.ts: upload folder, watched folder, path checks
  service/      types.ts (Service, Mode), service.ts: every action a front end may take, with its rules
  mcp.ts        MCP tools, each one a service call
  app.ts        wires the parts together
src/routes/     dashboard pages, upload endpoint, /mcp: thin callers of the service
test/           scheduler and service tests, on an in-memory database with scripted platforms
start.js        production entry: local-only defaults, opens the window
installer/      Inno Setup definition
scripts/        build-installer.js
```

Adding a platform: add a publisher (and its connector) in `platforms/sociocon.ts`. Nothing else changes.

### Releasing (from a Windows PC)

Needs [Inno Setup 6](https://jrsoftware.org/isinfo.php) (`winget install JRSoftware.InnoSetup`) and the GitHub CLI.

```sh
npm version <new version> --no-git-tag-version
npm run installer        # builds dist/Postora-Setup-<version>.exe
git commit -am "chore(release): <version>" && git push
gh release create v<version> dist/Postora-Setup-<version>.exe --title "Postora <version>" --generate-notes
```

`npm run installer` builds the app, installs production-only dependencies into `dist/app`, copies the Node.js that runs the build next to them, and wraps it all with Inno Setup.
