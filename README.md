<div align="center">
  <img src="docs/assets/logo.svg" alt="Manaiakalani.com logo" width="96" />
  <h1>Manaiakalani.com</h1>
  <p><strong>Personal site of Maximilian Stein, Product Manager for Microsoft Intune and Microsoft Security.</strong></p>
  <p>
    <a href="LICENSE"><img src="https://img.shields.io/github/license/Manaiakalani/Manaiakalani.com" alt="MIT License" /></a>
    <a href="https://github.com/Manaiakalani/Manaiakalani.com/actions/workflows/azure-static-web-apps-gray-smoke-07ceed71e.yml"><img src="https://github.com/Manaiakalani/Manaiakalani.com/actions/workflows/azure-static-web-apps-gray-smoke-07ceed71e.yml/badge.svg" alt="Azure Static Web Apps CI/CD" /></a>
  </p>
  <p>
    <a href="#tech-stack">Tech Stack</a> &middot;
    <a href="#local-development">Local Development</a> &middot;
    <a href="#license">License</a>
  </p>
  <img src="docs/assets/hero.png" alt="Manaiakalani.com screenshot" width="800" />
</div>

**[Visit manaiakalani.com](https://manaiakalani.com)**

A lightweight, static personal site built with vanilla HTML, CSS, and JavaScript. Home/about, Thoughts, Projects (GitHub API), Uses, Now, a guestbook wall, a colophon, ⌘K, and a GeoCities mode behind the globe (or Konami, or typing `clippy`). Hosted on **Azure Static Web Apps** and deployed via GitHub Actions on every push to `main`. Pretty URLs (`/thoughts`, `/now`, ...) rewrite to the `.html` files.

## Tech Stack

| Layer        | Technology                              |
| ------------ | --------------------------------------- |
| Markup       | HTML5 with semantic elements            |
| Styling      | CSS3 (custom properties, gradient animation) |
| Typography   | [Doto](https://fonts.google.com/specimen/Doto), self-hosted as WOFF2 in `fonts/` |
| Icons        | Inline SVG (no icon font or third-party icon library) |
| Hosting      | Azure Static Web Apps                   |
| CI/CD        | GitHub Actions                          |
| Analytics    | Self-hosted analytics (Rybbit) + real-user Web Vitals |
| Perf budgets | Lighthouse CI                           |
| Dependencies | Dependabot for workflow action updates  |

## Project Structure

```
├── .github/
│   ├── dependabot.yml          # Dependabot configuration
│   └── workflows/              # GitHub Actions CI/CD
├── .well-known/
│   └── security.txt            # Security contact info
├── tests/                      # Playwright fit-and-finish + spacing audits
├── api/                        # Guestbook + visitor counter (Azure Functions)
├── index.html                  # Home/About
├── thoughts.html               # Thoughts
├── projects.html               # GitHub projects
├── uses.html                   # Tools / studio kit
├── now.html                    # Seattle, desk, currently building
├── guestbook.html              # Sign the book
├── colophon.html               # How the site is made
├── 404.html                    # Custom 404
├── humans.txt / llms.txt
├── badge-88x31.png             # Hotlinkable homepage badge
├── style.css / geocities.css
├── icons.js                    # currentColor glyph set
├── components.js               # Shared header + footer
├── command-palette.js          # ⌘K
├── script.js / boot.js / geocities.js
├── search.json                 # Palette content index
├── sw.js / manifest.json       # PWA
├── feed.xml / sitemap.xml
└── staticwebapp.config.json    # CSP, routes, caching
```

## Local Development

No build step is required to preview the site. Open `index.html` in a browser or serve it locally:

```bash
# Python
python -m http.server 8000

# Node.js (npx) — clean URLs work via serve.json
npx serve .
```

If you edit generated artifacts (shared chrome in `components.js`, thought
sources, CSS/JS referenced by the CSP), regenerate and verify them with Node 22.19+:

```bash
npm install
npm run build      # rebuilds thoughts pages/feed/sitemap, chrome, asset stamps, CSP hashes, search index
npm run check      # verifies every generated file is up to date
```

## Environment & Configuration

The static site itself needs no configuration. Optional backend and CI settings:

| Variable | Where | Purpose |
| --- | --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Azure Static Web App settings (API) | Full Firebase service-account JSON; enables the shared Firestore guestbook and hit counter |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | API | Alternative to `FIREBASE_SERVICE_ACCOUNT` (private key may keep `\n` escapes) |
| `RATE_LIMIT_SALT` | API | Salt for hashing client IPs in rate-limit buckets; set a long random secret |
| `RL_GUESTBOOK_LIMIT`, `RL_GUESTBOOK_WINDOW_MS`, `RL_COUNTER_LIMIT`, `RL_COUNTER_WINDOW_MS` | API | Tune write rate limits without redeploying |
| `GITHUB_TOKEN` / `GH_TOKEN` | API | Optional token for the GitHub projects endpoint (raises the anonymous API rate limit) |
| `BASE_URL` | Playwright / scripts | Override the target URL (defaults to `http://localhost:4173`) |

See [`api/README.md`](api/README.md) for the full Firebase and rate-limiting setup.

## Testing & CI

```bash
npx playwright install chromium   # first run only
npm test                          # Playwright suite across 10 viewports (fit-and-finish, spacing, permalinks, responsiveness)
npm run test:api                  # API unit tests (node --test in api/)
npx lhci autorun                  # Lighthouse CI budgets (perf warn, a11y error, best-practices/SEO warn)
```

CI (`.github/workflows/azure-static-web-apps-gray-smoke-07ceed71e.yml`) runs
all five `check:*` consistency checks, the API unit tests, Playwright, and
Lighthouse CI before deploying to Azure Static Web Apps on `main`, then
verifies the live HTML, stylesheet, scripts, and service worker.

## Known Limitations & Troubleshooting

- **Guestbook and hit counter need Firebase.** Without credentials the API
  reports `backend: "unconfigured"`: signatures stay in each visitor's
  `localStorage` and the hit counter stays hidden. A failing backend never
  breaks the page.
- **CSP is hash-pinned.** Editing inline scripts or asset query strings without
  running `npm run build` causes `npm run check` (and CI) to fail on purpose.
- **Thought pages are generated.** `thoughts/<slug>.html`, `feed.xml`,
  `sitemap.xml`, routes, and social cards must be regenerated with
  `npm run build`; `npm run build:og` refreshes social cards when images are missing.

## License

This project is licensed under the [MIT License](LICENSE).
