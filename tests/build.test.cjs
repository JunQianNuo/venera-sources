const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build } = require('../scripts/build.cjs');

function project(t, repository = 'example/venera-sources') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'venera-build-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'sources'));
  fs.writeFileSync(path.join(root, 'repository.json'), JSON.stringify({ repository, branch: 'main', sources: { demo: '测试说明' } }));
  fs.writeFileSync(path.join(root, 'sources', 'demo.js'), 'class Demo extends ComicSource {\n  name = "测试";\n  key = "demo";\n  version = "1.2.3";\n  minAppVersion = "1.4.0";\n  url = "";\n}\n');
  return root;
}

test('published index and script carry matching keys, versions and absolute update URLs', t => {
  const root = project(t);
  const [item] = build(root);
  assert.equal(item.key, 'demo');
  assert.equal(item.version, '1.2.3');
  assert.equal(item.fileName, 'dist/demo.js');
  assert.equal(item.url, 'https://raw.githubusercontent.com/example/venera-sources/main/dist/demo.js');
  assert.equal(item.description, '测试说明');
  const code = fs.readFileSync(path.join(root, 'dist/demo.js'), 'utf8');
  assert.ok(code.includes('url = ' + JSON.stringify(item.url) + ';'));
  assert.equal(code.match(/version = "([^"]+)"/)[1], item.version);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'index.json'))), [item]);
  build(root, { check: true });
});

test('unconfigured repository produces only local filenames and no fake remote address', t => {
  const root = project(t, '');
  const [item] = build(root);
  assert.equal(item.url, undefined);
  assert.equal(item.fileName, 'dist/demo.js');
  assert.match(fs.readFileSync(path.join(root, item.fileName), 'utf8'), /url = "";/);
});

test('invalid repository names and unsafe branch paths are rejected before generating files', t => {
  const root = project(t);
  for (const config of [
    { repository: 'https://github.com/person/repo', branch: 'main' },
    { repository: '../repo', branch: 'main' },
    { repository: 'person/repo', branch: '../main' },
    { repository: 'person/repo', branch: 'main?token=secret' },
    { repository: 'person/repo', branch: 'main.lock' }
  ]) {
    fs.writeFileSync(path.join(root, 'repository.json'), JSON.stringify({ ...config, sources: { demo: '测试说明' } }));
    assert.throws(() => build(root), /配置/);
    assert.equal(fs.existsSync(path.join(root, 'index.json')), false);
  }
});

test('duplicate keys and JavaScript syntax errors prevent a partial release', t => {
  const root = project(t);
  const code = fs.readFileSync(path.join(root, 'sources/demo.js'), 'utf8');
  fs.writeFileSync(path.join(root, 'sources/other.js'), code);
  assert.throws(() => build(root), /重复/);
  assert.equal(fs.existsSync(path.join(root, 'dist')), false);
  fs.unlinkSync(path.join(root, 'sources/other.js'));
  fs.writeFileSync(path.join(root, 'sources/demo.js'), code + '\n}');
  assert.throws(() => build(root), /语法/);
  assert.equal(fs.existsSync(path.join(root, 'index.json')), false);
});

test('check mode detects stale scripts, indexes and deleted source files without rewriting them', t => {
  const root = project(t);
  build(root);
  const published = path.join(root, 'dist/demo.js');
  fs.appendFileSync(published, '// unexpected edit\n');
  assert.throws(() => build(root, { check: true }), /重新生成/);
  assert.match(fs.readFileSync(published, 'utf8'), /unexpected edit/);
  build(root);
  fs.writeFileSync(path.join(root, 'index.json'), '[]\n');
  assert.throws(() => build(root, { check: true }), /重新生成/);
  build(root);
  fs.writeFileSync(path.join(root, 'dist/deleted.js'), '// obsolete source');
  assert.throws(() => build(root, { check: true }), /重新生成/);
  build(root);
  assert.equal(fs.existsSync(path.join(root, 'dist/deleted.js')), false);
});

const revision = 'a'.repeat(40);
const original = { name: '上游测试源', key: 'upstream_demo', version: '1.2.3', fileName: 'demo.js' };
const script = (key, version = '1.2.3') => `class Demo extends ComicSource {\n  key = '${key}';\n  version = "${version}";\n}`;

test('the combined index replaces the selected upstream entries and pins the remaining scripts', t => {
  const { snapshot } = require('../scripts/upstream.cjs');
  const root = project(t);
  const configPath = path.join(root, 'repository.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  config.upstream = { repository: 'example/configs', branch: 'main', replacements: { baozi: 'demo', mh1234: 'demo' } };
  fs.writeFileSync(configPath, JSON.stringify(config));
  fs.writeFileSync(path.join(root, 'upstream.json'), JSON.stringify(snapshot(config.upstream, revision,
    [original, { ...original, key: 'baozi', fileName: 'baozi.js' }, { ...original, key: 'mh1234', fileName: 'mh1234.js' }],
    file => script(file === 'demo.js' ? original.key : path.basename(file, '.js'), '1.2.4'))));
  const items = build(root);
  assert.deepEqual(items.map(item => item.key), ['demo', 'upstream_demo']);
  assert.equal(items[0].url, 'https://raw.githubusercontent.com/example/venera-sources/main/dist/demo.js');
  assert.equal(items[1].url, 'https://raw.githubusercontent.com/example/configs/' + revision + '/demo.js');
  assert.equal(items[1].version, '1.2.4', 'display the version of the script Venera will download');
  assert.equal(items[1].fileName, undefined);
  assert.deepEqual(fs.readdirSync(path.join(root, 'dist')), ['demo.js']);
  build(root, { check: true });

  const invalidConfig = { ...config, upstream: { ...config.upstream, replacements: { baozi: 'missing_local' } } };
  fs.writeFileSync(configPath, JSON.stringify(invalidConfig));
  assert.throws(() => build(root), /missing_local/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'index.json'))), items);
});

