/* Shared publication dates for Writer and scheduled posts. */
const publicationDates = (function makePublicationDates(){
  const valid=value=>{const s=typeof value==='string'?value.trim():'';return /^\d{4}-\d{2}-\d{2}(?:$|[T ])/i.test(s)&&Number.isFinite(Date.parse(s))?s:''};
  const fileParts=filename=>String(filename||'').split('/').pop().match(/^(\d{4}-\d{2}-\d{2})-(.+)\.md$/i);
  const fileDate=filename=>fileParts(filename)?.[1]||'';
  const firstPublication=(meta,wasPublished)=>valid(meta.published_at)||(wasPublished?valid(meta.date):'');
  const draftCreated=(meta,filename,fallback)=>valid(meta.created_at)||fileDate(filename)||valid(meta.date)||valid(fallback);
  function defaultUrl(filename,date,slug){
    const m=fileParts(filename),day=valid(date).slice(0,10)||m?.[1],title=String(slug||m?.[2]||'').trim();
    return day&&title?'/'+day.replace(/-/g,'/')+'/'+title+'.html':'';
  }
  function publicUrl(meta,filename){
    const explicit=typeof meta.permalink==='string'?meta.permalink.trim():'';
    if(explicit&&!/^\/\//.test(explicit)&&! /^[a-z]+:/i.test(explicit)){
      const m=fileParts(filename),day=(valid(meta.date)||fileDate(filename)).slice(0,10);
      const [year,month,d]=day.split('-'),title=String(meta.slug||m?.[2]||'');
      const replacements={year,month,day:d,title,slug:title};
      const resolved=explicit.replace(/:([a-z_]+)/g,(whole,key)=>Object.prototype.hasOwnProperty.call(replacements,key)?replacements[key]||whole:whole);
      return resolved.startsWith('/')?resolved:'/'+resolved;
    }
    return defaultUrl(filename,meta.date,meta.slug);
  }
  function resolve({meta={},filename,createdDate,wasPublished=false,firstPublishAt='',modifiedAt=''}){
    const prior=firstPublication(meta,wasPublished);
    const created=valid(meta.created_at)||valid(createdDate)||draftCreated(meta,filename,'');
    const published=prior||valid(firstPublishAt);
    // Lock a draft's default URL to its filename; preserve the date-derived URL
    // of already-live legacy posts without inventing a new publication date.
    const permalink=typeof meta.permalink==='string'&&meta.permalink.trim()?meta.permalink:(!prior?defaultUrl(filename,fileDate(filename),meta.slug):'');
    return {date:published||created,created_at:created,published_at:published,last_modified_at:valid(modifiedAt)||valid(meta.last_modified_at),permalink};
  }
  function scalar(yaml,key){const line=String(yaml).match(new RegExp('^'+key+':[ \\t]*(.*)$','m'));return line?line[1].trim().replace(/^(['"])(.*)\1$/,'$2'):''}
  function setScalar(yaml,key,value){
    const pattern=new RegExp('^'+key+':[ \\t]*[^\\n]*(?:\\n|$)','m'),line=key+': '+JSON.stringify(value);
    return pattern.test(yaml)?yaml.replace(pattern,match=>line+(match.endsWith('\n')?'\n':'')):yaml.trimEnd()+'\n'+line;
  }
  function publishDuePost(markdown,filename,now){
    const match=String(markdown).match(/^---\r?\n([\s\S]*?)\r?\n---(?=\r?\n|$)/);
    if(!match)return null;
    let yaml=match[1].replace(/\r\n/g,'\n');
    const scheduled=scalar(yaml,'publish_at');
    if(scalar(yaml,'published')!=='false'||!scheduled)return null;
    const due=Date.parse(scheduled);
    if(!Number.isFinite(due))throw Error(filename+': invalid publish_at value '+scheduled);
    if(due>now)return null;
    const meta=Object.fromEntries(['date','created_at','published_at','last_modified_at','permalink','slug'].map(key=>[key,scalar(yaml,key)]));
    const stamp=new Date(now).toISOString();
    const values=resolve({meta,filename,createdDate:draftCreated(meta,filename,''),firstPublishAt:stamp,modifiedAt:stamp});
    for(const [key,value] of Object.entries(values))if(value)yaml=setScalar(yaml,key,value);
    yaml=yaml.replace(/^published:[ \t]*false[ \t]*$/m,'published: true').replace(/^publish_at:[ \t]*[^\n]*(?:\n|$)/m,'').trimEnd();
    const newline=match[0].includes('\r\n')?'\r\n':'\n';
    return '---'+newline+yaml.replace(/\n/g,newline)+newline+'---'+markdown.slice(match[0].length);
  }
  return {valid,fileDate,firstPublication,draftCreated,publicUrl,resolve,scalar,setScalar,publishDuePost};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = publicationDates;
