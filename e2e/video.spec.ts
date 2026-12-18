import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { caption, titleCard } from './overlay';

/**
 * Records the upload-then-dashboard walkthrough from 2x screencast frames and encodes it to H.264.
 * Playwright's own recorder encodes at a low fixed bitrate, so text came out soft.
 * Run alone: pnpm shots e2e/video.spec.ts
 */
const SIZE = { width: 1440, height: 900 };
const FRAMES = 'docs/shots/.frames';
const OUT = 'docs/shots/demo.mp4';
const FFMPEG = process.env.FFMPEG ?? '/opt/homebrew/bin/ffmpeg';

const CURSOR = () => {
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.style.cssText =
      'position:fixed;left:-40px;top:-40px;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:rgb(67 56 202 / .25);border:2px solid #4338ca;pointer-events:none;z-index:2147483647;transition:transform .12s';
    document.body.append(c);
    addEventListener('mousemove', (e) => {
      c.style.left = `${e.clientX}px`;
      c.style.top = `${e.clientY}px`;
    });
    addEventListener('mousedown', () => (c.style.transform = 'scale(.7)'));
    addEventListener('mouseup', () => (c.style.transform = ''));
  });
};

async function glide(page: Page, target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const b = (await target.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 });
}
async function click(page: Page, target: Locator, pause = 500) {
  await glide(page, target);
  await page.waitForTimeout(180);
  await target.click();
  await page.waitForTimeout(pause);
}
async function sweepChart(page: Page, ms: number, from = 0.15, to = 0.98) {
  const b = (await page.locator('.chart svg rect').last().boundingBox())!;
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    await page.mouse.move(b.x + b.width * (from + ((to - from) * i) / steps), b.y + 90);
    await page.waitForTimeout(ms / steps);
  }
}
const sample = (page: Page, title: string) => page.locator('.sample-list li', { hasText: title }).getByRole('button', { name: 'Upload' });

