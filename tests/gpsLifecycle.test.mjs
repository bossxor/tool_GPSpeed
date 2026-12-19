import assert from 'node:assert/strict';
import test from 'node:test';
import { createGpsLifecycle } from '../src/hooks/gpsLifecycle.ts';
import { formatSpeed } from '../src/utils/speed.ts';

const flush = () => new Promise(resolve => setImmediate(resolve));
function probe() {
  let granted = false, enabled = true, prompts = 0, removed = 0;
  const watches = [], states = [];
  const lifecycle = createGpsLifecycle({
    hasServices: async () => enabled,
    getPermission: async () => ({ granted, canAskAgain: true }),
    requestPermission: async () => { prompts++; return { granted, canAskAgain: true }; },
    watch: (emit, fail) => new Promise(resolve => watches.push({ emit, fail, ready: () => resolve({ remove: () => removed++ }) })),
    publish: state => states.push(state),
  });
  return { lifecycle, watches, states, enable: val => { enabled = val; }, grant: () => { granted = true; },
    counts: () => [prompts, removed], latest: () => states.at(-1) };
}

test('return from Settings checks permissions without prompting again', async () => {
  const p = probe();
  p.lifecycle.foreground(true);
  await flush();
  assert.equal(p.latest().status, 'denied');
  assert.deepEqual(p.counts(), [1, 0]);
  p.lifecycle.background();
  p.grant();
  p.lifecycle.foreground();
  await flush();
  assert.equal(p.watches.length, 1);
  p.watches[0].ready();
  await flush();
  for (const [speed, status] of [[null, 'waiting'], [0, 'active'], [10, 'active'], [Infinity, 'waiting']]) {
    p.watches[0].emit({ speed, accuracy: 4 });
    assert.equal(p.latest().status, status);
  }
  p.lifecycle.dispose();
  assert.deepEqual(p.counts(), [1, 1]);
  assert.equal(formatSpeed(0, 'kmh'), '0.0');
  assert.equal(formatSpeed(Infinity, 'kmh'), '--');
});

test('late watcher removed before foreground starts replacement; stale callbacks ignored', async () => {
  const p = probe();
  p.grant();
  p.lifecycle.foreground();
  await flush();
  p.lifecycle.background();
  p.lifecycle.foreground();
  p.lifecycle.retry();
  await flush();
  assert.equal(p.watches.length, 1);
  p.watches[0].emit({ speed: 99, accuracy: 4 });
  assert.equal(p.latest().speedMps, null);
  p.watches[0].ready();
  await flush();
  assert.equal(p.watches.length, 2);
  assert.deepEqual(p.counts(), [0, 1]);
  p.lifecycle.dispose();
  p.watches[1].ready();
  await flush();
  assert.deepEqual(p.counts(), [0, 2]);
});

test('retry after enabling location services starts exactly one watcher', async () => {
  const p = probe();
  p.enable(false);
  p.lifecycle.foreground(true);
  await flush();
  assert.equal(p.latest().status, 'unavailable');
  p.enable(true);
  p.grant();
  p.lifecycle.retry();
  p.lifecycle.retry();
  await flush();
  assert.equal(p.watches.length, 1);
  p.watches[0].ready();
  await flush();
  p.lifecycle.dispose();
});

test('canceling Settings preserves denial without a new prompt or subscription', async () => {
  const p = probe();
  p.lifecycle.foreground(true);
  await flush();
  assert.equal(p.latest().status, 'denied');
  p.lifecycle.background();
  p.lifecycle.foreground();
  p.lifecycle.foreground();
  await flush();
  assert.equal(p.latest().status, 'denied');
  assert.equal(p.watches.length, 0);
  assert.deepEqual(p.counts(), [1, 0]);
  p.lifecycle.dispose();
});

test('background clears active speed before ignoring a late callback', async () => {
  const p = probe();
  p.grant();
  p.lifecycle.foreground();
  await flush();
  const current = p.watches[0];
  current.ready();
  await flush();
  current.emit({ speed: 8, accuracy: 5 });
  assert.equal(p.latest().speedMps, 8);
  p.lifecycle.background();
  current.emit({ speed: 100, accuracy: 2 });
  assert.equal(p.latest().speedMps, null);
  assert.equal(p.latest().status, 'waiting');
  assert.deepEqual(p.counts(), [0, 1]);
  p.lifecycle.dispose();
});

test('transient web provider failure clears stale speed and later samples recover', async () => {
  const p = probe();
  p.grant();
  p.lifecycle.foreground();
  await flush();
  const watcher = p.watches[0];
  watcher.ready();
  await flush();
  watcher.emit({ speed: 10, accuracy: 6 });
  watcher.fail('provider');
  assert.equal(p.latest().status, 'error');
  assert.equal(p.latest().speedMps, null);
  assert.equal(p.latest().accuracy, null);
  assert.deepEqual(p.counts(), [0, 0]);
  watcher.emit({ speed: 0, accuracy: 5 });
  assert.equal(p.latest().status, 'active');
  assert.equal(p.latest().speedMps, 0);
  p.lifecycle.dispose();
});

test('revoked web permission invalidates even a late-created watcher', async () => {
  const p = probe();
  p.grant();
  p.lifecycle.foreground();
  await flush();
  const watcher = p.watches[0];
  watcher.fail('permission');
  watcher.emit({ speed: 99, accuracy: 5 });
  assert.equal(p.latest().status, 'denied');
  assert.equal(p.latest().speedMps, null);
  watcher.ready();
  await flush();
  assert.deepEqual(p.counts(), [0, 1]);
  p.lifecycle.retry();
  await flush();
  assert.equal(p.watches.length, 2);
  p.lifecycle.dispose();
  p.watches[1].ready();
  await flush();
  assert.deepEqual(p.counts(), [0, 2]);
});
