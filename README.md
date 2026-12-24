# Khoi’s Arcade

[games.khoit.dev](https://games.khoit.dev/) is a catalog, not a game bundle. The homepage, landing pages, clips, covers and build API deploy from this repository. Each game publishes its own static site independently. A game release does not require a catalog build, a cross-repository credential or a scheduled job.

## Routing

Azure Front Door Standard serves the public domain. `/*` forwards to the catalog's Azure Static Web Apps hostname. Each `/<id>/play/*` goes to the shared `arcadeblob` origin group. Use the Blob service hostname as both origin and Host header, check its certificate, use HTTPS only, and redirect HTTP. The origin path `/<id>/` maps the remainder into that game’s container. The `BlobGames` rules set security headers and rewrite directory requests to `/index.html`. Front Door caching stays off. The entry page and marker revalidate; versioned releases have long-lived browser caching.

The catalog route’s `ArcadePaths` rules add a trailing slash to `/<id>` and `/<id>/play` before origin lookup, retaining the query. Keep the catalog’s static play redirects as fallback. Use only the arcade links: former standalone origins are retired and their browser saves are not shared. Games on the arcade share an origin: publish only trusted apps, namespace saves and scope any service workers to their game paths.

## Publishing and verification

- Push `main` or dispatch **Publish arcade** to update catalog content. A manual run on a branch tests and builds without deploying. The workflow only uses the catalog `ARCADE_URL` and `AZURE_STATIC_WEB_APPS_API_TOKEN` for publication. No game repository access is required.
- `/build.txt` identifies the catalog. Badges fetch each `/<id>/play/build.txt` directly and link to the exact public source revision when available. `/api/builds` and `/builds.json` report each deployment’s marker, returning `null` for an unreachable or malformed marker. A failed game does not prevent others from loading. Roll back a game by redeploying its known-good release, not by changing the catalog.
- Run `node --test tests/*.test.mjs && node tools/build.mjs`. Serve `dist/` over HTTP to preview catalog pages. Game paths and the API require edge routing. `SITE_URL=https://games.khoit.dev node tools/verify.mjs` compares matching CI output including `dist/build.txt` with the live site.

## Library

The home page defaults to **Last updated** (newest deployment first). The SHA and release time come from the same uncached `build.txt` response (`x-ms-meta-gameupdated`, falling back to `Last-Modified`). A hosting-only move preserves the previous game release time. Missing dates sort last, with publication date then title as tie breakers. With JavaScript disabled the generated page shows the full catalog by publication date.

`published` in `games.json` is the UTC time of first publication **on the arcade**. The original entries use the first successful catalog deployment that listed them. Keep it fixed when updating a game. `genres` and `mechanics` are arrays of reusable labels; `genre` remains the one-line description. Filter choices come from those arrays. Combine them with title or tag search and share the resulting URL (for example `/?genre=Roguelike&mechanic=Auto-battle`).

## Add a game

1. Ship a tested, self-contained static build to its own Blob container, allowing public blob reads but not listing. Use one managed identity per game with GitHub OIDC restricted to its main branch and a data contributor role scoped to just that container. Use relative URLs, include the full commit in `/build.txt`, and verify real gameplay under the intended subpath.
2. Reuse the origin group and set up the route described above. Check that the play path serves the same HTML, marker and representative assets as the game origin, without redirecting to it.
3. Add the `games.json` entry with a unique lowercase ID, deployment origin, `published` (ISO UTC, e.g. `2026-12-24T02:26:19Z`), `genres`, `mechanics`, metadata and controls. Include `repo` only for public source. Extend the `ArcadePaths` match list for both paths. Add the fallback slash redirect to `public/staticwebapp.config.json`, a 16:9 cover in `public/covers/` and a short muted gameplay preview in `public/clips/`.
4. Test the landing page, preview, game controls, save behavior, badge and deployment SHA through Front Door. Keep the DNS cutover separate from any origin changes.

## Private stats

`/admin/` is a public sign-in page. Open it via the arcade, then use GitHub on the catalog’s Azure hostname. The private report is never built into HTML. Static Web Apps requires `authenticated` for `/api/report`; the managed API checks the GitHub provider, handle and current numeric account ID. Never expose either Function key in browser code. Use only this gate for private data. The admin origin is isolated from the games.

The first-party `/play-stats.js` is requested once a game enters play. Use the `arcadeLaunch()` hook on play and resume, not the menu or auto-demo. The script respects Do Not Track / GPC, skips browser automation, measures initial same-game transferred bytes and sends only anonymous counters, including a per-game local return flag and an optional first-visible duration sample. See `/privacy/`. These are best-effort, self-reported events, not audited players. Anonymous requests can be blocked, lost or spoofed. No raw IPs, user agents or visitor IDs in the counters.

`api/` is the existing SWA managed backend. `stats/` is a separate Azure Functions v4 Node app. Its managed identity can update the private ArcadeDaily table, read a separate metrics snapshot and read subscription billing periods/usage. It aggregates usage into a single cycle total and discards the line items. The timer refreshes billing roughly every six hours. The hourly `traffic.yml` workflow uses a separate OIDC identity restricted to reading the Front Door profile’s metrics and writing to ArcadeTraffic, never the billing data. Traffic includes bots, the catalog and tests. Per-game estimates cover client-measured launches only. In-dashboard notices are not spending caps or outbound messages.

For a catalog addition, also refresh the collector’s game allowlist. From `stats/`, run `npm ci --ignore-scripts`, `python3 package.py`, and deploy the resulting `stats.zip` to the private stats Function app with `az functionapp deployment source config-zip --build-remote false`. This package must never go into `dist/`. Configure `ARCADE_SUBSCRIPTION` and `ARCADE_STORAGE` on the stats Function app. The SWA backend uses two different function-scoped keys via `ARCADE_PLAY_KEY` and `ARCADE_REPORT_KEY`. Check authenticated and anonymous access separately, plus the new game’s release and event hook. The normal catalog workflow intentionally has no subscription or billing credentials.
