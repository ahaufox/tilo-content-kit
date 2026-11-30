/**
 * read-source-styles — 读取随包源样式，顺序与 tsup onSuccess 拼接一致。
 *
 * 样式按层拆分：
 *   - index.css：token 契约 + 正文/表格/代码/链接/流式光标 + L2 变体；
 *   - editor.css：编辑器外壳/工具栏/表格气泡菜单/颜色选择器。
 * 构建时拼接为 dist/styles.css；源码级测试必须读同一组合，否则会把迁出的规则误判为缺失。
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** 按 dist/styles.css 的拼接顺序返回全部源样式。 */
export function readSourceStyles(): string {
  const stylesDir = resolve(process.cwd(), 'src/styles');
  return (
    readFileSync(resolve(stylesDir, 'index.css'), 'utf8') +
    readFileSync(resolve(stylesDir, 'editor.css'), 'utf8')
  );
}
