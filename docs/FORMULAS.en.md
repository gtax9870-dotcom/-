# Formulas and units (English)

Every equation and constant the three calculators use, with its source. Section 3 shows worked examples you can reproduce on screen. Rates live in one object near the top of each file (`RULES`, `GOODS`, `FACTOR`, `MARKETS`, `BRACKETS`).

The interface is Korean; this document is the reference for reading or porting the math.

---

## 0. Units

| Symbol | Meaning | Unit |
|---|---|---|
| t | exported mass | tonnes |
| E | specific embedded emissions per tonne | tCO₂e/t |
| SEFA | specific embedded free allocation deducted per tonne | tCO₂e/t |
| P | CBAM certificate price | €/tCO₂e |
| FX | euro exchange rate | KRW/€ |
| 총급여 | annual gross salary, excluding tax-free items | KRW |
| 과세표준 | tax base = income − deductions | KRW |

Amounts are displayed in 만원 (10,000 KRW) and 억원 (100,000,000 KRW) for readability, but are computed in KRW and rounded only at display.

---

## 1. EU CBAM and product carbon footprint

### 1.1 Equations

```
E_total   = E_default × (1 + mark-up)          … EU default values
E_total   = E_actual                            … verified actual values (no mark-up)

SEFA      = factor(year) × CSCF × benchmark     … deduction per tonne

net       = max(0, E_total − SEFA)              … emissions subject to certificates
certs     = t × net
cost(EUR) = certs × P
cost(KRW) = cost(EUR) × FX
```

Downstream goods (from 2028) approximate the precursor's share by mass `s`:

```
E_eff  = E_total × s
SEFA'  = SEFA × s
net    = max(0, E_eff − SEFA')
```

### 1.2 Free-allocation factor

Share of free allocation still granted to EU producers of CBAM goods; the complement is what an importer pays for. Directive 2003/87/EC, Article 10a(1a).

| Year | 2026 | 2027 | 2028 | 2029 | 2030 | 2031 | 2032 | 2033 | 2034+ |
|---|---|---|---|---|---|---|---|---|---|
| Factor | 97.5% | 95% | 90% | 77.5% | 51.5% | 39% | 26.5% | 14% | 0% |

The 2029→2030 step (26 percentage points) is the steepest in the schedule; by 2034 nothing is deducted.

### 1.3 Mark-up on default values

| Goods | 2026 | 2027 | 2028+ |
|---|---|---|---|
| Cement, iron and steel, aluminium, hydrogen | 10% | 20% | 30% |
| Fertilisers | 1% | 1% | 1% |

### 1.4 Product presets

Default values are the Korea rows of Annex I to Commission Implementing Regulation (EU) 2025/2621 as replaced by (EU) 2026/1740; benchmarks are column B of the Annex to (EU) 2025/2620, point 5. tCO₂e per tonne.

| Good | CN code | Route | E_default | Benchmark |
|---|---|---|---|---|
| Cement clinker (grey) | 2523 10 00 90 | A | 0.920 | 0.666 |
| Portland cement (grey) | 2523 29 00 | — | 0.940 | 0.666 |
| Semi-finished steel (billet, bloom) | 7207 11 14 | C | 2.118 | 1.364 |
| Flat-rolled steel (hot/cold) | 7208 | C | 2.118 | 1.370 |
| Coated flat-rolled steel | 7210 | C | 2.144 | 1.491 |
| Aluminium extrusions, bars (Korea) | 7604 29 90 | L | 1.500 | 0.152 |
| Unwrought secondary aluminium (Korea) | 7601 | L | 0.360 | 0.091 |
| Unwrought primary aluminium (other countries) | 7601 | K | 2.203 | 1.423 |
| Urea | 3102 10 19 | — | 1.540 | 0.902 |
| Ammonium nitrate | 3102 30 90 | — | 2.220 | 0.767 |
| Anhydrous ammonia (other countries) | 2814 10 00 | — | 3.130 | 1.522 |
| Hydrogen (Korea) | 2804 10 00 | — | 14.030 | 5.089 |

