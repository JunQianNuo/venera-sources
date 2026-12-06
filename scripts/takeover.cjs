const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { build, validateConfig } = require('./build.cjs');
const { snapshot } = require('./upstream.cjs');

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));

function prepareScript(code, entry, version, url) {
  code = code.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const declaration = /^[ \t]*class \w+ extends ComicSource[ \t]*\{/m.exec(code);
  if (!declaration) throw new Error('上游脚本缺少 ComicSource 类声明。');
  const end = declaration.index + declaration[0].length;
  const start = code.slice(0, declaration.index) + declaration[0].trimStart();
  let body = code.slice(end);
  const values = { name: entry.name, key: entry.key, version, minAppVersion: undefined, url: '' };
  for (const field of Object.keys(values)) {
    // 只标准化类开头的元数据，避免改动方法里的同名变量。
    const line = new RegExp(`^[ \\t]+${field}[ \\t]*=\\s*(['"\x60])((?:\\\\[^\\r\\n]|(?!\\1)[^\\\\\\r\\n])*)\\1[ \\t]*;?(?=[ \\t]*(?:\\/\\/|$))`, 'm');
    const match = line.exec(body);
    if (!match || body.slice(0, match.index).split('\n').length > 64) {
      throw new Error(`无法识别上游脚本的 ${field} 字段。`);
    }
    if (field === 'key' && match[2] !== entry.key) throw new Error('上游脚本的 key 与索引不符。');
    if (field === 'version' && match[2] !== entry.version) throw new Error('上游脚本版本与锁定索引不符。');
    if (field === 'minAppVersion' && !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(match[2])) {
      throw new Error('上游脚本的最低客户端版本无效。');
    }
    const value = values[field] ?? match[2];
    body = body.slice(0, match.index) + `  ${field} = ${JSON.stringify(value)};` + body.slice(match.index + match[0].length);
  }
  const result = `// 基于上游脚本：${url}\n${start}${body}`;
  new vm.Script(result, { filename: entry.fileName });
  return result;
}

async function download(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`无法下载上游脚本，HTTP ${response.status}。`);
  return response.text();
}

async function takeover(root, key, read = download) {
  const configPath = path.join(root, 'repository.json');
  const previous = fs.readFileSync(configPath, 'utf8');
  const config = validateConfig(JSON.parse(previous));
  const upstream = config.upstream;
  if (!upstream || !/^[A-Za-z0-9_]+$/.test(key ?? '')) throw new Error('请填写有效的上游图源 key。');
  if (Object.hasOwn(upstream.replacements, key)) throw new Error(`${key} 已由本地修订版替换。`);
  if (Object.hasOwn(upstream.takeovers ?? {}, key)) throw new Error(`${key} 已接管。`);
  if (Object.hasOwn(config.sources, key)) throw new Error(`${key} 已被本地图源使用。`);

  const saved = readJson(path.join(root, 'upstream.json'));
  if (saved.repository !== upstream.repository) throw new Error('上游快照与仓库配置不匹配。');
  const { revision, sources } = snapshot(upstream, saved.revision, saved.sources);
  const entry = sources.find(item => item.key === key);
  if (!entry) throw new Error(`当前上游索引找不到 ${key}。`);
  const fileName = path.posix.basename(entry.fileName);
  if (!/^[A-Za-z0-9_-]+\.js$/.test(fileName)) throw new Error('本地构建不支持此脚本文件名。');
  const target = path.join(root, 'sources', fileName);
  if (fs.existsSync(target)) throw new Error(`脚本文件名已存在：${fileName}。`);
  const [major, minor, patch] = entry.version.split('.').map(BigInt);
  const version = `${major}.${minor}.${patch + 1n}`;
  const url = `https://raw.githubusercontent.com/${upstream.repository}/${revision}/${entry.fileName}`;
  const code = prepareScript(await read(url, entry.fileName, revision), entry, version, url);
  if (fs.readFileSync(configPath, 'utf8') !== previous) throw new Error('接管期间仓库配置有变化，请重试。');
  upstream.takeovers = { ...upstream.takeovers, [key]: { fileName, version: entry.version, revision } };
  Object.defineProperty(config.sources, key, {
    value: (entry.description || entry.name) + '（本仓库维护）', enumerable: true
  });
  fs.writeFileSync(target, code, { flag: 'wx' });
  try {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
    // 确认修订稿可构建。发布文件留到完成修复后再生成。
    build(root, { dryRun: true });
  } catch (error) {
    fs.writeFileSync(configPath, previous);
    fs.unlinkSync(target);
    throw error;
  }
  return { fileName, version };
}

module.exports = { takeover };

if (require.main === module) {
  (async () => {
    const [key, checkout, ...extra] = process.argv.slice(2);
    if (!key || extra.length) throw new Error('用法：npm run takeover -- <图源 key> [上游 Git 工作目录]');
    const reader = checkout ? (_url, fileName, revision) =>
      execFileSync('git', ['show', `${revision}:${fileName}`], { cwd: checkout, encoding: 'utf8' }) : undefined;
    const { fileName, version } = await takeover(path.resolve(__dirname, '..'), key, reader);
    console.log(`已创建 sources/${fileName}（${version}），请修复脚本后执行 npm run build 和 npm run verify。`);
  })().catch(error => { console.error(error.message); process.exitCode = 1; });
}
