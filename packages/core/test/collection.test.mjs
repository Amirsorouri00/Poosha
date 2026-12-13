import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, removeGarment, saveLook, styleRules } from '../src/index.ts';
import { addEntry, coverIds, createCollection, moveEntry, piecesIn, removeEntry, resolve, setCover, shareText } from '../src/collection.ts';

test('collection: add once, reorder, cover, deleted items skipped, share text', () => {
  let s = initialState();
  const look = styleRules(s.wardrobe, { occasion: 'work', locked: [], excluded: [] }).looks[0];
  s = saveLook(s, look);
  s = createCollection(s, 'کپسول کاری', 'c1');
  const L = { kind: 'look', id: s.saved[0].id }, shoe = s.wardrobe.find((g) => g.category === 'shoes' && !look.ids.includes(g.id));
  const I = { kind: 'item', id: shoe.id };
  s = addEntry(s, 'c1', L); s = addEntry(s, 'c1', I); s = addEntry(s, 'c1', L);
  let c = s.collections[0];
  assert.equal(c.entries.length, 2);
  assert.deepEqual(coverIds(s, c), look.ids, 'first entry is the cover');
  s = setCover(s, 'c1', I); s = moveEntry(s, 'c1', I, -1); c = s.collections[0];
  assert.deepEqual(c.entries[0], I);
  assert.deepEqual(coverIds(s, c), [shoe.id]);
  assert.equal(piecesIn(s, c).length, look.ids.length + 1);
  assert.match(shareText(s, c), /کپسول کاری[\s\S]*•/);
  s = removeGarment(s, shoe.id); c = s.collections[0];
  assert.equal(resolve(s, c).length, 1, 'deleted piece skipped');
  assert.deepEqual(coverIds(s, c), look.ids, 'cover falls back');
  s = removeEntry(s, 'c1', L);
  assert.equal(resolve(s, s.collections[0]).length, 0);
});
