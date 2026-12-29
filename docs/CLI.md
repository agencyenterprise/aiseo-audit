# CLI and Configuration Guide

This guide covers every `aiseo-audit` command-line option, output mode, and configuration field. For a shorter introduction, start with the [project README](../README.md).

## Installation

Requires Node.js 22.23.4 or later and npm 10 or later.

```bash
# Run without installing.
npx aiseo-audit https://example.com

# Install as a project-local development tool.
npm install --save-dev aiseo-audit

# Install globally.
npm install -g aiseo-audit
```

## Options

| Option                 | Description                                                                  | Default                       |
| ---------------------- | ---------------------------------------------------------------------------- | ----------------------------- |
| `[url]`                | URL to audit                                                                 | —                             |
| `--sitemap <url>`      | Audit all URLs in a sitemap                                                  | —                             |
| `--signals-base <url>` | Base URL for `robots.txt`, `llms.txt`, and `llms-full.txt`                   | Audited URL or sitemap origin |
| `--query <query>`      | Target query; repeatable, no maximum                                         | —                             |
| `--domain <type>`      | Page profile: `auto`, `product`, or `informational`                          | `auto`                        |
| `--engine <preset>`    | Experimental category weighting: `generic`, `gemini`, `gpt`, or `perplexity` | `generic`                     |
| `--json`               | Render JSON                                                                  | —                             |
| `--md`                 | Render Markdown                                                              | —                             |
| `--html`               | Render HTML                                                                  | —                             |
| `--out <path>`         | Write output to a file and infer format from `.json`, `.md`, or `.html`      | —                             |
| `--fail-under <n>`     | Exit with code 1 when the score is below `n`                                 | —                             |
| `--timeout <ms>`       | HTTP request timeout in milliseconds                                         | `45000`                       |
| `--user-agent <ua>`    | HTTP User-Agent                                                              | `AISEOAudit/<version>`        |
| `--config <path>`      | Load an explicit config file                                                 | Auto-discovered               |
| `--tldr`               | Emit only the score and top three fixes                                      | —                             |
| `--diff`               | Record the run and compare it with the previous tracked run                  | —                             |
| `--all`                | With `--diff` and no URL, render every tracked URL                           | —                             |
| `--baseline <path>`    | Compare with a JSON result without updating tracked history                  | —                             |

Provide either `[url]` or `--sitemap`, except when using `--diff --all`. Pass at most one explicit output-format flag. Explicit flags take precedence over an extension inferred from `--out`, which takes precedence over the configured default format.

## Target Queries and Page Profiles

### Target queries

The repeatable `--query` option enables the Query Alignment category. It measures term coverage in structural fields and body content plus aspect coverage for every supplied query.

```bash
aiseo-audit https://example.com/guide \
  --query "how to set up sso" \
  --query "saml vs oidc" \
  --query "sso troubleshooting checklist"
```

Any number of queries is accepted across CLI flags and config. About five usually gives a more stable measurement than a single query. The category uses the weakest query rather than the average and includes per-query detail in JSON output.

A saved snapshot can be tested against new queries with no new fetch. Every other part of a replay stays fixed, so the page, the configuration and the evaluation date are the ones that were captured.

```bash
aiseo-audit --replay inputs.json --query "best project management software"
```

### Domain profiles

`--domain auto|product|informational` selects the page profile. Auto-detection uses Product or Offer JSON-LD and related signals.

Product pages receive the conditional Product Fit category for price, technical specifications, and comparison content. They also receive a missing-price Citation Fitness gate. Informational pages receive an explanatory-depth check instead.

### Engine presets

`--engine generic|gemini|gpt|perplexity` applies an experimental, static category-weight overlay. Presets reweight existing categories; they do not change measurements. Treat them as starting points rather than validated per-engine models.

## Output Formats

### Terminal

The default terminal report includes the overall score, four pipeline stages, category and factor details, evidence-tier badges, and recommendations.

```bash
aiseo-audit https://example.com
```

### JSON

JSON contains all score, stage, factor, evidence, raw-data, and recommendation fields. It is the best format for integrations.

```bash
aiseo-audit https://example.com --json
```

### Markdown

Markdown includes stage and category tables, factor details, and recommendations with steps and code examples when available.

```bash
aiseo-audit https://example.com --md
```

### HTML

