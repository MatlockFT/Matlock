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
import { Selection, TextSelection, NodeSelection, Plugin } from '@milkdown/kit/prose/state';
import { closeHistory } from '@milkdown/kit/prose/history';

let editor, crepe, graphicSources = new Map();
let graphicRevision = 0;
let hostChanged = null, hostError = null, hostMediaLayout = null, hostStructuredGraphic = null, hostNavigation = null;
let hostSuggestCorrection=null, hostCorrection=null;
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
// A rich block's live NodeView position is authoritative. It remains
// unambiguous even when two media blocks contain the same URL or markup.
function createBlockMoveControls(view,getPos,getNode){
  const controls=document.createElement('span');
  controls.className='writer-crepe-block-moves';
  for(const [direction,label,symbol] of [[-1,'Move block up','↑'],[1,'Move block down','↓']]){
    const button=document.createElement('button');
    button.type='button';
    button.dataset.writerCrepeMove=direction<0?'up':'down';
    button.setAttribute('aria-label',label);
    button.title=label;
    button.textContent=symbol;
    button.addEventListener('mousedown',event=>{event.preventDefault();event.stopPropagation();});
    button.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();
      try{
        if(typeof getPos!=='function')throw new Error('Block position is unavailable.');
        moveRichBlock(view,getPos(),getNode(),direction);
      }catch(error){console.error('Writer block move:',error);hostError?.(error,false);}
    });
    controls.append(button);
  }
  return controls;
}
const graphicView = $view(graphicNode, () => (node,view,getPos) => {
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
  let current;
  const actions=createBlockMoveControls(view,getPos,()=>current);
  const header=document.createElement('div');
  header.className='writer-crepe-block-header';
  header.append(title,edit,actions);
  dom.append(header,preview);
  function render(next) {
    const match = tokenPattern.exec(next.attrs.token);
    const code = sourceFor(next);
    dom.dataset.writerCrepeGraphic = next.attrs.token;
    dom.dataset.writerGraphicRevision = String(next.attrs.revision);
    title.textContent = match?.[1] || 'Unresolved graphic';
    const template = document.createElement('template');
    template.innerHTML = code;
    const structured=Boolean(hostStructuredGraphic?.(code));
    edit.textContent=structured?'Edit graphic':'Edit HTML';
    edit.setAttribute('aria-label',edit.textContent);
    if(!structured){
      // Custom CSS and HTML must not style the editor chrome, run scripts,
      // initiate requests or navigate. The real article Preview is unchanged.
      template.content.querySelectorAll('script,iframe,object,embed,meta,base,link').forEach(el=>el.remove());
      const frame=document.createElement('iframe');
      frame.className='writer-crepe-html-preview';
      frame.title='Isolated HTML preview';frame.setAttribute('sandbox','');
      frame.setAttribute('tabindex','-1');
      frame.srcdoc='<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; img-src data:; font-src data:; base-uri &apos;none&apos;; form-action &apos;none&apos;"><style>html{color-scheme:light dark}body{margin:8px;font:14px Arial,sans-serif}img{max-width:100%;height:auto}</style></head><body>'+template.innerHTML+'</body></html>';
      preview.replaceChildren(frame);
      const note=document.createElement('small');
      note.className='writer-crepe-html-note';note.textContent='Full layout and external media in Preview';
      preview.append(note);current=next;return;
    }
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
    stopEvent(event) { return header.contains(event.target); },
    ignoreMutation(mutation) { return mutation.type !== 'selection'; }
  };
});


