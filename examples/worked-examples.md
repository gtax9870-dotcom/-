# Worked examples

Three cases you can reproduce on screen, with every intermediate number. The same
figures are asserted in `tests/test_calculators.py`, so if a rate changes in a page and
this file is not updated, `python3 -m unittest discover -s tests` fails.

Open any page in a browser (no server needed) or run `./serve.sh` and use
`http://localhost:8000/cbam.html`.

---

## 1. EU CBAM — 1,000 t of hot-rolled steel sheet, 2026

Page: `cbam.html` · product `steel_flat` · 1,000 t · year 2026 · P = €82.32 · FX = 1,434

```
E_total = 2.118 × (1 + 0.10)      = 2.3298 tCO₂e/t      (2026 default + 10% mark-up)
SEFA    = 0.975 × 1.00 × 1.370    = 1.33575             (free-allocation factor 2026 × benchmark)
net     = 2.3298 − 1.33575        = 0.99405             (max(0, …))
certs   = 0.99405 × 1,000         = 994.05 certificates
cost    = 994.05 × €82.32         = €81,830
cost    = €81,830 × 1,434         = ₩117,344,000  ≈ 1.17억원
```

The same volume in 2030, when the free-allocation factor is 0.515:

```
E_total = 2.118 × 1.30 = 2.75340 · SEFA = 0.515 × 1.370 = 0.70555
net     = 2.04785 → 2,047.85 certificates → ₩241.7m
```

What moves the answer: the mark-up (10% → 20% → 30%), the free-allocation factor
(the 2029→2030 step is 26 percentage points), and the benchmark. The certificate price
is the only input the page cannot source for you after 2026.

---

## 2. Freelancer refund — revenue 24,000,000 KRW, 3.3% withheld

Page: `refund.html` · revenue 24m · simple expense rate 64.1% · one dependent

```
expenses        = 24,000,000 × 0.641        = 15,384,000
business income = 24,000,000 − 15,384,000   =  8,616,000
deductions      = 1,500,000 (basic) + 818,520 (regional pension, 9.5%)
                =  2,318,520
tax base        =  8,616,000 − 2,318,520    =  6,297,480
computed tax    =  6,297,480 × 6%           =    377,849
standard credit =      70,000  (business income)
decided         =     307,849 + local 30,785 = 338,634
prepaid         = 24,000,000 × 3.3%         =    792,000
settlement      =     792,000 − 338,634     =    453,366  (refund)
```

The 3.3% is withheld on revenue; tax is levied on income after expenses. That gap is
the refund, and it disappears as revenue grows into the next bracket.

---

## 3. Year-end settlement — salary 60,000,000 KRW, one dependent, 6m to a pension account

Page: `year-end.html` · worker mode · gross 60m · pension 6m · 4대보험 estimated at 9.4%

```
employment deduction = 12,750,000          (workDeduction at 60m)
employment income    = 47,250,000
deductions           = 1,500,000 (basic) + 5,640,000 (insurance 9.4%)
                     =  7,140,000
tax base             = 40,110,000
computed tax         = 4,756,500
credits              = 660,000 (employment) + 720,000 (pension 12%) + 130,000 (standard)
                     = 1,510,000
decided              = 3,246,500 + local 324,650 = 3,571,150
prepaid (estimate)   = 326,250 × 12 × 1.1 = 4,306,500
settlement           = 735,350  (refund)
```

Salary mode on `salary.html` computes the four insurances one by one instead of the flat
9.4% estimate. At 5,000,000 KRW a month in 2026 that is pension 237,500 + health
179,750 + long-term care 23,610 + employment 45,000 = 485,860 a month, 5,830,320 a year.
Both numbers are correct for their page; the difference is the estimate, not an error.

---

## Checking a page against this file

```
python3 -m unittest discover -s tests -v      # 16 tests
python3 -m unittest tests.test_calculators.TestWorkedExamples -v
```

Every constant a page applies lives in one object near the top of its `<script>`
(`RULES`, `BRACKETS`, `GOODS`, `FACTOR`, `R`). Change it there and the page, the docs and
these tests are the only three places that need to agree.