HTML is a self-contained report with inline styling and SVG charts.

```bash
aiseo-audit https://example.com --out report.html
```

### TL;DR

`--tldr` emits only the score and top three highest-weight fixes. It works with every output format and can be combined with `--out`.

```bash
aiseo-audit https://example.com --tldr
aiseo-audit https://example.com --tldr --out summary.json
```

TL;DR is available for single-page audits and diffs. It cannot be combined with `--sitemap`.

## Tracking Results Over Time

`--diff` records an audit and compares it with the previous tracked run for the normalized URL.

```bash
# Establish a baseline.
aiseo-audit https://example.com --diff

# Record another run and display changes.
aiseo-audit https://example.com --diff
```

Each run writes a full JSON result beneath `historyDir` and appends a history entry to the discovered config. Config writes are atomic and paths are stored relative to the config file.

`--diff` is the only option that writes files without `--out`. If config discovery finds no file, it creates `aiseo.config.json` in the current directory. Add the history directory to `.gitignore` for local-only tracking, or commit it when the audit history should travel with the repository.

Example managed history:

```json
{
  "historyDir": "./audits",
  "diff": {
    "https://example.com": [
      {
        "path": "audits/example-2026-04-10.json",
        "timestamp": "2026-04-10T12:00:00.000Z",
        "score": 59
      }
    ]
  }
}
```

### Save a formatted report too

`--diff` always writes the JSON baseline. Add `--out` to save a human-readable report separately:

```bash
aiseo-audit https://example.com --diff --out ./audits/report.html
```

### Explicit baseline

`--baseline` compares a live result with a specific prior JSON file and does not update history:

```bash
aiseo-audit https://example.com --baseline ./previous-audit.json
```

### Cross-URL timeline

```bash
aiseo-audit --diff --all
aiseo-audit --diff --all --out timeline.html
```

The timeline displays every URL in the configured history with score progression and an inline chart in HTML.

## Sitemap Audits

```bash
aiseo-audit --sitemap https://example.com/sitemap.xml
aiseo-audit --sitemap https://example.com/sitemap.xml --out report.html
aiseo-audit --sitemap https://example.com/sitemap.xml --fail-under 70
```

The result contains:

- The average score and grade plus successful and failed URL counts.
- Site-wide category averages.
- A host-level profile of site-name consistency, Organization schema, bylines, and about/contact presence.
- Per-URL scores, grades, and leading recommendations.

Sitemap indexes are traversed and flattened through five levels. Domain signals are cached per final origin. URLs are processed sequentially by default; `--max-urls`, `--concurrency`, and `--progress` control larger runs. Failed pages cause exit code 2 unless `--failed-pages ignore` explicitly permits partial coverage.

The default domain-signal location is the sitemap origin. Override it when a subdirectory deployment or other topology needs a different base:

```bash
aiseo-audit \
  --sitemap https://example.com/projects/sitemap.xml \
  --signals-base https://example.com
```

`--diff`, `--baseline`, and `--tldr` are not supported with sitemap audits.

## Saving a Whole Site

```bash
aiseo-audit site --sitemap https://example.com/sitemap.xml --into ./site
aiseo-audit site --urls pages.txt --into ./site
```

The `site` command saves every page with its snapshot, its audit and the time it was read. Later tests then run on the saved pages and need no new fetch.

| Option                      | Meaning                                                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------- |
| `--sitemap <url>`           | Save every page listed in this sitemap. Sitemap indexes are followed.                     |
| `--urls <path>`             | Save the pages listed in this file, one address per line.                                 |
| `--cited-in <study-folder>` | Save the pages cited by the answers the `ask` command saved in this folder.               |
| `--wave <name>`             | With `--cited-in`, the collection whose cited pages are saved. The default is the latest. |
| `--into <folder>`           | Folder the pages are saved in. Required.                                                  |
| `--pause <ms>`              | Pause between two pages of the same site. The default is 5000.                            |
| `--max-pages <count>`       | Save at most this many pages in this run.                                                 |
| `--json`                    | Output the run summary as JSON.                                                           |

The command also accepts `--timeout`, `--user-agent` and `--config`.

