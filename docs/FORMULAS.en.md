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

## 4. Take-home pay, severance and job-seeker benefit

### 4.1 Formulas

```
taxable salary = monthly pay − non-taxable allowance
monthly insurance = pension + health + long-term care + employment

pension     = round10( clamp(taxable, 410,000, 6,590,000) × 4.75% )
health      = round10( clamp(taxable × 3.595%, 10,080, 4,591,740) )
long-term   = round10( health × 13.14% )
employment  = round10( taxable × 0.9% )
```

Amounts are rounded down to the nearest 10 won, as payroll practice does. Annual income tax:

```
gross pay       = taxable × 12
earned deduction = banded, capped at 20,000,000
deductions      = basic (1,500,000 × dependants) + worker insurance × 12
tax base        = max(0, gross − earned deduction − deductions)
computed tax    = base × rate − progressive offset
credits         = min(computed, earned-income credit + standard credit 130,000)
decided tax     = max(0, computed − credits) + 10% local income tax
monthly tax     = round(decided tax with local ÷ 12)
take-home       = pay − insurance − monthly tax
```

Severance and its tax:

```
daily average wage = last 3 months' pay ÷ 92
severance          = daily average × 30 × years of service

service deduction  = ≤5y 1,000,000×n / ≤10y 5,000,000+2,000,000×(n−5)
                   / ≤20y 15,000,000+2,500,000×(n−10) / >20y 40,000,000+3,000,000×(n−20)
converted salary   = (severance − service deduction) ÷ years × 12
conversion credit  = ≤8,000,000 all / ≤70,000,000 8,000,000+60% of excess
                   / ≤100,000,000 45,200,000+55% / ≤300,000,000 61,700,000+45%
                   / >300,000,000 151,700,000+35%
retirement tax     = (converted salary − conversion credit) × rate ÷ 12 × years × 1.1
```

Job-seeker benefit (구직급여):

```
base daily wage = min(daily average wage, 113,500)
daily benefit   = clamp(base × 0.6, floor, ceiling)      … floor wins when floor > ceiling
total           = daily benefit × entitled days
```

### 4.2 Constants — 2026 and 2027

```js
2026: { pen: 0.0475, penMin: 410000, penMax: 6590000,
        hi: 0.03595, hiMin: 10080, hiMax: 4591740, lt: 0.1314,
        ei: 0.009, eiOwner: 0.0115, minWage: 10320,
        uiMax: 68100, uiMin: 66048, baseCap: 113500 }
2027: { pen: 0.05, lt: 0.1390, ei: 0.010, minWage: 10700,
        uiMax: 68100, uiMin: 68480 }
```

- 2026 rates: pension 9.5% total, health 7.19%, long-term care 13.14% of the health premium, employment 1.8% (worker 0.9%), from the four-insurance information centre's 2026 calculator and the pension service's January 2026 table.
- Pension base floor 410,000 and ceiling 6,590,000 won a month apply 1 July 2026 – 30 June 2027. Health premium has its own floor and ceiling (20,160 and 9,183,480 won a month for worker and employer together).
- 2027: pension 10% is fixed by statute (National Pension Act, Addenda, Act No. 20903); health stays at 7.19% (committee decision, 8 September 2026); long-term care 13.90% (committee decision, 30 October 2026, decree pending); employment 2.0% (draft decree, not yet promulgated). The page labels the last two as unconfirmed.
- Benefit ceiling 68,100 won for people whose employment ended on or after 1 January 2026 (Enforcement Decree Art. 68, Presidential Decree No. 35934); floor 66,048 won = 10,320 × 8 hours × 80%. Entitled days follow Article 50 and Table 1: 120/150/180/210/240 under age 50, 120/180/210/240/270 for age 50+ or disabled.

### 4.3 Worked example

Monthly pay 3,000,000, non-taxable meal allowance 200,000, one dependant, 2026:

```
pension 133,000 / health 100,660 / long-term care 13,220 / employment 25,200 → 272,080
gross 33,600,000 → earned deduction 10,290,000
deductions 1,500,000 + 3,264,960 → base 18,545,040
computed 1,521,756 → earned credit 735,200 + standard 130,000
decided 656,556 + local 65,655 → 722,211 a year → 60,184 a month
take-home 3,000,000 − 272,080 − 60,184 = 2,667,736
```

Same pay in 2027: pension 140,000 (pension rate 5%), long-term care 14,000, employment 28,000 → take-home 2,658,910.

Severance for three years at that pay: daily average 97,826 → severance 8,804,348 → service deduction 3,000,000 → converted salary 23,217,392 → credit 17,130,435 → base 6,086,957 → 6% → 91,304 → with local tax 100,435. Net 8,703,913.

Benefit for the same pay, under 50, insured 1–3 years: 60% of 97,826 is 58,695, below the floor, so 66,048 a day; 150 days → 9,907,200.

### 4.4 Limits

- Monthly withholding uses the withholding table, not this annual figure divided by twelve. Totals agree over the year; individual months do not.
- Bonuses in the three-month average, DC-plan investment results and mid-service settlements are not modelled.
- The page does not decide eligibility for job-seeker benefit.
- Employer contributions exclude industrial accident insurance; the employer line is therefore a floor.

---

## 5. Jeonse loan interest versus monthly rent

### 5.1 Formulas