test('walkthrough video', async ({ browser }) => {
  test.setTimeout(240_000);
  rmSync(FRAMES, { recursive: true, force: true });
  mkdirSync(FRAMES, { recursive: true });
  const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 2 });
  await context.addInitScript(CURSOR);
  const page = await context.newPage();
  const frames: { file: string; t: number }[] = [];
  const cdp = await context.newCDPSession(page);
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const file = join(FRAMES, `f${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file: join(process.cwd(), file), t: metadata.timestamp ?? Date.now() / 1000 });
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const started = Date.now();

  await page.goto('./');
  const cap = (html: string | null) => caption(page, html, { acc: '#a5b4fc' });
  const hideCard = await titleCard(
    page,
    {
      kicker: 'Demo walkthrough',
      title: 'Three ad channels, one report',
      sub: 'Each channel exports its own quirky CSV. Uploads are parsed into one data model, checked row by row, and logged.',
      note: 'Fictional advertiser and data',
    },
    { bg: '#f6f7fb', ink: '#101828', ink2: '#475467', ink3: '#98a2b3', acc: '#4338ca' },
  );
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: SIZE.width * 2, maxHeight: SIZE.height * 2 });
  await page.mouse.move(700, 500);
  await page.waitForTimeout(2300);
  await hideCard();
  await cap('Signed in with the demo admin account. Admins also manage users and see the change log.');
  await page.waitForTimeout(600);
  await click(page, page.getByRole('button', { name: /admin@demo/ }), 400);
  await click(page, page.getByRole('button', { name: 'Sign in' }), 300);
  await expect(page.locator('.kpi-value').first()).not.toBeEmpty();
  await page.waitForTimeout(1800);

  // Dashboard as it starts: Video Ads lags a day
  await cap('The dashboard says how fresh each channel is. Video Ads is <b>a day behind</b>, so the report flags it.');
  await glide(page, page.locator('.banner'));
  await page.waitForTimeout(1400);
  await sweepChart(page, 2100);
  await click(page, page.getByRole('button', { name: /^Conversions/ }), 1300);

  // Upload the lagging channel
  await cap('Upload the missing export. Each channel’s format is detected and parsed into one model.');
  await click(page, page.getByRole('link', { name: 'Data upload', exact: true }), 1100);
  await click(page, sample(page, 'Video Ads, Dec 15 to 17'), 1900);
  await cap('Before anything is saved: new rows, changed rows with <b>old and new values</b>, and rows that failed, by line number.');
  await page.mouse.wheel(0, 380);
  await page.waitForTimeout(2100);
  await click(page, page.getByRole('button', { name: /^Apply/ }), 2900);
  await page.mouse.wheel(0, -400);

  await cap('Search and Social exports come in different shapes. Same flow, same checks.');
  await click(page, page.getByRole('button', { name: 'Upload another file' }), 300);
  await click(page, sample(page, 'Search Ads, Dec 16 to 17'), 1200);
  await click(page, page.getByRole('button', { name: /^Apply/ }), 1400);
  await click(page, page.getByRole('button', { name: 'Upload another file' }), 300);
  await click(page, sample(page, 'Social Ads, Dec 16 to 17'), 1200);
  await click(page, page.getByRole('button', { name: /^Apply/ }), 2100);
  await click(page, page.getByRole('button', { name: 'Upload another file' }), 300);
  await click(page, sample(page, 'Social Ads, EUR account'), 300);
  await cap('A file in the wrong currency is <b>rejected</b> instead of being mixed into USD totals.');
  await page.waitForTimeout(1800);

  // Back to the dashboard: every channel through Dec 17, banner gone
  await page.evaluate(() => scrollTo(0, 0));
  await click(page, page.getByRole('link', { name: 'Dashboard', exact: true }), 1400);
  await expect(page.locator('.banner')).toHaveCount(0);
  await expect(page.locator('.asof')).toContainText('Dec 17, 2026');
  await cap('Every channel is now current through Dec 17, and the warning is gone.');
  await sweepChart(page, 2400, 0.5, 0.99);
  await click(page, page.locator('.drp-main'), 700);
  await click(page, page.getByRole('radio', { name: 'Last 30 days' }), 500);
  await click(page, page.getByRole('button', { name: 'Apply' }), 1200);
  await page.mouse.wheel(0, 700);
  await page.waitForTimeout(1800);

  // Campaigns and the change log
  await page.evaluate(() => scrollTo(0, 0));
  await cap('Campaigns across all three channels, sorted and filtered in one table.');
  await click(page, page.getByRole('link', { name: 'Campaigns', exact: true }), 1100);
  await click(page, page.getByRole('button', { name: 'ROAS' }), 1000);
  await click(page, page.getByRole('button', { name: 'Filters' }), 600);
  await click(page, page.getByRole('checkbox', { name: 'Social Ads' }), 1100);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await cap('The change log keeps <b>before and after</b> for every value a re-upload changed.');
  await click(page, page.getByRole('link', { name: 'Change log', exact: true }), 1000);
  await click(page, page.getByRole('button', { name: 'Row changes' }), 2200);
  await cap(null);
  await page.waitForTimeout(400);

  await cdp.send('Page.stopScreencast');
  const seconds = (Date.now() - started) / 1000;
  await context.close();
  // Frames arrive only when the page changes; hold each one until the next.
  const lines: string[] = [];
  frames.forEach((f, i) => lines.push(`file '${f.file}'`, `duration ${Math.max(0.001, (frames[i + 1]?.t ?? f.t + 0.5) - f.t).toFixed(4)}`));
  lines.push(`file '${frames.at(-1)!.file}'`);
  writeFileSync(join(FRAMES, 'list.txt'), lines.join('\n'));
  execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(FRAMES, 'list.txt'),
    '-vf', 'fps=30,scale=1920:1200:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-movflags', '+faststart', '-an', OUT]);
  rmSync(FRAMES, { recursive: true, force: true });
  console.log(`recorded ${seconds.toFixed(1)}s → ${OUT}`);
});
