// Experimental only: never loaded by the live Writer.
import * as Core from '@milkdown/kit/core';
import { Crepe } from '@milkdown/crepe';
import '@milkdown/crepe/theme/common/style.css';
import '@milkdown/crepe/theme/frame.css';
import { $node, $remark, $view } from '@milkdown/kit/utils';
import { TextSelection } from '@milkdown/kit/prose/state';

let editor, crepe, graphicSources = new Map();
let graphicRevision = 0;
let lastUpdate = null, lastExport = null, updateCount = 0, protectedMode = false;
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
  // Clipboard/drag serialization is a small identity marker. Actual DOM
  // rendering is owned by the NodeView, rather than the schema serializer.
  toDOM: node => ['div', {
    'data-writer-evaluation-graphic': node.attrs.token,
    'data-writer-graphic-revision': String(node.attrs.revision),
    contenteditable: 'false'
  }, tokenPattern.exec(node.attrs.token)?.[1] || 'Unresolved graphic'],
  parseDOM: [{ tag: 'div[data-writer-evaluation-graphic]', getAttrs: dom => ({
    token: dom.getAttribute('data-writer-evaluation-graphic'),
    revision: Number(dom.getAttribute('data-writer-graphic-revision')) || 0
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


function sourceFor(node) {
  const id = tokenPattern.exec(node.attrs.token)?.[2];
  return graphicSources.get(id)?.get(node.attrs.revision) || '';
}

// A graphic is a non-editable atomic NodeView. ProseMirror owns its outer DOM
// lifecycle, and each update replaces the inner preview exactly once. Earlier
// graphic revisions are transient and retained for the editor's undo history.
const graphicView = $view(graphicNode, () => node => {
  const dom = document.createElement('div');
  dom.contentEditable = 'false';
  dom.className = 'writer-evaluation-graphic';
  const title = document.createElement('span');
  title.className = 'writer-evaluation-graphic-label';
  const preview = document.createElement('div');
  preview.className = 'post-page-v3 post-body';
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'writer-evaluation-graphic-edit';
  edit.textContent = 'Edit graphic';
  edit.setAttribute('aria-label', 'Edit graphic');
  // This host event is deliberately branch-only. A real Writer dialog owns
  // field validation, configuration changes and rendering.
  edit.addEventListener('mousedown', event => event.stopPropagation());
  edit.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    dom.dispatchEvent(new CustomEvent('writer-crepe-evaluation:edit', {
      bubbles: true, detail: {token: current.attrs.token}
    }));
  });
  dom.append(title, edit, preview);
  let current;
  function render(next) {
    const match = tokenPattern.exec(next.attrs.token);
    const code = sourceFor(next);
    dom.dataset.writerEvaluationGraphic = next.attrs.token;
    dom.dataset.writerGraphicRevision = String(next.attrs.revision);
    title.textContent = match?.[1] || 'Unresolved graphic';
    const template = document.createElement('template');
    template.innerHTML = code;
    template.content.querySelectorAll('script,iframe,object,embed').forEach(el => el.remove());
    for (const el of template.content.querySelectorAll('*')) {
      for (const attr of [...el.attributes]) {
        if (/^on/i.test(attr.name) || (/^(href|src)$/i.test(attr.name) && /^javascript:/i.test(attr.value.trim()))) el.removeAttribute(attr.name);
      }
    }
    preview.replaceChildren(template.content);
    current = next;
  }
  render(node);
  return {
    dom,
    update(next) {
      if (next.type !== current.type) return false;
      if (!next.eq(current)) render(next);
      return true;
    },
    stopEvent(event) { return edit.contains(event.target); },
    ignoreMutation(mutation) { return mutation.type !== 'selection'; }
  };
});

async function mount(markdown, protectedGraphics, sources = [], preserveSource = true) {
  if (crepe) await crepe.destroy();
  editor = undefined;
  lastUpdate = null;
  lastExport = null;
  updateCount = 0;
  protectedMode = protectedGraphics;
  graphicSources = new Map(sources.map(([id, code]) => [id, new Map([[0, code]])]));
  graphicRevision = 0;
  const root = document.getElementById('editor');
  root.replaceChildren();
  const start = performance.now();
  crepe = new Crepe({
    root, defaultValue: markdown, preserveSource,
    // MMA articles are not mathematical documents; disable formula interpretation.
    features: { [Crepe.Feature.Latex]: false, [Crepe.Feature.AI]: false }
  });
  if (protectedGraphics) crepe.editor.use(graphicRemark).use(graphicNode).use(graphicView);
  crepe.on(listener => listener.markdownUpdated((ctx, markdown) => {
    lastUpdate = markdown;
    // A graphic-only revision can leave the protected Markdown token unchanged.
    // Export the current graphic payload rather than comparing only token text.
    lastExport = exportWithDoc(markdown, ctx.get(Core.editorViewCtx).state.doc);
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

// This is a transient editor adapter, not a second stored article format.
// Resolve each protected token from the CURRENT document revision (including
// undo/redo), then export the original Writer HTML. Fail closed on duplicates,
// unresolved payloads or leaked experimental fences.
function exportWithDoc(text, doc) {
  if (!protectedMode) return text;
  const active = new Map();
  doc.descendants(node => {
    if (node.type.name !== 'matlockWriterGraphic') return;
    const token = node.attrs.token;
    const id = tokenPattern.exec(token)?.[2];
    const code = sourceFor(node);
    if (!id || !code || active.has(id)) throw new Error('Invalid or duplicate protected graphic: ' + (id || token));
    active.set(id, {token, code});
  });
  const seen = new Set();
  const output = text.replace(/^(\x60{3,}|~{3,})matlock-writer-graphic[ \t]*\n([^\n]+)\n\1[ \t]*(?=\n|$)/gm, (whole, delimiter, token) => {
    const id = tokenPattern.exec(token)?.[2];
    const entry = active.get(id);
    if (!entry || entry.token !== token || seen.has(id)) throw new Error('Unresolved protected token: ' + token);
    seen.add(id);
    return entry.code;
  });
  if (seen.size !== active.size || output.includes(lang)) throw new Error('Protected graphics did not round-trip');
  return output;
}
function exportBody() {
  return editor.action(ctx => exportWithDoc(markdown(), ctx.get(Core.editorViewCtx).state.doc));
}
function snapshot() {
  return editor.action(ctx => {
    const doc = ctx.get(Core.editorViewCtx).state.doc;
    const tokens = [], headings = [], activeSources = [];
    doc.descendants(node => {
      if (node.type.name === 'matlockWriterGraphic') {
        tokens.push(node.attrs.token);
        activeSources.push([tokenPattern.exec(node.attrs.token)?.[2], sourceFor(node)]);
      }
      if (node.type.name === 'heading') headings.push(node.textContent);
    });
    return { tokens, headings, activeSources };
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
    // Bulk rotation permutes only the graphic slots. Milkdown's generic
    // source preservation may normalize separators at changed neighbors.
    // Associate the exact slot-wise source with this transaction through
    // Milkdown's own source parser, only if the parsed document matches.
    // This is the deliberate move operation, not a second serializer.
    let index = 0;
    const before = markdown();
    const intended = before.replace(/^(\x60{3,}|~{3,})matlock-writer-graphic([ \t]*\n)([^\n]+)(\n\1[ \t]*)(?=\n|$)/gm,
      (whole, opening, gap, token, closing) => {
        const source = nodes[index];
        if (!source || token !== source.node.attrs.token) throw new Error('Graphic slot identity mismatch');
        const next = nodes[(index + 1) % nodes.length].node.attrs.token;
        index++;
        return opening + 'matlock-writer-graphic' + gap + next + closing;
      });
    if (index !== nodes.length) throw new Error('Graphic slot count mismatch');
    const parsed = ctx.get(Core.sourceParserCtx)(intended);
    // Use the same equality contract as Milkdown's document serializer:
    // editor plugins may add heading IDs and an empty trailing cursor block,
    // neither of which is represented in Markdown. The full normalized
    // document, not just its graphics, must still match. Revisions stay on
    // the original moved nodes; the source parser cannot reconstruct them.
    const serialize = ctx.get(Core.serializerCtx);
    const parsedMarkdown = serialize(parsed.doc);
    const movedMarkdown = serialize(tr.doc);
    const identities = doc => {
      const tokens = [];
      doc.descendants(node => {
        if (node.type.name === 'matlockWriterGraphic') tokens.push(node.attrs.token);
      });
      return tokens;
    };
    const sameTokens = JSON.stringify(identities(parsed.doc)) === JSON.stringify(identities(tr.doc));
    console.log('CREPE_SOURCE_CHECK ' + JSON.stringify({
      nodeEquality: parsed.doc.eq(tr.doc),
      parsedBlocks: parsed.doc.childCount,
      movedBlocks: tr.doc.childCount,
      normalizedEquality: parsedMarkdown === movedMarkdown,
      sameTokens
    }));
    if (!parsed.source || parsedMarkdown !== movedMarkdown || !sameTokens) {
      let offset = 0;
      while (offset < Math.min(parsedMarkdown.length, movedMarkdown.length) && parsedMarkdown[offset] === movedMarkdown[offset]) offset++;
      throw new Error('Exact graphic rotation source does not match the moved document at ' + offset +
        ': ' + JSON.stringify({parsed:parsedMarkdown.slice(Math.max(0,offset-50),offset+80),moved:movedMarkdown.slice(Math.max(0,offset-50),offset+80)}));
    }
    // The previous source must represent the document immediately before
    // rotation, not the originally loaded article (which can predate prose
    // edits). Milkdown's source plugin otherwise has no exact undo candidate
    // for this intermediate state, and normalizes the old block separators.
    // Reattach the verified pre-move source without adding a history event.
    const previous = ctx.get(Core.sourceParserCtx)(before);
    if (!previous.source || serialize(previous.doc) !== serialize(view.state.doc) ||
        JSON.stringify(identities(previous.doc)) !== JSON.stringify(identities(view.state.doc))) {
      throw new Error('Exact pre-rotation source does not match the current document');
    }
    view.dispatch(view.state.tr
      .setMeta(Core.markdownSourceKey, { source: previous.source })
      .setMeta('addToHistory', false));
    // Source-only dispatch leaves the document unchanged. The rotation remains
    // a single native ProseMirror history event, retaining graphic revisions.
    tr.setMeta(Core.markdownSourceKey, { source: parsed.source });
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
    const revision = ++graphicRevision;
    graphicSources.get(id).set(revision, code);
    view.dispatch(view.state.tr.setNodeMarkup(position, undefined, { ...node.attrs, token, revision }));
  });
}
function domState() {
  return editor.action(ctx => {
    const view = ctx.get(Core.editorViewCtx);
    const all = [...document.querySelectorAll('[data-writer-evaluation-graphic]')];
    const direct = [...view.dom.children].filter(el => el.hasAttribute('data-writer-evaluation-graphic'));
    const model = [];
    view.state.doc.forEach((node, pos) => {
      if (node.type.name !== 'matlockWriterGraphic') return;
      const dom = view.nodeDOM(pos);
      model.push({ token: node.attrs.token, matchingDom: dom?.dataset.writerEvaluationGraphic === node.attrs.token });
    });
    return {
      allTokens: all.map(el => el.dataset.writerEvaluationGraphic),
      directTokens: direct.map(el => el.dataset.writerEvaluationGraphic),
      model,
      stray: all.filter(el => !direct.includes(el)).map(el => ({
        token: el.dataset.writerEvaluationGraphic, parent: el.parentElement?.className, inEditor: view.dom.contains(el)
      }))
    };
  });
}
function listenerState() { return { lastUpdate, lastExport, updateCount }; }
window.writerMilkdownEvaluation = { mount, markdown, normalized, snapshot, selectFirstParagraphEnd, rotateGraphics, updateGraphic, listenerState, domState, exportBody };