- **Resuming.** A page that is already saved is not fetched again, so running the same command again continues where the last run stopped.
- **Refusals.** With `--sitemap`, the run stops at the first page the site refuses with HTTP 403 or 429 or a bot challenge. With `--urls` and `--cited-in`, a refused page is skipped and the run goes on, because the list can span many sites.
- **What is written.** Each page is one JSON file under `<folder>/pages/`. `<folder>/saved-pages.csv` lists every saved page with the time it was read, its address, title, word count, score and grade.
- **Exit code.** The command exits with 0 when no page is left to save, and with 1 otherwise.

## Testing a Question Bank

```bash
aiseo-audit questions questions.txt --against ./site
aiseo-audit questions questions.txt --url https://example.com/pricing --json
aiseo-audit questions questions.txt --against ./site --values values.csv --out questions.md
```

The `questions` command tests a file of questions against saved pages, live pages or both. The file holds one question per line, and a line that starts with `#` is a note.

| Option               | Meaning                                                                                |
| -------------------- | -------------------------------------------------------------------------------------- |
| `--against <folder>` | Test the pages saved in this folder by the `site` command.                             |
| `--url <url>`        | Test this live page. Repeat the option for several pages.                              |
| `--values <path>`    | CSV file of placeholder values, with a header row and an optional `page` column.       |
| `--json`, `--md`     | Output as JSON or Markdown. The default is plain text.                                 |
| `--out <path>`       | Write the report to a file. The file extension picks the format when no flag is given. |

For each page the report shows how many questions the page has every term for, the terms it is missing most often, and the two questions it covers best and worst.

A question can hold a placeholder in braces, such as `office cleaning in {location}`. The values file fills it in:

```csv
page,location
https://example.com/dallas,"Dallas, Texas"
https://example.com/houston,"Houston, Texas"
```

A row with a `page` value applies to that page only, and a row without one applies to every page. A question whose placeholder has no value for a page is left out for that page.

## Asking the Assistants

```bash
aiseo-audit ask questions.txt \
  --assistant openai:<model> --assistant anthropic:<model> \
  --repeat 20 --brand "Example" --site example.com \
  --into ./study --env-file .env
```

The `ask` command sends every question in the file to every assistant you name and saves every answer. It is the only command that reads API keys, it calls the assistants with your own keys, and it costs money to run. The page audit never uses it.

| Option                                          | Meaning                                                                                                        |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `--assistant <provider:model>`                  | Assistant to ask. Repeat the option for several. There is no default model.                                    |
| `--assistants <path>`                           | JSON file listing assistants, for any assistant that needs a setting other than its model.                     |
| `--repeat <count>`                              | Times each question is asked. Required unless `--settle` is given.                                             |
| `--settle`                                      | Ask only the first question, 100 times unless `--repeat` says otherwise, and show the rate as runs were added. |
| `--brand <name>`                                | Brand to look for in the answers. Required.                                                                    |
| `--site <domain>`                               | The brand's site, to count the answers that cite it.                                                           |
| `--into <folder>`                               | Folder the answers are saved in. Required.                                                                     |
| `--wave <name>`                                 | Name of this collection. The default is today's date.                                                          |
| `--way <way>`                                   | How to ask: `live`, `controlled` or `both`. The default is `live`.                                             |
| `--pages <folder>`                              | Controlled asking: the folder of saved pages the assistant answers from.                                       |
| `--page <url>`                                  | Controlled asking: the saved page under test.                                                                  |
| `--edited-page <path>`                          | Controlled asking: an HTML file of the edited page, asked in place of the saved one.                           |
| `--city`, `--region`, `--country`, `--timezone` | Place of the buyer asking, passed to assistants that accept one.                                               |
| `--no-web-search`                               | Ask live without web search.                                                                                   |
| `--concurrency <count>`                         | Calls made at once. The default is 3.                                                                          |
| `--env-file <path>`                             | File that holds the keys.                                                                                      |
| `--json`                                        | Output the summary as JSON.                                                                                    |

### Assistants

Three connections ship with the tool, and each one states whether it can search the web.

| Provider           | Key it reads                   | Web search | Notes                                                                                                                     |
| ------------------ | ------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| `openai`           | `OPENAI_API_KEY`               | Yes        | OpenAI's Responses API.                                                                                                   |
| `anthropic`        | `ANTHROPIC_API_KEY`            | Yes        | Anthropic's Messages API.                                                                                                 |
| `chat-completions` | The `keyName` you give, if any | No         | Any endpoint that speaks the chat completions format, which providers often call OpenAI-compatible. It needs a `baseUrl`. |

