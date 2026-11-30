# Wishbook

A clear, fast **Genshin Impact wish tracker**. Import your wish history once, then see every pull, your pity on each banner, your guarantees and your 50/50 results.

- **Your data stays in your browser.** No accounts, no database.
- **Works great on a phone**, where you will use it alongside the [Ascent](https://github.com/4o3F/Ascent) app.
- **Light and dark themes**, a bottom tab bar on mobile and a sticky menu on desktop.
- **Import from a wish link** (via Ascent) or from a **UIGF file** exported by another tracker. Export your own backup any time.

> Wishbook is an unofficial fan project and is not affiliated with HoYoverse.

---

## 1. Run it on your computer

You need **Node.js 22.22 or newer**. The current *LTS* download from [nodejs.org](https://nodejs.org) is fine.

```bash
npm install
npm run dev
```

Open the address it prints (usually <http://localhost:5173>). Click **Explore with sample data** to look around without importing anything.

The import relay (see below) runs inside the dev server, so importing from a link works locally too.

## 2. Put it online for free (Cloudflare)

Wishbook needs a tiny piece of server code, the **relay**, so it cannot live on GitHub Pages (which only serves files). Cloudflare's free plan runs both the site and the relay, and you do **not** need to own a domain.

1. Create a free account at <https://dash.cloudflare.com/sign-up>.
2. In this folder, run:
   ```bash
   npm install
   npx wrangler login      # opens your browser to connect your Cloudflare account
   npm run deploy
   ```
3. The first time, Wrangler asks you to choose a free `workers.dev` name. When it finishes it prints your site address, something like `https://wishbook.your-name.workers.dev`. Open it on your phone and you are done.

**Optional extras**

- **Your own domain:** Cloudflare dashboard → *Workers & Pages* → *wishbook* → *Settings* → *Domains & Routes*.
- **Deploy automatically from GitHub:** once the project is in a GitHub repository, open the dashboard → *Workers & Pages* → *Create application* → *GitHub*, and pick the repository. Set the **build command** to `npm run build` and leave the deploy command as `npx wrangler deploy`. Keep the Worker name as `wishbook`: it must match `name` in `wrangler.jsonc`, or the build fails. After that, every push to GitHub updates your site.
- **Try the Cloudflare setup locally first:** `npm run cf:dev`.

## 3. Getting your wish link

The **Import** page walks through it step by step. In short, on Android:

1. Install Ascent from its [releases page](https://github.com/4o3F/Ascent/releases) (Android 11 or newer).
2. Turn on *Wireless debugging* in Developer options, then pair and connect Ascent.
3. Open Genshin Impact → Wish → History, then copy the link from Ascent and paste it into Wishbook.

Links expire after a while, so import soon after copying. Importing again later only downloads what is new.

> HoYoverse only keeps the **last 6 months** of wish history. Wishbook keeps everything you have imported, so import regularly to build a complete record.

## How it works

```
Phone ── Ascent ──► wish link ──► Wishbook (browser) ──► /api/relay ──► HoYoverse
                                      │                      (your Cloudflare Worker)
                                      ▼
                              saved in this browser (IndexedDB)
```

HoYoverse does not let websites call its wish API directly, so the browser sends the link to **your own relay**, which fetches one page of history at a time and hands it back.

The relay is deliberately strict:

- It only ever contacts HoYoverse's wish-history endpoint. The address is fixed in code and never taken from what was pasted, and look-alike or credential-style hosts are rejected.
- It never follows redirects, refuses cross-site browser requests, limits request size, and sends no CORS headers.
- The link travels in the request body (never the URL), is not logged and is not stored.
- Answers are never cached.

The site also ships a strict Content-Security-Policy (`public/_headers`).

### Project map

| Path | What it is |
| --- | --- |
| `src/pages/` | The five screens: Overview, History, Statistics, Import, Settings |
| `src/components/` | Shared UI: layout, pity gauge, charts, item icons |
| `src/lib/stats.ts` | Pity, guarantees and 50/50 logic (well tested) |
| `src/lib/importer.ts` | Downloads history through the relay, page by page |
| `src/lib/uigf.ts`, `exporters.ts` | Read and write the UIGF file format, plus CSV |
| `shared/wish-link.ts` | Understands and validates pasted wish links |
| `worker/relay.ts` | The relay itself. `worker/index.ts` is the Cloudflare entry point |
| `wrangler.jsonc` | Cloudflare configuration |
| `src/config.ts` | Site name and links. Change these to rebrand |

## Keeping it up to date

- **Standard-pool 5★ list** (`src/lib/banners.ts`): update it if HoYoverse adds a character to the permanent pool. It decides what counts as a lost 50/50.
- **Item icons and names:** Wishbook refreshes them from the community [Project Amber](https://gi.yatta.moe) database every few days, so new releases get icons automatically. `npm run update-catalog` refreshes the copy bundled with the site.
- **Tests:** `npm test` runs the unit tests and `npm run typecheck` checks the types.

## Good to know

- Genshin Impact only (for now).
- The 50/50 record treats a standard-pool 5★ as a loss. *Capturing Radiance* can turn a would-be loss into a win, so a few wins may be Radiance. The Chronicled Wish is not judged.
- Times are shown in the game server's time zone, exactly as HoYoverse reports them.
- If a screen says the import service is not running, the site is on a host that only serves files. Deploy it with Cloudflare as above.
- If item pictures do not load, the community icon site may be down. Everything still works, with initials in place of icons.

## Credits

- [Ascent](https://github.com/4o3F/Ascent) by 4o3F finds the wish link on Android. It is a separate app (AGPL-3.0) and none of its code is part of Wishbook.
- [Project Amber](https://gi.yatta.moe) provides the item catalog and icons.
- [UIGF](https://uigf.org) is the shared file format for wish history.
- Genshin Impact, its characters and artwork are trademarks and property of HoYoverse.
