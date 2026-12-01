#!/usr/bin/env node
/**
 * api-report.mjs — 公共 API 面快照生成与校验
 *
 * 目的：让「导出增删 / 签名变更」在发布前可见、可评审。
 *
 * 为什么不用 api-extractor：
 *   - tsup 产出的 dts 会跨文件共享 chunk，api-extractor 对 external peer 泛型
 *     （tiptap / prosemirror）解析成本高；
 *   - 本脚本直接校验实际发布的 package.json exports，并与构建共用入口解析器。
 * 本脚本的做法：把每个入口的 d.ts 与其依赖的本地 chunk 归一化（抹掉内容哈希）
 * 后落盘成带标题的快照，`--check` 与磁盘内容逐字比对。
 *
 * 使用：
 *   pnpm build && pnpm api:update   # 有意变更后刷新快照
 *   pnpm build && pnpm api:check    # CI / 发布前校验
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getBuildEntries, getSnapshotCoverage } from './api-entry-contract.mjs';

const SDK_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = resolve(SDK_DIR, 'dist');
const OUT_DIR = resolve(SDK_DIR, 'api');
const PACKAGE_JSON = JSON.parse(readFileSync(resolve(SDK_DIR, 'package.json'), 'utf8'));

// package.json exports 是入口 SSOT；构建和快照门禁共用同一入口解析规则。
const ENTRIES = getBuildEntries(PACKAGE_JSON.exports);

/** 内容哈希形如 -Dw_tvOeM.js / -BOB13cZ6.js，统一抹除，避免构建抖动 */
function normalizeDts(text) {
  return text
    .replace(/-[A-Za-z0-9_-]{8}\.(d\.ts|js)/g, '.$1')
    .replace(/\r\n/g, '\n')
    .trim();
}

/** 递归收集入口 d.ts 及其本地 chunk 内容（归一化、去重、排序） */
function collectDtsGraph(entryFile, seen = new Set()) {
  const abs = resolve(DIST_DIR, entryFile);
  if (!existsSync(abs) || seen.has(abs)) return [];
  seen.add(abs);

  const normalized = normalizeDts(readFileSync(abs, 'utf8'));
  const parts = [normalized];

  const importRe = /from '\.\/([^']+)'/g;
  let match;
  while ((match = importRe.exec(normalized)) !== null) {
    const dep = match[1];
    const candidates = [
      resolve(DIST_DIR, dep),
      resolve(DIST_DIR, dep.replace(/\.js$/, '.d.ts')),
      resolve(DIST_DIR, dep.replace(/\.d\.ts$/, '.d.ts')),
    ];
    const next = candidates.find((p) => existsSync(p));
    if (next) {
      parts.push(...collectDtsGraph(next.slice(DIST_DIR.length + 1), seen));
    }
  }
  return parts;
}

/** 入口的运行时导出符号（排序），用于人工快速浏览 */
async function readExportNames(entry) {
  const entryJs = resolve(DIST_DIR, `${entry}.js`);
  if (!existsSync(entryJs)) return [];
  const mod = await import(pathToFileURL(entryJs).href);
  return Object.keys(mod).sort();
}

function renderReport(entry, exportNames, graphParts) {
  const body = [...new Set(graphParts)].sort().join('\n\n');
  const digest = createHash('sha256').update(body).digest('hex').slice(0, 16);
  return [
    `# API 快照：@tilo-ui/content-kit/${entry}`,
    '',
    '> 自动生成，请勿手改。刷新：`pnpm api:update`。校验：`pnpm api:check`。',
    '',
    `<!-- 类型摘要 sha256:${digest} -->`,
    '',
    '## 运行时导出符号',
    '',
    ...(exportNames.length ? exportNames.map((name) => `- \`${name}\``) : ['（无）']),
    '',
    '## 类型声明（归一化，含本地共享 chunk）',
    '',
    '```ts',
    body,
    '```',
    '',
  ].join('\n');
}

function firstDiff(expected, actual) {
  const a = expected.split('\n');
  const b = actual.split('\n');
  const lines = [];
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] !== b[i]) {
      lines.push(`  行 ${i + 1}:`);
      lines.push(`    快照: ${a[i] ?? '（无）'}`);
      lines.push(`    当前: ${b[i] ?? '（无）'}`);
      if (lines.length >= 18) break;
    }
  }
  return lines.join('\n');
}

async function main() {
  const update = process.argv.includes('--update');
  if (!existsSync(DIST_DIR)) {
    console.error('✘ 未找到 dist/，请先执行 pnpm build');
    process.exit(1);
  }
  if (update) mkdirSync(OUT_DIR, { recursive: true });

  const snapshotFiles = existsSync(OUT_DIR) ? readdirSync(OUT_DIR) : [];
  const coverage = getSnapshotCoverage(PACKAGE_JSON.exports, snapshotFiles);
  const coverageErrors = [];
  if (coverage.missing.length > 0) {
    coverageErrors.push(`缺少 API 快照：${coverage.missing.join(', ')}`);
  }
  if (coverage.stale.length > 0) {
    coverageErrors.push(`存在无对应 package.json exports 的过期快照：${coverage.stale.join(', ')}`);
  }
  if (coverageErrors.length > 0 && !update) {
    console.error('✘ package.json exports 与 API 快照覆盖不一致：');
    for (const error of coverageErrors) console.error(`  - ${error}`);
    console.error('请核对 package.json exports；新增/变更入口后运行 pnpm build && pnpm api:update。');
    process.exit(1);
  }

  const failures = [];
  for (const [entry] of Object.entries(ENTRIES)) {
    const entryFile = `${entry}.d.ts`;
    const declarationFile = resolve(DIST_DIR, entryFile);
    const runtimeFile = resolve(DIST_DIR, `${entry}.js`);
    if (!existsSync(declarationFile) || !existsSync(runtimeFile)) {
      console.error(`✘ package.json exports 声明的入口 /${entry} 缺少构建产物：${!existsSync(declarationFile) ? entryFile : `${entry}.js`}；请检查 tsup.config.ts。`);
      process.exit(1);
    }
    const exportNames = await readExportNames(entry);
    const report = renderReport(entry, exportNames, collectDtsGraph(entryFile));
    const outFile = resolve(OUT_DIR, `${entry}.api.md`);

    if (update) {
      writeFileSync(outFile, report);
      console.log(`✔ 已写入 api/${entry}.api.md（导出 ${exportNames.length} 个符号）`);
      continue;
    }

    const expected = readFileSync(outFile, 'utf8');
    if (expected !== report) {
      failures.push({ entry, expected, report });
    }
  }

  if (update) {
    const updatedCoverage = getSnapshotCoverage(PACKAGE_JSON.exports, readdirSync(OUT_DIR));
    if (updatedCoverage.stale.length > 0) {
      console.error(`✘ 存在无对应 package.json exports 的过期快照：${updatedCoverage.stale.join(', ')}`);
      console.error('请确认该入口已移除后，手动删除对应的 api/*.api.md 快照。');
      process.exit(1);
    }
    console.log('✔ API 快照已按 package.json exports 更新');
    return;
  }

  if (failures.length === 0) {
    console.log('✔ API 面与快照一致');
    return;
  }

  for (const { entry, expected, report } of failures) {
    console.error(`\n✘ 入口 /${entry} 的公共 API 面发生变化：`);
    console.error(firstDiff(expected, report));
  }
  console.error('\n若为有意变更：pnpm api:update → 复核 git diff api/ → 在 CHANGELOG 记录。');
  process.exit(1);
}

await main();
