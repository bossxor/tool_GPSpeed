import assert from 'node:assert/strict';
import test from 'node:test';
import { createGpsLifecycle } from '../src/hooks/gpsLifecycle.ts';
import { watchNativeGps } from '../src/hooks/nativeGpsWatch.ts';

test('a native provider failure clears the last speed without losing the subscription', async () => {
  let sample, fail, removed = 0;
  const states = [];
  const life = createGpsLifecycle({
    hasServices: async () => true,
    getPermission: async () => ({ granted: true, canAskAgain: true }),
    requestPermission: async () => { throw Error('unexpected permission request'); },
    watch: (onSample, onFailure) => watchNativeGps(async (position, error) => {
      sample = position; fail = error; return { remove: () => removed++ };
    }, onSample, onFailure),
    publish: value => states.push(value),
  });
  life.foreground();
  await new Promise(resolve => setImmediate(resolve));
  sample({ coords: { speed: 12, accuracy: 7 } });
  assert.equal(states.at(-1).speedMps, 12);
  fail('location unavailable');
  assert.deepEqual([states.at(-1).status, states.at(-1).speedMps, states.at(-1).accuracy], ['error', null, null]);
  sample({ coords: { speed: 0, accuracy: 3 } });
  assert.equal(states.at(-1).speedMps, 0);
  life.dispose();
  assert.equal(removed, 1);
});
