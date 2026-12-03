'use strict';
const target=document.getElementById('audience-slide');
const allowedTags=new Set(['DIV','H2','P','UL','OL','LI','SPAN','IMG']);
const allowedClasses=new Set(['slide-inner','freeform-frame','accent','slide-content','slide-text','image-placeholder','canvas-object','canvas-text','canvas-image','canvas-rectangle','canvas-ellipse']);
function imageOK(s){return /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(s);}
function clean(node){
 if(node.nodeType===Node.TEXT_NODE)return document.createTextNode(node.textContent);
 if(node.nodeType!==Node.ELEMENT_NODE||!allowedTags.has(node.tagName))return document.createTextNode('');
 const out=document.createElement(node.tagName.toLowerCase());
 for(const cls of node.classList)if(allowedClasses.has(cls))out.classList.add(cls);
 if(node.tagName==='IMG'){const src=node.getAttribute('src')||'';if(!imageOK(src))return document.createTextNode('');out.src=src;out.alt=(node.getAttribute('alt')||'').slice(0,250);}
 for(const key of ['left','top','width','height','font-size','--object-color','--object-font-size']){
 const val=node.style.getPropertyValue(key).trim();
 if(/^(?:[0-9]{1,3}(?:\.[0-9]{1,4})?(?:%|cqw|px)|#[0-9a-fA-F]{6})$/.test(val))out.style.setProperty(key,val);
 }
 for(const child of node.childNodes)out.append(clean(child));
 return out;
}
function receive(raw){
 try{
 if(typeof raw!=='string'||raw.length>24000000)return;
 const p=JSON.parse(raw);if(p.type!=='lumina-slide-v1'||typeof p.markup!=='string')return;
 const parsed=new DOMParser().parseFromString(p.markup,'text/html');
 const nodes=Array.from(parsed.body.childNodes,clean);
 target.dataset.layout=['cover','text','bullets','image','freeform'].includes(p.layout)?p.layout:'text';
 target.dataset.effect=['fade','push','wipe'].includes(p.effect)?p.effect:'none';
 for(const [key,val] of [['--bg',p.bg],['--fg',p.fg],['--mark',p.mark]])if(/^#[0-9a-fA-F]{6}$/.test(val))target.style.setProperty(key,val);
 target.style.setProperty('--duration',['220ms','450ms','750ms'].includes(p.duration)?p.duration:'450ms');
 target.replaceChildren(...nodes);
 }catch(e){target.textContent='Could not render this slide.';}
}
window.addEventListener('message',e=>{if(e.origin===location.origin&&window.opener&&e.source===window.opener)receive(e.data);});
if(window.opener)window.opener.postMessage({type:'lumina-audience-ready'},location.origin);
const receiver=navigator.presentation?.receiver;
if(receiver)receiver.connectionList.then(list=>{
 const attach=connection=>{connection.addEventListener('message',e=>receive(e.data));try{connection.send('lumina-audience-ready');}catch{}};
 list.connections.forEach(attach);list.addEventListener('connectionavailable',e=>attach(e.connection));
}).catch(()=>{});
