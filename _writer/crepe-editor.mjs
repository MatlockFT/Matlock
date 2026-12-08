// Shared Crepe adapter. Writer remains the authoritative article state.
import * as Core from '@milkdown/kit/core';
import { CrepeBuilder } from '@milkdown/crepe/builder';
import { cursor } from '@milkdown/crepe/feature/cursor';
import { listItem } from '@milkdown/crepe/feature/list-item';
import { linkTooltip } from '@milkdown/crepe/feature/link-tooltip';
import { blockEdit } from '@milkdown/crepe/feature/block-edit';
import { placeholder } from '@milkdown/crepe/feature/placeholder';
import { toolbar } from '@milkdown/crepe/feature/toolbar';
import { table } from '@milkdown/crepe/feature/table';
import { uploadConfig } from '@milkdown/kit/plugin/upload';
import '@milkdown/crepe/theme/common/prosemirror.css';
import '@milkdown/crepe/theme/common/reset.css';
import '@milkdown/crepe/theme/common/cursor.css';
import '@milkdown/crepe/theme/common/list-item.css';
import '@milkdown/crepe/theme/common/link-tooltip.css';
import '@milkdown/crepe/theme/common/block-edit.css';
import '@milkdown/crepe/theme/common/placeholder.css';
import '@milkdown/crepe/theme/common/toolbar.css';
import '@milkdown/crepe/theme/common/table.css';
import '@milkdown/crepe/theme/frame.css';
import { $node, $remark, $view, $prose } from '@milkdown/kit/utils';
import { TextSelection, NodeSelection, Plugin } from '@milkdown/kit/prose/state';
import { closeHistory } from '@milkdown/kit/prose/history';

