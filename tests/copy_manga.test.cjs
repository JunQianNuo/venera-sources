const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createSource } = require('./harness.cjs');

function setup(network, settings = { reading_mode: 'app' }) {
  const logs = [], waits = [];
  const log = line => logs.push(line);
  const result = createSource(process.env.COPY_SOURCE_FILE || 'copy_manga.js', network, {
    settings,
    globals: {
      Convert: {
        encodeUtf8: value => Buffer.from(value),
        decodeUtf8: value => Buffer.from(value).toString(),
        decryptAesCbc(value, key, iv) {
          const cipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
          cipher.setAutoPadding(false);
          return Buffer.concat([cipher.update(Buffer.from(value)), cipher.final()]);
        }
      },
      console: { log, warn: log, error: log },
      setTimeout: (fn, ms) => { waits.push(ms); fn(); },
      APP: { version: '1.6.3' }
    }
  });
  // Leave request construction and parsing intact without requiring Venera's crypto bridge.
  Object.defineProperty(result.source, 'headers', { value: { authorization: 'Token test-only' } });
  result.source.author_path_word_dict = {};
  result.source.saveData('token', 'test-only');
  return { ...result, logs, waits };
}
const reply = (status, data) => ({ status, body: JSON.stringify(data) });
const ok = results => reply(200, { code: 200, results });
const info = { comic: { name: '测试', uuid: 'comic-id', author: [], theme: [], status: {} },
  groups: { main: { path_word: 'main', name: '正篇' } } };

test('首话成功后下一话 210 立即结束，保留服务端提示和登录状态', async () => {
  const { source, requests, waits, logs } = setup(url => url.includes('/chapter2/first?')
    ? ok({ chapter: { contents: [{ url: 'b.c800x.jpg' }, { url: 'a.c800x.jpg' }], words: [1, 0] } })
    : reply(210, { message: '請到官網更新最新APP，請下載安裝正版之後等待1小時，限制會自動解除。' }));
  const first = await source.comic.loadEp('book', 'first');
  assert.deepEqual([...first.images], ['a.c1500x.webp', 'b.c1500x.webp']);
  const error = await source.comic.loadEp('book', 'next').catch(String);
  assert.deepEqual(waits, []);
  assert.equal(requests.length, 2);
  assert.match(error, /拷贝诊断.*章节.*HTTP 210.*更新.*1小时/);
  assert.equal(logs.length, 1);
  assert.ok(error.includes(logs[0]));
  assert.equal(source.loadData('token'), 'test-only');
});

test('历史记录打开详情时识别嵌套的等待时间，收藏状态正常也不掩盖错误', async () => {
  const { source, requests, logs } = setup(url => url.endsWith('/query')
    ? ok({ collect: true })
    : reply(210, { message: 'Error', results: { detail: 'Request was throttled. Expected available in 17 seconds.' } }));
  await assert.rejects(source.comic.loadInfo('book'), /详情.*210.*频率.*17秒/);
  assert.equal(requests.length, 2);
  assert.equal(logs.length, 1);
});

for (const [label, response, expected] of [
  ['未知提示', reply(210, { message: 'opaque-private' }), /HTTP 210.*未识别/],
  ['无效响应', { status: 210, body: '<html>opaque-private</html>' }, /HTTP 210.*非 JSON/],
  ['业务码', reply(200, { code: '210', message: '設備異常' }), /HTTP 200.*业务码 210.*设备/],
  ['账号', reply(210, { message: '帳號已停用' }), /210.*账号/],
  ['IP', reply(210, { message: 'IP 已被限制' }), /210.*IP/],
  ['未登录', reply(210, { detail: '請先登錄' }), /210.*登录/],
  ['限流', reply(429, { message: 'Too many requests' }), /429.*频率/],
  ['错误结构', ok({}), /HTTP 200.*图片列表/]
]) {
  test('章节诊断区分' + label + '，不记录原文或请求参数', async () => {
    const { source, logs, requests } = setup(() => response);
    const error = await source.comic.loadEp('opaque-private', 'secret-id').catch(String);
    assert.match(error, expected);
    assert.doesNotMatch(error, /opaque-private|secret-id/);
    assert.equal(logs.length, 1);
    assert.ok(error.includes(logs[0]));
    assert.equal(requests.length, 1);
  });
}

