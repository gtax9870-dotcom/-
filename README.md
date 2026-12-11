# Korea Tax & Carbon Calculators

Three single-file web calculators, built for real decisions rather than demos. No build step, no dependencies, no tracking. Open any HTML file in a browser, or serve the folder as a static site.

| Page | What it calculates | Live reference |
|---|---|---|
| `calc.html` | Korean home purchase — LTV·DSR loan limit, acquisition tax, cash needed, 30-year cost of ownership | [james-tax-quiz-60.web.app/calc](https://james-tax-quiz-60.web.app/calc) |
| `cbam.html` | EU CBAM — embedded emissions (tCO₂e), free-allocation adjustment, certificate count, cost in EUR/KRW, 2026–2034 | [james-tax-quiz-60.web.app/cbam](https://james-tax-quiz-60.web.app/cbam) |
| `year-end.html` | Korea year-end tax settlement and 3.3% withholding — decided tax, refund or extra payment | [james-tax-quiz-60.web.app/year-end](https://james-tax-quiz-60.web.app/year-end) |

Korean interface; the formulas and the data behind them are documented in [`docs/FORMULAS.en.md`](docs/FORMULAS.en.md) (English) and [`docs/FORMULAS.md`](docs/FORMULAS.md) (Korean).

## Why these three

Each one answers a question people get wrong because the number they need is buried three steps into a rule:

- **Home purchase.** The bank says one number, the tax office another, and the maintenance fee a third. The calculator shows which constraint binds first and what has to be in the account on contract day.
- **CBAM.** A Korean exporter has to know whether the 2028 expansion applies to their product and what a tonne of certificates costs in 2030. Free allocation is phased out year by year, so the answer changes every January.
- **Year-end tax.** A salary earner with a 3.3% side income usually cannot tell whether February brings a refund or a bill. The 3.3% withholding is only a down payment; the real tax comes in May.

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

Every rate is a plain constant near the top of each file (`RULES`, `GOODS`, `FACTOR`, `MARKETS`, `BRACKETS`). When a rule changes, edit that object; nothing else moves.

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

These are estimation tools, not filings. Each page states its assumptions in a footnote: the home calculator assumes a first-home purchase without existing debt; the CBAM calculator uses EU default values and a constant certificate price; the tax simulator covers employment and personal-service business income only, without deductions for housing funds, children's credits, or reductions. Verify against the tax office (Hometax), the CBAM registry, or a licensed professional before signing or filing.

## License

MIT — see [LICENSE](LICENSE). Use it, fork it, ship it inside your own product.

---

Built by 이건택 (James's Note) — a tax accountant candidate in Seoul who writes the calculators he needs while studying for the 2027 exam.
