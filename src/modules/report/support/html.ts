import type { AnalyzerResultType } from "../../analyzer/schema.js";
import type { StageScoresType } from "../../scoring/schema.js";
import type { RecommendationType } from "../../recommendations/schema.js";
import {
  isSuccessResult,
  type SitemapResultType,
  type SitemapUrlResultType,
} from "../../sitemap/schema.js";
import { buildTldr, type TldrType } from "./tldr.js";
import {
  enginePresetBanner,
  escapeHtml,
  generatedByLine,
  groupRecommendationsByCategory,
  hasHttpUrls,
  hiddenRecommendationsNote,
  HTTP_AUDIT_NOTE,
  isProductPage,
  NON_ADDITIVE_RECS_NOTE,
  orderFactorsForDisplay,
  percent,
  priorityLabel,
  PRODUCT_PAGE_WARNING,
  eligibilityLabel,
  gradeMeaning,
  pageReadLine,
  scoreBand,
  SITEMAP_HTTP_AUDIT_NOTE,
  STAGE_LABELS,
  stagePctLabel,
  trippedGateLine,
  trippedGates,
  UNSCORED_DIAGNOSTIC_LABEL,
  visibleRecommendations,
  type ScoreBandType,
} from "./view-model.js";

export const DIFF_SLOT_MARKER = "<!-- diff-slot -->";

const BAND_COLOR_HEX: Record<ScoreBandType, string> = {
  pass: "#00cc66",
  average: "#ffaa33",
  fail: "#ff3333",
};

const BAND_TEXT_COLOR_HEX: Record<ScoreBandType, string> = {
  pass: "#008800",
  average: "#ffaa33",
  fail: "#cc0000",
};

export function renderHtml(result: AnalyzerResultType): string {
  const categoryEntries = Object.entries(result.categories);
  const categories = categoryEntries.map(([, c]) => c);
  const categoriesWithKeys = categoryEntries.map(([key, c]) => ({
    key,
    name: c.name,
    score: c.score,
    maxScore: c.maxScore,
  }));
  const gauges = categories.map(buildCategoryGauge).join("");
  const sections = categories.map(buildCategorySection).join("");
  const stagesHtml = result.stages ? buildStagesSection(result.stages) : "";
  const bannersHtml = buildBanners(result);
  const recsHtml = buildRecommendationsByCategory(result);
  const overallGauge = buildMultiSegmentGauge(
    result.overallScore,
    result.grade,
    result.totalPoints,
    result.maxPoints,
    categoriesWithKeys,
  );
  const tldrHtml = buildTldrCard(buildTldr(result));

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI SEO Audit - ${escapeHtml(result.url)}</title>
<style>
${baseStyles()}
.gauges-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: flex-start;
  gap: 12px;
  padding: 24px 0;
  border-bottom: 1px solid var(--border);
}
.gauge-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 110px;
  padding: 10px 6px 8px;
  text-decoration: none;
  color: var(--text);
  border-radius: 8px;
  transition: background 0.15s;
}
.gauge-item:hover {
  background: #f5f5f5;
}
.gauge-item .gauge { display: block; }
.gauge-label {
  margin-top: 8px;
  font-size: 11px;
  font-weight: 500;
  text-align: center;
  color: var(--text-secondary);
  line-height: 1.25;
}

/* Overall score */
.overall {
  display: flex;
  align-items: center;
  flex-direction: column;
  padding: 32px 0 24px;
  border-bottom: 1px solid var(--border);
}
.overall-gauge-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;
}
.overall-gauge-wrap .gauge {
  display: block;
  overflow: visible;
}
.grade-meaning { margin: 12px 0 4px; text-align: center; font-size: 15px; }
.page-read { margin: 0; text-align: center; font-size: 13px; color: var(--text-secondary); }
.seg-arc {
  cursor: pointer;
  transition: stroke-width 0.15s ease, filter 0.15s ease;
}
.seg-arc:hover {
  stroke-width: 20;
  filter: brightness(1.1);
}

/* Segment popovers */
.seg-popovers {
  position: relative;
  min-height: 36px;
  display: flex;
  justify-content: center;
  margin-top: 4px;
}
.seg-popover {
  display: none;
  align-items: center;
  gap: 8px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 14px;
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  font-size: 13px;
  white-space: nowrap;
}
.seg-popover-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}
.seg-popover-name { font-weight: 600; }
.seg-popover-score { font-weight: 700; }
.seg-popover-pts { color: var(--text-secondary); }

