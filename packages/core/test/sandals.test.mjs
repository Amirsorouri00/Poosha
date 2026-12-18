import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INVENTORY, inventoryFields, inventoryKind, inventoryKinds } from '../src/index.ts';
import { draftName } from '../src/vision.ts';
import { isSandals } from '../src/agents.ts';

test('sandals are a kind of shoe, next to shoes in the list', () => {
  assert.deepEqual(inventoryFields('sandals'), { category: 'shoes', detail: 'sandals' });
  assert.equal(inventoryKind({ category: 'shoes', detail: 'sandals' }), 'sandals');
  assert.equal(inventoryKind({ category: 'shoes' }), 'shoes');
  assert.deepEqual(inventoryFields('shoes'), { category: 'shoes', detail: undefined });
  assert.equal(INVENTORY.sandals, 'صندل');
  assert.equal(inventoryKinds.indexOf('sandals'), inventoryKinds.indexOf('shoes') + 1);
});

test('a sandal is named «صندل», other shoes «کفش»', () => {
  assert.equal(draftName('shoes', 'black', 'sandals'), 'صندل مشکی');
  assert.equal(draftName('shoes', 'black'), 'کفش مشکی');
  assert.equal(draftName('top', 'beige', 'sandals'), 'بالاتنه بژ');
});

test("A3's sandal types count from 15%", () => {
  assert.equal(isSandals({ value: 'Sandals', p: 0.242 }), true); // the beige set's sandals, background removed
  assert.equal(isSandals({ value: 'Flip Flops', p: 0.3 }), true);
  assert.equal(isSandals({ value: 'Sandals', p: 0.1 }), false);
  assert.equal(isSandals({ value: 'Heels', p: 0.5 }), false);
  assert.equal(isSandals({ value: 'Tshirts', p: 0.152 }), false); // the same sandals with the floor in the crop
  assert.equal(isSandals(undefined), false);
});
