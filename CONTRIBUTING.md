# Contributing

Bug reports, corrections and pull requests are welcome. This project is small on purpose: seven single-file calculator pages plus one document reader, a small Python module with no dependencies, one test suite, no build step. A change that keeps it that way is more likely to be merged.

## Before you open a pull request

```bash
python3 -m unittest discover -s tests -v     # 52 tests, about a second
python3 tools/sync_catalog.py --check        # the /extract page's constants still match cbam.html
./serve.sh                                   # http://localhost:8000/cbam.html
```

Both must pass. The suite also checks that no page loads an external script, stylesheet or tracker.

## The one rule that matters: change the number everywhere

Every rate lives as a plain constant near the top of its page (`RULES`, `GOODS`, `FACTOR`, `MARKETS`, `BRACKETS`, `CATS`, `CPI`). The same figure is written out in `docs/FORMULAS.md` and `docs/FORMULAS.en.md`, and the worked examples in `examples/worked-examples.md` are recomputed from it.

So a rate change is three edits:

1. the constant in the page;
2. the same value in both formula documents, with the regulation or statute cited next to it;
3. the worked example, if the number moves.

If you change only the page, a test fails on purpose. That failure is the feature: it is how the documents stay true when a rule changes in January.

## Adding a calculator

Copy the closest existing page and replace the script block. Keep the shared design tokens, card rhythm and mobile dock so the seven pages keep looking like one set. If the page needs the CBAM constants, put them in a `<script id="catalog" type="application/json">` block and fill it with `python3 tools/sync_catalog.py` instead of typing them again. Then add the page to the table in `README.md` and `README.ko.md`, and add at least one worked example with every intermediate number so the suite can verify it.

## What we will not merge

- External scripts, fonts, analytics or trackers. The pages must open from a USB stick with no network.
- Former employer, school, phone number, resident-number or account-number shapes in any file. A test scans for these.
- Text lifted from another site. Structure, pacing and visual format can be learned from; sentences cannot be copied.
- A rate change with no source and no date. The footnote under each page carries both.

## Commits and issues

Write the commit subject as what changed for the reader, not which file moved — `CBAM: apply 2027 default-value markup`, not `update cbam.html`. For a bug, say which page, which inputs and what you expected; a screenshot of the result card is enough.

## License

By contributing you agree that your contribution is released under the MIT licence in [LICENSE](LICENSE).
