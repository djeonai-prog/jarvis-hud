# Panel system

Panels are the visual surfaces the HUD animates in. The brain requests them via
` ```panel ` fenced blocks (see `../brain/README.md`); this module parses and
**hydrates** them with mock data.

## Data-source boundary (IMPORTANT)

Everything in `index.ts` under *MOCK DATA GENERATORS* is **stubbed**. Each
generator fills in plausible demo values for any field the brain omitted and
tags auto-generated payloads with `_mock: true`.

Wiring real data sources (Meta Ads API, analytics, etc.) is a later phase. To do
it cleanly, replace the body of the relevant `mock*` function with a real fetch,
keeping the **return shape identical** so the web client needs no changes. The
parse/strip/emit pipeline stays the same.

## Panel kinds + data shapes

| kind         | data shape |
|--------------|------------|
| `ads_status` | `{spend, currency, roas, impressions, clicks, ctr, conversions, series:[{label,value}]}` |
| `summary`    | `{markdown: string}` |
| `chart`      | `{unit, chartType:"line"\|"bar", series:[{label,value}]}` |
| `browser`    | `{url: string}` (http/https only) |
| `metric`     | `{value, unit, delta, deltaLabel}` |

## API

- `parsePanels(reply)` → `{ cleanText, panels }`
  Extracts every ` ```panel ` block, strips them from the visible text, and
  returns fully-hydrated `Panel` objects (each with a generated `id`).
- `hydratePanel(directive)` → `Panel` — hydrate a single directive.
- `demoPanel(kind)` → `Panel` — build a fully-mocked panel of a kind (used by the
  "show me ads status" demo path in the WS handler).