let editor, crepe, graphicSources = new Map();
let graphicRevision = 0;
let hostChanged = null, hostError = null;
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
    'data-writer-crepe-graphic': node.attrs.token,
    'data-writer-graphic-revision': String(node.attrs.revision),
    contenteditable: 'false'
  }, tokenPattern.exec(node.attrs.token)?.[1] || 'Unresolved graphic'],
  parseDOM: [{ tag: 'div[data-writer-crepe-graphic]', getAttrs: dom => ({
    token: dom.getAttribute('data-writer-crepe-graphic'),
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
  dom.className = 'writer-crepe-graphic';
  const title = document.createElement('span');
  title.className = 'writer-crepe-graphic-label';
  const preview = document.createElement('div');
  preview.className = 'post-page-v3 post-body';
  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'writer-crepe-graphic-edit';
  edit.textContent = 'Edit graphic';
  edit.setAttribute('aria-label', 'Edit graphic');
  // This host event is deliberately branch-only. A real Writer dialog owns
  // field validation, configuration changes and rendering.
  edit.addEventListener('mousedown', event => event.stopPropagation());
  edit.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    dom.dispatchEvent(new CustomEvent('writer-crepe:edit', {
      bubbles: true, detail: {token: current.attrs.token}
    }));
  });
  dom.append(title, edit, preview);
  let current;
  function render(next) {
    const match = tokenPattern.exec(next.attrs.token);
    const code = sourceFor(next);
    dom.dataset.writerCrepeGraphic = next.attrs.token;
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

const writerTokenLine = /^\[HTML VISUAL · .*? · #[A-Za-z0-9_-]+\](?=[ \t]*\r?$)/gm;
const fence = String.fromCharCode(96).repeat(3);
function protect(body) {
  return body.replace(writerTokenLine, token => fence + lang + '\n' + token + '\n' + fence);
}
function unprotect(text) {
  return text.replace(/^(\x60{3,}|~{3,})matlock-writer-graphic[ \t]*\n([^\n]+)\n\1(?=[ \t]*\n|[ \t]*$)/gm,
    (_, delimiter, token) => token);
}
function projection(text, doc) {
  exportWithDoc(text, doc);
  const blocks = [];
  doc.descendants(node => {
    if (node.type.name === 'matlockWriterGraphic') blocks.push({
      id: tokenPattern.exec(node.attrs.token)[2], token: node.attrs.token, code: sourceFor(node)
    });
  });
  const body = unprotect(text);
  if (JSON.stringify([...body.matchAll(writerTokenLine)].map(m => m[0])) !== JSON.stringify(blocks.map(b => b.token))) {
    throw new Error('Writer graphic identities do not match the visual document.');
  }
  return {body, blocks};
}
function readState() {
  return editor.action(ctx => projection(markdown(), ctx.get(Core.editorViewCtx).state.doc));
}
const hostSync = $prose(ctx => new Plugin({
  filterTransaction(tr) {
    if (!tr.docChanged || !protectedMode) return true;
    const seen = new Set();
    let valid = true, transientMedia = false;
    tr.doc.descendants(node => {
      if (typeof node.attrs.src === 'string' && /^(blob:|file:|data:)/i.test(node.attrs.src)) transientMedia = true;
      if (node.type.name !== 'matlockWriterGraphic') return;
      const id = tokenPattern.exec(node.attrs.token)?.[2];
      if (!id || seen.has(id) || !sourceFor(node)) valid = false;
      seen.add(id);
    });
    if (transientMedia) hostError?.(new Error('Use the Markdown editor to upload media.'), false);
    else if (!valid) hostError?.(new Error('Duplicate or unresolved graphic; edit rejected.'), false);
    return valid && !transientMedia;
  },
  view() {
    return {update(view, previous) {
      if (!editor || !hostChanged || previous.doc.eq(view.state.doc)) return;
      try {
        const text = ctx.get(Core.documentSerializerCtx)(view.state.doc, Core.markdownSourceKey.getState(view.state));
        hostChanged(projection(text, view.state.doc));
      } catch (error) { hostError?.(error, true); }
    }};
  }
}));
async function mount(markdown, protectedGraphics, sources = [], preserveSource = true, options = {}) {
  if (crepe) await crepe.destroy();
  editor = undefined;
  lastUpdate = null;
  lastExport = null;
  updateCount = 0;
  protectedMode = protectedGraphics;
  graphicSources = new Map(sources.map(([id, code]) => [id, new Map([[0, code]])]));
  graphicRevision = 0;
  hostChanged = options.onChange || null;
  hostError = options.onError || null;
  const root = options.root;
  if (!root) throw new Error('Visual editor root missing');
  root.replaceChildren();
  const start = performance.now();
  // Explicit feature imports avoid bundling all of Crepe's language modes,
  // math renderer and disabled AI features. Plain code fences remain supported.
  crepe = new CrepeBuilder({root, defaultValue: markdown, preserveSource})
    .addFeature(cursor)
    .addFeature(listItem)
    .addFeature(linkTooltip)
    .addFeature(blockEdit)
    .addFeature(placeholder)
    .addFeature(toolbar)
    .addFeature(table);
  crepe.editor.config(ctx => ctx.update(uploadConfig.key, previous => ({
    ...previous, uploader: async () => []
  })));
  if (protectedGraphics) crepe.editor.use(graphicRemark).use(graphicNode).use(graphicView).use(hostSync);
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
// Insert at the boundary after the selected top-level block. Use the
// pinned Milkdown source parser's verified spans; never search for prose by
// text or reconstruct the article with a second Markdown serializer.
function graphicIdentities(doc) {
  const tokens = [];
  doc.descendants(node => { if (node.type.name === 'matlockWriterGraphic') tokens.push(node.attrs.token); });
  return JSON.stringify(tokens);
}
function verifiedSource(ctx, text, doc) {
  const parsed = ctx.get(Core.sourceParserCtx)(text);
  const serialize = ctx.get(Core.serializerCtx);
  if (!parsed.source || serialize(parsed.doc) !== serialize(doc) ||
      graphicIdentities(parsed.doc) !== graphicIdentities(doc)) {
    throw new Error('The exact source does not match the visual document.');
  }
  return parsed;
}
function prepareGraphicInsertion() {
  return editor.action(ctx => {
    const view = ctx.get(Core.editorViewCtx);
    if (view.composing) throw new Error('Finish entering text before adding a graphic.');
    const doc = view.state.doc, text = markdown();
    const parsed = verifiedSource(ctx,text,doc);
    const selected = Math.max(0,view.state.selection.to - (view.state.selection.empty ? 0 : 1));
    let slot;
    doc.forEach((node,offset,index) => {
      if (!slot && selected < offset+node.nodeSize) slot={node,offset,index};
      if (index===doc.childCount-1 && !slot) slot={node,offset,index};
    });
    if (!slot) throw new Error('No insertion block is available.');
    const span=parsed.source.blocks?.[slot.index];
    let position, offset, contextOffset;
    if (span) {
      position=slot.offset+slot.node.nodeSize;
      offset=span.to;
      contextOffset=unprotect(text.slice(0,span.from)).length;
    } else if (slot.index===doc.childCount-1 && slot.node.type.name==='paragraph' && !slot.node.content.size) {
      // Milkdown keeps an empty trailing cursor paragraph that writes no
      // Markdown. Insert before that node, at the end of the exact source.
      position=slot.offset;
      offset=text.length;
      contextOffset=unprotect(text).length;
    } else {
      throw new Error('Cannot locate a safe insertion point in this block.');
    }
    return {source:text,position,offset,contextOffset};
  });
}
function insertGraphic(plan, id, token, code) {
  if (!plan || graphicSources.has(id) || tokenPattern.exec(token)?.[2]!==id || !code) {
    throw new Error('Invalid new graphic identity.');
  }
  return editor.action(ctx => {
    const view=ctx.get(Core.editorViewCtx);
    const before=markdown();
    if (view.composing || before!==plan.source) throw new Error('The article changed while the graphic dialog was open.');
    const previous=verifiedSource(ctx,before,view.state.doc);
    if (!Number.isInteger(plan.offset) || plan.offset<0 || plan.offset>before.length ||
        !Number.isInteger(plan.position) || plan.position<0 || plan.position>view.state.doc.content.size) {
      throw new Error('Invalid graphic insertion point.');
    }
    const left=before.slice(0,plan.offset),right=before.slice(plan.offset);
    const prefix=!left?'':left.endsWith('\n\n')?'':left.endsWith('\n')?'\n':'\n\n';
    const suffix=!right?'\n':right.startsWith('\n\n')?'':right.startsWith('\n')?'\n':'\n\n';
    const intended=left+prefix+protect(token)+suffix+right;
    const node=view.state.schema.nodes.matlockWriterGraphic.create({token,revision:0});
    const tr=view.state.tr.insert(plan.position,node);
    const parsed=verifiedSource(ctx,intended,tr.doc);
    // The source metadata must name the current pre-insert document, not
    // an older version. One native history event owns the insertion.
    graphicSources.set(id,new Map([[0,code]]));
    view.dispatch(view.state.tr.setMeta(Core.markdownSourceKey,{source:previous.source}).setMeta('addToHistory',false));
    tr.setSelection(NodeSelection.create(tr.doc,plan.position));
    tr.setMeta(Core.markdownSourceKey,{source:parsed.source});
    view.dispatch(closeHistory(tr));
    const state=readState();
    if (state.body!==unprotect(intended) || !state.blocks.some(block=>block.id===id && block.token===token && block.code===code)) {
      throw new Error('Graphic insertion did not preserve the verified source.');
    }
    return state;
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
    const all = [...document.querySelectorAll('[data-writer-crepe-graphic]')];
    const direct = [...view.dom.children].filter(el => el.hasAttribute('data-writer-crepe-graphic'));
    const model = [];
    view.state.doc.forEach((node, pos) => {
      if (node.type.name !== 'matlockWriterGraphic') return;
      const dom = view.nodeDOM(pos);
      model.push({ token: node.attrs.token, matchingDom: dom?.dataset.writerCrepeGraphic === node.attrs.token });
    });
    return {
      allTokens: all.map(el => el.dataset.writerCrepeGraphic),
      directTokens: direct.map(el => el.dataset.writerCrepeGraphic),
      model,
      stray: all.filter(el => !direct.includes(el)).map(el => ({
        token: el.dataset.writerCrepeGraphic, parent: el.parentElement?.className, inEditor: view.dom.contains(el)
      }))
    };
  });
}
function listenerState() { return { lastUpdate, lastExport, updateCount }; }
async function unmount() {
  hostChanged = null; hostError = null; editor = undefined;
  if (crepe) await crepe.destroy();
  crepe = undefined; graphicSources.clear();
}
export async function open(root, body, sources, callbacks = {}) {
  try {
    await mount(protect(body), true, sources, true, {root, ...callbacks});
    if (readState().body !== body) throw new Error('Initial Markdown is not exact');
    return {readState, updateGraphic, prepareGraphicInsertion, insertGraphic, unmount, exportBody};
  } catch (error) { await unmount().catch(()=>{}); throw error; }
}