An answer from a connection that cannot search is labeled as given without web search, so it is never mixed with answers that searched.

`--assistant provider:model` is enough for the first two. A file passed with `--assistants` lists assistants as JSON and can change any default below.

```json
[
  {
    "provider": "chat-completions",
    "model": "<model>",
    "baseUrl": "https://openrouter.ai/api/v1",
    "keyName": "OPENROUTER_API_KEY"
  },
  {
    "provider": "anthropic",
    "model": "<model>",
    "apiVersion": "2026-10-21",
    "maxOutputTokens": 8000
  }
]
```

| Setting             | What it changes                                          | Default                                                                                                               | Read by               |
| ------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `baseUrl`           | Address of the API.                                      | `https://api.openai.com/v1` for `openai`, `https://api.anthropic.com/v1` for `anthropic`, none for `chat-completions` | All three             |
| `keyName`           | Environment variable that holds the key.                 | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, no key for `chat-completions`                                                  | All three             |
| `webSearch`         | Whether the assistant may search the web.                | On                                                                                                                    | `openai`, `anthropic` |
| `webSearchToolType` | Version of the provider's web search tool.               | `web_search` for `openai`, `web_search_20260318` for `anthropic`                                                      | `openai`, `anthropic` |
| `reasoningSummary`  | Whether a summary of the reasoning is requested.         | On                                                                                                                    | `openai`, `anthropic` |
| `apiVersion`        | Value of the `anthropic-version` header.                 | `2026-10-21`                                                                                                          | `anthropic`           |
| `maxOutputTokens`   | Largest answer, in tokens. Anthropic's API requires one. | 16000                                                                                                                 | `anthropic`           |

A setting that a connection does not read has no effect on it. The defaults are in `src/modules/answer-collection/constants.ts`.

### Live and controlled asking

The two ways of asking answer different questions, and the right one depends on what you want to learn.

| Way          | What happens                                                                                                     | Use it when                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `live`       | The question is sent as a buyer would send it, with web search on, and the assistant finds its own sources.      | You want to know where the brand stands today, or to track it over time.                 |
| `controlled` | The assistant is handed the saved pages in `--pages`, with web search off, and is told to answer from them only. | You want to know whether one page makes the difference, with everything else held still. |

Controlled asking always asks twice. With `--page` alone, each question is asked once with the page in the set and once without it. With `--edited-page` as well, each question is asked once with the page as saved and once with the edited page in its place.

```bash
aiseo-audit ask questions.txt --assistant openai:<model> --repeat 20 --brand "Example" --into ./study \
  --way controlled --pages ./set --page https://example.com/dallas
```

The folder in `--pages` is the fixed set, so it should hold only the pages you want the assistant to choose between: your own page and the pages the live answers cited. Every page in the folder is sent with every question, and the command prints the number of pages and words before it starts. The pages are sent in address order, and the exact instruction given to the assistant is in `src/modules/answer-collection/constants.ts`.

### Choosing the number of repeats

The same question can return a different answer the next time, so one run says little. The `--settle` step shows how many runs a stable rate needs.

```bash
aiseo-audit ask questions.txt --assistant openai:<model> --brand "Example" --into ./study --settle
```

It asks the first question in the file 100 times and prints the rate after every ten runs. The smallest number of runs after which the rate stops moving is the number to pass as `--repeat`. The step is saved as its own collection, named for the date and ending in `-settling`, so it is never mixed into a comparison.

### What is saved

Each collection is a dated wave in `<folder>/waves/<wave>/`, and it holds three files.

| File            | What it holds                                                                                                                                                                                                                                                                                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `answers.jsonl` | One answer per line: the question, the answer, the searches the assistant ran, the sources it read, the links it cited and its reasoning summary. Each answer is labeled with the provider, the model you named, the exact model the API reported, the way it was asked, whether web search was on, the buyer's place, the run number, the time, and that it was collected through the API. |
| `wave.json`     | How the wave was collected: the brand, the questions, the assistants, the repeats, the ways of asking and the tool version.                                                                                                                                                                                                                                                                 |
| `searches.txt`  | The searches the assistants ran, most frequent first, as a question file for the `questions` command.                                                                                                                                                                                                                                                                                       |

### Repeats, rates and resuming