Route letters select the benchmark: C = blast furnace/basic oxygen steel, L = secondary aluminium, K = primary aluminium, A/B = grey/white clinker. Where the Korea row is empty (anhydrous ammonia), the "Other Countries and Territories" value applies.

### 1.5 Certificate price

For goods imported in 2026 the official price is the quarterly average of EU ETS auction closing prices.

| Quarter | Q1 | Q2 | Q3 | Q4 |
|---|---|---|---|---|
| €/tCO₂e | 75.36 | 75.28 | 82.32 (published 2026-10-05) | 2027-01-04 |

From 2027 imports the price becomes a weekly average. The calculator takes the price as an input, defaulting to the Q3 2026 official figure, and labels later years as an assumption.

### 1.6 Timeline

| Date | Milestone |
|---|---|
| 2026-01-01 | Definitive period starts; certificates accrue on 2026 imports |
| 2027-02-01 | Certificate sales open on the common central platform |
| 2027-03-31 | First quarterly holding check (50% of embedded emissions) |
| 2027-09-30 | First CBAM declaration and surrender (2026 imports) |
| 2028-01-01 | Downstream expansion (417 steel- and aluminium-intensive codes agreed; formal adoption pending) |
| 2028-07-01 | Distance sales (online orders) covered |
| 2034-01-01 | Free allocation reaches zero |

### 1.7 What the calculator does not do

- It does not compute indirect emissions of purchased electricity or precursors separately; it uses the total embedded value in the default table (direct + indirect).
- The Article 9 carbon-price deduction is not applied.
- The cross-sectoral correction factor is 1.0 for 2026–2030 and editable.
- Certificate rounding is performed by the CBAM registry; the page shows one decimal.
- Electricity, small-consignment relief and product-specific exemptions are out of scope.

---

## 2. Korean year-end settlement and 3.3% business income

### 2.1 Order of calculation

```
(1) income      = employment income + business income
(2) tax base    = income − deductions (personal, insurance, Yellow Umbrella, card)
(3) computed tax = tax base × rate − progressive credit
(4) decided tax  = computed tax − tax credits (employment, pension account, special, standard)
(5) local tax    = decided tax × 10%
(6) settlement   = prepaid income tax × 1.1 − (decided tax + local tax)
    positive = refund, negative = additional payment
```

### 2.2 Employment income deduction (Income Tax Act Art. 47)

| Gross salary | Deduction |
|---|---|
| ≤ 5m KRW | 70% |
| 5m–15m | 3.5m + 40% of excess |
| 15m–45m | 7.5m + 15% of excess |
| 45m–100m | 12m + 5% of excess |
| > 100m | 14.75m + 2% of excess, capped at 20m |

### 2.3 Deductions from income

- **Personal deduction** 1.5m KRW per dependent (taxpayer included).
- **Social insurance**: if left blank, estimated at 9.4% of gross salary (national pension 4.5% + health 3.545% + long-term care 0.4591% + employment 0.9%).
- **Regional pension** (business income only): estimated at 9.5% of business income.
- **Credit/debit cards** (Special Tax Act Art. 126-2): spending above 25% of gross salary earns 15% (credit card) or 30% (debit card, cash receipt), capped at 3m KRW (gross ≤ 70m) or 2.5m (above). The threshold is consumed by credit-card spending first.
- **Yellow Umbrella mutual aid** (Art. 86-3): cap of 6m / 5m / 4m / 2m KRW by business income band (≤4m / ≤8m / ≤15m / above).

### 2.4 Computed tax (Art. 55)

| Tax base | Rate | Progressive credit |
|---|---|---|
| ≤ 14m KRW | 6% | 0 |
| 14m–50m | 15% | 1.26m |
| 50m–88m | 24% | 5.76m |
| 88m–150m | 35% | 15.44m |
| 150m–300m | 38% | 19.94m |
| 300m–500m | 40% | 25.94m |
| 500m–1bn | 42% | 35.94m |
| > 1bn | 45% | 65.94m |

