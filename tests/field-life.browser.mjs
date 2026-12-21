import {chromium} from 'playwright';
import http from 'node:http';
import {existsSync, readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const root = new URL('../dist/', import.meta.url);

const types = {html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', svg: 'image/svg+xml'};
const server = http
  .createServer((request, response) => {
    const name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname.slice(1) || 'index.html');
    const file = new URL(name, root);
    if (!existsSync(file)) return void response.writeHead(404).end();
    response.writeHead(200, {'content-type': types[name.split('.').pop()] || 'application/octet-stream'}).end(readFileSync(file));
  })
  .listen(0);
const browser = await chromium.launch({executablePath: process.env.CHROMIUM || undefined});
try {
  const page = await browser.newPage({viewport: {width: 1320, height: 940}, reducedMotion: 'reduce'});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`http://localhost:${server.address().port}/?debug&seed=42`);
  await page.waitForSelector('#loading', {state: 'hidden'});
  const resident = await page.evaluate(() => {
    const {field, player, save} = window.mossvale.getState();
    const a = field.actors[0];
    save.playTime = 135;
    player.x = a.x;
    player.y = a.y;
    return a.spec.id;
  });
  await page.waitForFunction(() => window.mossvale.getState().save.fieldNotes.some(n => n.count), null, {timeout: 4000});
  await page.keyboard.press('j');
  await page.waitForSelector('.field-summary');
  await page.click('.field-summary summary');
  assert.match(await page.locator('.field-summary').innerText(), /dusk/);
  assert.match(await page.locator('.journal-grid').innerText(), /Observations/);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.mossvale.getState().save.playTime > 138);
  await page.evaluate(() => {
    const {field, player} = window.mossvale.getState();
    player.x = field.actors[0].x;
    player.y = field.actors[0].y;
  });
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => window.mossvale.getState().battle, null, {timeout: 4000});
  await page.keyboard.up('ArrowUp');
  assert.equal(await page.evaluate(() => window.mossvale.getState().battle.id), resident);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
