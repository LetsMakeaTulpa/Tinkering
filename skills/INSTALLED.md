# What was installed/built in this environment

Sandbox capabilities: pip, apt-get, npm/npx, uv/uvx, go install, cargo install,
git clone, and prebuilt GitHub release binaries via `gh release download` all work.
Docker CLI is present but the daemon cannot run; direct `curl` to the internet is
blocked (use `gh api`, git clone, or package registries instead).

## Installed & verified (2026-12-09)

| Tool | Version | Status | Location / how to run |
|---|---|---|---|
| SearXNG (privacy metasearch) | latest git | running on http://127.0.0.1:8888, returns live results | source: `/tmp/searxng-src`, venv: `/tmp/searx-venv`; serve with `granian searx.webapp:app` (not flask), port 8888. Enable `json` in `searx/settings.yml` `search.formats` for the JSON API |
| crw (Firecrawl/Tavily-compatible scraper + MCP server) | 0.55.0 | `crw --version` OK | binary: `~/.local/bin/crw` (release `fastcrw/crw` v0.55.0, `crw-linux-x64.tar.gz`) |
| engram (persistent agent memory: HTTP API + MCP stdio + TUI) | 3.7.2 | serving on :7437 | binary: `~/.local/bin/engram` (release `Gentleman-Programming/engram` v3.7.2); `engram serve 7437`, `engram mcp --tools=agent` |
| nsfwjs (NSFW image classifier, TFJS) | latest npm | loads in Node 22 | `/tmp/nsfw-test` (`npm i nsfwjs @tensorflow/tfjs-node`) |
| MCP servers via uvx | — | smoke-tested `mcp-server-fetch` over stdio (initialize + tools/list OK) | `uvx --from mcp-server-fetch mcp-server-fetch` |

## Curated collections

See `skills/README.md` — 12 categories, 758 repositories, each entry linked to
its GitHub repo. Derived from the user's GitHub interests plus a scan of the
account's 6,712 starred repositories (export at `/tmp/starred.tsv`).
