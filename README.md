# startx402 — Live x402 Demand Monitor & Builder Playbook

**Live site:** [https://startx402.com](https://startx402.com)  
**Builder Playbook:** [https://startx402.com/start.html](https://startx402.com/start.html)

Independent, daily on-chain measurement of the **x402** agent-payment economy on **Base (USDC)** — plus a practical launch playbook built from running 14 live x402 endpoints in production.

## What's in this repository

- **`site/`** — Dependency-free static dashboard and Builder Playbook (plain HTML, CSS, vanilla JS, and hand-rolled SVG charts; zero build step, zero runtime third-party requests).
- **`site/*.json` & `site/llms.txt`** — Open daily snapshots of verified EIP-3009 x402 settlements vs. raw wallet inflow, category breakdowns, and top earning wallets (CC-BY 4.0).
- **`scripts/validate_palette.js`** — WCAG contrast check for light/dark chart tokens.

## Open Data Endpoints (CC-BY 4.0)

All JSON files are updated daily and free to use, cite, or feed into agents and dashboards with attribution to **startx402.com**:

| Endpoint | Description |
|---|---|
| [`/state-of-x402.json`](https://startx402.com/state-of-x402.json) | Compact live summary (7d / 14d / 30d verified x402 vs. inflow, top wallets, Bazaar floor) |
| [`/llms.txt`](https://startx402.com/llms.txt) | Plain-text live briefing formatted for AI assistants and crawlers |
| [`/current.json`](https://startx402.com/current.json) | Latest rolling 7-day window totals and top earner |
| [`/daily.json`](https://startx402.com/daily.json) | Full daily series by category since 2026-04-24 |
| [`/categories.json`](https://startx402.com/categories.json) | Per-listing Bazaar category floor and call counts |
| [`/history.json`](https://startx402.com/history.json) | Weekly scan archive and category breakdown |

## Run locally

Serve `site/` over HTTP (browsers block `fetch()` over `file://`):

```bash
cd site
python -m http.server 8899
```

Then open [http://127.0.0.1:8899](http://127.0.0.1:8899).

Validate the light/dark palette tokens:

```bash
node scripts/validate_palette.js
```

## Contributing

Hit an undocumented x402 production trap, SDK quirk, or facilitator edge case? Open an issue or PR to add it to `site/start.html` so other builders don't hit the same landmine.

## License & Disclaimers

- **Independent project:** Maintained by Abe (operator of StackBooks, StackBill, Dicta-Notes, and Imagcon). **Not affiliated with or endorsed by** the x402 Foundation, the Linux Foundation, or Coinbase.
- **Excluded ≠ fraudulent:** Automated on-chain attribution flags (`linked-funding`, `self-paid`, `infra`) discount unverified demand and never assert intent or wrongdoing. Run a listed wallet or spotted an error? Open a [GitHub issue](https://github.com/Explorer-64/startx402/issues) with tx/address context for a dated correction.
- **Code & playbook (`site/*.html`, `site/*.css`, `site/js/*`, `scripts/*`):** MIT License — see [LICENSE](LICENSE).
- **Published datasets (`site/*.json`, `site/llms.txt`):** [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/) with attribution to `startx402.com`.
- **PWA icons & favicon:** Generated with [Imagcon](https://imagcon.app).
