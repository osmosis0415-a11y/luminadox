# Lumina Docs

[![CI](https://github.com/osmosis0415-a11y/luminadox/actions/workflows/ci.yml/badge.svg)](https://github.com/osmosis0415-a11y/luminadox/actions/workflows/ci.yml)

A local-first writing and research workspace for medical postgraduates. Plan a thesis, collect de-identified study data in an encrypted vault, analyse it, and build presentations and documents. It runs entirely in the browser and works offline.

**Live app:** https://osmosis0415-a11y.github.io/luminadox/

## What's inside

| Area | Page | What it does |
|---|---|---|
| My Thesis | `my-thesis.html` | Stage-by-stage thesis planner, from research question to defence |
| Clinical Research Data Studio | `clinical-research.html` | Encrypted research proforma, record verification, follow-up tracking, quality checks, descriptive analysis |
| Research Studio | `studio.html` | Protocol, literature, presentation and QA workspaces |
| Slides | `slides.html`, `audience.html` | Presentation editor with PowerPoint import/export, presenter notes, pointer and casting to a second screen |
| Docs | `docs.html` | Document editor |
| Data | `data.html` | Dataset cleaning and summaries |
| PDF tools | `pdf-tools.html`, `organize-pdf.html`, `pdf-review.html` | Merge, split, reorder, unlock and annotate PDFs locally |
| Advisor review | `advisor-review.html` | Read-only manuscript sharing for supervisors |

## Privacy

Data stays on your device. Clinical vaults are AES-GCM encrypted with a passphrase-derived key. A few optional features in the Docs editor and reference lookup connect to Google, Firebase, PubMed and Crossref. See [privacy.html](privacy.html) for details.

> Not independently validated for clinical decision-making or identifiable patient records.

## Run locally

No build step. Serve the folder with any static server:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Tests

```bash
npm test                      # unit tests (node --test)
npm run check                 # syntax checks
node tests/studio-quality.cjs # studio integration checks

# browser smoke test
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install --with-deps chromium
node tests/browser-smoke.cjs
```

All of these run in GitHub Actions on every push and pull request.

## Versioning

The current release is in [`VERSION`](VERSION). When you bump it, also update the service-worker cache name in `sw.js` and the version labels in `index.html`, `release-guide.html` (heading) and `clinical-research.html`. `tests/version.test.js` fails if they don't match.

## Deployment

See [README-DEPLOY.md](README-DEPLOY.md) for GitHub Pages setup.

## Licence

All rights reserved. See [LICENSE](LICENSE). Libraries in `vendor/` keep their own licences.
