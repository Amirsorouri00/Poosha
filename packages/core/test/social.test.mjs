import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleCloset } from '../src/index.ts';
import { lookToSnap, restyle } from '../src/social.ts';

const mine = () => sampleCloset().map((g) => ({ ...g, sample: false, image: 'data:image/png;base64,AA' }));

test('a look becomes a snapshot of owned pieces; sample pieces and over-large photos are left out', () => {
  const w = mine(); w[1].sample = true; w[2].image = 'data:image/png;base64,' + 'A'.repeat(1_500_000);
  const byId = new Map(w.map((g) => [g.id, g]));
  const snap = lookToSnap({ id: 'l', ids: [w[0].id, w[1].id, w[2].id], occasion: 'work', title: 'کاری', source: 'manual', createdAt: '' }, byId);
  assert.equal(snap.pieces.length, 2);
  assert.equal(snap.pieces[0].image, 'data:image/png;base64,AA');
  assert.equal(snap.pieces[1].image, null);
  assert.equal(lookToSnap({ id: 'x', ids: [w[1].id], occasion: 'work', title: '', source: 'manual', createdAt: '' }, byId), null);
});

test('restyle uses only owned pieces and says honestly what is missing', () => {
  const w = mine();
  const shoes = w.filter((g) => g.category === 'shoes').map((g) => g.id);
  const friend = { title: 'دوست', occasion: 'work', pieces: [{ name: 'x', category: 'top', color: 'white' }, { name: 'y', category: 'bottom', color: 'black' }, { name: 'z', category: 'shoes', color: 'black' }] };
  const r = restyle(friend, w.filter((g) => !shoes.includes(g.id)));
  assert.ok(r.ids.every((id) => w.some((g) => g.id === id)));
  assert.ok(r.missing.includes('کفش'));
  assert.equal(r.matches.find((m) => m.piece.category === 'shoes').quality, 'none');
});
