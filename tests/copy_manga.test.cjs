const test = require('node:test');
const assert = require('node:assert/strict');
const { createSource } = require('./harness.cjs');

function setup(network) {
  const logs = [], waits = [];
  const log = line => logs.push(line);
  const result = createSource(process.env.COPY_SOURCE_FILE || 'copy_manga.js', network, {
    globals: {
      console: { log, warn: log, error: log },
      setTimeout: (fn, ms) => { waits.push(ms); fn(); },
      APP: { version: '1.6.3' }
    }
  });
  // Leave request construction and parsing intact without requiring Venera's crypto bridge.
  Object.defineProperty(result.source, 'headers', { value: {} });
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
