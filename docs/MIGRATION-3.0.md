# Migrating from 2.x to 3.0

## Why 3.0 exists

2.x audits one page against a few target queries. A first full site study showed two things it
could not do: test a whole site against a large set of buyer questions, and set what a page says
beside what AI assistants actually answer. 3.0 adds both. It saves a whole site, tests a question
bank against the saved pages, asks AI assistants and records their answers, and reports on those
answers over time. The page audit itself is unchanged in kind: it is still deterministic and it
never calls an assistant. The work comes from phases (a) and (b) of the roadmap in
[FUTURE_PHASES.md](FUTURE_PHASES.md), which now states what 3.0 built and what remains.

## The one-sentence version

Existing page audits keep working, but check three things before you compare a 3.0 run with 2.x
numbers: the eligibility status values in JSON, pages your site refuses to serve, and Query
Alignment scores.

## Breaking changes

| Change                                                                                                                                                                                                                                                                                                                            | What to do                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The JSON field `stages.technicalEligibility.status` is now `readable` or `blocked`. In 2.x it was `pass` or `fail`. Reports label the stage READABLE or BLOCKED.                                                                                                                                                                  | Update tooling that matches `pass`, `fail`, PASS or FAIL. Results saved by 2.x still load, and their old values are read as the new ones.                     |
| A page the site refuses to serve is no longer scored. A refusal is HTTP 403 or 429, a `cf-mitigated: challenge` header, or a "Just a moment..." challenge page. The audit reports that the page could not be read, with the error code `REFUSED_BY_SITE`, and exits with code 2. In 2.x the refusal page itself received a score. | Treat this result as "not read", not as a low score. In sitemap runs a refused page counts as a failed page. HTTP 404 and 500 responses are scored as before. |
| Query terms now match their word forms: singular and plural (company, companies), how-often forms (week, weekly), and a word the page writes as one word or as two (daycare, day care). Query Alignment scores can rise for the same page and the same queries.                                                                   | Re-baseline every page you audit with `--query` or config `queries` before you enforce `failUnder` or a regression gate against 2.x results.                  |
| Query Alignment reports one more unscored diagnostic, Terms Missing Most Often (status `info`, 0/0 points), and `rawData.queryAlignment` gains `termsMissingMostOften`.                                                                                                                                                           | Tooling that walks the factor list should expect the extra diagnostic.                                                                                        |
| Reports add two lines: the title and word count of the page that was read, and, for every grade below the A range, the gaps that work against being cited.                                                                                                                                                                        | Anything matching report text will need updating.                                                                                                             |

## What did NOT change

- The `aiseo-audit <url>` command, its flags, and its exit codes (0 success, 1 below
  `--fail-under`, 2 usage or runtime error).
- The scoring model: categories, factors, weights, thresholds, stages and gates. No weight changed.
- JSON top-level field names and `schemaVersion: 2`.
- Config compatibility: 2.x `aiseo.config.json` files parse unchanged.
- Old result JSONs: 2.x results still load for `--diff` and `--baseline`.
- The page audit makes no call to an AI assistant and needs no API key.
- The MCP tool name (`audit_url`) and the shape of its output.
- GitHub Action inputs and outputs (`score`, `grade`, `report-path`).

## What is new

- `aiseo-audit site`: saves every page of a sitemap or a list of pages with its audit and the time
  it was read. It waits 5 seconds between two pages of the same site unless `--pause` says
  otherwise, and the next run continues from the last saved page. A sitemap run stops at the first
  page the site refuses, and a run over a list skips that page and goes on.
- `aiseo-audit questions`: tests a file of questions against saved or live pages and reports the
  questions each page fully covers and the terms it is missing most often.
- `aiseo-audit ask`: sends a file of questions to the AI assistants you name, repeats each
  question, and saves every answer with its searches, sources, cited links and exact model.
  Live asking sends the question as a buyer would. Controlled asking hands the assistant a fixed
  set of saved pages, so a page or an edit can be tested with everything else held still.
- `aiseo-audit record`: stores an answer copied from an assistant's app beside the API answers.
- `aiseo-audit compare`: reports on saved answers with no new call, including the brand beside
  other names, the cited sites, page coverage beside the answer rates, and the changes since an
  earlier collection.
- Target queries: the limit of ten per page is removed.
- Replay: `--replay inputs.json --query "..."` tests a saved snapshot against new target queries.
- Snapshots save the readable text the audit scored.
- The new modules are exported for use in code, with the zod schemas for a saved answer, an
  assistant and the report lists. See the [API guide](API.md).

Every flag and default is in the [CLI guide](CLI.md).

## Keys and cost

`ask` is the only command that reads API keys, and it is the only one that costs money to run.
It calls the assistants with your own keys, which it reads from your environment or from the file
you pass with `--env-file`. There is no default model, so nothing is called until you name a
provider and a model. Every other command, including `compare`, works on saved files and makes no
call to an assistant.

## GitHub Action

Inputs and outputs are unchanged. One behavior differs: a page the site refuses now ends the step
with exit code 2, where 2.x reported a score for the refusal page.
