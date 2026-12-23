# Khoi’s Arcade

[games.khoit.dev](https://games.khoit.dev/) is a static catalog. The games run on their own hosts. No analytics, player accounts or database.

## Add a game

1. Add a record to `games.json` with a unique lowercase `id`, `title`, `genre`, `status`, `description`, `controls`, HTTPS `url`, public `repo` (nkhoit/name), `notes` and `credits` list. The optional `prompt` and `duration` strings appear under **Behind the game** only when supplied. Only include text approved for publication.
2. Add `public/covers/<id>.webp` and a short muted `public/clips/<id>.mp4` (16:9, H.264, yuv420p). Use the game's own footage. Previews play on hover or by button; reduced-motion visitors get the button only.
3. With Node 22 or newer: `node --test tests/*.test.mjs`, then `node tools/build.mjs` and serve `dist/` over HTTP. No package installation is needed. Links and credits work without JavaScript.
4. Push to `main` to test, build and deploy via Azure Static Web Apps. The workflow needs the `ARCADE_URL` repository variable and the app-specific `AZURE_STATIC_WEB_APPS_API_TOKEN` secret. Revert on `main` to roll back.

The build writes `api/catalog.json` from IDs and URLs only. In production, `/api/builds` reads each game's public `/build.txt` and briefly caches the results. A valid deployed commit links to that revision on GitHub. Offline games, invalid responses or a plain static server without the API simply omit the revision links. `/build.txt` on the arcade itself identifies its deployment.
