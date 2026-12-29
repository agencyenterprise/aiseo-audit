# Changelog

All notable changes to this project are documented in this file, following
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Releases before 2.0.0
are documented on [GitHub Releases](https://github.com/agencyenterprise/aiseo-audit/releases).

## [3.0.0] - Unreleased

3.0 adds whole-site capture, question banks, and a separate module that asks AI assistants and
records what they answer. The page audit stays deterministic and never calls an assistant.
Three changes affect existing 2.x results and scripts:
see [docs/MIGRATION-3.0.md](docs/MIGRATION-3.0.md).

### Added

- A `site` command saves every page of a sitemap or a list of pages with its audit and the time it was read. It waits 5 seconds between two pages of the same site unless `--pause` says otherwise, and the next run continues from the last saved page. A sitemap run stops at the first page the site refuses, and a run over a list skips that page and goes on.
- A `questions` command tests a file of questions against saved or live pages and reports the questions each page fully covers, the terms it is missing most often, and the questions it covers best and worst. Questions can hold placeholders filled from a values file.
- An `ask` command sends a file of questions to the assistants the user names, repeats each question, and saves every answer with its searches, sources, cited links, exact model and how it was collected, as a dated wave. Connections for OpenAI, Anthropic and any endpoint that speaks the chat completions format ship with the tool, and `addConnection` registers others. Each assistant can set its own API address and key name, an assistant that searches can set its web search tool version, and an Anthropic assistant can set its API version and answer limit. There is no default model.
- The `ask` summary reports the share of runs that named and cited the brand, and never shows a single run as a rate.
- `ask --way controlled` hands the assistant a fixed set of saved pages with web search off, and asks each question with and without the page under test, or with the saved page and an edited one.
- `ask --settle` asks the first question 100 times, or `--repeat` times, and shows the rate as runs were added, so the number of repeats rests on a measurement.
- Each wave records how it was collected in `wave.json`, and saves the searches the assistants ran as a question file for the `questions` command.
- A `record` command stores an answer copied from an assistant's app beside the API answers, labeled as collected through the app.
- A `compare` command reports on saved answers without a new call: the brand beside other names, cited sites by type, the words assistants added to their searches, page coverage beside answer rates, cited pages checked for the brand, and the changes since the earlier wave with a warning when the models differ.
- `site --cited-in` saves and audits every page the answers cited.
- Replay accepts new target queries through `--replay` with `--query`, and through `analyzeSnapshot(snapshot, { queries })`.
- Snapshots save the readable text the audit scored.
- `captureUrl` accepts previously fetched domain signals and reuses them when the site matches.
- A "Terms Missing Most Often" diagnostic lists the terms a page lacks across all target queries.
- Reports show the title and word count of the page that was read.
- The new modules are exported for use in code: site capture, question banks, answer collection, waves and answer reports. `AnswerSchema`, `AssistantSchema` and `ReportListsSchema` are exported with them, and the [API guide](docs/API.md) lists every export.

### Changed

- A page the site refuses to serve (HTTP 403 or 429, or a bot challenge) is reported as unread, with no score. In 2.x such a page received a score.
- The JSON field `stages.technicalEligibility.status` is now `readable` or `blocked`. Results saved with `pass` or `fail` still load.
- Technical Eligibility is labeled READABLE or BLOCKED instead of PASS or FAIL, and every grade below the A range names the gaps that work against being cited.
- Query terms match their singular, plural and how-often forms, and words the page writes as one word or as two. Query Alignment scores can rise for the same page.
- Target queries are no longer limited to ten per page.
- The type files are written by TypeScript itself, one `.d.ts` file per source file. `dist/index.d.ts` and `dist/mcp.d.ts` stay where they were, and the `.d.mts` copies are no longer shipped.

### Fixed

- A tag name that is not a valid CSS selector, such as `<o:p>` pasted from Word, no longer crashes the audit.

## [2.1.0] - 2026-10-12

### Added

- Offline `analyzeHtml`, CLI file/stdin input, and snapshot capture/replay.
- Explicit UTC evaluation dates, scoring/input/configuration fingerprints, and comparability warnings.
- Stable findings with rule IDs, expected thresholds, excerpts, selectors, and finding-level diffs.
- Regression and new-blocker CI gates, also exposed by the GitHub Action.
- Bounded sitemap concurrency, URL limits, progress, cancellation, and per-origin signals.
- Language applicability warnings and an annotated public benchmark.

### Fixed

- Query-aware audits now run through the built ESM entry point with the CommonJS BM25 dependency.
- Crawler eligibility now evaluates the final audited path instead of `/`.
- Unavailable robots.txt requests no longer earn full access points or claim that all crawlers are allowed.
- Configuration changes no longer appear as unqualified content improvements in comparisons.

### Changed

- Failed pages and incomplete child sitemaps fail the CLI by default; `--failed-pages ignore` explicitly permits partial coverage.
- Recommendations prioritize blockers, evidence strength, and configured weights.
- Scoring model `2.1` requires new baselines. Old report schemas remain readable.

## [2.0.0] - 2026-08-28

A research-driven rescoring. Ten peer-reviewed papers (2025-2026) were reviewed from primary
sources ([docs/paper-reviews/](docs/paper-reviews/)); 2.0 aligns the tool's measurements,
scoring semantics, and claims with that evidence. Scores are not comparable to 1.x:
see [docs/MIGRATION-2.0.md](docs/MIGRATION-2.0.md).

### Added

- Pipeline-stage scores: technical eligibility (pass/fail gate), retrieval alignment,
  citation fitness (with evidence gates that cap the stage), provenance.
- Evidence tiers (`supported`/`conditional`/`heuristic`/`diagnostic`/`experimental`) and
  paper citations on every factor; the full map lives in [docs/EVIDENCE.md](docs/EVIDENCE.md).
- Structural Alignment category: coverage of the body's key entities, terms, and figures in
  the title, meta description, headings, and JSON-LD (the strongest end-to-end retrieval
  evidence in the literature).
- Target queries: repeatable `--query` / config `queries` with worst-case-query scoring,
  per-query coverage detail, and an off-topic evidence gate.
- Domain profiles (`--domain`, auto-detected by default): product pages gain the Product Fit
  category (price gatekeeper, technical specifications, comparison content) and an
  evidence-backed warning; informational pages gain Explanatory Depth.
- New scored factors: Lead Summary, Hedged Language, Paywall Signals, Term Repetition Balance.
- New unscored diagnostics: Promotional Language, Affiliate Link Density, Ad Slot Markers,
  Site Type, Topic Time Sensitivity, Pronoun Ambiguity, Date Markup.
- Experimental engine weight presets: `--engine gemini|gpt|perplexity`.
- Recommendations engine: evidence and citations on every item, opposite-direction advice
  merged into a single conflict item, style advice suppressed on already-polished pages,
  fidelity notes on evidence-adding advice, non-additive framing (`auditPoints`).
- Diff v2: stage deltas, per-query regression flags, cross-version baseline support
  (1.x result JSONs still load and diff).
- `schemaVersion: 2` on results; MCP tool accepts `queries` and `domain`.
- Dependencies: `hedges`, `dice-coefficient`, `okapibm25`, `syllable`.

### Changed

- Neutral and diagnostic factors no longer count in category denominators (1.x penalized
  pages for inapplicable factors).
- Freshness now applies only to time-sensitive topics with the evidence-consistent ordering:
  recent scores fully, no date is neutral, a visibly stale date scores zero.
- Readability factors score against floors instead of bands (fluency polishing of already
  readable pages measurably reduced visibility).
- Failing technical eligibility caps the overall score at 25 (grade F).
- Reports render stage scores, tier badges, grouped diagnostics, and the top 3
  recommendations (full list in JSON).
- TLDR reworked: `topFixes` with `auditPoints` and a non-additive note.
- All recommendation copy rewritten to match the evidence; docs reframed as a
  research-informed heuristic audit.

### Removed

- Scoring for formatting-count factors (lists, tables, paragraph bands, scannability,
  section length), question-heading counts, answer-capsule character rule, word-count bands,
  llms.txt presence, image accessibility, and transition words: all remain visible as
  unscored diagnostics.
- `Entity Density` (replaced by the inverse-only `Term Repetition Balance`).
- `tldr.projectedScore`/`projectedGrade`/`quickestWins` and `Recommendation.expectedGain`
  (additive-gain framing was experimentally refuted).
- Unsupported research claims from all output strings (30-40% quotation lift, 72% answer
  capsules, 65% freshness, 3x structured content).

### Deprecated

- 1.x releases will be marked deprecated on npm after 2.0.0 ships, pointing at the
  migration guide.