### 2.5 Tax credits

- **Employment income credit** (Art. 59): 55% of computed tax up to 1.3m; above that 715,000 + 30% of the excess. The cap depends on gross salary:

```
G ≤ 33m            → 740,000
33m < G ≤ 70m      → max(660,000, 740,000 − (G−33m)×0.008)
70m < G ≤ 120m     → max(500,000, 660,000 − (G−70m)×0.005)
G > 120m           → max(200,000, 500,000 − (G−120m)×0.005)
```

With both employment and business income, the credit is computed on the employment share of computed tax (employment income ÷ total income).

- **Pension account** (Art. 59-3): up to 6m (pension savings alone) or 9m including IRP; 15% if gross salary ≤ 55m (or total income ≤ 45m without employment income), otherwise 12%.
- **Rent credit** (Special Tax Act Art. 95-2): cap 10m KRW a year, 17% (gross ≤ 55m) or 15%; only for a homeless household head with gross salary ≤ 80m.
- **Insurance** 12% up to 1m; **medical** 15% of the amount above 3% of gross salary (cap 7m for the general case); **donations** 15% up to 10m.
- **Standard credit**: 130,000 KRW for employees, 70,000 for business income (120,000 for a sincere filer), available only when no special credit is claimed. The calculator applies the larger of the two, never both.

### 2.6 Business income (3.3% withholding)

```
expenses      = revenue × simple expense rate (up to 40m) + excess × higher rate
business income = revenue − expenses
prepaid tax   = revenue × 3.3%   (income tax 3% + local income tax 0.3%)
```

The default simple expense rate is 64.1% (49.7% above 40m KRW), the 2025 published rate for personal-service codes such as 940909. Rates differ by industry and year, so the field is editable. The simple method is unavailable if prior-year revenue reached 36m KRW or current-year revenue reaches 75m.

### 2.7 Prepaid tax for employees

When the prepaid amount is left blank, the calculator interpolates the withholding table for one dependent at the 100% election (2026-03 revision):

| Gross salary | 30m | 40m | 60m | 80m | 100m |
|---|---|---|---|---|---|
| Monthly income tax | 29,306 | 102,375 | 326,250 | 628,207 | 1,006,207 |

An entered figure (monthly payslip income tax × 12) overrides the estimate.

---

## 3. Worked examples

### 3.1 Steel, 1,000 tonnes, 2026, P = €82.32, FX = 1,434

```
E_total = 2.118 × 1.10         = 2.3298
SEFA    = 0.975 × 1.00 × 1.370 = 1.33575
net     = 0.99405              → 994.05 certificates
cost    = 994.05 × 82.32       = €81,830 ≈ KRW 117.3m (€81.8 per tonne)
```

Same volume in 2030: E 2.7534, SEFA 0.70555, net 2.04785 → 2,048 certificates ≈ KRW 241.7m.

### 3.2 Freelancer, revenue 24m KRW, simple rate 64.1%, one dependent

```
expenses 15.384m → business income 8.616m
deductions 1.5m + regional pension 0.819m (9.5%) = 2.319m
tax base 6.297m → computed tax 377,849 (6%)
standard credit 70,000 → decided 307,849 + local 30,785 = 338,634
prepaid 24m × 3.3% = 792,000
settlement: refund 453,366 KRW
```

### 3.3 Salary 60m KRW, one dependent, 6m into a pension account

```
employment deduction 12.75m → employment income 47.25m
deductions 1.5m + social insurance 5.64m = 7.14m → tax base 40.11m
computed tax 4,756,500
credits 660,000 (employment) + 720,000 (pension, 12%) + 130,000 (standard) = 1,510,000
decided 3,246,500 + local 324,650 = 3,571,150
prepaid (estimate) 326,250 × 12 × 1.1 = 4,306,500
settlement: refund 735,350 KRW
```

### 3.4 Salary 60m plus 24m of 3.3% side income

