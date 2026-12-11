# Korea Tax & Carbon Calculators

Four single-file web calculators, built for real decisions rather than demos. No build step, no dependencies, no tracking. Open any HTML file in a browser, or serve the folder as a static site.

| Page | What it calculates | Live reference |
|---|---|---|
| `calc.html` | Korean home purchase — LTV·DSR loan limit, acquisition tax, cash needed, 30-year cost of ownership | [james-tax-quiz-60.web.app/calc](https://james-tax-quiz-60.web.app/calc) |
| `cbam.html` | EU CBAM — embedded emissions (tCO₂e), free-allocation adjustment, certificate count, cost in EUR/KRW, 2026–2034 | [james-tax-quiz-60.web.app/cbam](https://james-tax-quiz-60.web.app/cbam) |
| `year-end.html` | Korea year-end tax settlement and 3.3% withholding — decided tax, refund or extra payment | [james-tax-quiz-60.web.app/year-end](https://james-tax-quiz-60.web.app/year-end) |
| `sub.html` | Subscription inflation — OTT·AI·cloud·phone·insurance vs. the official CPI, and what cutting them frees up over 1 and 5 years | [james-tax-quiz-60.web.app/sub](https://james-tax-quiz-60.web.app/sub) |

Korean interface; the formulas and the data behind them are documented in [`docs/FORMULAS.en.md`](docs/FORMULAS.en.md) (English) and [`docs/FORMULAS.md`](docs/FORMULAS.md) (Korean). [`docs/AI_PATENT_CONTRIBUTION_CHECKLIST.md`](docs/AI_PATENT_CONTRIBUTION_CHECKLIST.md) is a separate self-audit checklist for AI-assisted inventions (Korean, based on the Korean IP office's June 2026 guide).

The four pages share one design system — same tokens, same card rhythm, same mobile dock — so a new calculator can be added by copying one file and swapping the script block.

## Why these four

Each one answers a question people get wrong because the number they need is buried three steps into a rule:

- **Home purchase.** The bank says one number, the tax office another, and the maintenance fee a third. The calculator shows which constraint binds first and what has to be in the account on contract day.
- **CBAM.** A Korean exporter has to know whether the 2028 expansion applies to their product and what a tonne of certificates costs in 2030. Free allocation is phased out year by year, so the answer changes every January.
- **Year-end tax.** A salary earner with a 3.3% side income usually cannot tell whether February brings a refund or a bill. The 3.3% withholding is only a down payment; the real tax comes in May.
- **Subscriptions.** Nobody knows their yearly total until the card statement is sorted by merchant. The point is not the total but the gap: the statistics office added software subscriptions, cloud storage and shopping memberships to the CPI basket in December 2026, so a subscription increase is now official inflation. If your own rate is running five times the national 2.7%, that is the number worth seeing.

## Run it

```bash
git clone <this repo>
cd korea-tax-calculators
python3 -m http.server 8000
# open http://localhost:8000/cbam.html
```

Or host the folder anywhere static: GitHub Pages, Cloudflare Pages, Netlify, Firebase Hosting, S3. Each page is one self-contained file — the CSS and the JavaScript live inside it, so a single file can also be mailed or dropped onto a USB stick.

## Data and sources

Hard-coded figures are 2026 values, with the regulation cited next to them in `docs/FORMULAS.*`:

- CBAM default values — Commission Implementing Regulation (EU) 2025/2621, Annex I, as replaced by (EU) 2026/1740 (Korea rows). Benchmarks — (EU) 2025/2620, Annex point 5, column B. Phase-out factors — Directive 2003/87/EC, Article 10a(1a).
- Korean income tax — Income Tax Act (소득세법) Articles 47, 55, 59, 59-3, 59-4; Restriction of Special Taxation Act (조세특례제한법) Articles 86-3, 95-2; the 2025-12-23 amendment, applied to income of 2026.

- Subscription prices — each service's plan page, verified in December 2026 (web checkout, VAT included). Official inflation from the Ministry of Data and Statistics CPI release of 2 December 2026: index 120.40 (2020=100), +2.7% year on year. The 8 December 2026 CPI basket revision added software subscriptions, cloud storage fees and shopping memberships.
- AI-assisted patents — Patent Act Articles 33, 42, 62, 133 and 229; Korean IP office (지식재산처), *올바른 특허출원 안내서*, 9 June 2026; Seoul High Court 2023누52088 (16 May 2024).

Every rate is a plain constant near the top of each file (`RULES`, `GOODS`, `FACTOR`, `MARKETS`, `BRACKETS`, `CATS`, `CPI`). When a rule changes, edit that object; nothing else moves.

## Customising

Each file keeps its outbound links in one place:

```js
const LINKS = {
  book:  '…',   // your product
  sheet: '…',
  hub:   '…'
};
```

The CTA blocks at the bottom point at the author's own paid materials. Replace them with your own or delete the blocks — the calculators work without them.

## Accuracy and limits

These are estimation tools, not filings. Each page states its assumptions in a footnote: the home calculator assumes a first-home purchase without existing debt; the CBAM calculator uses EU default values and a constant certificate price; the tax simulator covers employment and personal-service business income only, without deductions for housing funds, children's credits, or reductions; the subscription page extends the measured inflation rate for five years and ignores discounts, bundles and real terms. Verify against the tax office (Hometax), the CBAM registry, or a licensed professional before signing or filing.

## License

MIT — see [LICENSE](LICENSE). Use it, fork it, ship it inside your own product.

---

Built by 이건택 (James's Note) — a tax accountant candidate in Seoul who writes the calculators he needs while studying for the 2027 exam.
