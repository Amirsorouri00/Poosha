import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleCloset } from '@poosha/core';
import { emptyMeta, syncState } from '../src/index.ts';

const fakeServer = () => {
  const sent = [], uploads = [];
  return { sent, uploads, t: {
    upload: async (src) => { uploads.push(src); return `http://laptop:8000/media/u/${uploads.length}.jpg`; },
    call: async (_p, body) => { sent.push(...body.changes); return { cursor: 1, changes: body.changes.filter((c) => c.kind === 'garment') }; }, // echo back, like another device's pull
  } };
};

test('sync uploads a local photo once, sends the server URL, and keeps the local photo on this device', async () => {
  const g = { ...sampleCloset()[0], id: 'g1', sample: false, image: 'data:image/png;base64,' + 'A'.repeat(500) };
  const st = { ...emptyStateLike(), wardrobe: [g] };
  const srv = fakeServer();
  const r = await syncState(st, emptyMeta(), srv.t);
  assert.equal(srv.uploads.length, 1);
  assert.equal(srv.sent.find((c) => c.id === 'g1').data.image, 'http://laptop:8000/media/u/1.jpg');
  assert.equal(r.state.wardrobe[0].image, g.image, 'local photo kept');
  const again = await syncState(r.state, r.meta, srv.t);
  assert.equal(srv.uploads.length, 1, 'not uploaded twice');
  assert.equal(again.pushed, 0, 'nothing new to push');
});

test('a failed upload leaves the photo local and sends the garment without it', async () => {
  const g = { ...sampleCloset()[0], id: 'g2', sample: false, image: 'file:///photo.jpg' };
  const srv = fakeServer(); srv.t.upload = async () => { throw new Error('415'); };
  const r = await syncState({ ...emptyStateLike(), wardrobe: [g] }, emptyMeta(), srv.t);
  assert.equal(srv.sent.find((c) => c.id === 'g2').data.image, undefined);
  assert.equal(r.state.wardrobe[0].image, 'file:///photo.jpg');
});

function emptyStateLike() { return { wardrobe: [], saved: [], plan: [], profile: {} }; }
