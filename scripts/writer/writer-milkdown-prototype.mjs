// Experimental only: never loaded by the live Writer.
import * as Core from '@milkdown/kit/core';
import { Crepe } from '@milkdown/crepe';
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/frame.css';
import { $node, $remark } from '@milkdown/kit/utils';
import { TextSelection } from '@milkdown/kit/prose/state';

let editor, crepe, graphicSources = new Map();
let lastUpdate = null, updateCount = 0;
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
  group: 'block', atom: true, isolating: true, selectable: true, draggable: true,
  attrs: { token: { default: '' }, revision: { default: 0 } },
  toDOM: node => {
    // Read-only rendering of actual checked-in Writer graphics in this fixture.
    // Production integration must use Writer's existing rendering/editing hooks.
    const match = tokenPattern.exec(node.attrs.token);
    const preview = document.createElement('div');
    preview.className = 'post-page-v3 post-body';
    const code = graphicSources.get(match?.[2]) || '';
    const template = document.createElement('template');
    template.innerHTML = code;
    template.content.querySelectorAll('script,iframe,object,embed').forEach(el => el.remove());
    for (const el of template.content.querySelectorAll('*')) {
      for (const attr of [...el.attributes]) {
        if (/^on/i.test(attr.name) || (/^(href|src)$/i.test(attr.name) && /^javascript:/i.test(attr.value.trim()))) el.removeAttribute(attr.name);
      }
    }
    preview.append(template.content);
    return ['div', {
      'data-writer-evaluation-graphic': node.attrs.token,
      contenteditable: 'false', style: 'border:1px solid #777;padding:10px;margin:8px 0;border-radius:6px'
    }, ['span', {}, match?.[1] || 'Unresolved graphic'], preview];
  },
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

async function mount(markdown, protectedGraphics, sources = [], preserveSource = true) {
  if (crepe) await crepe.destroy();
  editor = undefined;
  lastUpdate = null;
  updateCount = 0;
  graphicSources = new Map(sources);
  const root = document.getElementById('editor');
  root.replaceChildren();
  const start = performance.now();
  crepe = new Crepe({
    root, defaultValue: markdown, preserveSource,
    // MMA articles are not mathematical documents; disable formula interpretation.
    features: { [Crepe.Feature.Latex]: false, [Crepe.Feature.AI]: false }
  });
  if (protectedGraphics) crepe.editor.use(graphicRemark).use(graphicNode);
  crepe.on(listener => listener.markdownUpdated((_ctx, markdown) => {
    lastUpdate = markdown;
    updateCount++;
  }));
  await crepe.create();
  editor = crepe.editor;
  return {
    preserveSourceAvailable: Boolean(Core.preserveSourceCtx),
    preserveSourceEnabled: editor.action(ctx => ctx.get(Core.preserveSourceCtx)),
    mountMs: Math.round(performance.now() - start)
  };
}
function markdown() { return crepe.getMarkdown(); }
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
function updateGraphic(id, token, code) {
  if (!graphicSources.has(id) || tokenPattern.exec(token)?.[2] !== id) throw new Error('Unknown graphic identity');
  editor.action(ctx => {
    const view = ctx.get(Core.editorViewCtx);
    let position = -1, node;
    view.state.doc.descendants((candidate, pos) => {
      if (candidate.type.name === 'matlockWriterGraphic' && tokenPattern.exec(candidate.attrs.token)?.[2] === id) {
        position = pos; node = candidate;
      }
    });
    if (position < 0) throw new Error('Graphic is not in the editor');
    graphicSources.set(id, code);
    view.dispatch(view.state.tr.setNodeMarkup(position, undefined, { ...node.attrs, token, revision: node.attrs.revision + 1 }));
  });
}
function listenerState() { return { lastUpdate, updateCount }; }
window.writerMilkdownEvaluation = { mount, markdown, normalized, snapshot, selectFirstParagraphEnd, rotateGraphics, updateGraphic, listenerState };
