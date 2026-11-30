/**
 * TablePlayground — 文档里的可交互表格
 *
 * 通过自定义标签 `<table-playground>` 嵌入综合演示，直接使用 SDK 的 Tiptap
 * 扩展：ResizableTable 负责列宽拖拽与持久化，mergeCells / splitCell 负责合并拆分。
 * 初始 HTML 故意带一个跨列表头和一个跨行单元格，方便直接体验「拆回」。
 */
import { useEffect, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import { createDefaultEditorExtensions } from '@tilo-ui/content-kit/editor';

const INITIAL_TABLE = `<table colwidth="[180,120,120,160]">
  <thead>
    <tr>
      <th colspan="2">费用项目（合并表头）</th>
      <th>金额</th>
      <th>状态</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td rowspan="2">跨两行</td>
      <td>服务费</td>
      <td>12,800</td>
      <td>已开票</td>
    </tr>
    <tr>
      <td>差旅费</td>
      <td>3,200</td>
      <td>待报销</td>
    </tr>
  </tbody>
</table>`;

export function TablePlayground() {
  const [revision, setRevision] = useState(0);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: createDefaultEditorExtensions({ tableCellMinWidth: 56 }),
    content: INITIAL_TABLE,
    editorProps: {
      attributes: {
        class: 'tk-editor-content table-playground-content',
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    // 选区变化时刷新按钮可用态；不订阅内容更新，避免输入时整块重渲染。
    const refresh = () => setRevision((value) => value + 1);
    editor.on('selectionUpdate', refresh);
    editor.on('transaction', refresh);
    return () => {
      editor.off('selectionUpdate', refresh);
      editor.off('transaction', refresh);
    };
  }, [editor]);

  if (!editor) {
    return <div className="table-playground table-playground--loading">正在载入表格…</div>;
  }

  const canMerge = editor.can().mergeCells();
  const canSplit = editor.can().splitCell();

  return (
    <div className="table-playground" data-revision={revision}>
      <div className="table-playground-head">
        <div>
          <strong>表格调整</strong>
          <span>拖动列边把手改列宽；拖选相邻单元格会高亮，可合并；跨行/跨列单元格可拆回。</span>
        </div>
        <div className="table-playground-actions">
          <button
            type="button"
            className="table-playground-btn"
            onClick={() => editor.chain().focus().addRowAfter().run()}
          >
            加一行
          </button>
          <button
            type="button"
            className="table-playground-btn"
            onClick={() => editor.chain().focus().addColumnAfter().run()}
          >
            加一列
          </button>
          <button
            type="button"
            className="table-playground-btn"
            disabled={!canMerge}
            onClick={() => editor.chain().focus().mergeCells().run()}
          >
            合并选中
          </button>
          <button
            type="button"
            className="table-playground-btn"
            disabled={!canSplit}
            onClick={() => editor.chain().focus().splitCell().run()}
          >
            拆分单元格
          </button>
          <button
            type="button"
            className="table-playground-btn table-playground-btn--ghost"
            onClick={() => {
              editor.commands.setContent(INITIAL_TABLE);
              editor.commands.focus();
            }}
          >
            重置
          </button>
        </div>
      </div>
      <div className="table-playground-body">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

export default TablePlayground;
