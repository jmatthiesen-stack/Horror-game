// Spiel-Agent: spielt jedes Kapitel headless durch und sammelt Fehler.
//
// Aufruf:  node scripts/playtest.mjs            (startet den Server selbst, Port 8801)
//          node scripts/playtest.mjs --url http://localhost:8787/
// Ergebnis: playtest-report.md (im Projektordner) und Exit-Code 1 bei JS-Fehlern.
//
// Braucht Playwright mit Chromium:  npm i --no-save playwright && npx playwright install chromium
// (Oder globales Playwright mit NODE_PATH=<npm-root -g> setzen.)
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { createRequire } from 'node:module';

// Playwright wird per require geladen, damit NODE_PATH (z. B. globale Installation) gilt
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2);
const argUrl = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;
const PORT = 8801;
const BASE = argUrl ?? `http://localhost:${PORT}/`;
const MAX_SECONDS = { default: 150, chapter1: 330 }; // Kapitel 1 ist die lange Autofahrt

const report = { startedAt: new Date().toISOString(), chapters: [], errors: [] };
let server = null;

if (!argUrl) {
  server = spawn(process.execPath, ['server.js'], {
    cwd: new URL('..', import.meta.url).pathname,
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'ignore',
  });
  await sleep(1200);
}

const browser = await chromium.launch({
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});

// Ermittelt, wie viele Kapitel es gibt (Buttons in der Kapitelauswahl)
async function chapterCount() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(BASE);
  await page.evaluate(() => localStorage.setItem('bw.unlocked', '99'));
  await page.reload();
  await sleep(1000);
  await page.click('#btnNew');
  await page.waitForSelector('.chapter-btn', { timeout: 8000 }).catch(() => {});
  const n = await page.locator('.chapter-btn').count();
  await page.close();
  return n;
}

async function playChapter(index) {
  const name = `Kapitel ${index + 1}`;
  const entry = { name, status: 'ok', choices: [], stuck: false, pageErrors: [], consoleErrors: [], seconds: 0 };
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => entry.pageErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/404/.test(m.text())) entry.consoleErrors.push(m.text());
  });

  await page.goto(BASE);
  await page.evaluate(() => localStorage.setItem('bw.unlocked', '99'));
  await page.reload();
  await sleep(1000);
  await page.click('#btnNew');
  await page.locator('.chapter-btn').nth(index).click();
  await page.click('#btnChapterStart');

  const limit = index === 0 ? MAX_SECONDS.chapter1 : MAX_SECONDS.default;
  const t0 = Date.now();
  let hudSeenAt = null;
  let lastPress = 0;
  const moves = ['KeyW', 'KeyW', 'KeyA', 'KeyD', 'KeyS'];
  let moveIdx = 0;

  while ((Date.now() - t0) / 1000 < limit) {
    const state = await page.evaluate(() => ({
      choice: !document.getElementById('dlgChoice')?.classList.contains('hidden'),
      choiceText: document.querySelector('#dlgChoice .dlg-q')?.textContent ?? '',
      paused: !document.getElementById('pause')?.classList.contains('hidden'),
      hud: !document.getElementById('hud')?.classList.contains('hidden'),
      laptop: !document.getElementById('laptop')?.classList.contains('hidden'),
      drivePhone: !document.getElementById('drivePhone')?.classList.contains('hidden'),
    }));

    if (state.hud && hudSeenAt === null) hudSeenAt = Date.now();
    if (state.drivePhone) entry.drivePhoneSeen = true;
    if (state.choice) {
      entry.choices.push(state.choiceText.slice(0, 120));
      await page.keyboard.press('1');
    } else if (state.paused) {
      await page.click('#btnResume').catch(() => {});
    } else if (state.laptop) {
      await page.keyboard.press('Escape').catch(() => {});
    } else {
      // Ein Schritt: Richtung wechseln, Blick schwenken, gelegentlich benutzen
      const key = moves[moveIdx++ % moves.length];
      await page.keyboard.down(key);
      await page.mouse.move(640 + ((moveIdx * 37) % 200) - 100, 360);
      await sleep(600);
      await page.keyboard.up(key);
      if (Date.now() - lastPress > 2000) {
        await page.keyboard.press('KeyE');
        lastPress = Date.now();
      }
    }
    await sleep(300);

    // Kapitel beendet? (Endbildschirm oder zurück im Menü)
    const done = await page.evaluate(() => {
      const end = document.getElementById('fadeBlack');
      return !!end && getComputedStyle(end).opacity === '1';
    }).catch(() => false);
    if (done) break;
    // Zurück im Hauptmenü nach Spielstart = Kapitel vorbei
    if (hudSeenAt !== null && await page.evaluate(() => !document.getElementById('menu')?.classList.contains('hidden')).catch(() => false)) break;
  }

  entry.seconds = Math.round((Date.now() - t0) / 1000);
  // Kapitel 1 (Autofahrt) zeigt kein HUD, dort zählt die Antwortauswahl oder das Handy als Start
  if (hudSeenAt === null && entry.choices.length === 0 && !entry.drivePhoneSeen) {
    entry.stuck = true;
    entry.status = 'Spiel startete nicht (HUD nie sichtbar)';
  }
  if (entry.pageErrors.length) entry.status = 'JS-Fehler';
  await page.close();
  return entry;
}

try {
  const count = await chapterCount();
  report.chapterCount = count;
  if (count === 0) report.errors.push('Keine Kapitel-Buttons gefunden (Menü geändert?)');
  for (let i = 0; i < count; i++) {
    const r = await playChapter(i);
    report.chapters.push(r);
    console.log(`${r.name}: ${r.status} (${r.seconds}s, ${r.pageErrors.length} Fehler, ${r.choices.length} Auswahlen)`);
  }
} catch (e) {
  report.errors.push(`Agent abgebrochen: ${e.message}`);
} finally {
  await browser.close();
  if (server) server.kill();
}

const bad = report.chapters.filter((c) => c.status !== 'ok' || c.consoleErrors.length);
const lines = [
  '# Playtest-Bericht',
  '',
  `Gestartet: ${report.startedAt}`,
  `Kapitel gespielt: ${report.chapters.length} von ${report.chapterCount ?? '?'}`,
  '',
  bad.length || report.errors.length ? '**Fehler gefunden.**' : '**Keine Fehler gefunden.**',
  '',
];
for (const e of report.errors) lines.push(`- ${e}`);
for (const c of report.chapters) {
  lines.push(`## ${c.name}: ${c.status}`, `- Dauer: ${c.seconds} s`);
  if (c.choices.length) lines.push(`- Antwortauswahl angezeigt: ${c.choices.length}×`, ...c.choices.slice(0, 5).map((t) => `  - ${t}`));
  for (const m of c.pageErrors) lines.push(`- JS-Fehler: \`${m}\``);
  for (const m of [...new Set(c.consoleErrors)].slice(0, 10)) lines.push(`- Konsolenfehler: \`${m.slice(0, 200)}\``);
  lines.push('');
}
writeFileSync(new URL('../playtest-report.md', import.meta.url), lines.join('\n'));
console.log(bad.length || report.errors.length ? 'Fehler gefunden, siehe playtest-report.md' : 'Keine Fehler.');
process.exit(bad.length || report.errors.length ? 1 : 0);
