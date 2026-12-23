# Khoi’s Arcade

[games.khoit.dev](https://games.khoit.dev/) serves the catalog, each game's `/<id>/` page and its `/<id>/play/` build as one Azure Static Web Apps deployment. No tracking or database. A direct Play link launches the actual files, not an iframe or redirect. The old standalone sites remain available from the game pages because browser settings and records are tied to their original origin.

## Publishing

- On `main` pushes, or a manual **Publish arcade** run on `main`, rebuild the whole site. The scheduled job checks every 15 minutes (GitHub can delay schedules) and skips unchanged combinations. Running manually on a feature branch tests and assembles without publishing.
- `games.json` is the allowlist. For existing standalone games, `deployment` points to their release host; read its `/build.txt` to follow a deployed commit rather than an untested push. For a new standalone-free game, omit `deployment` and use the public repo's `main` commit. A full `pin` SHA overrides either source for rollback.
- The reusable `game.yml` workflow checks out each exact revision in a separate runner without the arcade's deployment credentials. Each runs its own tests, build and Chrome gameplay check under the final path. The publishing job assembles only these checked bundles, verifies their SHAs and enforces the Free tier size and file limits before uploading. One failed build blocks the entire update. Only the arcade needs the `ARCADE_URL` variable and `AZURE_STATIC_WEB_APPS_API_TOKEN` secret.
- `/build.txt` identifies the arcade commit. `/builds.json`, `/api/builds` and `/<id>/play/build.txt` identify the included game revisions. These are snapshots of the shipped files, not live lookups. Check them after a release. Revert the catalog commit or set `pin` and redeploy to roll back.

## Adding a game

1. Review the game for publication: only trusted games can share this origin. Namespace local storage by game and keep service workers scoped to the play path. Require a public `nkhoit/<name>` repo, Node 24, npm lockfile, `npm test`, and `npm run build` producing a self-contained static `dist/` with relative URLs. Embed `VITE_BUILD_SHA` and provide `node tools/check-build.mjs <sha> <url>` that fails if the actual nested production build does not start in Chrome. Check required CSP and MIME types. No extra Azure app or DNS setup is required.
2. Copy a catalog entry. Use a unique lowercase `id`, `repo`, `title`, `genre`, `status`, `description`, `controls`, `keys` (key/action pairs), `notes` and `credits`. Omit `url` unless there is an old site to link to. Optional `prompt` and `duration` appear only when supplied. Add a WebP cover and short, silent 16:9 H.264 MP4 at `public/covers/<id>.webp` and `public/clips/<id>.mp4`.
3. Open a PR, check the manual branch build and merge once reviewed. Keep the game repo independent of the arcade. Don't commit game bundles here.

## Runtime-only publications

A game with private source can publish its **public compiled runtime** from its own Azure host. Set `packaged: true`, give `deployment` as an HTTPS Azure Static Web Apps URL, omit `repo` and `pin`, and supply `tools/check-<id>.mjs`. Its `arcade.json` contains `sha` and `files` (path, size in bytes, SHA-256). The arcade downloads only allowed runtime paths from that origin, verifies the files against the selected revision, and exercises them in Chrome under the arcade path. Never put private source or credentials in the runtime. For local testing run the runtime steps from `.github/workflows/game.yml` in a fresh checkout instead of cloning the game.

## Local checks

Run `node --test tests/*.test.mjs` and `node tools/plan.mjs` (GitHub CLI required for games without deployment markers). Build each game at the selected commit with `npm ci && npm test && VITE_BUILD_SHA=$(git rev-parse HEAD) npm run build`. From the arcade root:

```sh
id=zerogravity
checkout=../zerogravity
sha=$(git -C "$checkout" rev-parse HEAD)
node tools/check-mounted.mjs "$id" "$sha" "$checkout"
mkdir -p "bundles/$id"
cp -R "$checkout/dist/." "bundles/$id/"
rm -f "bundles/$id/staticwebapp.config.json"
printf '%s\n' "$sha" > "bundles/$id/build.txt"
```

Repeat with a fresh bundle directory for each game. Run `node tools/build.mjs` then serve `dist/` over HTTP. Build metadata and links work without JavaScript. `SITE_URL=https://games.khoit.dev node tools/verify.mjs` checks a matching CI output, including its root `dist/build.txt`.