The summary gives, for each question and assistant, the share of answered runs that named the brand and the share that cited its site. A single run is shown as a count and never as a rate. An answer already saved in the wave is not asked for again, and a failed call is asked again on the next run. The command exits with 0 when every answer was collected and with 1 when some failed.

## Recording an Answer From an App

```bash
aiseo-audit record answer.txt --question "Who cleans offices in Dallas?" \
  --assistant chatgpt:<model shown in the app> --into ./study
```

The `record` command stores an answer you copied from an assistant's app beside the answers collected through the API. An app can answer differently from the API, so the answer is labeled as collected through the app and is always counted apart.

| Option                         | Meaning                                                    |
| ------------------------------ | ---------------------------------------------------------- |
| `--question <question>`        | The question that was asked. Required.                     |
| `--assistant <provider:model>` | The app and the model it showed. Required.                 |
| `--into <folder>`              | Folder the answers are saved in. Required.                 |
| `--wave <name>`                | The collection it belongs to. The default is today's date. |
| `--asked-at <time>`            | When it was asked. The default is now.                     |
| `--web-search <on\|off>`       | Whether the app searched the web, when you know.           |

The links found in the copied text are saved as the links the answer cited. Each further copy of the same question is saved as the next run, so several copies make a rate.

## Comparing Answers

```bash
aiseo-audit compare ./study
aiseo-audit compare ./study --lists lists.json --pages ./site --cited-pages ./cited
```

The `compare` command reports on the saved answers and makes no new call. It reads the latest wave, takes the brand from that wave's record, and sets the wave before it beside it when there is one.

| Option                              | Meaning                                                                          |
| ----------------------------------- | -------------------------------------------------------------------------------- |
| `--wave <name>`                     | Wave to report on. The default is the latest.                                    |
| `--with-wave <name>`                | Earlier wave to set beside it. The default is the one before it.                 |
| `--brand <name>`, `--site <domain>` | Brand and site to look for. The default is the wave's own.                       |
| `--lists <path>`                    | JSON file with `otherNames` to look for and `siteTypes` to group cited sites by. |
| `--pages <folder>`                  | Saved pages of the brand's site, to show page coverage beside the answers.       |
| `--cited-pages <folder>`            | Saved pages the answers cited, to check them for the brand.                      |
| `--json`                            | Output as JSON.                                                                  |
| `--out <path>`                      | Write the report to a file.                                                      |

The report has up to seven parts, and each one answers one question.

| Part                                    | What it shows                                                                                                        | Needs                                     |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| How often the brand was named and cited | The share of runs, for each question, assistant and way of asking.                                                   | Nothing more                              |
| The brand beside the other names        | The number of answers that named each name.                                                                          | `otherNames` in `--lists`                 |
| Sites the answers cited                 | The cited sites, counted once per answer and grouped by type.                                                        | `siteTypes` in `--lists` for the grouping |
| Searches the assistants ran             | The words the assistants added that the questions did not have.                                                      | Nothing more                              |
| The page beside the answers             | For each question, the page that covers it best, the terms it is missing, and the rate at which the brand was named. | `--pages`                                 |
| Pages the answers cited                 | How many cited pages on other sites mention the brand.                                                               | `--cited-pages`                           |
| Changes since the earlier wave          | How each rate moved, with a warning when the two waves were answered by different models.                            | Two waves                                 |

The lists file names what the tool cannot know by itself, which is who the competitors are and what kind of site each domain is.

```json
{
  "otherNames": ["Bolt", "Crest"],
  "siteTypes": {
    "review site": ["yelp.com", "bbb.org"],
    "directory": ["yellowpages.com"]
  }
}
```

The folder for `--cited-pages` is made by the `site` command, which saves and audits every page the answers cited.

```bash
aiseo-audit site --cited-in ./study --into ./cited
```

## Domain Signals and User Agent

The audit requests:

- `robots.txt` for crawler access policy.
- `llms.txt` as an unscored experimental diagnostic.
- `llms-full.txt` as an unscored experimental diagnostic.

The default User-Agent is `AISEOAudit/<version>`. Use `--user-agent` when you need to test content independently from unknown-bot handling:

```bash
aiseo-audit https://example.com --user-agent "MyBot/1.0"
```

This changes only the request header, not the audit logic. Page, sitemap, and domain-signal requests use the configured User-Agent.

