const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

function createBrowser(requestJson) {
  const window = new EventTarget();
  const document = new EventTarget();
  const timers = new Map();
  let now = 0;
  let nextTimer = 0;
  window.appAuth = { requestJson };
  document.hidden = false;
  const context = vm.createContext({
    window,
    document,
    Date: { now: () => now },
    setTimeout: (callback, delay) => timers.set(++nextTimer, { callback, delay }) && nextTimer,
    clearTimeout: (id) => timers.delete(id)
  });
  vm.runInContext(readFileSync('dashboard-data.js', 'utf8'), context);
  return {
    ...window.dashboardData,
    window,
    document,
    timers,
    advance: (ms) => { now += ms; },
    async runTimer() {
      const [id, { callback, delay }] = timers.entries().next().value;
      timers.delete(id);
      now += delay;
      await callback();
    }
  };
}

test('reference data shares an in-flight read and refreshes at expiration', async () => {
  let calls = 0;
  const browser = createBrowser(async () => ++calls);
  const cache = browser.createReferenceCache();
  const first = cache.get('/directory', browser.DIRECTORY_TTL_MS);
  assert.equal(first, cache.get('/directory', browser.DIRECTORY_TTL_MS));
  assert.equal(await first, 1);
  browser.advance(browser.DIRECTORY_TTL_MS - 1);
  assert.equal(await cache.get('/directory', browser.DIRECTORY_TTL_MS), 1);
  browser.advance(1);
  assert.equal(await cache.get('/directory', browser.DIRECTORY_TTL_MS), 2);
});

test('work-order probes skip unchanged payloads and detect updates and deletes', async () => {
  const calls = [];
  let state = [{ storage_key: 'orders', updated_at: '1', storage_value: 'old' }];
  const browser = createBrowser(async (path) => {
    calls.push(path);
    return state.map((row) => path.includes(',storage_value') ? row : {
      storage_key: row.storage_key,
      updated_at: row.updated_at
    });
  });
  const reader = browser.createAppStateReader(['orders', 'schedule']);
  const firstLoad = reader.load();
  assert.equal(firstLoad, reader.load());
  assert.equal((await firstLoad).get('orders').storage_value, 'old');
  assert.equal((await reader.load()).get('orders').storage_value, 'old');
  assert.equal(calls.length, 2);
  assert.match(calls[1], /select=storage_key,updated_at&storage_key=in\.\(orders,schedule\)/);

  state = [{ storage_key: 'orders', updated_at: '2', storage_value: 'new' }];
  assert.equal((await reader.load()).get('orders').storage_value, 'new');
  assert.match(calls[3], /storage_value&storage_key=eq\.orders/);

  state = [];
  assert.equal((await reader.load()).has('orders'), false);
  assert.equal(calls.length, 5);
});

test('polling stays single-flight, pauses when hidden, backs off and stops on quota errors', async () => {
  const browser = createBrowser();
  let finish;
  let calls = 0;
  let failure;
  const warnings = [];
  const loop = browser.createRefreshLoop(async () => {
    if (++calls === 1) await new Promise((resolve) => { finish = resolve; });
    if (failure) throw failure;
  }, (error, limitReached) => warnings.push({ error, limitReached }));

  loop.start();
  loop.start();
  browser.window.dispatchEvent(new Event('online'));
  assert.equal(calls, 1);
  finish();
  await new Promise(setImmediate);
  assert.equal(browser.timers.size, 1);

  browser.document.hidden = true;
  browser.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(browser.timers.size, 0);
  browser.document.hidden = false;
  browser.document.dispatchEvent(new Event('visibilitychange'));
  await new Promise(setImmediate);
  assert.equal(calls, 2);

  failure = new Error('Network unavailable');
  await browser.runTimer();
  assert.equal(warnings[0].limitReached, false);
  assert.equal([...browser.timers.values()][0].delay, 30_000);

  failure = Object.assign(new Error('Quota exceeded'), { status: 402 });
  await browser.runTimer();
  assert.equal(warnings[1].limitReached, true);
  assert.equal(browser.timers.size, 0);
  browser.window.dispatchEvent(new Event('online'));
  assert.equal(calls, 4);

  failure = null;
  await loop.retry();
  assert.equal(calls, 5);
  assert.equal([...browser.timers.values()][0].delay, 15_000);
});