test('混有账号、网址、凭据的提示只提取可公开的原因和时长', async () => {
  const { source, logs } = setup(() => reply(210, { message:
    '请更新最新APP https://example.invalid/x?token=private\n账号王小明 18800000000 dev@example.org Cookie: abc 密码=123456 等待2分钟' }));
  const error = await source.comic.loadEp('book', 'ep').catch(String);
  assert.match(error, /更新.*2分钟/);
  assert.doesNotMatch([error, ...logs].join(''), /example|private|王小明|188000|abc|123456|\n/i);
});

test('目录和收藏状态分别标注失败阶段', async () => {
  for (const stage of ['目录', '收藏状态']) {
    const { source } = setup(url => {
      if (url.endsWith('/query') && stage === '目录') return ok({ collect: null });
      if (url.includes('/comic2/book?')) return ok(info);
      return reply(210, { message: '限制' });
    });
    await assert.rejects(source.comic.loadInfo('book'), new RegExp(stage + '.*210'));
  }
});

test('成功路径沿用漫画、章节和收藏数据', async () => {
  const { source, logs } = setup(url => {
    if (url.endsWith('/query')) return ok({ collect: {} });
    if (url.includes('/comic2/book?')) return ok(info);
    return ok({ list: [{ uuid: 'original-ep', name: '第1话' }], total: 1 });
  });
  const result = await source.comic.loadInfo('book');
  assert.equal(result.subId, 'comic-id');
  assert.equal(result.isFavorite, true);
  assert.equal(result.chapters.get('正篇').get('original-ep'), '第1话');
  assert.deepEqual(logs, []);
});

// Synthetic public-page fixtures. None of the keys, IDs or URLs belong to a real account.
const web = 'https://www.copy4000.com';
const bookId = '10000000-0000-4000-8000-000000000001';
const ep1 = '20000000-0000-4000-8000-000000000002';
const ep2 = '30000000-0000-4000-8000-000000000003';
const key = 'test-page-key-16';
function pack(value) {
  const iv = '0123456789abcdef';
  const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
  return iv + Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]).toString('hex');
}
const html = body => ({ status: 200, body });
const detail = html(`<html><body><div class="comicParticulars-title">
  <div class="comicParticulars-left-img"><img data-src="https://cdn.example/cover"></div>
  <div class="comicParticulars-title-right"><h6>测试漫画</h6><a href="/author/test/comics">作者甲</a>
  <a href="/comics?theme=test">#冒險</a></div>
  <a class="collect" onclick="collect('${bookId}')">收藏</a></div><p class="intro">简介</p>
  <script>var ccz = '${key}';</script></body></html>`);
const groups = { default: { name: '默認', chapters: [{ id: ep1, name: '第1話' }, { id: ep2, name: '第2話' }] },
  extra: { name: '番外', chapters: [{ id: 'extra', name: '番外篇' }] } };