/* Score scale legend */
.score-scale {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: 12px;
  font-size: 11px;
  color: var(--text-secondary);
}
.score-scale span::before {
  content: "";
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 4px;
  vertical-align: middle;
}
.scale-fail::before { background: var(--fail); }
.scale-average::before { background: var(--average); }
.scale-pass::before { background: var(--pass); }

/* Categories */
.category {
  padding: 24px 0 16px;
  border-bottom: 1px solid var(--border);
}
.category:last-child { border-bottom: none; }
.category-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 12px;
}
.category-title {
  font-size: 18px;
  font-weight: 600;
}
.category-title.pass { color: var(--pass-text); }
.category-title.average { color: var(--average-text); }
.category-title.fail { color: var(--fail-text); }
.category-score {
  font-size: 14px;
  font-weight: 700;
}
.category-score.pass { color: var(--pass-text); }
.category-score.average { color: var(--average-text); }
.category-score.fail { color: var(--fail-text); }

/* Audit rows */
.audit-row {
  display: flex;
  align-items: baseline;
  padding: 8px 0;
  border-top: 1px solid #f0f0f0;
  font-size: 13px;
  gap: 8px;
}
.audit-icon {
  width: 18px;
  flex-shrink: 0;
  text-align: center;
  font-size: 12px;
}
.audit-icon.good { color: var(--pass); }
.audit-icon.warn { color: var(--average); }
.audit-icon.fail { color: var(--fail); }
.audit-icon.neutral { color: var(--text-secondary); }
.audit-icon.info {
  color: var(--text-secondary);
  border: 1px solid var(--border);
  border-radius: 50%;
  font-style: italic;
  font-weight: 700;
  width: 14px;
  height: 14px;
  line-height: 14px;
  font-size: 10px;
}
.audit-diagnostic {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.3px;
  color: var(--text-secondary);
  border: 1px solid var(--border);
  border-radius: 3px;
  padding: 1px 4px;
  margin-left: 6px;
}
.evidence-badge {
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.3px;
  color: var(--text-secondary);
  background: #f1f3f4;
  border-radius: 3px;
  padding: 2px 5px;
  white-space: nowrap;
  flex-shrink: 0;
}