test('upstream snapshots reject a partial, duplicate or untrusted catalog before publication', () => {
  const { snapshot } = require('../scripts/upstream.cjs');
  const config = { repository: 'example/configs', branch: 'main', replacements: {} };
  assert.throws(() => snapshot(config, revision, []), /空/);
  assert.throws(() => snapshot(config, revision, [original, original]), /重复/);
  assert.throws(() => snapshot(config, revision, [{ ...original, fileName: '../demo.js' }]), /路径/);
  assert.throws(() => snapshot(config, revision, [{ ...original, url: 'https://unrelated.example/demo.js' }]), /地址/);
  assert.throws(() => snapshot(config, revision, [original], () => null), /缺失/);
  assert.throws(() => snapshot(config, revision, [original], () => script('other_key')), /key/);
});

test('taking over one source preserves its identity while later syncs update the rest', async t => {
  const { takeover } = require('../scripts/takeover.cjs');
  const root = project(t);
  const json = (name, value) => fs.writeFileSync(path.join(root, name), JSON.stringify(value));
  const configPath = path.join(root, 'repository.json');
  json('repository.json', { ...JSON.parse(fs.readFileSync(configPath, 'utf8')),
    upstream: { repository: 'example/configs', branch: 'main', replacements: {} } });
  const saved = { repository: 'example/configs', revision, sources: [
    { ...original, fileName: 'src/original-file.js', minAppVersion: '1.4.0' },
    { ...original, key: 'other', fileName: 'other.js' }
  ] };
  json('upstream.json', saved);
  const before = build(root);
  const code = `class Upstream extends ComicSource {\n\tname = '上游脚本'\n\tkey = 'upstream_demo'\n\tversion = '1.2.3'\n\tminAppVersion = '1.4.0'\n\turl =\n\t  'https://example.org/original-file.js';\n\tcomic = { idMatch: 'old-id' };\n}\n`;
  let downloads = 0;
  const read = async (url, fileName, ref) => {
    downloads++;
    assert.equal(url, 'https://raw.githubusercontent.com/example/configs/' + revision + '/src/original-file.js');
    assert.equal(fileName, 'src/original-file.js');
    assert.equal(ref, revision);
    return code;
  };
  await takeover(root, original.key, read);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'index.json'), 'utf8')), before);
  const draft = path.join(root, 'sources/original-file.js');
  const source = fs.readFileSync(draft, 'utf8');
  assert.match(source, /key = "upstream_demo"/);
  assert.match(source, /version = "1.2.4"/);
  assert.match(source, /comic = \{ idMatch: 'old-id' \}/);
  await assert.rejects(() => takeover(root, original.key, read), /已接管/);
  assert.equal(downloads, 1);
  const after = build(root, { upstreamSnapshot: { ...saved, revision: 'b'.repeat(40), sources: [
    { ...saved.sources[0], version: '1.4.0', fileName: 'renamed.js' }, { ...saved.sources[1], version: '2.0.0' }
  ] } });
  assert.equal(after.filter(item => item.key === original.key).length, 1);
  const taken = after.find(item => item.key === original.key);
  assert.equal(taken.version, '1.2.4');
  assert.equal(taken.url, 'https://raw.githubusercontent.com/example/venera-sources/main/dist/original-file.js');
  assert.match(fs.readFileSync(path.join(root, taken.fileName), 'utf8'), /main\/dist\/original-file\.js/);
  assert.equal(after.find(item => item.key === 'other').version, '2.0.0');
  assert.match(after.find(item => item.key === 'other').url, new RegExp('b{40}/other\\.js$'));
  fs.writeFileSync(draft, source.replace('"1.2.4"', '"1.2.3"'));
  assert.throws(() => build(root), /高于/);
  fs.writeFileSync(draft, source.replace('key = "upstream_demo"', 'key = "different"'));
  assert.throws(() => build(root), /key|图源说明/);
});

test('takeover refuses replaced sources and puts nothing on disk for a mismatched script', async t => {
  const { takeover } = require('../scripts/takeover.cjs');
  const root = project(t);
  const configPath = path.join(root, 'repository.json');
  const config = { ...JSON.parse(fs.readFileSync(configPath, 'utf8')),
    upstream: { repository: 'example/configs', branch: 'main', replacements: { baozi: 'demo' } } };
  const saved = { repository: 'example/configs', revision, sources: [
    { ...original, fileName: 'same.js', minAppVersion: '1.4.0' },
    { ...original, key: 'baozi', fileName: 'baozi.js' }
  ] };
  fs.writeFileSync(configPath, JSON.stringify(config));
  fs.writeFileSync(path.join(root, 'upstream.json'), JSON.stringify(saved));
  const read = async () => 'class Unrelated extends ComicSource {\n  name = "其他源";\n  key = "wrong";\n}';
  await assert.rejects(() => takeover(root, 'baozi', read), /已.*替换/);
  await assert.rejects(() => takeover(root, original.key, read), /key/);
  assert.deepEqual(JSON.parse(fs.readFileSync(configPath, 'utf8')), config);
  assert.deepEqual(fs.readdirSync(path.join(root, 'sources')), ['demo.js']);
});
