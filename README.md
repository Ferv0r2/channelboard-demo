# Channelboard: unified ad channel report

Live demo: https://ads.wontae.net

Upload the daily campaign exports from three ad channels (Search Ads, Social Ads, Video Ads), each with its own CSV quirks. Channelboard detects the channel, shows how every column maps before anything is written, replaces rows that already exist, logs changed values, and reports one advertiser's performance across all channels.

> Demo: fictional data. Northpine Outfitters, its campaigns, users, and numbers are invented. Member photos are AI-generated people who do not exist. The three export formats are made up for this demo and do not claim to match any real ad platform.

![Dashboard](docs/shots/dashboard.png)

| Upload result | Campaigns |
| --- | --- |
| ![Upload result with changed rows and a row error](docs/shots/upload-result.png) | ![Campaigns table](docs/shots/campaigns.png) |

Walkthrough video (55 s): [docs/shots/demo.mp4](docs/shots/demo.mp4)

## Try it

```sh
pnpm install
pnpm dev          # http://localhost:5173
```

Sign in with a demo account: `admin@demo` or `staff@demo`, password `demo1234`. Under **Data upload**, the sample files load with one click, or download them from `public/samples/` and drop them in.

## What it does

- **Upload.** The channel is detected from the header row, even with title lines above it. Before anything is applied, the preview shows the column mapping, skipped lines (title, period, and total rows), and row errors with line numbers. Applying splits rows into new, replaced with the same values, and replaced with changed values. Changed values go to the change log as before and after pairs.
- **Data-as-of date.** Channels report on different days. The as-of date is the last day every channel has reported. Date presets end there, a banner names the missing channel and dates, and chart segments touching an incomplete day are dashed.
- **Dashboard.** Eight KPIs with change against the previous period, a daily trend of two chosen metrics (click a KPI to chart it), a by-channel breakdown, and top campaigns by spend.
- **Campaigns.** Search, filters (channel, status, campaigns with no spend), column presets and custom columns, sort, paging, and export to Excel (summary and daily sheets) or CSV.
- **Roles.** Admins manage users and see the change log. Staff see reports, export, and upload. Staff opening an admin address land on the dashboard.

## Export formats

| Channel | Quirks | How they are read |
| --- | --- | --- |
| Search Ads | Title line above the header; every value quoted; `$` and thousands separators; `MM/DD/YYYY` dates; cost includes 10% tax; old files say `Conversions` instead of `Total conversions` | Cost ÷ 1.10, rounded to cents. Conversion value as is. Both header names accepted |
| Social Ads | Report start and end columns; result type per row; spend currency in the header | Only `Website purchases` rows count as conversions and revenue. A row spanning more than one day is an error. A non-USD file is rejected whole |
| Video Ads | Two title lines; `" --"` for blanks; quoted numbers over 1,000; fractional conversions; many `Total:` rows at the end; currency per row | Total rows skipped and listed. Fractions kept. A non-USD row is an error |

Rows with the same channel, date, and campaign replace what is stored. A date or number that can't be read is reported with its line number and not applied.

**Tax choice.** The Korean original divided Search Ads cost by 1.1 to remove 10% VAT. This version keeps that step as a generic "cost includes 10% tax" quirk of the fictional Search Ads export, so spend is always net across channels. If your real exports report net spend, set `SEARCH_TAX_RATE` in `src/domain/parsers.ts` to 0.

## Sample files

`public/samples/` holds four files. Each one exercises a path:

- `search-ads_daily-campaigns_20261216-20261217.csv`: Dec 16 again (one late purchase changes a row) plus Dec 17. A note typed under the data becomes a row error.
- `social-ads_export_2026-12-16_2026-12-17.csv`: same pattern. One spend cell reads `pending`.
- `Campaign report (15).csv`: Video Ads Dec 15 to 17. Fills the lagging days; one changed row; 14 total rows skipped.
- `social-ads_export_EUR-account_2026-12-17.csv`: rejected as a whole, wrong currency.

Apply the first three and every channel reaches Dec 17: the as-of date moves and the banner disappears. The files come from `pnpm samples`, and a test fails if the shipped files drift from the generator.

## How it is built

React 19, TypeScript, Vite, Vitest, Playwright. No backend; state lives in memory.

- `src/domain/`: pure logic, no React. CSV tokenizer with line numbers and encoding detection, one parser per format, upsert planning, coverage (data-as-of), and metric math.
- `src/demo/`: the fictional advertiser. Daily numbers are simulated, written out as raw exports in each channel's format, then read back through the same parsers, so the starting data exercises the parsers too.
- `src/pages/`, `src/components/`: the UI. The trend chart is hand-written SVG: dashed incomplete segments, a separate scale per metric (no dual axis), and a tooltip naming the missing channel were simpler to get right without a charting library. Excel export uses `write-excel-file`, loaded only when you export.

## Checks

```sh
pnpm test         # Vitest: parsers on the sample files, upsert split, data-as-of
pnpm build        # tsc type check, then the production build
pnpm shots        # Playwright: screenshots, role and layout checks, the demo video
```

`pnpm shots` writes to `docs/shots/` and converts the recording with ffmpeg (`/opt/homebrew/bin/ffmpeg`, or set `FFMPEG`). It uses Playwright's Chromium, or the newest Chromium already in the Playwright cache when the expected build is missing (override with `CHROMIUM_PATH`).

## Deploy

The live demo is a static build served by Cloudflare. `pnpm build` then `npx wrangler deploy` publishes it; `wrangler.jsonc` holds the custom domain.
