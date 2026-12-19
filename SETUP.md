# Setup Guide

## 1. Add your portrait photo
Place your source portrait at `assets/source/photo.jpeg` (or `assets/source/photo.jpg`).
`assets/source/` is listed in `.gitignore` so the original unstripped photo is never committed.

## 2. Configure personal links & projects
- Edit `config.json` to replace the placeholder `website` (`https://YOUR-PORTFOLIO-URL`) and `email` (`mailto:YOUR@EMAIL`) values, and adjust your bio if needed. Also update the corresponding links in `README.md`.
- Edit `projects.json` to reorder or customize your featured repositories.

## 3. Create the `STATS_TOKEN` secret
1. Go to **GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)**.
2. Generate a new token with **only** the `read:user` scope (no `repo` write or admin scopes needed for public repos and contribution stats).
3. In your `Aum3136/Aum3136` repository, go to **Settings → Secrets and variables → Actions → New repository secret**:
   - Name: `STATS_TOKEN`
   - Value: your `read:user` token.

## 4. Run locally
Install dependencies (only needed for `build_hero.mjs`):
```bash
npm install
```

Copy `.env.example` to `.env` and add your `STATS_TOKEN` for local testing (`.env` is gitignored):
```bash
node scripts/build_hero.mjs && node scripts/update.mjs
```

`scripts/update.mjs` uses only Node 20+ built-in APIs (`fetch`, `fs`) and exits `0` with a warning if `STATS_TOKEN` is missing or the API is rate-limited.
