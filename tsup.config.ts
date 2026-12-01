import { readFileSync } from 'node:fs';
import { defineConfig } from 'tsup';
import { getBuildEntries } from './scripts/api-entry-contract.mjs';

const packageJson = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  exports: Record<string, unknown>;
};

export default defineConfig({
  // package.json exports 是公共入口的唯一清单；API 报告使用同一解析器。
  entry: getBuildEntries(packageJson.exports),
  format: ['esm', 'cjs'],
  external: [
    'react',
    'react-dom',
    '@tiptap/core',
    '@tiptap/react',
    '@tiptap/react/menus',
    '@tiptap/starter-kit',
    '@tiptap/extension-color',
    '@tiptap/extension-highlight',
    '@tiptap/extension-placeholder',
    '@tiptap/extension-table',
    '@tiptap/extension-table-row',
    '@tiptap/extension-text-align',
    '@tiptap/extension-text-style',
    '@tiptap/y-tiptap',
    'react-markdown',
    'remark-gfm',
    'yjs',
    'y-websocket',
    'mermaid',
    'prosemirror-model',
    'prosemirror-state',
    'prosemirror-tables',
  ],
  esbuildOptions(options) {
    options.jsx = 'automatic';
  },
  dts: true,
  clean: true,
  sourcemap: true,
  // 跨入口共享实现（internal/*）抽为公共 chunk，避免消费方同时使用时出现两份实例
  splitting: true,
  treeshake: true,
  cjsInterop: true,
  outDir: 'dist',
  // 样式按层拆分：index.css（token/内容）+ editor.css（编辑器），按序拼接为单一产物
  onSuccess: 'cat src/styles/index.css src/styles/editor.css > dist/styles.css',
});
