'use strict';
// Manual offer/answer exchange; no signalling server or STUN/TURN service.
window.LuminaPeer=(()=>{
 function create(onState,onMessage){
  if(typeof RTCPeerConnection!=='function')throw Error('WebRTC is unavailable.');
  const pc=new RTCPeerConnection({iceServers:[]});let channel=null,buffer='',closed=false;
  function attach(c){channel=c;c.binaryType='arraybuffer';c.onopen=()=>onState('connected');c.onclose=()=>{if(!closed)onState('disconnected');};c.onerror=()=>onState('connection error');c.onmessage=e=>{if(typeof e.data!=='string')return;try{const p=JSON.parse(e.data);if(p.kind==='part'&&typeof p.text==='string'){buffer+=p.text;if(buffer.length>24000000)buffer='';}else if(p.kind==='end'){const value=buffer;buffer='';onMessage(value);}else if(p.kind==='reset')buffer='';}catch{buffer='';}};}
  pc.ondatachannel=e=>attach(e.channel);
  pc.onconnectionstatechange=()=>{if(!closed&&['failed','disconnected','closed'].includes(pc.connectionState))onState(pc.connectionState);};
  // Resolve when gathering completes, or shortly after the first local (host)
  // candidate: some devices and networks (VPNs, hotspots, mobile data plus Wi-Fi)
  // never report "complete" without a STUN server, which used to block pairing.
  async function gather(){if(pc.iceGatheringState==='complete')return;await new Promise((resolve,reject)=>{let grace=null,done=false;const finish=ok=>{if(done)return;done=true;clearTimeout(timer);clearTimeout(grace);pc.removeEventListener('icegatheringstatechange',change);pc.removeEventListener('icecandidate',candidate);ok?resolve():reject(Error('No local network route found. Join the same Wi-Fi on both devices and retry.'));};const timer=setTimeout(()=>finish(/a=candidate/.test(pc.localDescription?.sdp||'')),12000);function change(){if(pc.iceGatheringState==='complete')finish(true);}function candidate(e){if(!e.candidate){finish(true);return;}if(!grace&&/ typ host /.test(e.candidate.candidate))grace=setTimeout(()=>finish(true),1500);}pc.addEventListener('icegatheringstatechange',change);pc.addEventListener('icecandidate',candidate);change();});}
  function parse(s,type){if(s.length>100000)throw Error('Connection text too long.');const p=JSON.parse(s);if(p.type!==type||typeof p.sdp!=='string')throw Error('Invalid '+type+' text.');return p;}
  async function offer(){attach(pc.createDataChannel('lumina-slide',{ordered:true}));await pc.setLocalDescription(await pc.createOffer());await gather();return JSON.stringify(pc.localDescription);}
  async function answer(s){await pc.setRemoteDescription(parse(s,'offer'));await pc.setLocalDescription(await pc.createAnswer());await gather();return JSON.stringify(pc.localDescription);}
  async function connect(s){await pc.setRemoteDescription(parse(s,'answer'));}
  let generation=0;async function send(raw){if(closed||channel?.readyState!=='open')return;const id=++generation;try{channel.send(JSON.stringify({kind:'reset'}));for(let i=0;i<raw.length;i+=8000){while(channel.bufferedAmount>262144){await new Promise(r=>setTimeout(r,30));if(id!==generation||closed||channel.readyState!=='open')return;}if(id!==generation||closed)return;channel.send(JSON.stringify({kind:'part',text:raw.slice(i,i+8000)}));}channel.send(JSON.stringify({kind:'end'}));}catch{onState('send failed');}}
  function close(){closed=true;++generation;channel?.close();pc.close();buffer='';}
  return {offer,answer,connect,send,close};
 }
 return {create};
})();
