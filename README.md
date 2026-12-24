# Khoi’s Arcade

[games.khoit.dev](https://games.khoit.dev/) is a catalog, not a game bundle. The homepage, landing pages, clips, covers and build API deploy from this repository. Each game publishes its own static site independently. A game release does not require a catalog build, a cross-repository credential or a scheduled job.

## Routing

Azure Front Door Standard serves the public domain. `/*` forwards to the catalog's Azure Static Web Apps hostname. Each more-specific `/<id>/play/*` route goes to a separate HTTPS origin group, with **origin path `/`** to strip the incoming play prefix. Set the origin host header to the target app’s Azure hostname, keep certificate checking enabled and use HTTPS-only forwarding. All routes redirect plain HTTP to HTTPS. Shared edge caching is off; HTML, revision markers and non-fingerprinted assets must never serve stale content after a deploy. Each app supplies its own security headers.

The catalog route's `ArcadePaths` rule adds a slash to bare `/<id>` and `/<id>/play` requests before they reach the origin (the static play redirect is a fallback) so relative assets resolve from the correct directory. Test on the Front Door endpoint, not just the catalog origin, which intentionally does not have the game files. The old standalone sites remain available for their origin-specific browser saves. Games on the arcade share an origin: publish only trusted apps, namespace saves and scope any service workers to their game paths.

## Publishing and verification

- Push `main` or dispatch **Publish arcade** to update catalog content. A manual run on a branch tests and builds without deploying. The workflow only uses the catalog `ARCADE_URL` and `AZURE_STATIC_WEB_APPS_API_TOKEN` for publication. No game repository access is required.
- `/build.txt` identifies the catalog. Badges fetch each `/<id>/play/build.txt` directly and link to the exact public source revision when available. `/api/builds` and `/builds.json` report each deployment’s marker, returning `null` for an unreachable or malformed marker. A failed game does not prevent others from loading. Roll back a game by redeploying its known-good release, not by changing the catalog.
- Run `node --test tests/*.test.mjs && node tools/build.mjs`. Serve `dist/` over HTTP to preview catalog pages. Game paths and the API require edge routing. `SITE_URL=https://games.khoit.dev node tools/verify.mjs` compares matching CI output including `dist/build.txt` with the live site.

## Library

The home page defaults to **Last updated** (newest deployment first). Each game’s `build.txt` provides the SHA and the `Last-Modified` header together. This is the game deployment time, not the last commit to the catalog. A redeploy can change it even at the same SHA. Missing dates sort last, with publication date then title as tie breakers. With JavaScript disabled the generated page shows the full catalog by publication date.

`published` in `games.json` is the UTC time of first publication **on the arcade**. The original entries use the first successful catalog deployment that listed them. Keep it fixed when updating a game. `genres` and `mechanics` are arrays of reusable labels; `genre` remains the one-line description. Filter choices come from those arrays. Combine them with title or tag search and share the resulting URL (for example `/?genre=Roguelike&mechanic=Auto-battle`).

## Add a game

1. Ship a tested, self-contained static build to its own Azure app. Use relative URLs, include the full commit in `/build.txt`, and verify real gameplay under the intended subpath.
2. Set up the origin group and route described above. Check that the play path serves the same HTML, marker and representative assets as the game origin, without redirecting to it.
3. Add the `games.json` entry with a unique lowercase ID, deployment origin, `published` (ISO UTC, e.g. `2026-12-24T02:26:19Z`), `genres`, `mechanics`, metadata and controls. Include `repo` only for public source, and `url` only when linking an older standalone site. Extend the `ArcadePaths` match list for both paths. Add the fallback slash redirect to `public/staticwebapp.config.json`, a 16:9 cover in `public/covers/` and a short muted gameplay preview in `public/clips/`.
4. Test the landing page, preview, game controls, save behavior, badge and deployment SHA through Front Door. Keep the DNS cutover separate from any origin changes.