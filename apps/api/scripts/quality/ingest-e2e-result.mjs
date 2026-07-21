#!/usr/bin/env node
/**
 * Post axe / visual results helper for CI → Quality Platform.
 */
const apiUrl = process.env.QUALITY_API_URL;
if (!apiUrl) {
  console.log('QUALITY_API_URL not set — skip ingest');
  process.exit(0);
}

const kind = process.argv[2] || 'a11y';
const payload =
  kind === 'visual'
    ? {
        suiteSlug: 'visual-regression',
        suiteType: 'visual',
        passed: process.env.VISUAL_FAILED === '1' ? 0 : 1,
        failed: process.env.VISUAL_FAILED === '1' ? 1 : 0,
        commitSha: process.env.GITHUB_SHA,
        report: { tool: 'playwright-screenshots' },
      }
    : {
        suiteSlug: 'a11y',
        suiteType: 'accessibility',
        passed: process.env.A11Y_FAILED === '1' ? 0 : 1,
        failed: process.env.A11Y_FAILED === '1' ? 1 : 0,
        commitSha: process.env.GITHUB_SHA,
        report: { tool: 'axe-core', score: process.env.A11Y_FAILED === '1' ? 60 : 95 },
      };

const res = await fetch(`${apiUrl}/quality/ci/ingest`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
});
console.log('Ingest status', res.status);
process.exit(res.ok ? 0 : 1);
