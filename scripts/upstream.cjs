const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { compareVersions } = require('./check-versions.cjs');

const validKey = value => typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value);
const validVersion = value => typeof value === 'string' && /^\d+\.\d+\.\d+$/.test(value);
const validRevision = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);

function validateUpstream(config) {
  if (!config || typeof config.repository !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(config.repository) ||
      typeof config.branch !== 'string' || !/^[A-Za-z0-9_-]+$/.test(config.branch) ||
      !config.replacements || typeof config.replacements !== 'object' || Array.isArray(config.replacements) ||
      Object.entries(config.replacements).some(([from, to]) => !validKey(from) || !validKey(to))) {
    throw new Error('上游仓库配置无效。');
  }
  if (config.takeovers !== undefined && (!config.takeovers || typeof config.takeovers !== 'object' ||
      Array.isArray(config.takeovers) || Object.entries(config.takeovers).some(([key, origin]) =>
        !validKey(key) || Object.hasOwn(config.replacements, key) || !origin ||
        typeof origin.fileName !== 'string' || !/^[A-Za-z0-9_-]+\.js$/.test(origin.fileName) ||
        !validVersion(origin.version) || !validRevision(origin.revision)))) {
    throw new Error('上游仓库接管配置无效。');
  }
  return config;
}

function snapshot(config, revision, entries, readFile) {
  validateUpstream(config);
  if (!validRevision(revision)) throw new Error('上游提交 SHA 无效。');
  if (!Array.isArray(entries) || !entries.length) throw new Error('上游索引为空或格式无效。');
  const keys = new Set();
  const sources = entries.map(entry => {
    if (!entry || typeof entry.name !== 'string' || !entry.name.trim() ||
        !validKey(entry.key) || !validVersion(entry.version)) throw new Error('上游图源元数据无效。');
    const { name, key, version, description, minAppVersion } = entry;
    if (keys.has(key)) throw new Error('上游图源 key 重复：' + key);
    keys.add(key);
    if (entry.url !== undefined) throw new Error(key + ' 的上游下载地址需使用仓库内路径。');
    const fileName = entry.fileName ?? entry.filename;
    if (typeof fileName !== 'string' || !/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.js$/.test(fileName) ||
        fileName.startsWith('.')) throw new Error(key + ' 的上游脚本路径无效。');
    const item = { name, key, version, fileName };
    if (typeof description === 'string' && description) item.description = description;
    if (validVersion(minAppVersion)) item.minAppVersion = minAppVersion;
    if (readFile) {
      const code = readFile(fileName);
      if (typeof code !== 'string') throw new Error(key + ' 的上游脚本缺失：' + fileName);
      const field = name => code.match(new RegExp(`^\\s*${name}\\s*=\\s*(['"])([^'"\\r\\n]+)\\1`, 'm'))?.[2];
      if (field('key') !== key) throw new Error(key + ' 的上游脚本 key 与索引不同。');
      const scriptVersion = field('version');
      if (!validVersion(scriptVersion)) throw new Error(key + ' 的上游脚本版本无效。');
      if (scriptVersion !== version) console.warn(`${key}：上游索引 ${version}，采用脚本版本 ${scriptVersion}`);
      item.version = scriptVersion;
      const minimum = field('minAppVersion');
      if (validVersion(minimum)) item.minAppVersion = minimum;
    }
    return item;
  });
  return { repository: config.repository, revision, sources };
}

function upstreamEntries(config, saved, localItems) {
  if (!saved || saved.repository !== config.repository) throw new Error('上游快照与仓库配置不匹配。');
  const { revision, sources } = snapshot(config, saved.revision, saved.sources);
  const local = new Map(localItems.map(item => [item.key, item]));
  for (const replacement of Object.values(config.replacements)) {
    if (!local.has(replacement)) throw new Error('找不到本地图源替代项：' + replacement);
  }
  const takeovers = config.takeovers ?? {};
  for (const [key, origin] of Object.entries(takeovers)) {
    const item = local.get(key);
    if (!item || item.fileName !== `dist/${origin.fileName}`) {
      throw new Error(`接管图源必须保留 key ${key} 与脚本文件名 ${origin.fileName}。`);
    }
    if (compareVersions(origin.version, item.version) <= 0) {
      throw new Error(`接管图源 ${key} 的版本必须高于原版 ${origin.version}。`);
    }
  }
  const result = sources.filter(source => !Object.hasOwn(config.replacements, source.key) &&
    !Object.hasOwn(takeovers, source.key));
  return result.map(({ fileName, ...entry }) => {
    if (local.has(entry.key)) throw new Error('本地与上游图源 key 重复：' + entry.key);
    return { ...entry, url: `https://raw.githubusercontent.com/${config.repository}/${revision}/${fileName}` };
  });
}

module.exports = { validateUpstream, snapshot, upstreamEntries };

if (require.main === module) {
  try {
    const root = path.resolve(__dirname, '..');
    const { build, validateConfig } = require('./build.cjs');
    const config = validateConfig(JSON.parse(fs.readFileSync(path.join(root, 'repository.json'), 'utf8'))).upstream;
    const checkout = process.argv[2];
    if (!config || !checkout) throw new Error('用法：npm run sync:upstream -- <上游 Git 工作目录>');
    const git = (...args) => execFileSync('git', args, { cwd: checkout, encoding: 'utf8' });
    const revision = git('rev-parse', 'HEAD').trim();
    const entries = JSON.parse(git('show', revision + ':index.json'));
    const files = new Set(git('ls-tree', '-r', '--format=%(objectmode) %(path)', revision).split(/\r?\n/)
      .filter(line => /^100(644|755) /.test(line)).map(line => line.slice(7)));
    const upstreamSnapshot = snapshot(config, revision, entries,
      fileName => files.has(fileName) ? git('show', revision + ':' + fileName) : null);
    const index = build(root, { upstreamSnapshot });
    console.log(`上游 ${config.repository}@${revision.slice(0, 12)}，合并索引：${index.length} 个图源`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
