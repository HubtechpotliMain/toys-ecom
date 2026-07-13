import { chromium } from '@playwright/test';
import { mkdirSync } from 'fs';

const out = 'C:/Users/Lenovo/AppData/Local/Temp/cursor/screenshots/train-rail-stable';
mkdirSync(out, { recursive: true });

const viewports = [
  { name: 'laptop-1366', width: 1366, height: 768 },
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'desktop-1920', width: 1920, height: 1080 },
  { name: 'ultrawide', width: 2560, height: 1080 },
];

const browser = await chromium.launch({ headless: true });

for (const vp of viewports) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  await page.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForSelector('[data-hero-train-parked="true"]', { timeout: 90000 });
  await page.locator('button[aria-label="Dismiss announcement"]').click({ timeout: 1500 }).catch(() => {});
  const m = await page.evaluate(() => {
    const stack = document.querySelector('[data-hero-train-stack]');
    const hero = document.querySelector('[data-hero-root]');
    const tr = stack.getBoundingClientRect();
    const hr = hero.getBoundingClientRect();
    return {
      bottomPx: +(hr.bottom - tr.bottom).toFixed(1),
      bottomPctOfHero: +(((hr.bottom - tr.bottom) / hr.height) * 100).toFixed(2),
      cssBottom: getComputedStyle(stack).bottom,
      heroAspect: +(hr.width / hr.height).toFixed(3),
    };
  });
  await page.screenshot({ path: `${out}/${vp.name}.png`, fullPage: false });
  console.log(vp.name, JSON.stringify(m));
  await page.close();
}

await browser.close();
console.log('done');
