'use strict';
// Reuse a handful of existing ray-traced building frames; retain cropped sprites, not whole atlases.
(()=>{
 if(!ACT2||!window.BAKED?.bld)return;
 const kinds={heart:'base',tower:'lich',crypt:'outpost',battery:'obelisk',outpost:'outpost'},frames=new Map(),pending=new Set();
 let bytes=0;
 function load(kind){
  const name=kinds[kind],m=BAKED.bld[name];if(!m||pending.has(name)||frames.has(name))return;
  pending.add(name);const im=new Image();im.decoding='async';
  im.onload=()=>{
   const w=Math.ceil(m.w/m.P),h=Math.ceil(m.h/m.P),col=Math.min(2,m.lv-1),cells=[];
   for(let row=0;row<2;row++){
    const c=mkCanvas(w,h),g=c.getContext('2d');g.filter='saturate(.45) brightness(.82)';g.drawImage(im,col*m.w,Math.min(row,m.rows-1)*m.h,m.w,m.h,0,0,w,h);cells.push(c);bytes+=w*h*4;
   }
   frames.set(name,{cells,m});pending.delete(name);
  };
  im.onerror=()=>pending.delete(name);im.src=`assets/baked/${name}.webp?v=stronghold-1`;
 }
 const old=drawZombie;
 drawZombie=function(z,t){
  const name=kinds[z.siegeStructure];if(!name)return old(z,t);
  const sprite=frames.get(name);if(!sprite){load(z.siegeStructure);return old(z,t);}
  const m=sprite.m,c=sprite.cells[z.hp/z.maxHp<.45?1:0];
  ctx.drawImage(c,z.x-m.ax/m.P,z.y-m.ay/m.P);
  if(z.flash>0){ctx.save();ctx.globalAlpha=.18;ctx.globalCompositeOperation='lighter';ctx.drawImage(c,z.x-m.ax/m.P,z.y-m.ay/m.P);ctx.restore();}
  if(z.hp<z.maxHp)bar(z.x,z.y-m.ay/m.P-9,55,z.hp/z.maxHp,'#c98676',4);
 };
 window.__game.strongholdArt={load,get bytes(){return bytes;},get loaded(){return [...frames.keys()];},get pending(){return [...pending];}};
})();
