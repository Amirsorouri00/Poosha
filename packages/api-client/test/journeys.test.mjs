import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState } from '@poosha/core';
import { emptyMeta, syncState } from '../src/index.ts';

test('wishlist photo, collection, trip and purchase deletion round trip, private data excluded', async () => {
  const state = {
    ...initialState(false),
    wishlist: [{ id: 'shop:a:b', image: 'data:image/png;base64,abc' }],
    collections: [{ id: 'col' }],
    trips: [{ id: 'trip' }],
    portrait: 'private',
    labels: [{ category: 'layer' }],
    help: [{ text: 'private' }],
  };
  let sent;
  const wire = {
    upload: async () => '/copy',
    call: async (_, body) => {
      sent = body.changes;
      return { cursor: 2, changes: [] };
    },
  };
  const first = await syncState(state, emptyMeta(), wire);
  assert.deepEqual(sent.map((c) => c.kind).sort(), ['collection', 'profile', 'trip', 'wish']);
  assert.ok(!JSON.stringify(sent).includes('private'));
  assert.equal(sent.find((x) => x.kind === 'wish').data.image, '/copy');
  const pulled = await syncState(initialState(false), emptyMeta(), {
    ...wire,
    call: async () => ({ cursor: 3, changes: sent }),
  });
  assert.equal(pulled.state.wishlist[0].image, '/copy');
  assert.equal(pulled.state.trips[0].id, 'trip');
  assert.equal(pulled.state.collections[0].id, 'col');
  await syncState({ ...first.state, wishlist: [] }, first.meta, wire);
  assert.equal(sent[0].id, 'shop:a:b');
  assert.ok(sent[0].deleted);
});
