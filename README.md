# Korea Tax & Carbon Calculators

Seven single-file web calculators, built for real decisions rather than demos. No build step, no dependencies, no tracking. Open any HTML file in a browser, or serve the folder as a static site.

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Python 3.10+](https://img.shields.io/badge/python-3.10%2B-blue.svg)](https://www.python.org/)
[![Dependencies: none](https://img.shields.io/badge/dependencies-none-brightgreen.svg)](#run-it)

<!-- CI badge — turn it on once .github/workflows/tests.yml exists in the repository
     (it is in the working tree; a GitHub App without the workflows permission cannot
     push it, so it is added once through the web UI):
[![tests](https://github.com/gtax9870-dotcom/korea-tax-calculators/actions/workflows/tests.yml/badge.svg)](https://github.com/gtax9870-dotcom/korea-tax-calculators/actions) -->

![The home-purchase calculator with the 2026 stress-DSR rule applied — the shortfall card reads 6억 6,607만원](docs/assets/calc-demo-ko.png)

*One file, no network calls, the rule cited under every result. [The CBAM page](docs/assets/cbam-demo-ko.png) works the same way: product, tonnage, year — and the certificate bill for each year to 2034.*

**Jump to:** [Why these seven](#why-these-seven) · [Run it](#run-it) · [Verify it](#verify-it) · [Data and sources](#data-and-sources) · [Contributing](#contributing) · [License](#license)

## 🧰 Open Core #1 — the free half, and what the paid half is

Everything in this folder is the free half: every formula, every constant, every line of CSS and JavaScript, under MIT. That is deliberate. A calculator is only trustworthy if you can read the rule it applies, and Korean tax and carbon rules change every January.

The paid half is what pays for the next calculator: the same numbers, but finished into something you can hand to a bank, a buyer, or an accountant. If the free version answers "how much", the paid version answers "then what do I file, and in what order".

**The seven live calculators** — all free, no sign-up:

| # | Live page | What it answers |
|---|---|---|
| 1 | [james-tax-quiz-60.web.app/calc](https://james-tax-quiz-60.web.app/calc) | Home purchase — LTV·DSR loan limit, acquisition tax, cash needed on contract day, 30-year cost of ownership |
| 2 | [james-tax-quiz-60.web.app/cbam](https://james-tax-quiz-60.web.app/cbam) | EU CBAM — embedded emissions, free-allocation phase-out, certificate count and cost, 2026–2034 |
| 3 | [james-tax-quiz-60.web.app/year-end](https://james-tax-quiz-60.web.app/year-end) | Year-end tax settlement and 3.3% side income — decided tax, refund or extra payment |
| 4 | [james-tax-quiz-60.web.app/sub](https://james-tax-quiz-60.web.app/sub) | Subscription inflation — yearly total and your own inflation rate against the official CPI |
| 5 | [james-tax-quiz-60.web.app/salary](https://james-tax-quiz-60.web.app/salary) | Take-home pay 2026·2027 — four insurances and income tax, plus severance pay and unemployment benefit from the same salary |
| 6 | [james-tax-quiz-60.web.app/rent](https://james-tax-quiz-60.web.app/rent) | Jeonse loan interest vs monthly rent — two-year total cost including the rent tax credit and opportunity cost |
| 7 | [james-tax-quiz-60.web.app/refund](https://james-tax-quiz-60.web.app/refund) | Freelancer 3.3% refund — what comes back in May, and whether the income disqualifies you as a dependent on someone's health insurance |

**Paid, when you need the finished version:**

- **[Korea Tax Calculator Kit — Excel, $12](https://gtaxplorer.gumroad.com/l/korea-tax-calculator-kit)** — five sheets (year-end settlement, 3.3% business income, fixed costs, rent credit, severance), 11-page usage guide. The calculator gives a number; the workbook gives the sheet you fill in every January.
- **[A one-page diagnosis of your own case, $7.50 (9,900원)](https://james-tax-quiz-60.web.app/diagnosis)** — your figures, re-run, then written as one page: one conclusion, four numbers, three things to do this month. Sample PDF on the page. Korean.
- **Korean buyers** — the same kit is being listed on 크몽 ([@제임스노트](https://kmong.com/@제임스노트)) at 15,000원; the listing opens after review.
- **Support** — buying a sheet is the most direct way to keep these calculators free and current. If you only want to say thanks, [the store](https://gtaxplorer.gumroad.com) has smaller items from $6.90.
<!-- Buy Me a Coffee: add the link here once the page exists, e.g. https://buymeacoffee.com/<handle> -->

Fork it, strip the paid links, ship it inside your own product. The MIT licence covers all of it, and the CTA blocks are the only part that assumes anything about you.

| File | What it calculates |
|---|---|
| `calc.html` | Korean home purchase — LTV·DSR loan limit, acquisition tax, cash needed, 30-year cost of ownership |
| `cbam.html` | EU CBAM — embedded emissions (tCO₂e), free-allocation adjustment, certificate count, cost in EUR/KRW, 2026–2034 |
| `year-end.html` | Korea year-end tax settlement and 3.3% withholding — decided tax, refund or extra payment |
| `sub.html` | Subscription inflation — OTT·AI·cloud·phone·insurance vs. the official CPI, and what cutting them frees up over 1 and 5 years |
| `salary.html` | Take-home pay 2026 and 2027 — national pension, health, long-term care and employment insurance, income tax, severance pay with retirement income tax, and job-seeker benefit (1-day amount × entitled days) |
| `rent.html` | Jeonse loan interest vs monthly rent — two-year net cost with the 40% loan-interest deduction, the 17%/15% rent tax credit, and the opportunity cost of your own cash |
| `refund.html` | Freelancer 3.3% refund and health-insurance dependent test — business income after the standard expense rate, decided tax against what was withheld, and the three income·property tests that decide whether you stay a dependent |

Korean interface; the formulas and the data behind them are documented in [`docs/FORMULAS.en.md`](docs/FORMULAS.en.md) (English) and [`docs/FORMULAS.md`](docs/FORMULAS.md) (Korean). [`docs/AI_PATENT_CONTRIBUTION_CHECKLIST.md`](docs/AI_PATENT_CONTRIBUTION_CHECKLIST.md) is a separate self-audit checklist for AI-assisted inventions (Korean, based on the Korean IP office's June 2026 guide).

The seven pages share one design system — same tokens, same card rhythm, same mobile dock — so a new calculator can be added by copying one file and swapping the script block.

## 🧰 Open Core #2 — the document reader (`/extract`)

The calculators answer "how much". This one answers the step before: **what does the document actually say?**

`extract.html` is the browser half: paste a 송품장 (commercial invoice) or a 고지서 (bill) and it reads the item lines, quantities, HS/CN codes, unit prices and emission factors, then flags where the numbers disagree with each other — kg against tonnes, an HS code of the wrong length, an emission factor outside its sector's range, a line sum that misses the printed total. Everything runs in the page; nothing is sent anywhere.

`aiextract/` is the other half, under MIT:

```bash
python3 -m aiextract analyze examples/ai-extract/invoice-steel-ko.txt
python3 -m aiextract analyze examples/ai-extract/invoice-steel-ko.pdf --year 2030
python3 -m aiextract serve        # MCP server (stdio), five tools
```

It is a deterministic parser and validator on purpose. An LLM may write the sentence around the number; the number itself comes from rules that return the same JSON twice, and the constants are read out of `cbam.html` rather than copied — `tests/test_aiextract.py` fails if the two drift apart. A wrong unit is caught, never silently corrected.

See [`docs/AI_EXTRACT.md`](docs/AI_EXTRACT.md) for the record schema, the 28 validation codes, the MCP tool list and what it cannot read (scanned PDFs, free-form layouts).

## 🧰 Open Core #3 — three Chrome extensions (`chrome-extensions/`)

If the calculators handle the numbers and `/extract` reads the document, the extensions are the tools you use right inside Chrome. Manifest V3, local-only processing, MIT code.

| Extension | What it does | Free | Pro (Gumroad) |
|---|---|---|---|
| [AI Chat Exporter](chrome-extensions/ai-chat-exporter/) | Saves, organises and searches ChatGPT·Claude·Gemini·Grok conversations and exports them as Korean-typeset PDF, Word, Markdown or JSON | 2 folders, 5 search hits, Markdown copy | [$7.99](https://gtaxplorer.gumroad.com/l/ai-chat-exporter-pro) |
| [Expense Extractor](chrome-extensions/hometax-expense-extractor/) | Reads Hometax, card and bank transaction tables, tags account categories and VAT deduction, and exports Excel-ready CSV and a report | 3 scans/month, 20 rows | [$9](https://gtaxplorer.gumroad.com/l/hometax-expense-extractor-pro) |
| [Creator SEO Checker](chrome-extensions/creator-seo-checker/) | Scores a Naver blog, Tistory or YouTube post's title, body and tags out of 100 and suggests fixes | Free | — |

Pro licences are verified with a Gumroad licence key; both Pro extensions are also available as a [$12.99 bundle](https://gtaxplorer.gumroad.com/l/chrome-extensions-pro-bundle).
Install, licence and privacy details are in [`chrome-extensions/README.md`](chrome-extensions/README.md).

## Why these seven

Each one answers a question people get wrong because the number they need is buried three steps into a rule:

- **Home purchase.** The bank says one number, the tax office another, and the maintenance fee a third. The calculator shows which constraint binds first and what has to be in the account on contract day.
- **CBAM.** A Korean exporter has to know whether the 2028 expansion applies to their product and what a tonne of certificates costs in 2030. Free allocation is phased out year by year, so the answer changes every January.
- **Year-end tax.** A salary earner with a 3.3% side income usually cannot tell whether February brings a refund or a bill. The 3.3% withholding is only a down payment; the real tax comes in May.
- **Subscriptions.** Nobody knows their yearly total until the card statement is sorted by merchant. The point is not the total but the gap: the statistics office added software subscriptions, cloud storage and shopping memberships to the CPI basket in December 2026, so a subscription increase is now official inflation.
- **Take-home pay.** Korean payroll has four separate insurances with different bases and different ceilings, and the pension base stopped at 6.59 million won a month in July 2026. The same page then answers the two questions people ask right after "what do I actually get" — what is my severance pay worth, and what would unemployment benefit be.
- **Jeonse vs. rent.** The comparison is asymmetric and that is why people get it wrong: rent earns a tax credit worth up to 1.7 million won a year, while a jeonse loan earns a deduction worth only the marginal rate. Adding the opportunity cost of the deposit usually flips the answer.
- **Freelancer refund.** 3.3% is withheld on revenue, but tax is levied on income after expenses. For personal services with a 64.1% standard expense rate the difference is a refund most freelancers never claim — and the same income figure is what pushes them off a family member's health insurance.

## Run it

```bash
git clone https://github.com/gtax9870-dotcom/-.git korea-tax-calculators
cd korea-tax-calculators
python3 -m http.server 8000
# open http://localhost:8000/cbam.html
```

Or host the folder anywhere static: GitHub Pages, Cloudflare Pages, Netlify, Firebase Hosting, S3. Each page is one self-contained file — the CSS and the JavaScript live inside it, so a single file can also be mailed or dropped onto a USB stick.

`./serve.sh` starts the same server on port 8000 (override with `PORT=9000 ./serve.sh`).

## Repository layout

```
calc.html cbam.html year-end.html sub.html salary.html rent.html refund.html   the seven pages
chrome-extensions/           three Chrome extensions (AI Chat Exporter · Expense Extractor · Creator SEO Checker)
serve.sh                     local preview — no build step, no dependencies
CONTRIBUTING.md              how to change a rate, add a calculator, run the tests
CHANGELOG.md                 what changed, by the law it applies
docs/assets/                 screenshots used in this README
docs/FORMULAS.md             every equation and constant, with its source (Korean)
docs/FORMULAS.en.md          the same document in English
docs/AI_PATENT_CONTRIBUTION_CHECKLIST.md   self-audit checklist for AI-assisted inventions
examples/worked-examples.md  three cases with every intermediate number
aiextract/                   invoice/bill parser, validator, CBAM estimate, CLI, MCP server (stdlib only)
extract.html                 the /extract page — same parser in JavaScript, runs offline
examples/ai-extract/         four sample documents (clean and deliberately broken) + one Korean PDF
tools/sync_catalog.py        refills the page's catalog block from cbam.html
tools/verify_page_js.py      checks the page's JavaScript against the Python module
docs/AI_EXTRACT.md           how the reader works, its codes, its limits
tests/test_calculators.py    verification suite (Python 3, standard library only)
.github/workflows/tests.yml  CI: the same suite on Python 3.10–3.12
```

## Verify it

```bash
python3 -m unittest discover -s tests -v      # 52 tests, about a second
```

The suite is Python only because the calculators are static HTML: there is no build and no runtime to import. It checks four things.

1. **Self-contained** — every page has an inline script, no external script or stylesheet, and no tracker (`gtag`, `fbq`, `adsbygoogle`).
2. **No identifiers** — no former employer or school name, no phone number, resident-number or account-number shape in any file.
3. **Constants** — the rate tables are parsed out of each page's JavaScript and compared with `docs/FORMULAS*.md`: income tax brackets (소득세법 제55조), the four insurances for 2026 and 2027, the CBAM free-allocation factors (Directive 2003/87/EC Art. 10a(1a)), the CBAM default values and benchmarks (Regulations (EU) 2025/2621, 2025/2620), and the year-end limits and rates.
4. **Numbers** — the worked examples in `examples/worked-examples.md` are recomputed with a reference implementation of the same formulas. Edit a rate in a page and forget the document, and a test fails.
5. **The document reader** — the parser's fields, the eight anomaly types, the PDF path against the text path, the MCP round trip through stdio, CLI exit codes, and the page's JavaScript against the Python module (`tools/verify_page_js.py`, needs `dukpy`).

What it does not cover: rendering, number formatting, the DOM, and the email form. Those need a browser, so open the page.

## Data and sources

Hard-coded figures are 2026 values (2027 where the law is already decided), with the regulation cited next to them in `docs/FORMULAS.*`:

- CBAM default values — Commission Implementing Regulation (EU) 2025/2621, Annex I, as replaced by (EU) 2026/1740 (Korea rows). Benchmarks — (EU) 2025/2620, Annex point 5, column B. Phase-out factors — Directive 2003/87/EC, Article 10a(1a).
- Korean income tax — Income Tax Act (소득세법) Articles 47, 48, 52, 55, 59; Restriction of Special Taxation Act (조세특례제한법) Articles 86-3, 95-2, 95-3; the 2025-12-23 amendment applied to income of 2026.
- Four insurances 2026 — national pension 9.5% (worker 4.75%, base capped at 6,590,000 won a month from July 2026), health insurance 7.19% (worker 3.595%), long-term care 13.14% of the health premium, employment insurance 1.8% (worker 0.9%). 2027 — pension 10% (statute), health frozen at 7.19%, long-term care 13.90% (committee decision), employment 2.0% (decree draft).
- Unemployment benefit 2026 — 60% of the average daily wage, floor 66,048 won and ceiling 68,100 won (Employment Insurance Act Articles 45·46·50; Enforcement Decree Article 68), 120–270 days by age and insured period.
- Severance — Labour Standards Act Article 34, Income Tax Act Articles 47-2·48 (conversion to a 12-month equivalent, 8 million won exemption threshold).
- Subscription prices — each service's plan page, verified in December 2026. Official inflation from the Ministry of Data and Statistics CPI release of 2 December 2026: index 120.40 (2020=100), +2.7% year on year.
- Rent tax credit — 17% up to 55 million won gross pay, 15% up to 80 million won, 10 million won annual rent cap (14 million won from 2027 for rent paid after 1 January 2027, and 17% for youth), Special Taxation Act Article 95-2. Jeonse loan deduction — 40% of principal and interest paid, 4 million won cap, Income Tax Act Article 52(4).
- Health insurance dependent — annual income 20 million won, business income 5 million won without registration, property tax base 540 million won (National Health Insurance Act Enforcement Rule, attached Tables 1 and 1-2).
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

The CTA blocks at the bottom point at the author's own paid materials. Replace them with your own or delete the blocks — the calculators work without them. The email-capture form on the three newest pages posts to a Google Form; delete the `MAIL` constant in the script block to remove it, and nothing else changes.

The `<head>` of each page carries a `canonical`, an `og:url` and a `WebApplication` JSON-LD block that point at the author's live site (`james-tax-quiz-60.web.app`). If you host a copy, replace those three URLs with your own origin — everything else, including the structured data, can stay.

## Accuracy and limits

These are estimation tools, not filings. Each page states its assumptions in a footnote: the home calculator assumes a first-home purchase without existing debt; the CBAM calculator uses EU default values and a constant certificate price; the tax simulator covers employment and personal-service business income only; the subscription page extends the measured inflation rate for five years; the salary page divides the annual income tax by twelve, while payroll actually withholds through the withholding table and settles in February; the rent page assumes an interest-only jeonse loan and a 3% opportunity cost on your own cash; the refund page uses the personal-service standard expense rate and does not judge eligibility for the benefit. Verify against Hometax, the CBAM registry, the employment centre (1350), or a licensed professional before signing or filing.

## Contributing

Bug reports and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) has the test command, the three places a rate change has to land, and what a new calculator needs. The short version: change the constant in the page **and** `docs/FORMULAS*.md`, or the suite fails on purpose. Recent changes are in [CHANGELOG.md](CHANGELOG.md).

## License

MIT — see [LICENSE](LICENSE). Use it, fork it, ship it inside your own product.

---

Built by James's Note — a Seoul-based maker of tax, property and carbon calculators and Chrome extensions.