```
income 47.25m + 8.616m = 55.866m
deductions 1.5m + 5.64m + 0.819m = 7.959m → tax base 47.907m
computed tax 5,926,122
credits 1,510,000
decided 4,416,122 + local 441,612 = 4,857,734
prepaid (3,915,000 employment + 720,000 business) × 1.1 = 5,098,500
settlement: refund 240,766 KRW
```

The last figure is the one people get wrong: the side income lifts the marginal rate, so a year that looks like a refund can flip to a bill as the business income grows. Change the revenue in the simulator and watch the sign.

---

## 3. Subscription inflation and fixed costs

### 3.1 Formulas

```
sub      = Σ(selected plan prices) + manually entered subscriptions
fixed    = phone + insurance + other fixed costs
month    = sub + fixed
year     = month × 12

rate     = (month − prev) / prev           … when last year's figure (prev) is given
rate     = 0.027                           … otherwise, the official CPI rate

extraM   = month − prev                    … change in the monthly amount
extra1y  = extraM × 12
five     = month × (1 + rate)^5            … same pace for five years

cutM     = month × cut                     … cut ∈ {0.2, 0.3, 0.5}
cut1y    = cutM × 12
cut5y    = cutM × 60
cut5y4   = cutM × ((1 + 0.04/12)^60 − 1) / (0.04/12)   … 4% annual, monthly compounding
```

With `prev` left at zero the page falls back to the official rate and reports the yearly overpayment as `month × (1 − 1/1.027)`, so that "today's bill is 2.7% higher than a year ago" holds in both directions.

### 3.2 Constants

```js
const CPI = { yoy: 0.027, idx: 120.40, label: '’26.11' };
```

- `yoy` 2.7% — Ministry of Data and Statistics, Consumer Price Index, November 2026 (published 2 December 2026), year on year.
- `idx` 120.40 — the same release, CPI index (2020 = 100).
- `CATS` holds plan prices verified in December 2026; edit the numbers there when a service changes its price.

### 3.3 What the prices are

Netflix, YouTube, Disney+, TVING, Wavve and Watcha from each service's plan page (7 December 2026). ChatGPT, Claude and Gemini from official pricing pages including VAT (5–10 December 2026). Melon, Genie, Spotify, Apple Music and YouTube Music from each plan page (23 November 2026). iCloud+, Google One and MYBOX from Apple's support document and each pricing page (8 December 2026). Coupang WOW and Naver Plus from their notices (2 December 2026).

Prices are **web checkout** totals. In-app store prices differ — YouTube Premium is 19,500 KRW through the iOS app against 14,900 KRW on the web, Claude Pro 33,000 against about 29,400 — and the page tells the reader to enter their own figure.

### 3.4 Worked example

Default selection: Netflix Standard 13,500 + YouTube Premium 14,900 + Melon 8,690 + ChatGPT Plus 29,000 + iCloud+ 200GB 4,400 = 70,490. Phone 66,000, insurance 130,000.

```
sub = 70,490 / fixed = 196,000 / month = 266,490 / year = 3,197,880
subscriptions = 70,490 ÷ 266,490 = 26.5% of the monthly total
```

Last year 235,000: `rate = 13.4%`, 5.0× the official rate, 377,880 KRW more over a year, and 499,742 KRW a month in five years. Cutting 30%: 79,947 a month, 959,364 a year, 4,796,820 over five years, 5,300,404 at 4% annual saving.

### 3.5 Limits

- It does not predict the next price increase. The five-year figure simply extends the measured rate.
- Carrier bundles, annual prepay and family plans are not applied automatically; enter the amount your card is charged.
- Amounts are nominal, not real terms. Five million won in five years buys less than it does today.
- Tax treatment (VAT on subscriptions, refunds) and cancellation penalties are out of scope.

---

## 4. Verifying

Reproduce any example by entering the stated figures; if a number differs, check the unit (만원 vs KRW), whether the insurance estimate is in use, and whether the standard credit was applied.