```
loan        = max(0, deposit − own cash)
annual interest = loan × rate                    … interest-only assumption
loan deduction  = min(annual interest × 40%, 4,000,000)
tax saved       = loan deduction × marginal rate  … a deduction, so only the rate comes back
jeonse opportunity = own cash × 3% × 2 years
jeonse 2y cost = interest × 2 + opportunity − tax saved × 2

annual rent = monthly rent × 12
rent credit base = min(annual rent, cap)          … 10,000,000 in 2026, 14,000,000 in 2027
rent credit = base × rate                         … 17% up to 55m gross, 15% up to 80m
rent opportunity = rent deposit × 3% × 2 years
rent 2y cost = annual rent × 2 + opportunity − credit × 2

difference = jeonse 2y cost − rent 2y cost
break-even rent = (interest×2 + jeonse opportunity − tax saved×2 + credit×2 − rent opportunity) ÷ 24
```

### 5.2 Constants

```js
const JOANSE = { deductRate: 0.40, deductCap: 4000000, oppRate: 0.03 };
2026: { rentCap: 10000000, rentRateLow: 0.17, rentRateHigh: 0.15 }
2027: { rentCap: 14000000, rentRateLow: 0.17, rentRateHigh: 0.15, youngAlways: true }
```

- Jeonse loan deduction: Income Tax Act Art. 52(4), 40% of principal and interest, 4 million won a year combined with the housing savings deduction.
- Rent credit: Special Taxation Act Art. 95-2. 17% for gross pay up to 55 million won (comprehensive income 45 million), 15% up to 80 million (70 million), 10 million won cap. From rent paid after 1 January 2027 the cap rises to 14 million and youth (15–34) get 17% regardless of income — amendment passed by the National Assembly on 2 December 2026.
- Default loan rate 4.63%: Bank of Korea ECOS, weighted average of new bank jeonse loans in October 2026 (Financial Supervisory Service disclosures for November 2026 range from 3.65% to 6.36%).
- The 3% opportunity cost is an assumption, not a market rate.

### 5.3 Worked example

Deposit 300 million, own cash 100 million, 4.63%, rent 700,000 a month with a 10 million deposit, gross pay 50 million, 2026:

```
loan 200,000,000 → interest 9,260,000 a year → 18,520,000 for two years
loan deduction min(3,704,000, 4,000,000) = 3,704,000; marginal rate 15% → 555,600 a year
jeonse opportunity 6,000,000 → jeonse total 23,408,800
rent 16,800,000 + opportunity 600,000 − credit 2,856,000 → 14,544,000
difference 8,864,800 in favour of rent; break-even rent 1,069,367 a month
```

### 5.4 Limits

- Deposit default risk, house prices and renewal increases are out of scope.
- Guarantee fees, stamp duty and early-repayment fees are not included.
- The page explains but does not decide eligibility for the rent credit (no-home household head, residence registration, 85 m² or 400 million won value).
- Amortising loans cost less interest than the interest-only assumption.
- Half-jeonse cases claiming both reliefs are explained, not calculated.

---

## 6. Freelancer 3.3% refund and health-insurance dependent test

### 6.1 Formulas

```
expenses      = revenue × expense rate            … 49.7% on the part above 40 million
business income = revenue − expenses

deductions    = basic (1,500,000 × dependants) + yellow umbrella (capped)
tax base      = max(0, business income − deductions)
computed tax  = base × rate − progressive offset
credits       = min(computed, pension contribution × 15% + standard credit 70,000)
decided tax   = max(0, computed − credits) + 10% local income tax

withheld      = revenue × 3.3%                    … 3% income tax + 0.3% local
refund (+)    = withheld − tax payable
```

Yellow umbrella deduction caps by business income: 6m up to 4m, 5m up to 8m, 4m up to 15m, 2m above. Pension credit is 15% up to 45 million of comprehensive income, 12% above.

Dependent status requires all three tests:

```
① income        business income ≤ 20,000,000
② business income  no business registration and business income ≤ 5,000,000
③ property      property tax base ≤ 540,000,000
                or ≤ 900,000,000 with income ≤ 10,000,000
```

### 6.2 Constants

```js
const R = {
  simpleCap: 40000000, overRate: 0.497,
  pensionCap: 6000000, pensionRate: 0.15, pensionRateHigh: 0.12, pensionCut: 45000000,
  stdBiz: 70000,
  pibuIncome: 20000000, pibuBiz: 5000000,
  pibuProp: 540000000, pibuPropHigh: 900000000, pibuPropIncome: 10000000
};
```

- Standard expense rate 64.1% (49.7% above 40 million) for personal services, industry code 940909. It is available only when the previous year's revenue was 75 million or less.
- Yellow umbrella: Special Taxation Act Art. 86-3. Pension account: Art. 91-18.
- Dependent rules: National Health Insurance Act Enforcement Rule, Tables 1 (support) and 1-2 (income and property). The 5 million won business-income threshold applies only without business registration; with registration the test fails regardless of amount, and rental income disqualifies either way.

### 6.3 Worked example

Revenue 24 million, 64.1% expense rate, one dependant, no other deductions:

```
expenses 15,384,000 → business income 8,616,000
deductions 1,500,000 → base 7,116,000
computed 426,960 → standard credit 70,000 → decided 356,960 + local 35,696 = 392,656
withheld 792,000 → refund 399,344
dependent: income passes, business income 8,616,000 > 5,000,000 fails, property passes
```

Adding 6 million to a pension account creates a 900,000 credit but the computed tax is 426,960, so the decided tax becomes zero and the refund is the full 792,000. Credits beyond the computed tax are lost.

### 6.4 Limits

- Real filing may use bookkeeping or the industry-specific standard rate; the simple rate is only for revenue up to 75 million.
- Support requirements and the timing of the insurer's data (prior-year income, November to October) are not judged.
- The regional-insurer premium you would pay after losing dependent status is not calculated.
- Other income sources, consolidated taxation and penalties are not modelled.

---

## 7. Verifying


Reproduce any example by entering the stated figures; if a number differs, check the unit (만원 vs KRW), whether the insurance estimate is in use, and whether the standard credit was applied.