/* Pipeline stages */
.stages-section {
  padding: 24px 0 16px;
  border-bottom: 1px solid var(--border);
}
.stages-title {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 12px;
}
.stage-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 6px 0;
  border-top: 1px solid #f0f0f0;
  font-size: 13px;
}
.stage-name { font-weight: 500; }
.stage-value { color: var(--text-secondary); font-weight: 600; }
.stage-banner {
  font-size: 10px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 3px;
  letter-spacing: 0.4px;
}
.pass-banner { background: #e6f4ea; color: var(--pass-text); }
.fail-banner { background: #fce8e6; color: var(--fail-text); }
.stage-blockers { color: var(--fail-text); font-size: 12px; }
.stage-gate {
  padding: 4px 0 4px 16px;
  font-size: 12px;
  color: var(--average-text);
}

/* Report banners */
.report-banner {
  margin: 12px 0;
  padding: 10px 14px;
  border: 1px solid #f4dfa8;
  border-radius: 8px;
  background: #fef7e0;
  font-size: 13px;
  color: #7a5d00;
}
.recs-footnote {
  font-size: 12px;
  color: var(--text-secondary);
  padding-top: 10px;
}
.audit-name {
  font-weight: 500;
  min-width: 180px;
  flex-shrink: 0;
}
.audit-detail {
  flex: 1;
  color: var(--text-secondary);
}
.audit-score {
  color: var(--text-secondary);
  white-space: nowrap;
  text-align: right;
  min-width: 44px;
}

/* Recommendations */
.recs-section {
  padding: 24px 0 16px;
  border-top: 1px solid var(--border);
}
.recs-title {
  font-size: 20px;
  font-weight: 600;
  margin-bottom: 20px;
}
.rec-group {
  margin-bottom: 20px;
}
.rec-group-name {
  font-size: 13px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  color: var(--text-secondary);
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 2px;
}
.rec-row {
  display: flex;
  gap: 10px;
  align-items: baseline;
  padding: 8px 0;
  border-bottom: 1px solid #f5f5f5;
  font-size: 13px;
}
.rec-tag {
  font-size: 9px;
  font-weight: 700;
  padding: 2px 5px;
  border-radius: 3px;
  white-space: nowrap;
  flex-shrink: 0;
  letter-spacing: 0.3px;
}
.priority-high .rec-tag { background: #fce8e6; color: var(--fail-text); }
.priority-med .rec-tag { background: #fef7e0; color: var(--average-text); }
.priority-low .rec-tag { background: #f1f3f4; color: var(--text-secondary); }
.rec-factor {
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
}
.rec-text { color: var(--text-secondary); }
.rec-detail {
  padding: 8px 0 8px 16px;
  border-bottom: 1px solid #f5f5f5;
  font-size: 12px;
  color: var(--text-secondary);
}
.rec-steps {
  margin: 0 0 8px 0;
  padding-left: 20px;
}
.rec-steps li { margin-bottom: 3px; }
.rec-code {
  background: #f8f9fa;
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 10px 12px;
  font-size: 11px;
  overflow-x: auto;
  margin: 0 0 8px 0;
  white-space: pre;
}
.rec-learn-more {
  font-size: 11px;
  color: var(--text-secondary);
  text-decoration: none;
}
.rec-learn-more:hover { text-decoration: underline; }
@media (max-width: 600px) {
  .report { padding: 0 16px; }
  .gauges-row { gap: 4px; }
  .gauge-item { width: 80px; padding: 8px 4px; }
  .audit-row { flex-wrap: wrap; }
  .audit-name { min-width: 140px; }
  .rec-row { flex-wrap: wrap; }
}
${tldrStyles()}
</style>
</head>
<body>

<div class="topbar">
  <span class="topbar-title">AI SEO Audit</span>
  <span class="topbar-url">${escapeHtml(result.url)}</span>
</div>

<div class="report">
  ${DIFF_SLOT_MARKER}
  ${tldrHtml}

  <div class="gauges-row">
    ${gauges}
  </div>

  <div class="overall">
    ${overallGauge}
    <p class="grade-meaning">${escapeHtml(gradeMeaning(result))}</p>
    <p class="page-read">${escapeHtml(pageReadLine(result.rawData))}</p>
  </div>

  ${stagesHtml}

  ${bannersHtml}

  ${sections}

  ${recsHtml}

  <div class="footer">
    <span>${escapeHtml(generatedByLine(result.meta.version))}</span>
    <span>${escapeHtml(result.analyzedAt)} &middot; ${result.meta.analysisDurationMs}ms</span>
    <span>Domain signals checked at: <code>${escapeHtml(result.signalsBase)}</code></span>
    ${result.url.startsWith("http://") ? `<span style="color:#e8a735;margin-top:4px">Note: ${HTTP_AUDIT_NOTE}</span>` : ""}
  </div>
</div>

</body>
</html>`;
}

export function renderHtmlTldr(result: AnalyzerResultType): string {
  const tldr = buildTldr(result);
  const card = buildTldrCard(tldr);
  const fallback =
    tldr.topFixes.length === 0
      ? `<div class="tldr-card"><div class="tldr-headline"><span class="tldr-score">${tldr.score}/100 (${escapeHtml(tldr.grade)})</span><span class="tldr-solid">No fixes identified.</span></div></div>`
      : card;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI SEO Audit - ${escapeHtml(result.url)}</title>
<style>
${baseStyles()}
${tldrStyles()}
</style>
</head>
<body>
<div class="topbar">
  <span class="topbar-title">AI SEO Audit</span>
  <span class="topbar-url">${escapeHtml(result.url)}</span>
</div>
<div class="report">
  ${DIFF_SLOT_MARKER}
  ${fallback}
</div>
</body>
</html>`;
}

export function renderSitemapHtml(result: SitemapResultType): string {
  const avgTextColor = scoreTextColorHex(result.averageScore);
  const httpAudited = hasHttpUrls(result.urlResults);

  const categoryAvgRows = Object.values(result.categoryAverages)
    .map((avg) => {
      const cls = scoreBand(avg.averagePct);
      return `<div class="sitemap-cat-row">
      <span class="sitemap-cat-name">${escapeHtml(avg.name)}</span>
      <span class="sitemap-cat-score ${cls}">${avg.averagePct}%</span>
    </div>`;
    })
    .join("");

  const urlSections = result.urlResults
    .map((r, i) => buildSitemapUrlSection(r, i))
    .join("");

  const hostProfileSection = result.hostProfile
    ? `<div class="category-averages">
    <div class="category-averages-title">Host Profile</div>
    <div class="sitemap-cat-row"><span class="sitemap-cat-name">Site name</span><span class="sitemap-cat-score">${
      result.hostProfile.dominantSiteName
        ? `${escapeHtml(result.hostProfile.dominantSiteName)} on ${result.hostProfile.siteNameUniformityPct}% of pages`
        : "not resolvable"
    }</span></div>
    <div class="sitemap-cat-row"><span class="sitemap-cat-name">Organization schema</span><span class="sitemap-cat-score">${result.hostProfile.organizationSchemaPct}% of pages</span></div>
    <div class="sitemap-cat-row"><span class="sitemap-cat-name">Author bylines</span><span class="sitemap-cat-score">${result.hostProfile.bylineCoveragePct}% of pages</span></div>
    <div class="sitemap-cat-row"><span class="sitemap-cat-name">About/contact links</span><span class="sitemap-cat-score">${result.hostProfile.aboutOrContactFound ? "found" : "not found"}</span></div>
    <div class="footer">${escapeHtml(result.hostProfile.note)}</div>
  </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI SEO Sitemap Audit - ${escapeHtml(result.sitemapUrl)}</title>
<style>
${baseStyles()}
.summary { display: flex; gap: 32px; padding: 32px 0 24px; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
.summary-score { display: flex; flex-direction: column; align-items: center; }
.summary-score-value { font-size: 64px; font-weight: 700; line-height: 1; }
.summary-score-grade { font-size: 24px; font-weight: 600; }
.summary-stats { display: flex; flex-direction: column; gap: 6px; font-size: 14px; justify-content: center; }
.summary-stat { color: var(--text-secondary); }
.summary-signals { font-size: 12px; color: var(--text-secondary); padding-top: 4px; }
.category-averages { padding: 24px 0; border-bottom: 1px solid var(--border); }
.category-averages-title { font-size: 18px; font-weight: 600; margin-bottom: 12px; }
.sitemap-cat-row { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; border-top: 1px solid #f0f0f0; font-size: 13px; }
.sitemap-cat-name { color: var(--text); }
.sitemap-cat-score { font-weight: 700; }
.sitemap-cat-score.pass { color: var(--pass-text); }
.sitemap-cat-score.average { color: var(--average-text); }
.sitemap-cat-score.fail { color: var(--fail-text); }
.url-results { padding: 24px 0; }
.url-results-title { font-size: 18px; font-weight: 600; margin-bottom: 16px; }
.sitemap-url-section { border: 1px solid var(--border); border-radius: 8px; margin-bottom: 12px; overflow: hidden; }
.sitemap-url-section.failed { border-color: #fce8e6; }
.sitemap-url-header { display: flex; align-items: center; gap: 10px; padding: 12px 16px; background: #fafafa; font-size: 13px; }
.sitemap-url-status { font-size: 14px; flex-shrink: 0; }
.sitemap-url-label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.sitemap-url-score { font-weight: 700; white-space: nowrap; }
.sitemap-url-grade { font-weight: 700; white-space: nowrap; }
.sitemap-url-body { padding: 12px 16px; border-top: 1px solid var(--border); }
.sitemap-url-error { padding: 12px 16px; color: var(--fail-text); font-size: 13px; }
.sitemap-top-rec { font-size: 12px; color: var(--text-secondary); margin-top: 10px; padding-top: 10px; border-top: 1px solid #f0f0f0; }
@media (max-width: 600px) {
  .report { padding: 0 16px; }
  .summary { flex-direction: column; gap: 16px; }
}
</style>
</head>
<body>

<div class="topbar">
  <span class="topbar-title">AI SEO Sitemap Audit</span>
  <span class="topbar-url">${escapeHtml(result.sitemapUrl)}</span>
</div>

<div class="report">
  <div class="summary">
    <div class="summary-score">
      <span class="summary-score-value" style="color:${avgTextColor}">${result.averageScore}</span>
      <span class="summary-score-grade" style="color:${avgTextColor}">${escapeHtml(result.averageGrade)}</span>
      <span style="font-size:12px;color:var(--text-secondary);margin-top:4px">Average Score</span>
    </div>
    <div class="summary-stats">
      <div class="summary-stat">Total URLs: <strong>${result.totalUrls}</strong></div>
      <div class="summary-stat">Audited: <strong style="color:var(--pass-text)">${result.succeededCount}</strong></div>
      <div class="summary-stat">Failed: <strong style="color:${result.failedCount > 0 ? "var(--fail-text)" : "var(--text-secondary)"}">${result.failedCount}</strong></div>
      <div class="summary-signals">Domain signals checked at: <code>${escapeHtml(result.signalsBase)}</code></div>
    </div>
  </div>

  <div class="category-averages">
    <div class="category-averages-title">Site-Wide Category Averages</div>
    ${categoryAvgRows}
  </div>

  ${hostProfileSection}

  <div class="url-results">
    <div class="url-results-title">URL Results</div>
    ${urlSections}
  </div>

  <div class="footer">
    <span>${escapeHtml(generatedByLine(result.meta.version))}</span>
    <span>${escapeHtml(result.analyzedAt)} &middot; ${result.meta.analysisDurationMs}ms</span>
    ${httpAudited ? `<span style="color:#e8a735;margin-top:4px">Note: ${SITEMAP_HTTP_AUDIT_NOTE}</span>` : ""}
  </div>
</div>

</body>
</html>`;
}

function buildTldrCard(tldr: TldrType): string {
  if (tldr.topFixes.length === 0) return "";

  const fixes = tldr.topFixes
    .map(
      (fix, i) =>
        `<li class="tldr-win"><span class="tldr-rank">${i + 1}</span><span class="tldr-gain">${fix.auditPoints} audit pts</span><span class="tldr-factor">${escapeHtml(fix.factor)}</span><span class="tldr-category">${escapeHtml(fix.category)}</span></li>`,
    )
    .join("");

  return `<div class="tldr-card">
    <div class="tldr-headline">
      <span class="tldr-score">${tldr.score}/100 (${escapeHtml(tldr.grade)})</span>
    </div>
    <div class="tldr-title">Top fixes</div>
    <ol class="tldr-wins">${fixes}</ol>
    <div class="tldr-note">${escapeHtml(tldr.note)}</div>
  </div>`;
}

function buildStagesSection(stages: StageScoresType): string {
  const eligibility = stages.technicalEligibility;
  const eligibilityBanner =
    eligibility.status === "readable"
      ? `<span class="stage-banner pass-banner">${eligibilityLabel(eligibility.status)}</span>`
      : `<span class="stage-banner fail-banner">${eligibilityLabel(eligibility.status)}</span> <span class="stage-blockers">Blockers: ${escapeHtml(eligibility.blockers.join(", ") || "unknown")}</span>`;

  const gateRows = trippedGates(stages)
    .map(
      (gate) =>
        `<div class="stage-gate">${escapeHtml(trippedGateLine(gate))}</div>`,
    )
    .join("");

  return `<div class="stages-section">
    <div class="stages-title">Pipeline Stages</div>
    <div class="stage-row">
      <span class="stage-name">${STAGE_LABELS.technicalEligibility}</span>
      <span class="stage-value">${eligibilityBanner} ${escapeHtml(stagePctLabel(eligibility.pct, eligibility.suppressed))}</span>
    </div>
    <div class="stage-row">
      <span class="stage-name">${STAGE_LABELS.retrievalAlignment}</span>
      <span class="stage-value">${escapeHtml(stagePctLabel(stages.retrievalAlignment.pct, stages.retrievalAlignment.suppressed))}</span>
    </div>
    <div class="stage-row">
      <span class="stage-name">${STAGE_LABELS.citationFitness}</span>
      <span class="stage-value">${escapeHtml(citationFitnessValue(stages))}</span>
    </div>
    ${gateRows}
    <div class="stage-row">
      <span class="stage-name">${STAGE_LABELS.provenance}</span>
      <span class="stage-value">${escapeHtml(stagePctLabel(stages.provenance.pct, stages.provenance.suppressed))}</span>
    </div>
  </div>`;
}

function citationFitnessValue(stages: StageScoresType): string {
  const { pct, uncappedPct, suppressed } = stages.citationFitness;
  const base = stagePctLabel(pct, suppressed);
  if (
    !suppressed &&
    pct !== null &&
    uncappedPct !== null &&
    uncappedPct !== pct
  ) {
    return `${base} (uncapped ${uncappedPct}%)`;
  }
  return base;
}

function buildBanners(result: AnalyzerResultType): string {
  const banners: string[] = [];
  const engineBanner = enginePresetBanner(result.meta.engine);
  if (engineBanner) {
    banners.push(
      `<div class="report-banner">${escapeHtml(engineBanner)}</div>`,
    );
  }
  if (isProductPage(result)) {
    banners.push(
      `<div class="report-banner">${escapeHtml(PRODUCT_PAGE_WARNING)}</div>`,
    );
  }
  return banners.join("\n  ");
}

function buildCategoryGauge(category: {
  name: string;
  score: number;
  maxScore: number;
}): string {
  const pct = percent(category.score, category.maxScore);

  return `<a class="gauge-item" href="#cat-${escapeHtml(category.name.replace(/\s+/g, "-").toLowerCase())}">
      ${buildGaugeSvg(pct)}
      <span class="gauge-label">${escapeHtml(category.name)}</span>
    </a>`;
}

function buildMultiSegmentGauge(
  overallScore: number,
  grade: string,
  totalPoints: number,
  maxPoints: number,
  categories: Array<{
    key: string;
    name: string;
    score: number;
    maxScore: number;
  }>,
): string {
  const radius = 80;
  const strokeWidth = 14;
  const pad = 8;
  const size = (radius + strokeWidth / 2 + pad) * 2;
  const cx = size / 2;
  const cy = size / 2;
  const circ = 2 * Math.PI * radius;
  const textColor = scoreTextColorHex(overallScore);

  const trackCircle = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="#e8e8e8" stroke-width="${strokeWidth}"/>`;

  const arcs: string[] = [];
  const popovers: string[] = [];
  let consumed = 0;
  let segIdx = 0;

  for (const cat of categories) {
    const catDeg = maxPoints > 0 ? (cat.score / maxPoints) * 360 : 0;
    if (catDeg < 0.1) {
      consumed += catDeg;
      continue;
    }

    const catPct = percent(cat.score, cat.maxScore);
    const color = scoreColorHex(catPct);
    const arcLen = (catDeg / 360) * circ;
    const offset = circ * 0.25 - (consumed / 360) * circ;
    const idx = segIdx;

    arcs.push(
      `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none"
        stroke="${color}" stroke-width="${strokeWidth}"
        stroke-dasharray="${arcLen.toFixed(2)} ${(circ - arcLen).toFixed(2)}"
        stroke-dashoffset="${offset.toFixed(2)}"
        class="seg-arc" data-idx="${idx}"
        onmouseenter="document.getElementById('seg-pop-${idx}').style.display='flex'"
        onmouseleave="document.getElementById('seg-pop-${idx}').style.display='none'"/>`,
    );

    popovers.push(`<div id="seg-pop-${idx}" class="seg-popover">
        <span class="seg-popover-dot" style="background:${color}"></span>
        <span class="seg-popover-name">${escapeHtml(cat.name)}</span>
        <span class="seg-popover-score">${catPct}%</span>
        <span class="seg-popover-pts">${cat.score}/${cat.maxScore} pts</span>
      </div>`);

    consumed += catDeg;

    const divRad = (consumed / 360) * 2 * Math.PI - Math.PI / 2;
    const half = strokeWidth / 2 + 1;
    const dx = Math.cos(divRad);
    const dy = Math.sin(divRad);
    arcs.push(
      `<line x1="${(cx + (radius - half) * dx).toFixed(2)}" y1="${(cy + (radius - half) * dy).toFixed(2)}"
        x2="${(cx + (radius + half) * dx).toFixed(2)}" y2="${(cy + (radius + half) * dy).toFixed(2)}"
        stroke="#fff" stroke-width="2" pointer-events="none"/>`,
    );

    segIdx++;
  }

  return `<div class="overall-gauge-wrap">
    <svg class="gauge" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
      ${trackCircle}
      ${arcs.join("\n      ")}
      <text x="${cx}" y="${cy - 8}" text-anchor="middle" font-size="40" font-weight="700" fill="${textColor}">${overallScore}</text>
      <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="14" font-weight="600" fill="${textColor}">${escapeHtml(grade)}</text>
      <text x="${cx}" y="${cy + 30}" text-anchor="middle" font-size="11" fill="#999">${totalPoints}/${maxPoints} pts</text>
    </svg>
    <div class="seg-popovers">${popovers.join("")}</div>
    <div class="score-scale">
      <span class="scale-fail">0-49</span>
      <span class="scale-average">50-89</span>
      <span class="scale-pass">90-100</span>
    </div>
  </div>`;
}

function buildGaugeSvg(score: number): string {
  const pct = Math.max(0, Math.min(100, score));
  const arcColor = scoreColorHex(pct);
  const textColor = scoreTextColorHex(pct);
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct / 100);
  const dim = 64;
  const fontSize = 22;
  const strokeWidth = 7;

  return `<svg class="gauge" viewBox="0 0 120 120" width="${dim}" height="${dim}">
      <circle cx="60" cy="60" r="${radius}" fill="none" stroke="#e0e0e0" stroke-width="${strokeWidth}"/>
      <circle cx="60" cy="60" r="${radius}" fill="none" stroke="${arcColor}" stroke-width="${strokeWidth}"
        stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"
        stroke-linecap="round" transform="rotate(-90 60 60)"/>
      <text x="60" y="${60 + fontSize * 0.35}" text-anchor="middle" font-size="${fontSize}" font-weight="700" fill="${textColor}">${score}</text>
    </svg>`;
}

function buildCategorySection(category: {
  name: string;
  score: number;
  maxScore: number;
  factors: Array<{
    name: string;
    score: number;
    maxScore: number;
    value: string;
    status: string;
    evidence?: string;
    citations?: string[];
  }>;
}): string {
  const pct = percent(category.score, category.maxScore);
  const cls = scoreBand(pct);
  const id = escapeHtml(category.name.replace(/\s+/g, "-").toLowerCase());

  const factorRows = orderFactorsForDisplay(category.factors)
    .map(
      (f) => `
          <div class="audit-row">
            <span class="audit-icon ${statusClass(f.status)}">${statusIcon(f.status)}</span>
            <span class="audit-name">${escapeHtml(f.name)}</span>
            <span class="audit-detail">${escapeHtml(f.value)}${f.status === "info" ? ` <span class="audit-diagnostic">${UNSCORED_DIAGNOSTIC_LABEL}</span>` : ""}</span>
            ${f.evidence ? `<span class="evidence-badge">${escapeHtml(f.evidence)}</span>` : ""}
            <span class="audit-score">${f.status === "info" ? "" : `${f.score}/${f.maxScore}`}</span>
          </div>`,
    )
    .join("");

  return `
    <div class="category" id="cat-${id}">
      <div class="category-header">
        <div class="category-title ${cls}">${escapeHtml(category.name)}</div>
        <div class="category-score ${cls}">${pct}%</div>
      </div>
      <div class="audits">${factorRows}</div>
    </div>`;
}

function buildRecommendationsByCategory(
  result: Pick<AnalyzerResultType, "recommendations" | "categories">,
): string {
  const grouped = groupRecommendationsByCategory({
    categories: result.categories,
    recommendations: visibleRecommendations(result.recommendations),
  });
  if (grouped.length === 0) return "";

  let html = `<div class="recs-section">
    <div class="recs-title">Recommendations</div>`;

  for (const [categoryName, recs] of grouped) {
    html += `<div class="rec-group">
      <div class="rec-group-name">${escapeHtml(categoryName)}</div>`;
    html += recs.map(buildRecommendationRow).join("");
    html += `</div>`;
  }

  const hiddenNote = hiddenRecommendationsNote(result.recommendations);
  if (hiddenNote) {
    html += `<div class="recs-footnote">${escapeHtml(hiddenNote)}</div>`;
  }
  html += `<div class="recs-footnote">${escapeHtml(NON_ADDITIVE_RECS_NOTE)}</div>`;

  html += `</div>`;
  return html;
}

function buildRecommendationRow(rec: RecommendationType): string {
  const label = priorityLabel(rec.priority as "high" | "medium" | "low");
  const cls = {
    HIGH: "priority-high",
    MED: "priority-med",
    LOW: "priority-low",
  }[label];

  let detailHtml = rec.location
    ? `<div class="rec-detail"><p>${escapeHtml(rec.location.selector ?? `${rec.location.scope} check`)}</p>${rec.location.excerpt ? `<blockquote><mark>${escapeHtml(rec.location.excerpt)}</mark></blockquote>` : ""}</div>`
    : "";
  if (rec.steps || rec.codeExample || rec.learnMoreUrl) {
    let inner = "";
    if (rec.steps && rec.steps.length > 0) {
      const items = rec.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("");
      inner += `<ol class="rec-steps">${items}</ol>`;
    }
    if (rec.codeExample) {
      inner += `<pre class="rec-code"><code>${escapeHtml(rec.codeExample)}</code></pre>`;
    }
    if (rec.learnMoreUrl) {
      inner += `<a class="rec-learn-more" href="${escapeHtml(rec.learnMoreUrl)}" target="_blank" rel="noopener">Learn more &rarr;</a>`;
    }
    detailHtml += `<div class="rec-detail">${inner}</div>`;
  }

  return `
      <div class="rec-row ${cls}">
        <span class="rec-tag">${label}</span>
        <span class="rec-factor">${escapeHtml(rec.factor)}</span>
        <span class="rec-text">${escapeHtml(rec.recommendation)}</span>
      </div>${detailHtml}`;
}

function buildSitemapUrlSection(
  urlResult: SitemapUrlResultType,
  index: number,
): string {
  if (urlResult.status === "failed") {
    return `
    <div class="sitemap-url-section failed">
      <div class="sitemap-url-header">
        <span class="sitemap-url-status fail">&#10007;</span>
        <span class="sitemap-url-label">${escapeHtml(urlResult.url)}</span>
      </div>
      <div class="sitemap-url-error">Error: ${escapeHtml(urlResult.error)}</div>
    </div>`;
  }

  const { result } = urlResult;
  const pct = result.overallScore;
  const scoreCol = scoreColorHex(pct);
  const categoryEntries = Object.entries(result.categories);
  const topRec = result.recommendations[0];

  const categoryRows = categoryEntries
    .map(([, c]) => {
      const catPct = percent(c.score, c.maxScore);
      const cls = scoreBand(catPct);
      return `<div class="sitemap-cat-row">
      <span class="sitemap-cat-name">${escapeHtml(c.name)}</span>
      <span class="sitemap-cat-score ${cls}">${catPct}%</span>
    </div>`;
    })
    .join("");

  const recHtml = topRec
    ? `<div class="sitemap-top-rec">Top recommendation: <strong>${escapeHtml(topRec.factor)}</strong>: ${escapeHtml(topRec.recommendation)}</div>`
    : "";

  return `
    <div class="sitemap-url-section" id="url-${index}">
      <div class="sitemap-url-header">
        <span class="sitemap-url-status" style="color:${scoreCol}">&#10003;</span>
        <span class="sitemap-url-label">${escapeHtml(result.url)}</span>
        <span class="sitemap-url-score" style="color:${scoreCol}">${result.overallScore}/100</span>
        <span class="sitemap-url-grade" style="color:${scoreCol}">${escapeHtml(result.grade)}</span>
      </div>
      <div class="sitemap-url-body">
        <div class="sitemap-cats">${categoryRows}</div>
        ${recHtml}
      </div>
    </div>`;
}

function baseStyles(): string {
  return `:root {
  --pass: #00cc66;
  --pass-text: #008800;
  --average: #ffaa33;
  --average-text: #ffaa33;
  --fail: #ff3333;
  --fail-text: #cc0000;
  --bg: #fff;
  --surface: #fff;
  --text: #212121;
  --text-secondary: #757575;
  --muted: #757575;
  --border: #e0e0e0;
  --font: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, sans-serif;
}
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: var(--font); background: var(--bg); color: var(--text); line-height: 1.6; -webkit-font-smoothing: antialiased; }
.topbar { display: flex; align-items: center; height: 40px; padding: 0 16px; background: var(--surface); border-bottom: 1px solid var(--border); font-size: 13px; }
.topbar-title { font-weight: 600; margin-right: 12px; white-space: nowrap; }
.topbar-url { color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.report { max-width: 960px; margin: 0 auto; padding: 0 32px; }
.footer { padding: 16px 0; border-top: 1px solid var(--border); font-size: 11px; color: var(--text-secondary); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.pass { color: var(--pass-text); }
.average { color: var(--average-text); }
.fail { color: var(--fail-text); }`;
}

function tldrStyles(): string {
  return `.tldr-card {
  margin: 16px auto;
  padding: 20px 24px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fafafa;
  max-width: 720px;
}
.tldr-headline { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 16px; margin-bottom: 12px; }
.tldr-score { font-weight: 600; }
.tldr-solid { color: var(--muted); }
.tldr-note { margin-top: 10px; font-size: 12px; color: var(--muted); }
.tldr-title { font-weight: 600; margin: 8px 0 6px; color: var(--muted); font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; }
.tldr-wins { list-style: none; padding: 0; margin: 0; }
.tldr-win { display: grid; grid-template-columns: 24px 96px 1fr auto; gap: 10px; align-items: baseline; padding: 4px 0; font-size: 14px; }
.tldr-rank { color: var(--muted); text-align: right; }
.tldr-gain { color: #006633; font-weight: 600; }
.tldr-factor { font-weight: 500; }
.tldr-category { color: var(--muted); font-size: 13px; }`;
}

function scoreColorHex(pct: number): string {
  return BAND_COLOR_HEX[scoreBand(pct)];
}

function scoreTextColorHex(pct: number): string {
  return BAND_TEXT_COLOR_HEX[scoreBand(pct)];
}

function statusIcon(status: string): string {
  if (status === "good") return "&#10003;";
  if (status === "neutral") return "&#8212;";
  if (status === "needs_improvement") return "&#9650;";
  if (status === "critical") return "&#10007;";
  if (status === "info") return "i";
  return "&#8212;";
}

function statusClass(status: string): string {
  if (status === "good") return "good";
  if (status === "neutral") return "neutral";
  if (status === "needs_improvement") return "warn";
  if (status === "critical") return "fail";
  if (status === "info") return "info";
  return "neutral";
}
