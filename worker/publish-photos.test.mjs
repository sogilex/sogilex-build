// Publishing with missing or uncopied photos. Runs the real Worker in Miniflare with a fake Supabase.
//   npm i --no-save miniflare@3 && node worker/publish-photos.test.mjs
import { Miniflare, Response } from 'miniflare';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const fake = { html: '', library: [], listFails: 0, listThrows: 0, fileFails: {}, downloads: 0 };
async function supabase(req) {
  const u = new URL(req.url);
  if (u.pathname.endsWith('/rpc/publish_site')) { const b = await req.json(); return Response.json({ slug: b.p_slug, html: fake.html, preview: 'auto' }); }
  if (u.pathname.endsWith('/site_photos')) {
    if (fake.listThrows-- > 0) throw new Error('network');
    if (fake.listFails-- > 0) return new Response('{}', { status: 503 });
    const ask = u.searchParams.get('id').slice(4, -1).split(',');
    return Response.json(ask.filter((i) => fake.library.includes(i)).map((i) => ({ id: i, user_id: 'u' })));
  }
  const m = u.pathname.match(/site-photos\/u\/(.+)\.jpg$/);
  if (m) { fake.downloads++; if ((fake.fileFails[m[1]] || 0) > 0) { fake.fileFails[m[1]]--; return new Response('no', { status: 500 }); } return new Response('JPEG' + m[1]); }
  return Response.json([]);
}
const mf = new Miniflare({
  modules: true, scriptPath: fileURLToPath(new URL('./sites.js', import.meta.url)), compatibilityDate: '2024-09-01', kvNamespaces: ['SITES'],
  bindings: { SUPABASE_URL: 'https://db.test', SUPABASE_KEY: 'k' }, outboundService: supabase,
});
const kv = await mf.getKVNamespace('SITES');
const post = async (path, body, token = 't') => { const r = await mf.dispatchFetch('https://api.sogilex.net' + path, { method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {}, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
const publish = (slug) => post('/publish', { build_id: 'b', slug });
const page = (...ids) => `<!doctype html><html><head><title>T</title></head><body>${ids.map((i) => `<img src="sogilex:photo:${i}" alt="p">`).join('')}</body></html>`;
const blanks = async (slug) => ((await kv.get('site:' + slug)).match(/src="data:image\/png/g) || []).length;
let n = 0; const test = async (name, fn) => { Object.assign(fake, { library: [id(1), id(2)], listFails: 0, listThrows: 0, fileFails: {}, downloads: 0, html: page(id(1), id(2)) }); await fn(); n++; console.log('ok', name); };
try {
  await test('all photos there', async () => { const r = await publish('aaa'); assert.deepEqual([r.status, r.more, r.failed, r.gone], [200, false, 0, 0]); assert.equal(await blanks('aaa'), 0); });
  await test('republish downloads nothing again', async () => { const r = await publish('aaa'); assert.equal(r.more, false); assert.equal(fake.downloads, 0); });
  await test('a deleted photo is gone, not retried', async () => { fake.library = [id(1)]; const r = await publish('bbb'); assert.deepEqual([r.more, r.failed, r.gone], [false, 0, 1]); assert.equal(await blanks('bbb'), 1); });
  await test('a deleted photo with a live copy stays', async () => { fake.library = []; const r = await publish('aaa'); assert.deepEqual([r.more, r.gone], [false, 0]); assert.equal(await blanks('aaa'), 0); });
  await test('a failed download is asked for again, then fixed', async () => {
    fake.fileFails[id(2)] = 1; let r = await publish('ccc'); assert.deepEqual([r.more, r.failed, r.gone], [true, 1, 0]);
    r = await publish('ccc'); assert.deepEqual([r.more, r.failed], [false, 0]); assert.equal(await blanks('ccc'), 0); assert.equal(fake.downloads, 3); });
  await test('photo list answers 503: failed, not gone', async () => { fake.listFails = 1; let r = await publish('ddd'); assert.deepEqual([r.status, r.more, r.failed, r.gone], [200, true, 2, 0]); r = await publish('ddd'); assert.equal(r.more, false); assert.equal(await blanks('ddd'), 0); });
  await test('photo list unreachable: failed, not gone', async () => { fake.listThrows = 1; const r = await publish('eee'); assert.deepEqual([r.status, r.more, r.failed, r.gone], [200, true, 2, 0]); });
  await test('54 new photos still take two rounds', async () => { const all = Array.from({ length: 54 }, (_, i) => id(100 + i)); fake.library = all; fake.html = page(...all); let r = await publish('fff'); assert.deepEqual([r.more, r.failed], [true, 0]); r = await publish('fff'); assert.deepEqual([r.more, r.failed], [false, 0]); assert.equal(await blanks('fff'), 0); });
  await test('photo-check', async () => {
    assert.deepEqual((await post('/photo-check', { slug: 'aaa', ids: [id(1), id(9)] })).have, [id(1)]);
    assert.deepEqual((await post('/photo-check', { slug: 'new-name', ids: [id(1)] })).have, []);
    assert.equal((await post('/photo-check', { slug: '../x', ids: [] })).status, 400); assert.equal((await post('/photo-check', { slug: 'aaa' })).status, 400);
    assert.equal((await post('/photo-check', null)).status, 400); assert.equal((await post('/photo-check', { slug: 'aaa', ids: [] }, '')).status, 401); });
  console.log(`${n} passed`);
} finally { await mf.dispose(); }
