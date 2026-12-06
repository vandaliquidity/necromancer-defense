'use strict';
// Keep unfinished art behind one gate. Completed source data is never retained by this registry.
(()=>{
 const pending=new Map(),failures=new Map(),images=new WeakMap();let serial=0,done=0,total=0,bootstrapped=false,stable=0,blocked=true;
 function element(){
  let el=document.getElementById('boot56');if(!el&&document.body){el=document.createElement('div');el.id='boot56';document.body.appendChild(el);}
  if(el&&!el.dataset.assetGate){el.dataset.assetGate='1';el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.innerHTML='<div class="bt">NECROMANCER DEFENSE</div><div class="bs" id="assetStatus">Preparing the battlefield…</div><div class="bb"><i id="assetProgress" style="animation:none;width:0;transition:width .15s"></i></div><div id="assetError" style="max-width:520px;color:#d6b19b;font:14px/1.5 Georgia"></div><button id="assetReload" style="display:none;padding:10px 20px;background:#292c30;border:1px solid #b4a17b;color:#e6dcc7;cursor:pointer">Reload artwork</button>';
   el.querySelector('#assetReload').onclick=()=>{try{if(typeof G!=='undefined'&&G.mode==='play'&&typeof saveGame==='function')saveGame('quick','Before artwork reload');}catch(e){}location.reload();};
  }return el;
 }
 function show(){blocked=true;stable=0;const el=element();if(el)el.style.display='flex';}
 function refresh(){
  const el=element();if(!el)return;el.style.display=blocked?'flex':'none';
  const p=window.SPR_PROG,base=p?Math.max(0,Math.min(1,p.p||0)):0;
  const percent=typeof sprReady!=='undefined'&&sprReady?Math.min(99,Math.round(80+19*(total?done/total:1))):Math.round((p?.phase==='dec'?.7+.3*base:.7*base)*80);
  const status=el.querySelector('#assetStatus');status.textContent=failures.size?'Artwork could not be loaded':`${p?.phase==='dl'?'Downloading artwork':'Preparing models'} · ${percent}%`;
  el.querySelector('#assetProgress').style.width=(blocked?percent:100)+'%';
  el.querySelector('#assetError').textContent=failures.size?'Please reload to retry: '+[...failures.values()].slice(0,3).join(', '):'';
  el.querySelector('#assetReload').style.display=failures.size?'':'none';
 }
 const native=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
 Object.defineProperty(HTMLImageElement.prototype,'src',{configurable:native.configurable,enumerable:native.enumerable,get:native.get,set(value){
  const source=String(value||''),previous=images.get(this);
  if(!source){if(previous)previous.cleared=true;return native.set.call(this,value);}
  if(previous&&!previous.finished)previous.cancel();
  const im=this,id=++serial,label=source.startsWith('data:')?'unit sprite sheet':source.split('/').pop().split('?')[0],record={cleared:false,finished:false,cancel:null};
  images.set(im,record);pending.set(id,label);total++;show();
  function finish(error){if(record.finished)return;record.finished=true;im.removeEventListener('load',loaded);im.removeEventListener('error',failed);pending.delete(id);if(error)failures.set(id,label);else done++;stable=0;refresh();}
  async function loaded(){
   // Some atlas loaders immediately copy the image to a canvas and clear src.
   // That draw already forces decoding; otherwise explicitly await browser decode.
   await Promise.resolve();
   if(!record.cleared&&typeof im.decode==='function'){try{await im.decode();}catch(e){if(!record.cleared){finish(true);return;}}}
   finish(false);
  }
  function failed(){finish(true);}
  record.cancel=()=>finish(false);im.addEventListener('load',loaded);im.addEventListener('error',failed);
  try{return native.set.call(im,value);}catch(e){finish(true);throw e;}
 }});
 function tick(){
  if(window.SPR_PROG?.done&&typeof sprReady!=='undefined'&&!sprReady)failures.set('base','unit model atlas');
  if(!bootstrapped||typeof sprReady==='undefined'||!sprReady||pending.size||failures.size){if(!blocked)show();refresh();return;}
  if(blocked&&++stable>=2){blocked=false;refresh();}
 }
 window.__assetGate={tick,progress:refresh,get blocked(){return blocked;},get pending(){return pending.size;},get failures(){return [...failures.values()];},get ready(){return !blocked;}};
 addEventListener('DOMContentLoaded',()=>{
  bootstrapped=true;
  // Warm the four compact fort families before the Act II deployment screen.
  if(typeof ACT2!=='undefined'&&ACT2){for(const kind of ['heart','tower','crypt','battery'])window.__game?.strongholdArt?.load(kind);const im=new Image();im.src='assets/campaign/road-to-king.webp';}
  refresh();
 });
})();