function website(url) {
  if (url === web + '/comic/book') return detail;
  if (url === web + '/comicdetail/book/chapters') return ok(pack({ groups }));
  if (url.endsWith('/comic2/book/query')) return ok({ collect: {} });
  if (url.endsWith('/member/collect/comic')) return ok({});
  for (const [ep, n] of [[ep1, 1], [ep2, 2]]) {
    if (url === web + '/comic/book/chapter/' + ep) {
      const pages = pack([{ url: 'https://cdn.example/' + n + '.jpg?sig=demo' }, { url: 'https://cdn.example/end.jpg' }]);
      return html(`<script>var cct = "${key}"; var contentKey = '${pages}';</script>`);
    }
  }
  throw Error('Unexpected request ' + url);
}
test('网页为默认模式，两个旧章节编号可连续打开，图片顺序和参数不变', async () => {
  const { source, calls } = setup(website, {});
  const d = await source.comic.loadInfo('book');
  assert.equal(d.title, '测试漫画');
  assert.equal(d.cover, 'https://cdn.example/cover');
  assert.equal(d.subId, bookId);
  assert.equal(d.isFavorite, true);
  assert.equal(d.chapters.get('默認').get(ep2), '第2話');
  assert.equal(d.chapters.get('番外').get('extra'), '番外篇');
  assert.equal(d.tags['作者'][0], '作者甲');
  for (const [id, n] of [[ep1, 1], [ep2, 2]]) {
    const result = await source.comic.loadEp('book', id);
    assert.deepEqual([...result.images], ['https://cdn.example/' + n + '.jpg?sig=demo', 'https://cdn.example/end.jpg']);
  }
  assert.equal(calls.length, 5);
  assert.ok(calls.filter(c => c.url.startsWith(web)).every(c => !c.headers.authorization));
  assert.equal(source.loadData('token'), 'test-only');
});
test('网页网络收藏沿用原账号与漫画 UUID，不依赖受限的客户端详情', async () => {
  const { source, calls } = setup(website, { reading_mode: 'web' });
  await source.favorites.addOrDelFavorite('book', null, true);
  await source.favorites.addOrDelFavorite('book', null, false);
  const writes = calls.filter(c => c.method === 'POST');
  assert.equal(writes.length, 2);
  assert.ok(writes[0].body.includes('comic_id=' + bookId + '&is_collect=1'));
  assert.ok(writes[1].body.includes('is_collect=0'));
  assert.equal(writes[0].headers.authorization, 'Token test-only');
});
test('收藏状态查询失败时仍能看目录，不把未知状态误判为未收藏', async () => {
  const { source } = setup(url => url.endsWith('/query') ? reply(210, { message: '限制' }) : website(url), {});
  const detail = await source.comic.loadInfo('book');
  assert.equal(detail.chapters.get('默認').size, 2);
  assert.equal(detail.isFavorite, undefined);
});
test('网页匿名访问不发账号请求，切回客户端使用原路径', async () => {
  const settings = { reading_mode: 'web' };
  const { source, calls } = setup(url => url.includes('/chapter2/') ? ok({ chapter: {
    contents: [{ url: 'https://cdn.example/test.c800x.jpg' }], words: [0] } }) : website(url), settings);
  source.account.logout();
  await source.comic.loadInfo('book');
  assert.ok(calls.every(c => c.url.startsWith(web)));
  settings.reading_mode = 'app';
  const pages = await source.comic.loadEp('book', ep1);
  assert.match(pages.images[0], /c1500x.webp/);
});
for (const [label, response, hint] of [
  ['拒绝访问', reply(403, {}), /403/],
  ['登录页', html('<p>請先登錄</p>'), /登录/],
  ['格式变更', html('<html>example</html>'), /网页章节/],
  ['异常地址', html(`<script>var cct = '${key}';var contentKey = '${pack([{url:'file:///private'}])}';</script>`), /图片/]
]) {
  test('网页' + label + '时明确报错且不回退到客户端', async () => {
    const { source, requests } = setup(() => response, {});
    await assert.rejects(source.comic.loadEp('book', ep1), hint);
    assert.deepEqual(requests, [web + '/comic/book/chapter/' + ep1]);
  });
}

test('网页暂时返回空目录时只恢复同一本书的上次有效目录，并明确提示', async () => {
  let blank = false;
  const { source, logs } = setup(url => {
    if (url.endsWith('/chapters') && blank) return ok(pack({ groups: { main: { name: '默認', chapters: [] } } }));
    if (url.endsWith('/comic/other')) return detail;
    return website(url);
  }, {});
  await source.comic.loadInfo('book');
  blank = true;
  const cached = await source.comic.loadInfo('book');
  assert.equal(cached.chapters.get('默認').get(ep2), '第2話');
  assert.match(cached.description, /上次/);
  assert.match(logs.join(' '), /空目录/);
  await assert.rejects(source.comic.loadInfo('other'), /空目录/);
  assert.equal((await source.comic.loadInfo('book')).chapters.get('默認').size, 2);
});
test('网站返回占位页时不把空章节当成已读，也不自动请求其他线路', async () => {
  const { source, requests } = setup(() => html("<script>var cct = 'test-page-key-16'; var contentKey = '';</script>"), {});
  await assert.rejects(source.comic.loadEp('book', ep2), /网页章节.*空页面/);
  assert.equal(requests.length, 1);
});
test('只为网页图片提供来源，不附带账号信息或更改客户端请求头', () => {
  const settings = { reading_mode: 'web' };
  const { source } = setup(website, settings);
  const webHeaders = source.comic.onImageLoad('https://cdn.example/chapter.jpg').headers;
  assert.equal(webHeaders.Referer, web + '/');
  assert.equal(webHeaders.authorization, undefined);
  settings.reading_mode = 'app';
  assert.equal(source.comic.onImageLoad('https://cdn.example/chapter.jpg').headers, undefined);
});
