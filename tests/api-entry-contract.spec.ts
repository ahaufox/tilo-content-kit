import { describe, expect, it } from 'vitest';
import {
  getBuildEntries,
  getSnapshotCoverage,
} from '../scripts/api-entry-contract.mjs';

describe('package exports 驱动的 API 入口契约', () => {
  const exportsMap = {
    './content': {
      types: './dist/content.d.ts',
      import: './dist/content.js',
      require: './dist/content.cjs',
    },
    './editor': {
      types: './dist/compat-editor.d.ts',
      import: './dist/compat-editor.js',
      require: './dist/compat-editor.cjs',
    },
    './styles.css': './dist/styles.css',
    './package.json': './package.json',
  };

  it('从带 types/import/require 的子路径导出生成构建入口并保留 editor 别名', () => {
    expect(getBuildEntries(exportsMap)).toEqual({
      content: 'src/content/index.ts',
      'compat-editor': 'src/compat/editor.ts',
    });
  });

  it('新增 package exports 入口时能直接纳入构建入口与快照覆盖检查', () => {
    const expanded = {
      ...exportsMap,
      './mermaid': {
        types: './dist/mermaid.d.ts',
        import: './dist/mermaid.js',
        require: './dist/mermaid.cjs',
      },
    };

    expect(getBuildEntries(expanded).mermaid).toBe('src/mermaid/index.ts');
    expect(getSnapshotCoverage(expanded, ['content.api.md', 'compat-editor.api.md'])).toEqual({
      missing: ['mermaid.api.md'],
      stale: [],
    });
  });

  it('报告缺失和多余快照，避免新增或删除入口后门禁仍通过', () => {
    expect(
      getSnapshotCoverage(exportsMap, ['content.api.md', 'legacy.api.md']),
    ).toEqual({
      missing: ['compat-editor.api.md'],
      stale: ['legacy.api.md'],
    });
  });

  it('拒绝不符合 dist 声明和 ESM/CJS 命名契约的导出配置', () => {
    expect(() =>
      getBuildEntries({
        './broken': {
          types: './types/broken.d.ts',
          import: './dist/broken.js',
          require: './dist/broken.cjs',
        },
      }),
    ).toThrow(/unsupported API export/);

    expect(() =>
      getBuildEntries({
        './public-name': {
          types: './dist/internal-name.d.ts',
          import: './dist/internal-name.js',
          require: './dist/internal-name.cjs',
        },
      }),
    ).toThrow(/must target \.\/internal-name/);

    expect(() => getBuildEntries({ './styles.css': './dist/other.css' })).toThrow(
      /unsupported asset export target/,
    );
  });
});