// Existing Writer media markup is authoritative. This transient node displays
// the original raw figure/embed without adding tokens to the saved article,
// or maintaining a separate media configuration. Only recognized block shapes
// are rendered; raw HTML never executes inside the editing surface.
function safeMediaUrl(value) {
  const src=String(value||'').trim();
  if (/^\/(?![\/\\])/.test(src) && !/[\x00-\x20\\]/.test(src)) return src;
  try {
    const url=new URL(src);
    if (['http:','https:'].includes(url.protocol) && !url.username && !url.password) return src;
  } catch {}
  return '';
}
function mediaDescription(kind,value) {
  if(kind==='x'){
    const src=safeMediaUrl(value);
    if(!/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/[A-Za-z0-9_]+\/status\/\d+$/.test(src))return null;
    return {kind,src,title:'X post'};
  }
  if (!/^\s*<(?:figure|div)\b/i.test(value||'')) return null;
  const template=document.createElement('template');
  template.innerHTML=value;
  const element=template.content.firstElementChild;
  if(!element || template.content.children.length!==1 ||
     [...template.content.childNodes].some(node=>node!==element && (node.nodeType!==3 || node.textContent.trim())))return null;
  // No executable markup or unknown child content is projected into the DOM.
  if([...element.querySelectorAll('*')].some(el=>!['IMG','FIGCAPTION','DIV','VIDEO','IFRAME','A','EM','STRONG','SPAN','BR','SOURCE'].includes(el.tagName)))return null;
  let target, type;
  if(element.matches('figure.article-inline-image')){
    type='image'; target=element.querySelector(':scope > img');
  }else if(element.matches('figure.article-inline-video')){
    type='video'; target=element.querySelector(':scope > .article-inline-video-stage > video');
  }else if(element.matches('div.article-video-embed')){
    type='youtube';target=element.querySelector(':scope > iframe');
  }else return null;
  if(!target || (kind && kind!==type))return null;
  const src=safeMediaUrl(target.getAttribute('src'));
  if(!src)return null;
  if(type==='youtube'&&!/^https:\/\/www\.youtube\.com\/embed\/[A-Za-z0-9_-]{11}$/.test(src))return null;
  const caption=element.querySelector(':scope > figcaption')?.textContent||'';
  const title=target.getAttribute('alt')||target.getAttribute('aria-label')||target.getAttribute('title')||'';
  const layout=['image','video'].includes(type)&&hostMediaLayout?hostMediaLayout(element):null;
  return {kind:type,src,caption,title,layout};
}
const mediaRemark=$remark('matlock-writer-media-remark',()=>()=>tree=>{
  if(!Array.isArray(tree.children))return;
  tree.children=tree.children.map(child=>{
    // Commonmark's remarkHTMLTransformer wraps block HTML in a one-child
    // paragraph before this extension runs. Recognize both representations
    // without touching inline HTML or paragraphs containing other content.
    const html=child.type==='html'?child:
      child.type==='paragraph'&&child.children?.length===1&&child.children[0].type==='html'
        ?child.children[0]:null;
    if(html){
      const info=mediaDescription('',html.value);
      if(info)return {...child,type:'matlockWriterMedia',kind:info.kind,value:html.value,children:undefined};
    }
    if(child.type==='paragraph'&&child.children?.length===1){
      const link=child.children[0];
      if(link.type==='link'&&!link.title&&link.children?.length===1&&
         link.children[0].type==='text'&&link.children[0].value==='EMBED X'&&mediaDescription('x',link.url)){
        return {...child,type:'matlockWriterMedia',kind:'x',value:link.url};
      }
    }
    return child;
  });
});
const mediaNode=$node('matlockWriterMedia',()=>({
  group:'block',atom:true,isolating:true,selectable:true,draggable:true,
  attrs:{kind:{default:''},value:{default:''}},
  toDOM:node=>['div',{'data-writer-crepe-media':node.attrs.kind,'data-writer-crepe-media-value':node.attrs.value,contenteditable:'false'},'Media'],
  parseDOM:[{tag:'div[data-writer-crepe-media][data-writer-crepe-media-value]',getAttrs:dom=>({
    kind:dom.getAttribute('data-writer-crepe-media'),
    value:dom.getAttribute('data-writer-crepe-media-value')
  })}],
  parseMarkdown:{
    match:node=>node.type==='matlockWriterMedia',
    runner:(state,node,type)=>state.addNode(type,{kind:node.kind,value:node.value})
  },
  toMarkdown:{
    match:node=>node.type.name==='matlockWriterMedia',
    runner:(state,node)=>{
      if(node.attrs.kind==='x'){
        state.openNode('paragraph').openNode('link',undefined,{url:node.attrs.value})
          .addNode('text',undefined,'EMBED X').closeNode().closeNode();
      }else state.addNode('html',undefined,node.attrs.value);
    }
  }
}));
const mediaView=$view(mediaNode,()=>(node,view,getPos)=>{
  const dom=document.createElement('div');
  dom.contentEditable='false';dom.className='writer-crepe-media';
  let current;
  function render(next){
    const {kind,value}=next.attrs,info=mediaDescription(kind,value);
    dom.dataset.writerCrepeMedia=kind;
    dom.dataset.writerCrepeMediaValue=value;
    const label=document.createElement('span');
    label.className='writer-crepe-media-label';
    label.textContent={image:'Image',video:'Video',youtube:'YouTube',x:'X post'}[kind]||'Media';
    const header=document.createElement('div');
    header.className='writer-crepe-block-header';
    header.append(label);
    if(info&&['image','video'].includes(kind)){
      const edit=document.createElement('button');
      edit.type='button';edit.className='writer-crepe-graphic-edit';
      edit.dataset.writerCrepeMediaEdit='';
      edit.textContent='Edit '+kind;
      edit.addEventListener('mousedown',event=>{event.preventDefault();event.stopPropagation();});
      edit.addEventListener('click',event=>{
        event.preventDefault();event.stopPropagation();
        try{
          const plan=prepareMediaEdit(view,getPos(),current);
          dom.dispatchEvent(new CustomEvent('writer-crepe:media-edit',{bubbles:true,detail:{plan}}));
        }catch(error){hostError?.(error,false);}
      });
      header.append(edit);
    }
    header.append(createBlockMoveControls(view,getPos,()=>current));
    dom.replaceChildren(header);
    if(!info){dom.append(document.createTextNode('Media unavailable'));current=next;return;}
    const display=document.createElement('div');
    display.className='writer-crepe-media-display';
    if(info.layout){
      display.dataset.mediaAlign=info.layout.align;
      display.style.width=info.layout.width+'%';
      const placement=info.layout.flow==='wrap'?'Wrap '+info.layout.align:info.layout.align;
      label.textContent+=' · '+info.layout.width+'% · '+placement;
    }
    dom.append(display);
    if(kind==='image'){
      const img=document.createElement('img');
      img.src=info.src;img.alt=info.title;img.loading='lazy';img.draggable=false;
      display.append(img);
    }else if(kind==='video'){
      const video=document.createElement('video');
      video.src=info.src;video.controls=true;video.preload='none';video.playsInline=true;
      video.setAttribute('aria-label',info.title||'Article video');display.append(video);
    }else{
      const link=document.createElement('a');
      link.href=info.src;link.target='_blank';link.rel='noopener noreferrer';
      link.textContent=info.title||info.src;display.append(link);
      const detail=document.createElement('small');detail.textContent='Full embed in Preview';display.append(detail);
    }
    if(info.caption){const caption=document.createElement('span');caption.className='writer-crepe-media-caption';caption.textContent=info.caption;display.append(caption);}
    current=next;
  }
  render(node);
  return {dom,update(next){if(next.type!==current.type)return false;if(!next.eq(current))render(next);return true;},
    stopEvent(event){return Boolean(event.target.closest?.('video,a,.writer-crepe-block-header'));},
    ignoreMutation(mutation){return mutation.type!=='selection';}};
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
// An outline is a transient projection of real heading nodes, not another
// saved article or a text search through raw graphics. Positions are valid
// only in the mounted visual document. Selection counts exclude atom cards.
function navigationContext(view){
  const {doc,selection}=view.state,headings=[];
  doc.forEach((node,offset)=>{
    if(node.type.name==='heading'&&[2,3].includes(node.attrs.level))
      headings.push({level:node.attrs.level,text:node.textContent,offset:offset+1});
  });
  const selectedText=selection instanceof TextSelection&&!selection.empty
    ?doc.textBetween(selection.from,selection.to,'\n'):'';
  const link=view.state.schema.marks.link;
  return {headings,caret:selection.from,selectedText,
    linkActive:Boolean(link&&link.isInSet(selection.$from.marks()))};
}
function readNavigationContext(){
  return editor.action(ctx=>navigationContext(ctx.get(Core.editorViewCtx)));
}
function readPosition(){
  return editor.action(ctx=>ctx.get(Core.editorViewCtx).state.selection.toJSON());
}
function restorePosition(saved,focus=false){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx);
    if(!saved||view.composing)return false;
    const next=Selection.fromJSON(view.state.doc,saved);
    if(!next.eq(view.state.selection))
      view.dispatch(view.state.tr.setSelection(next).setMeta('addToHistory',false));
    if(focus)view.focus();
    return true;
  });
}
function focusOutlineHeading(heading){
  const current=readNavigationContext().headings.find(h=>h.offset===heading?.offset);
  if(!current||current.level!==heading.level||current.text!==heading.text)
    throw new Error('This heading changed. Choose it again from the outline.');
  return focusFight({source:markdown(),position:current.offset});
}
// Correct live single-character boundaries only. Paste, bulk replacements,
// composition, code, links and atom content never pass through this path.
// The original Writer resolver owns all dictionaries and confidence rules.
function autoCorrectTextInput(ctx,view,from,to,text){
  if(!hostSuggestCorrection||view.composing||from!==to||!view.state.selection.empty||
     typeof text!=='string'||! /^[ .,!?:;]$/.test(text))return false;
  const doc=view.state.doc,$pos=doc.resolve(from),parent=$pos.parent;
  if(!parent.isTextblock||parent.type.spec.code)return false;
  const before=parent.textBetween(0,$pos.parentOffset,'\n','\uFFFC');
  const after=parent.textBetween($pos.parentOffset,parent.content.size,'\n','\uFFFC');
  if(/^[\p{L}\p{M}\p{N}'’-]/u.test(after))return false;
  if(before.includes('\uFFFC')||/(?:https?:\/\/|www\.|mailto:)\S*$/i.test(before))return false;
  const candidate=hostSuggestCorrection(before+text);
  if(!candidate)return false;
  const {word,replacement,wordStart,wordEnd}=candidate;
  if(!replacement||/[\r\n]/.test(replacement)||wordEnd!==before.length)return false;
  const start=$pos.start()+wordStart;
  if(start<1||doc.textBetween(start,from)!==word||!doc.resolve(start).sameParent($pos))return false;
  let marks=null,valid=true;
  doc.nodesBetween(start,from,node=>{
    if(!node.isInline)return;
    if(!node.isText||node.marks.some(mark=>mark.type.spec.code||['inlineCode','link'].includes(mark.type.name)))valid=false;
    else if(marks===null)marks=node.marks;
    else if(marks.length!==node.marks.length||!marks.every((mark,i)=>mark.eq(node.marks[i])))valid=false;
  });
  if(!valid||!marks)return false;
  const active=view.state.storedMarks||$pos.marks();
  if(active.length!==marks.length||!active.every((mark,i)=>mark.eq(marks[i])))return false;
  let dispatched=false;
  try{
    const source=markdown(),previous=verifiedSource(ctx,source,doc);
    const span=previous.source.blocks?.[$pos.index(0)];
    if(!span)return false;
    const serializer=ctx.get(Core.documentSerializerCtx);
    // Preflight the corrected word before adding the typed separator:
    // transient trailing spaces in normal typing need not round-trip yet.
    const wordOnly=view.state.tr.replaceWith(start,from,doc.type.schema.text(replacement,marks));
    const check=serializer(wordOnly.doc,previous.source);
    const prefix=source.slice(0,span.from),suffix=source.slice(span.to);
    if(!check.startsWith(prefix)||!check.endsWith(suffix))return false;
    verifiedSource(ctx,check,wordOnly.doc);
    const tr=view.state.tr.replaceWith(start,from,doc.type.schema.text(replacement+text,marks));
    tr.setSelection(TextSelection.create(tr.doc,start+replacement.length+text.length));
    const intended=serializer(tr.doc,previous.source);
    if(!intended.startsWith(prefix)||!intended.endsWith(suffix))return false;
    dispatched=true;
    view.dispatch(closeHistory(tr.scrollIntoView()));
    if(view.state.doc.textBetween(start,start+replacement.length)!==replacement)return true;
    hostCorrection?.({from:start,to:start+replacement.length,original:word,replacement,source:markdown()});
    return true;
  }catch(error){
    // No fallback edit through the hidden Markdown field. If preflight
    // rejects the correction, the editor handles the original input normally.
    console.debug('Visual autocorrect:',error.message);
    return dispatched;
  }
}
function restoreAutoCorrection(plan){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx),doc=view.state.doc;
    if(!plan||view.composing||markdown()!==plan.source||doc.textBetween(plan.from,plan.to)!==plan.replacement)
      throw new Error('The corrected word has changed.');
    const $from=doc.resolve(plan.from),$to=doc.resolve(plan.to);
    if(!$from.sameParent($to)||!$from.parent.isTextblock)throw new Error('The corrected text is no longer available.');
    const tr=view.state.tr.insertText(plan.original,plan.from,plan.to);
    view.dispatch(closeHistory(tr.scrollIntoView()));
    if(view.state.doc.textBetween(plan.from,plan.from+plan.original.length)!==plan.original)
      throw new Error('Could not restore the original word.');
    return readState();
  });
}
const hostSync = $prose(ctx => new Plugin({
  props:{handleTextInput(view,from,to,text){return autoCorrectTextInput(ctx,view,from,to,text);}},
  filterTransaction(tr) {
    if (!tr.docChanged || !protectedMode) return true;
    const seen = new Set();
    let valid = true, transientMedia = false;
    tr.doc.descendants(node => {
      if (typeof node.attrs.src === 'string' && /^(blob:|file:|data:)/i.test(node.attrs.src)) transientMedia = true;
      if(node.type.name==='matlockWriterMedia'&&!mediaDescription(node.attrs.kind,node.attrs.value))valid=false;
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
      if (!editor || !hostChanged) return;
      const changed=!previous.doc.eq(view.state.doc);
      if(changed){
        try {
          const text = ctx.get(Core.documentSerializerCtx)(view.state.doc, Core.markdownSourceKey.getState(view.state));
          hostChanged(projection(text, view.state.doc));
        } catch (error) { hostError?.(error, true);return; }
      }
      if(changed||!previous.selection.eq(view.state.selection)){
        try{hostNavigation?.(navigationContext(view));}
        catch(error){console.warn('Writer visual navigation:',error);}
      }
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
  hostMediaLayout = options.readMediaLayout || null;
  hostStructuredGraphic = options.isStructuredGraphic || null;
  hostNavigation = options.onNavigation || null;
  hostSuggestCorrection=options.suggestCorrection||null;
  hostCorrection=options.onCorrection||null;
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
  if (protectedGraphics) crepe.editor.use(graphicRemark).use(graphicNode).use(graphicView).use(mediaRemark).use(mediaNode).use(mediaView).use(hostSync);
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
// Adjacent moves are exact source-span swaps, not a serialization of
// the entire article. Verify both source layouts before one history event.
// Existing graphic revisions and original raw media markup stay attached
// to their nodes, including when the neighboring block is ordinary prose.
function moveRichBlock(view,position,expected,direction){
  if(view.composing||!Number.isInteger(position)||![-1,1].includes(direction))
    throw new Error('Finish editing before moving this block.');
  editor.action(ctx=>{
    if(ctx.get(Core.editorViewCtx)!==view)throw new Error('The editor has changed.');
    const doc=view.state.doc, before=markdown(), previous=verifiedSource(ctx,before,doc);
    const nodes=[];
    doc.forEach((node,offset,index)=>nodes.push({node,offset,index}));
    const index=nodes.findIndex(item=>item.offset===position&&item.node.eq(expected));
    if(index<0||!['matlockWriterGraphic','matlockWriterMedia'].includes(nodes[index].node.type.name))
      throw new Error('The block changed before it could be moved.');
    const adjacent=index+direction;
    if(adjacent<0||adjacent>=nodes.length)throw new Error('Already at the edge of the article.');
    const left=nodes[Math.min(index,adjacent)],right=nodes[Math.max(index,adjacent)];
    const a=previous.source.blocks?.[left.index],b=previous.source.blocks?.[right.index];
    if(!a||!b||a.to>b.from)throw new Error('No adjacent source block to move past.');
    const between=before.slice(a.to,b.from);
    if(/\S/.test(between))throw new Error('This move crosses a source definition; use the Markdown editor for that move.');
    // A fence or HTML span can include its final line ending. Split it
    // from the block content before exchanging slots, keeping the whitespace
    // at its original boundary. Otherwise a fence moved above a paragraph
    // can swallow that paragraph or leave the next graphic attached to it.
    const stripTail=text=>{
      const match=text.match(/[\t ]*\r?\n(?:[\t ]*\r?\n)*$/);
      return match?{text:text.slice(0,-match[0].length),tail:match[0]}:{text,tail:''};
    };
    const first=stripTail(before.slice(a.from,a.to));
    const second=stripTail(before.slice(b.from,b.to));
    const intended=before.slice(0,a.from)+second.text+first.tail+between+
      first.text+second.tail+before.slice(b.to);
    const buildMove=()=>{
      const current=view.state.doc;
      if(!current.nodeAt(left.offset)?.eq(left.node)||!current.nodeAt(right.offset)?.eq(right.node))
        throw new Error('The adjacent blocks changed before the move.');
      const tr=view.state.tr.replaceWith(left.offset,right.offset+right.node.nodeSize,[right.node,left.node]);
      let parsed;
      try { parsed=verifiedSource(ctx,intended,tr.doc); }
      catch(error){throw new Error('Cannot move across this source boundary: '+error.message);}
      const newPos=direction<0?left.offset:left.offset+right.node.nodeSize;
      tr.setSelection(NodeSelection.create(tr.doc,newPos));
      return tr.setMeta(Core.markdownSourceKey,{source:parsed.source});
    };
    // Preflight before touching source history. A metadata-only dispatch can
    // run Crepe appendTransaction hooks (e.g. the trailing cursor paragraph).
    // Build the actual move against the resulting live state, never the old one.
    buildMove();
    view.dispatch(view.state.tr.setMeta(Core.markdownSourceKey,{source:previous.source}).setMeta('addToHistory',false));
    if(markdown()!==before)throw new Error('The source changed before the move.');
    view.dispatch(closeHistory(buildMove()));
    if(readState().body!==unprotect(intended)){
      hostError?.(new Error('Block move could not synchronize. Last valid source retained.'),true);
      return;
    }
    view.focus();
  });
}

function prepareGraphicInsertion(coords) {
  return editor.action(ctx => {
    const view = ctx.get(Core.editorViewCtx);
    if (view.composing) throw new Error('Finish entering text before adding a graphic.');
    const doc = view.state.doc, text = markdown();
    const parsed = verifiedSource(ctx,text,doc);
    let selected = Math.max(0,view.state.selection.to - (view.state.selection.empty ? 0 : 1));
    if(coords){
      const hit=view.posAtCoords(coords);
      if(!hit)throw new Error('Drop the file inside an article block.');
      selected=hit.inside>=0?hit.inside:hit.pos;
    }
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
// Matchup offsets come from the existing canonical heading and block scanner.
// Convert verified protected spans back to canonical offsets; never search
// for a matching fighter name or estimate an editor scroll position.
function prepareFightPosition(offset,jump=false){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx),doc=view.state.doc,source=markdown();
    if(view.composing)throw new Error('Finish entering text before using Fights.');
    const body=unprotect(source),parsed=verifiedSource(ctx,source,doc);
    if(!Number.isInteger(offset)||offset<0||offset>body.length)throw new Error('Invalid fight location.');
    let target=null;
    doc.forEach((node,position,index)=>{
      const span=parsed.source.blocks?.[index];
      if(!span)return;
      const from=unprotect(source.slice(0,span.from)).length;
      const to=unprotect(source.slice(0,span.to)).length;
      if(jump){
        if(node.type.name==='heading'&&from===offset)target={source,position:position+1};
      }else{
        const end=from+unprotect(source.slice(span.from,span.to)).trimEnd().length;
        if(end<=offset&&body.slice(end,Math.max(offset,to)).trim()==='')
          target={source,position:position+node.nodeSize,offset:span.to,contextOffset:from};
      }
    });
    if(!target)throw new Error('Cannot locate a safe visual position for this fight.');
    return target;
  });
}
function focusFight(plan){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx);
    if(!plan||plan.source!==markdown()||view.state.doc.resolve(plan.position).parent.type.name!=='heading')
      throw new Error('The fight heading has changed.');
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc,plan.position)).scrollIntoView());
    view.focus();
  });
}
// One verified insertion path for both graphics and native media blocks.
// Preserve source spans and native undo history instead of replacing the
// whole article or inserting through the hidden textarea caret.
function insertVerifiedNode(ctx,view,plan,node,source,register=()=>{}){
  const before=markdown();
  if(!plan||view.composing||before!==plan.source)throw new Error('The article changed while the insertion dialog was open.');
  const previous=verifiedSource(ctx,before,view.state.doc);
  if(!Number.isInteger(plan.offset)||plan.offset<0||plan.offset>before.length||
     !Number.isInteger(plan.position)||plan.position<0||plan.position>view.state.doc.content.size)throw new Error('Invalid insertion point.');
  const left=before.slice(0,plan.offset),right=before.slice(plan.offset);
  const prefix=!left?'':left.endsWith('\n\n')?'':left.endsWith('\n')?'\n':'\n\n';
  const suffix=!right?'\n':right.startsWith('\n\n')?'':right.startsWith('\n')?'\n':'\n\n';
  const intended=left+prefix+source+suffix+right;
  const buildInsert=()=>{
    const tr=view.state.tr.insert(plan.position,node);
    const parsed=verifiedSource(ctx,intended,tr.doc);
    tr.setSelection(NodeSelection.create(tr.doc,plan.position));
    return tr.setMeta(Core.markdownSourceKey,{source:parsed.source});
  };
  buildInsert();
  view.dispatch(view.state.tr.setMeta(Core.markdownSourceKey,{source:previous.source}).setMeta('addToHistory',false));
  if(markdown()!==before)throw new Error('The article changed before insertion.');
  const tr=buildInsert();
  register();
  view.dispatch(closeHistory(tr));
  const state=readState();
  if(state.body!==unprotect(intended))throw new Error('Insertion did not preserve the verified source.');
  return state;
}
function insertGraphic(plan,id,token,code){
  if(!plan||graphicSources.has(id)||tokenPattern.exec(token)?.[2]!==id||!code)throw new Error('Invalid new graphic identity.');
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx);
    const node=view.state.schema.nodes.matlockWriterGraphic.create({token,revision:0});
    const state=insertVerifiedNode(ctx,view,plan,node,protect(token),()=>graphicSources.set(id,new Map([[0,code]])));
    if(!state.blocks.some(block=>block.id===id&&block.token===token&&block.code===code))throw new Error('Graphic insertion mismatch.');
    return state;
  });
}
function insertMedia(plan,markup,kind){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx);
    const parsed=ctx.get(Core.parserCtx)(markup);
    const node=parsed.firstChild;
    if(parsed.childCount!==1||node?.type.name!=='matlockWriterMedia'||node.attrs.kind!==kind||
       !mediaDescription(kind,node.attrs.value))throw new Error('Unsupported media or invalid media URL.');
    return insertVerifiedNode(ctx,view,plan,node,markup);
  });
}

