'use strict';

function legacyEditorRoute(href) {
  const url = new URL(href);
  const editorOnly = ['doc', 'new', 'version'].some(key => url.searchParams.has(key));
  if (!editorOnly && url.hash !== '#editor') return null;
  return new URL('./docs.html' + url.search + url.hash, url).href;
}

if (typeof module !== 'undefined') module.exports = { legacyEditorRoute };

if (typeof window !== 'undefined') {
  const editor = legacyEditorRoute(location.href);
  if (editor) location.replace(editor);
  if ('serviceWorker' in navigator && window.isSecureContext && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

if(typeof document!=='undefined'){const root=document.getElementById('recentResearch');if(root){let names=[];try{const p=JSON.parse(localStorage.getItem('lumina-studio-projects')||'{}');names=Object.keys(p||{}).slice(-6).reverse();}catch(e){}if(!names.length){const li=document.createElement('li');li.textContent='No saved research projects yet.';root.append(li);}else names.forEach(name=>{const li=document.createElement('li');const a=document.createElement('a');a.textContent=name;a.href='./studio.html?workspace=research&project='+encodeURIComponent(name)+'#projects';li.append(a);root.append(li);});}}
