// Experimental only: never loaded by the live Writer.
import * as Core from '@milkdown/kit/core';
import { commonmark } from '@milkdown/kit/preset/commonmark';
import { gfm } from '@milkdown/kit/preset/gfm';
import { $node, $remark, getMarkdown } from '@milkdown/kit/utils';
import { TextSelection } from '@milkdown/kit/prose/state';

let editor;
const lang = 'matlock-writer-graphic';
const tokenPattern = /^\[HTML VISUAL · (.*?) · #([A-Za-z0-9_-]+)\]$/;
const graphicRemark = $remark('matlock-writer-graphic-remark', () => () => tree => {
  function visit(node) {
    if (!Array.isArray(node.children)) return;
    node.children = node.children.map(child => {
      if (child.type === 'code' && child.lang === lang && tokenPattern.test(child.value || '')) {
        return { ...child, type: 'matlockWriterGraphic', token: child.value };
      }
      visit(child);
      return child;
    });
  }
  visit(tree);
});
const graphicNode = $node('matlockWriterGraphic', () => ({
  group: 'block', atom: true, isolating: true, selectable: true,
  attrs: { token: { default: '' } },
  toDOM: node => ['div', {
    'data-writer-evaluation-graphic': node.attrs.token,
    contenteditable: 'false', style: 'border:1px solid #777;padding:10px;margin:8px 0;border-radius:6px'
  }, tokenPattern.exec(node.attrs.token)?.[1] || 'Unresolved graphic'],
  parseDOM: [{ tag: 'div[data-writer-evaluation-graphic]', getAttrs: dom => ({
    token: dom.getAttribute('data-writer-evaluation-graphic')
  }) }],
  parseMarkdown: {
    match: node => node.type === 'matlockWriterGraphic',
    runner: (state, node, type) => state.addNode(type, { token: node.token })
  },
  toMarkdown: {
    match: node => node.type.name === 'matlockWriterGraphic',
    runner: (state, node) => state.addNode('code', undefined, node.attrs.token, { lang })
  }
}));

async function mount(markdown, protectedGraphics) {
  if (editor) await editor.destroy();
  editor = undefined;
  const root = document.getElementById('editor');
  root.replaceChildren();
  let candidate = Core.Editor.make().config(ctx => {
    ctx.set(Core.rootCtx, root);
    ctx.set(Core.defaultValueCtx, markdown);
    if (Core.preserveSourceCtx) ctx.set(Core.preserveSourceCtx, true);
  }).use(commonmark).use(gfm);
  if (protectedGraphics) candidate = candidate.use(graphicRemark).use(graphicNode);
  editor = await candidate.create();
  return { preserveSourceAvailable: Boolean(Core.preserveSourceCtx) };
}
function markdown() { return editor.action(getMarkdown()); }
function normalized() { return editor.action(ctx => ctx.get(Core.serializerCtx)(ctx.get(Core.editorViewCtx).state.doc)); }
function snapshot() {
  return editor.action(ctx => {
    const doc = ctx.get(Core.editorViewCtx).state.doc;
    const tokens = [], headings = [];
    doc.descendants(node => {
      if (node.type.name === 'matlockWriterGraphic') tokens.push(node.attrs.token);
      if (node.type.name === 'heading') headings.push(node.textContent);
    });
    return { tokens, headings };
  });
}
function selectFirstParagraphEnd() {
  editor.action(ctx => {
    const view = ctx.get(Core.editorViewCtx);
    const doc = view.state.doc;
    let end = -1;
    doc.forEach((node, offset) => {
      if (end < 0 && node.type.name === 'paragraph' && node.textContent.trim()) end = offset + node.nodeSize - 1;
    });
    if (end < 0) throw new Error('First paragraph not found');
    view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, end)));
    view.focus();
  });
}
function rotateGraphics() {
  editor.action(ctx => {
    const view = ctx.get(Core.editorViewCtx);
    const nodes = [];
    view.state.doc.forEach((node, pos) => {
      if (node.type.name === 'matlockWriterGraphic') nodes.push({ node, pos });
    });
    if (nodes.length < 2) throw new Error('Not enough graphic nodes');
    const tr = view.state.tr;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const { node, pos } = nodes[i];
      tr.replaceWith(pos, pos + node.nodeSize, nodes[(i + 1) % nodes.length].node);
    }
    view.dispatch(tr);
  });
}
window.writerMilkdownEvaluation = { mount, markdown, normalized, snapshot, selectFirstParagraphEnd, rotateGraphics };
