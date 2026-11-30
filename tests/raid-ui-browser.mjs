import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base = process.argv[2] ?? 'http://127.0.0.1:4173/';
const output = process.argv[3] ?? 'test-results/raid-ui';
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  channel: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? undefined : 'chrome',
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
});
await mkdir(output, { recursive: true });

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    let id = 0, queue = new Map(), time, paint = true;
    window.requestAnimationFrame = callback => { queue.set(++id, callback); return id; };
    window.cancelAnimationFrame = handle => queue.delete(handle);
    for (const key of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const draw = WebGL2RenderingContext.prototype[key];
      WebGL2RenderingContext.prototype[key] = function (...args) {
        if (paint) return draw.apply(this, args);
      };
    }
    window.tickRaid = (frames, render) => {
      time ??= performance.now();
      for (let i = 0; i < frames; i++) {
        const callbacks = queue;
        queue = new Map();
        time += 1000 / 60;
        paint = render && i === frames - 1;
        for (const callback of callbacks.values()) callback(time);
      }
      paint = true;
    };
  });
  const tick = (frames = 2, render = false) => page.evaluate(args => window.tickRaid(...args), [frames, render]);
  const enter = () => page.waitForFunction(() => window.raidQA.state().locked && document.querySelector('#launch-screen').hidden, undefined, { polling: 50 });
  const screenshot = async name => {
    await tick(1, true);
    await page.screenshot({ path: join(output, name + '.png') });
  };
  const panel = page.locator('#backpack-panel');
  const state = () => page.evaluate(() => window.raidQA.state());
  const pose = async (feet, yaw, pitch) => {
    await page.evaluate(args => window.raidQA.pose(...args), [feet, yaw, pitch]);
    await tick();
  };
  const confirmClose = async () => {
    await page.locator('#bag-close').click();
    await enter();
    await tick();
  };

  const url = new URL(base);
  url.searchParams.set('qa', '1');
  url.searchParams.set('seed', '42');
  await page.goto(url.href);
  await page.locator('#primary:enabled').click({ timeout: 90000 });
  await enter();
  await pose([-132, -.8, 27], .72, .015);
  const { loaded, magazineCapacity } = (await state()).weapon;
  assert.deepEqual(await page.locator('.ammo-count strong, .ammo-count small').allTextContents(),
    [loaded, magazineCapacity].map(value => String(value).padStart(2, '0')));
  await screenshot('hud');

  await page.keyboard.press('Tab');
  await tick();
  await panel.waitFor();
  assert.equal(await page.locator('#bag-title').textContent(), '随身装备');
  await screenshot('backpack');
  const portrait = await page.locator('.operator-portrait').boundingBox();
  const equipment = await page.locator('.bag-columns .equipment').boundingBox();
  const bagWindow = page.locator('.bag-window');
  assert.ok(equipment.width < (await bagWindow.boundingBox()).width / 3, 'equipment should occupy less than a third of the backpack');
  assert.ok(portrait.height >= 1.7 * portrait.width, 'portrait should be tall and narrow');
  assert.equal(await page.locator('.operator-portrait').evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  assert.equal(await bagWindow.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  await confirmClose();

  const target = (await state()).interactions.find(entry => entry.id === 'ship-cabin-a');
  const [x, y, z] = target.position;
  await pose([x, .7, z + 1.34], 0, Math.atan2(y - .7 - 1.65, 1.34));
  assert.match(await page.locator('#prompt').textContent(), /搜索.*客房 A/);
  await page.keyboard.down('f');
  await tick();
  await page.keyboard.up('f');
  await panel.waitFor();
  assert.equal(await page.locator('#bag-title').textContent(), '搜索容器');
  await screenshot('searching');
  const entries = page.locator('#container-content .source-item.revealed');
  for (let i = 0; i < 90 && !(await page.locator('#search-status').textContent()).includes('完毕'); i++) await tick(8);
  assert.equal(await page.locator('#search-status').textContent(), '搜索完毕');
  assert.ok(await entries.count(), 'search should reveal at least one item');
  await screenshot('search');
  for (const size of [{ width: 1024, height: 576 }, { width: 640, height: 540 }, { width: 430, height: 780 }]) {
    await page.setViewportSize(size);
    await page.waitForFunction(({ width, height }) => {
      const canvas = document.querySelector('#world');
      return Math.abs(canvas.width / canvas.height - width / height) < .015;
    }, size, { polling: 25 });
    await tick();
    assert.equal(await page.locator('#hud .vitals').isVisible(), false, 'HUD should not overlap a compact inventory');
    assert.ok(await bagWindow.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'inventory must fit without horizontal overflow');
    const close = await page.locator('#bag-close').boundingBox();
    assert.ok(close.y >= 0 && close.y + close.height <= size.height, 'close should remain visible');
    if (size.width >= 640) {
      const carry = await page.locator('.carry-column').boundingBox();
      const source = await page.locator('.bag-container').boundingBox();
      assert.ok(carry.x + carry.width <= source.x && source.y === carry.y, 'search and carry should be side by side');
    }
    await screenshot('search-' + size.width);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const before = await entries.count();
  await entries.first().click({ modifiers: ['Shift'] });
  await tick();
  assert.ok(await entries.count() < before, 'quick move should transfer a revealed item');
  await confirmClose();
  assert.ok(await page.locator('#hud .vitals').isVisible(), 'HUD should return when the inventory closes');
  assert.deepEqual(errors, []);
  console.log('Raid HUD, backpack, container search, transfer, and close passed.');
} finally {
  await browser.close();
}