## Local Development

```bash
aiseo-audit http://localhost:3000
```

The audit analyzes the HTML returned by the local server. It does not execute client-side JavaScript or inspect a browser-rendered DOM, so server-rendered and pre-rendered content is visible while client-only content may be absent.

Local domain-signal results can differ from production when `robots.txt`, `llms.txt`, or `llms-full.txt` is configured at the CDN or hosting layer.

## Configuration

The CLI searches from the current directory toward the filesystem root, stopping at the first matching file in this order:

1. `aiseo.config.json`
2. `.aiseo.config.json`
3. `aiseo-audit.config.json`

Pass `--config path/to/config.json` to bypass discovery.

### Fields

| Field           | Type                                        | Default                | Purpose                                          |
| --------------- | ------------------------------------------- | ---------------------- | ------------------------------------------------ |
| `timeout`       | positive number                             | `45000`                | Per-request timeout in milliseconds              |
| `userAgent`     | string                                      | `AISEOAudit/<version>` | HTTP User-Agent                                  |
| `format`        | `pretty`, `json`, `md`, or `html`           | `pretty`               | Default output format                            |
| `failUnder`     | 0–100                                       | Unset                  | Score threshold that produces exit code 1        |
| `queries`       | string array                                | `[]`                   | Target queries, no maximum                       |
| `domain`        | `auto`, `product`, or `informational`       | `auto`                 | Page profile                                     |
| `engine`        | `generic`, `gemini`, `gpt`, or `perplexity` | `generic`              | Experimental weight preset                       |
| `weights`       | category-weight object                      | Every category `1`     | Relative category weights                        |
| `stageWeights`  | stage-weight object                         | Unset                  | Compute the overall score from stage percentages |
| `historyDir`    | string                                      | `./audits`             | Storage used by `--diff`                         |
| `diff`          | URL-to-history map                          | Unset                  | History managed by the CLI                       |
| `schemaVersion` | integer                                     | Unset                  | Reserved result/config compatibility metadata    |

### Representative example

```json
{
  "timeout": 45000,
  "format": "pretty",
  "queries": ["how to audit ai seo", "ai seo checklist"],
  "domain": "auto",
  "engine": "generic",
  "weights": {
    "contentExtractability": 1,
    "structuralAlignment": 1,
    "contentStructure": 1,
    "answerability": 1,
    "queryAlignment": 1,
    "entityClarity": 1,
    "groundingSignals": 1,
    "authorityContext": 1,
    "productFit": 1,
    "readabilityForCompression": 1
  },
  "historyDir": "./audits"
}
```

`failUnder` is deliberately omitted because no universal passing threshold is configured by default. Establish one from your own page baselines.

Set a weight to `2` to double its relative importance or `0` to exclude the category. Query Alignment and Product Fit participate only when active. Missing category keys default to `1`, including when loading a seven-key v1 weights object.

When `stageWeights` is present, the overall score is computed from the four stage percentages instead of category weights:

```json
{
  "stageWeights": {
    "technicalEligibility": 1,
    "retrievalAlignment": 1,
    "citationFitness": 1,
    "provenance": 1
  }
}
```

## Exit Codes

| Code | Meaning                                              |
| ---- | ---------------------------------------------------- |
| `0`  | Successful audit and threshold met                   |
| `1`  | Score below `--fail-under` or configured `failUnder` |
| `2`  | Invalid usage or runtime error                       |

The `site` command exits with 1 while pages are left to save, and the `ask` command exits with 1 when some calls failed. Running the same command again continues from where it stopped.

## Compatibility Notes

- Node.js 22.23.4 or later is required. The CommonJS launchers load ESM-only dependencies through `require(esm)` support, and Node.js 20 is end-of-life and did not receive the October 2026 security fixes.
- The library exports support both ESM and CommonJS.
- Programmatic consumers that also use Zod should use Zod 4 or later to avoid type incompatibilities.
- See [MIGRATION-2.0.md](MIGRATION-2.0.md) when upgrading results, config, CI thresholds, or the GitHub Action from 1.x.

## New input modes and quality gates

See [Reliable audits and integrations](RELIABILITY.md) for local file/stdin input,
snapshot replay, explicit evaluation dates, regression gates, sitemap limits,
concurrency, progress, and the failed-page policy. These options target the next
release after 2.0.2.