// The edit target is the live NodeView's position plus its exact source
// span. Duplicate URLs or even identical figures cannot edit the wrong card.
function prepareMediaEdit(view,position,expected){
  if(!Number.isInteger(position)||view.composing)throw new Error('Finish editing before opening media properties.');
  return editor.action(ctx=>{
    if(ctx.get(Core.editorViewCtx)!==view)throw new Error('The article has changed.');
    const before=markdown(),doc=view.state.doc,parsed=verifiedSource(ctx,before,doc);
    let target;
    doc.forEach((node,offset,index)=>{
      if(offset===position&&node.eq(expected)&&node.type.name==='matlockWriterMedia')target={node,index};
    });
    if(!target||!['image','video'].includes(target.node.attrs.kind))throw new Error('Media is no longer available.');
    const span=parsed.source.blocks?.[target.index];
    if(!span)throw new Error('Media source span is unavailable.');
    const raw=before.slice(span.from,span.to),value=target.node.attrs.value;
    const start=raw.indexOf(value);
    if(start<0||raw.indexOf(value,start+value.length)>=0||
       raw.slice(0,start).trim()||raw.slice(start+value.length).trim())
      throw new Error('Media source boundary cannot be edited safely.');
    return {source:before,position,kind:target.node.attrs.kind,value,from:span.from+start,to:span.from+start+value.length};
  });
}
function updateMedia(plan,markup){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx),before=markdown();
    if(!plan||view.composing||plan.source!==before)throw new Error('The article changed while the media dialog was open.');
    const node=view.state.doc.nodeAt(plan.position);
    if(node?.type.name!=='matlockWriterMedia'||node.attrs.kind!==plan.kind||node.attrs.value!==plan.value||
       before.slice(plan.from,plan.to)!==plan.value)throw new Error('The selected media has changed.');
    if(markup===plan.value)return readState();
    const prior=verifiedSource(ctx,before,view.state.doc);
    const fragment=ctx.get(Core.parserCtx)(markup),replacement=fragment.firstChild;
    if(fragment.childCount!==1||replacement?.type.name!=='matlockWriterMedia'||replacement.attrs.kind!==plan.kind||
       !mediaDescription(plan.kind,replacement.attrs.value))throw new Error('Enter a valid image or video URL.');
    const intended=before.slice(0,plan.from)+markup+before.slice(plan.to);
    const buildEdit=()=>{
      if(!view.state.doc.nodeAt(plan.position)?.eq(node))throw new Error('The selected media has changed.');
      const tr=view.state.tr.replaceWith(plan.position,plan.position+node.nodeSize,replacement);
      const parsed=verifiedSource(ctx,intended,tr.doc);
      tr.setSelection(NodeSelection.create(tr.doc,plan.position));
      return tr.setMeta(Core.markdownSourceKey,{source:parsed.source});
    };
    buildEdit();
    view.dispatch(view.state.tr.setMeta(Core.markdownSourceKey,{source:prior.source}).setMeta('addToHistory',false));
    if(markdown()!==before)throw new Error('The article changed before applying media properties.');
    view.dispatch(closeHistory(buildEdit()));
    const next=readState();
    if(next.body!==unprotect(intended)){
      hostError?.(new Error('Media edit could not synchronize. Last valid source retained.'),true);
      throw new Error('Media edit did not preserve the exact source.');
    }
    return next;
  });
}
// Custom HTML dialogs use the exact existing protected source span. Retain
// graphic revisions and the Writer's canonical map so deletion and editing
// remain ordinary ProseMirror history events, without a second article format.
function prepareHtmlEdit(id){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx),before=markdown(),doc=view.state.doc;
    const parsed=verifiedSource(ctx,before,doc);
    let target;
    doc.forEach((node,position,index)=>{
      if(node.type.name==='matlockWriterGraphic'&&tokenPattern.exec(node.attrs.token)?.[2]===id)
        target={node,position,index};
    });
    if(!target)throw new Error('HTML visual is no longer available.');
    const span=parsed.source.blocks?.[target.index],fenced=protect(target.node.attrs.token);
    if(!span)throw new Error('HTML visual source is unavailable.');
    const raw=before.slice(span.from,span.to),start=raw.indexOf(fenced);
    if(start<0||raw.indexOf(fenced,start+fenced.length)>=0||raw.slice(0,start).trim()||raw.slice(start+fenced.length).trim())
      throw new Error('HTML visual source boundary cannot be edited safely.');
    return {id,source:before,position:target.position,token:target.node.attrs.token,
      revision:target.node.attrs.revision,from:span.from+start,to:span.from+start+fenced.length};
  });
}
function editHtmlGraphic(plan,token,code){
  return editHtmlGraphics([{plan,token,code}]);
}
// A manager save updates existing graphic revisions in one history event.
// Validate every target before registering a revision or dispatching anything.
function editHtmlGraphics(edits){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx),before=markdown();
    if(!Array.isArray(edits)||view.composing)throw new Error('Finish editing before changing graphics.');
    const seen=new Set(),targets=[];
    for(const {plan,token,code} of edits){
      if(!plan||plan.source!==before||seen.has(plan.id))throw new Error('The article or graphic selection changed.');
      seen.add(plan.id);
      const node=view.state.doc.nodeAt(plan.position);
      if(node?.type.name!=='matlockWriterGraphic'||node.attrs.token!==plan.token||
         node.attrs.revision!==plan.revision||before.slice(plan.from,plan.to)!==protect(plan.token))
        throw new Error('The selected graphic has changed.');
      const deleting=code===null;
      if(!deleting&&(!code||tokenPattern.exec(token)?.[2]!==plan.id))throw new Error('Invalid graphic.');
      if(!deleting&&token===plan.token&&code===sourceFor(node))continue;
      targets.push({plan,token,code,node,deleting,revision:deleting?0:++graphicRevision});
    }
    if(!targets.length)return readState();
    targets.sort((a,b)=>b.plan.position-a.plan.position);
    const previous=verifiedSource(ctx,before,view.state.doc);
    let intended=before;
    for(const {plan,token,deleting} of targets)
      intended=intended.slice(0,plan.from)+(deleting?'':protect(token))+intended.slice(plan.to);
    const buildEdit=()=>{
      const tr=view.state.tr;
      for(const {plan,token,node,deleting,revision} of targets){
        if(!tr.doc.nodeAt(plan.position)?.eq(node))throw new Error('Graphic changed before editing.');
        if(deleting)tr.delete(plan.position,plan.position+node.nodeSize);
        else tr.setNodeMarkup(plan.position,undefined,{...node.attrs,token,revision});
      }
      if(targets.length===1&&!targets[0].deleting)
        tr.setSelection(NodeSelection.create(tr.doc,targets[0].plan.position));
      const parsed=verifiedSource(ctx,intended,tr.doc);
      return tr.setMeta(Core.markdownSourceKey,{source:parsed.source});
    };
    buildEdit();
    view.dispatch(view.state.tr.setMeta(Core.markdownSourceKey,{source:previous.source}).setMeta('addToHistory',false));
    if(markdown()!==before)throw new Error('The article changed before editing graphics.');
    const tr=buildEdit();
    for(const {plan,code,deleting,revision} of targets)
      if(!deleting)graphicSources.get(plan.id).set(revision,code);
    view.dispatch(closeHistory(tr));
    const next=readState();
    if(next.body!==unprotect(intended)){
      hostError?.(new Error('Graphic edit could not synchronize. Last valid source retained.'),true);
      throw new Error('Graphic edit did not preserve the exact source.');
    }
    return next;
  });
}
// Native link marks retain the actual selection, without a source caret.
function prepareLink(){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx),doc=view.state.doc;
    // Browser selectionchange can reach ProseMirror after a toolbar pointer
    // event. Resolve the actual DOM range before the modal takes focus.
    let selection=view.state.selection;
    const domSelection=view.dom.ownerDocument.getSelection();
    if(domSelection?.anchorNode&&domSelection.focusNode&&
       view.dom.contains(domSelection.anchorNode)&&view.dom.contains(domSelection.focusNode)){
      const anchor=view.posAtDOM(domSelection.anchorNode,domSelection.anchorOffset);
      const focus=view.posAtDOM(domSelection.focusNode,domSelection.focusOffset);
      if(anchor>=0&&focus>=0&&anchor<=doc.content.size&&focus<=doc.content.size&&
         doc.resolve(anchor).parent.isTextblock&&doc.resolve(focus).parent.isTextblock)
        selection=TextSelection.create(doc,anchor,focus);
    }
    const type=view.state.schema.marks.link;
    if(view.composing||!(selection instanceof TextSelection)||!selection.$from.sameParent(selection.$to)||
       !type||!selection.$from.parent.isTextblock||!selection.$from.parent.type.allowsMarkType(type))
      throw new Error('Select text or place the cursor in a single text block.');
    let {from,to}=selection;
    const parent=selection.$from.parent,start=selection.$from.start();
    if(from===to){
      const active=selection.$from.marks().find(mark=>mark.type===type);
      if(active){
        const runs=[];
        parent.forEach((node,offset)=>{
          if(!node.isText||!active.isInSet(node.marks))return;
          const last=runs[runs.length-1],pos=start+offset;
          if(last&&last.to===pos)last.to=pos+node.nodeSize;
          else runs.push({from:pos,to:pos+node.nodeSize});
        });
        const run=runs.find(run=>run.from<=from&&from<=run.to);
        if(run){from=run.from;to=run.to;}
      }
    }
    let nontext=false,uniformLink=null,first=true;
    doc.nodesBetween(from,to,node=>{
      if(node.isInline&&!node.isText)nontext=true;
      if(node.isText){
        const mark=type.isInSet(node.marks)||null;
        if(first){uniformLink=mark;first=false;}
        else if(!uniformLink||!mark||!uniformLink.eq(mark))uniformLink=null;
      }
    });
    if(nontext)throw new Error('Select ordinary text, not an embedded image or line break.');
    const source=markdown(),parsed=verifiedSource(ctx,source,doc);
    const index=doc.resolve(from).index(0),span=parsed.source.blocks?.[index];
    if(!span&&!(index===doc.childCount-1&&parent.type.name==='paragraph'&&!parent.content.size))
      throw new Error('Cannot locate this text block in the article source.');
    return {source,from,to,label:doc.textBetween(from,to),url:uniformLink?.attrs.href||'',title:uniformLink?.attrs.title??null,
      prefix:span?source.slice(0,span.from):source,suffix:span?source.slice(span.to):''};
  });
}
function applyLink(plan,label,url){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx),before=markdown(),type=view.state.schema.marks.link;
    if(!plan||view.composing||before!==plan.source||!type)throw new Error('The article changed while the link dialog was open.');
    if(!label||/[\r\n]/.test(label)||(!/^https?:\/\//i.test(url)&&!url.startsWith('/'))||/[\s\\\u0000-\u001f\u007f]/.test(url))
      throw new Error('Enter valid link text and a URL.');
    if(!/^https?:$/.test(new URL(url,location.origin).protocol))throw new Error('Enter a valid URL.');
    const previous=verifiedSource(ctx,before,view.state.doc);
    if(plan.label===label&&plan.url===url)return readState();
    const buildEdit=()=>{
      const doc=view.state.doc,{from,to}=plan;
      if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<from||to>doc.content.size||
         !doc.resolve(from).sameParent(doc.resolve(to))||doc.textBetween(from,to)!==plan.label)
        throw new Error('The selected text has changed.');
      const tr=view.state.tr;
      if(label!==plan.label)tr.insertText(label,from,to);
      const end=from+label.length;
      tr.removeMark(from,end,type);
      tr.addMark(from,end,type.create({href:url,title:plan.title}));
      tr.setSelection(TextSelection.create(tr.doc,end));
      tr.removeStoredMark(type);
      const intended=ctx.get(Core.documentSerializerCtx)(tr.doc,previous.source);
      if(!intended.startsWith(plan.prefix)||!intended.endsWith(plan.suffix))
        throw new Error('Link would change unrelated Markdown. Use Markdown mode for this selection.');
      const parsed=verifiedSource(ctx,intended,tr.doc);
      return {tr:tr.setMeta(Core.markdownSourceKey,{source:parsed.source}),intended};
    };
    buildEdit();
    view.dispatch(view.state.tr.setMeta(Core.markdownSourceKey,{source:previous.source}).setMeta('addToHistory',false));
    if(markdown()!==before)throw new Error('The article changed before inserting the link.');
    const {tr,intended}=buildEdit();
    view.dispatch(closeHistory(tr));
    const next=readState();
    if(next.body!==unprotect(intended)){
      hostError?.(new Error('Link could not synchronize. Last valid source retained.'),true);
      throw new Error('Link did not preserve the exact source.');
    }
    return next;
  });
}
// Search only editable text. Graphic/media nodes and code are intentionally
// opaque. Search a contiguous text run for word boundaries, but never
// replace across different marks (which would silently discard formatting).
function visualTextMatches(doc,pattern){
  const matches=[];
  doc.descendants((node,pos)=>{
    if(node.isAtom&&!node.isText||node.type.spec.code)return false;
    if(!node.isTextblock)return;
    let run='',runs=[],base=0;
    const flush=()=>{
      if(!run)return;
      const regex=new RegExp(pattern.source,pattern.flags);
      for(const match of run.matchAll(regex)){
        if(!match[0])continue;
        const start=match.index,end=start+match[0].length;
        const segment=runs.find(item=>item.start<=start&&item.end>=end);
        if(segment&&!segment.code)matches.push({
          from:base+start,to:base+end,text:match[0],marks:segment.marks
        });
      }
      run='';runs=[];
    };
    node.forEach((child,offset)=>{
      if(!child.isText){flush();return;}
      if(!run)base=pos+1+offset;
      const start=run.length,last=runs[runs.length-1];
      run+=child.text;
      if(last&&last.marks.length===child.marks.length&&last.marks.every((mark,i)=>mark.eq(child.marks[i])))last.end=run.length;
      else runs.push({start,end:run.length,marks:child.marks,code:child.marks.some(mark=>mark.type.spec.code||mark.type.name==='inlineCode')});
    });
    flush();
    return false;
  });
  return matches;
}
function visualFind(operation,pattern,replacement='',fromStart=false){
  return editor.action(ctx=>{
    const view=ctx.get(Core.editorViewCtx),doc=view.state.doc;
    if(view.composing||!(pattern instanceof RegExp)||!pattern.global)
      throw new Error('Finish entering text before searching.');
    if(/[\r\n]/.test(replacement))throw new Error('Enter a single-line replacement.');
    const matches=visualTextMatches(doc,pattern);
    if(!matches.length)return {count:0};
    const selection=view.state.selection;
    let index=matches.findIndex(match=>match.from>=(fromStart?0:selection.to));
    const wrapped=index<0;
    if(wrapped)index=0;
    const current=matches.findIndex(match=>match.from===selection.from&&match.to===selection.to);
    if(operation==='find'){
      const match=matches[index];
      view.dispatch(view.state.tr.setSelection(TextSelection.create(doc,match.from,match.to)).setMeta('addToHistory',false).scrollIntoView());
      return {count:matches.length,index:index+1,wrapped,text:match.text};
    }
    if(!['replace','replace-all'].includes(operation))throw new Error('Unknown search action.');
    const targets=operation==='replace-all'?matches:[matches[current>=0?current:index]];
    const changed=targets.filter(match=>match.text!==replacement);
    if(!changed.length)return {count:0,unchanged:true};
    const before=markdown(),prior=verifiedSource(ctx,before,doc);
    const affected=new Set(changed.map(match=>doc.resolve(match.from).index(0)));
    const build=()=>{
      if(markdown()!==before||changed.some(match=>view.state.doc.textBetween(match.from,match.to)!==match.text))throw new Error('The article changed during replacement.');
      const tr=view.state.tr;
      for(const match of [...changed].reverse()){
        if(replacement)tr.replaceWith(match.from,match.to,doc.type.schema.text(replacement,match.marks));
        else tr.delete(match.from,match.to);
      }
      // Preserve exact whitespace and every untouched source block. Only
      // changed text blocks use the existing pinned Markdown serializer.
      const candidate=ctx.get(Core.documentSerializerCtx)(tr.doc,prior.source);
      const parsed=verifiedSource(ctx,candidate,tr.doc);
      const originalSpans=prior.source.blocks,updatedSpans=parsed.source.blocks;
      if(!originalSpans||!updatedSpans||originalSpans.length!==updatedSpans.length)
        throw new Error('Replacement changes the article structure. Use Markdown mode for this edit.');
      let intended='',cursor=0;
      originalSpans.forEach((span,i)=>{
        intended+=before.slice(cursor,span.from);
        const next=updatedSpans[i];
        intended+=affected.has(i)?candidate.slice(next.from,next.to):before.slice(span.from,span.to);
        cursor=span.to;
      });
      intended+=before.slice(cursor);
      const exact=verifiedSource(ctx,intended,tr.doc);
      const last=operation==='replace'?changed[0]:changed[changed.length-1];
      const end=tr.mapping.map(last.to,1);
      tr.setSelection(TextSelection.near(tr.doc.resolve(end)));
      return {tr:tr.setMeta(Core.markdownSourceKey,{source:exact.source}).scrollIntoView(),intended};
    };
    build();
    view.dispatch(view.state.tr.setMeta(Core.markdownSourceKey,{source:prior.source}).setMeta('addToHistory',false));
    if(markdown()!==before)throw new Error('The article changed before replacement.');
    const {tr,intended}=build();
    view.dispatch(closeHistory(tr));
    const next=readState();
    if(next.body!==unprotect(intended)){
      hostError?.(new Error('Replacement could not synchronize. Last valid source retained.'),true);
      throw new Error('Replacement did not preserve the exact article source.');
    }
    return {count:changed.length,state:next};
  });
}
function focus(){
  editor?.action(ctx=>ctx.get(Core.editorViewCtx).focus());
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
  hostChanged = null; hostError = null; hostMediaLayout = null; hostStructuredGraphic = null; hostNavigation = null; hostSuggestCorrection=null; hostCorrection=null; editor = undefined;
  if (crepe) await crepe.destroy();
  crepe = undefined; graphicSources.clear();
}
export async function open(root, body, sources, callbacks = {}) {
  try {
    await mount(protect(body), true, sources, true, {root, ...callbacks});
    if (readState().body !== body) throw new Error('Initial Markdown is not exact');
    return {readState, updateGraphic, prepareGraphicInsertion, insertGraphic, insertMedia, updateMedia, prepareHtmlEdit, editHtmlGraphic, editHtmlGraphics, prepareFightPosition, focusFight, prepareLink, applyLink, focus, readNavigationContext, focusOutlineHeading, visualFind, restoreAutoCorrection, readPosition, restorePosition, unmount, exportBody};
  } catch (error) { await unmount().catch(()=>{}); throw error; }
}
