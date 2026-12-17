import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState, styleRules, markWorn, removeGarment } from '../src/index.ts';
import { predict, teach, shape } from '../src/learning.ts';
import { render } from './synthetic.mjs';
import { analyze } from '../src/vision.ts';

test('category corrections stay small and conservative', () => {
  const { img } = render({ shape: 'top', fabric: 'navy', bg: 0 });
  const f = shape(analyze(img).cutout, img.width);
  assert.ok(f);
  const learned = teach([], { category: 'layer', features: f });
  assert.equal(predict(learned, f), 'layer');
  assert.equal(
    predict(
      learned,
      f.map((x) => x + 1),
    ),
    undefined,
  );
  assert.equal(predict(learned, undefined), undefined);
  assert.equal(predict(teach(learned, { category: 'top', features: f }), f), 'top');
  assert.equal(
    predict(
      [
        { category: 'top', features: [0.1] },
        { category: 'layer', features: [0.2] },
      ],
      [0.15],
    ),
    undefined,
  );
});
test('wear logs are idempotent and preserve the most recent date', () => {
  const s = initialState(),
    id = s.wardrobe[0].id;
  const once = markWorn(s, [id], '2026-03-20');
  const twice = markWorn(once, [id], '2026-03-20');
  assert.equal(twice.wardrobe[0].wearCount, 1);
  assert.equal(markWorn(twice, [id], '2026-03-15').wardrobe[0].lastWorn, '2026-03-20');
});
test('stale locks cannot silently produce a different look, deleted pieces leave packing lists', () => {
  const s = initialState(),
    id = s.wardrobe[0].id;
  s.trips = [{ looks: { event: [id] }, packed: { [id]: true } }];
  const y = removeGarment(s, id);
  assert.deepEqual(y.trips[0].looks.event, []);
  assert.equal(styleRules(y.wardrobe, { occasion: 'work', locked: [id], excluded: [] }).ok, false);
});
test('Persian work look uses locked jacket and shoes and excludes jeans', () => {
  const owned = initialState().wardrobe.map((g) => ({ ...g, sample: false, id: 'owned-' + g.id }));
  const ref = (name) => owned.find((g) => g.name === name).id;
  const req = { occasion: 'work', locked: [ref('کت سرمه‌ای'), ref('کفش چرم مشکی')], excluded: [ref('جین راسته')] };
  const result = styleRules(owned, req);
  assert.ok(result.ok);
  for (const l of result.looks) {
    assert.ok(req.locked.every((id) => l.ids.includes(id)));
    assert.ok(l.ids.every((id) => owned.some((g) => g.id === id) && !req.excluded.includes(id)));
  }
  assert.ok(
    !styleRules(
      owned.filter((g) => g.category !== 'bottom'),
      req,
    ).ok,
  );
});

test('inventory labels survive buying a wish and can be changed without stale detail', async () => {
  const { inventoryKind, inventoryFields, inventoryKinds } = await import('../src/index.ts');
  const { addWish, buyWish } = await import('../src/wish.ts');
  for (const kind of inventoryKinds) {
    const s = addWish(initialState(false), {
      id: 'a', name: 'تست', ...inventoryFields(kind), color: 'white', occasions: ['daily'],
    });
    const [g] = buyWish(s, 'a', 'b').wardrobe;
    assert.equal(inventoryKind(g), kind);
    assert.equal(inventoryKind({ ...g, ...inventoryFields('accessory') }), 'accessory');
  }
});
