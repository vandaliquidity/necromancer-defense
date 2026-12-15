// Canvas 2D, world pixels. No simulation writes or new textures.
(function(root){
function paint(g,z,x,y,r,face,sc,t,heave,low){
 const ally=z.utype==='rboss', p=ally?Math.min(1,Math.max(0,1-(z.rise||0)/1.2)):1
 if(!(r>0 && sc>0))return
 const k=r/45.7, gold='#ffcf73', mint='#51ffcd', col=ally?mint:'#ff8539'
 const c=Math.cos(face),s=Math.sin(face)
 g.save()
 try{
 g.translate(x,y+r*.35-Math.max(0,heave||0))
 if(ally&&p<1&&!low){
   g.save();g.scale(k,k*.72);g.rotate(p*1.5)
   g.strokeStyle=mint;g.lineWidth=2;g.globalAlpha*=Math.sin(p*Math.PI)*.9
   for(let i=0;i<12;i++){g.rotate(Math.PI/6);g.beginPath();g.arc(0,0,57+p*67,0,.42);g.stroke()
   g.fillStyle='#defff2';g.fillRect(80+p*52,-2,8,4)}
   g.restore()
 }
 g.scale(k*sc,k*sc)
 const pt=(a,b,h)=>[a*c-b*s,a*s+b*c-h*.66913]
 function poly(color,...pts){g.fillStyle=color;g.beginPath();for(const v of pts)g.lineTo(...v);g.closePath();g.fill()}
 function line(color,w,...pts){g.lineWidth=w;g.strokeStyle=color;g.beginPath();for(const v of pts)g.lineTo(...v);g.stroke()}
 g.lineJoin='round';g.lineCap='round'
 // Horns: tapered, curved bone blades sweeping out, up and back from the brow (as in the reference painting); dark rim keeps them legible on dark skin.
 const horn=(P0,P1,P2,w)=>{
   const A=pt(...P0),B=pt(...P1),C=pt(...P2),n=5,seg=[]
   for(let i=0;i<=n;i++){const u=i/n,v=1-u;seg.push([v*v*A[0]+2*u*v*B[0]+u*u*C[0],v*v*A[1]+2*u*v*B[1]+u*u*C[1],w*(1-u*.88)])}
   g.strokeStyle='#150d1a'
   for(let i=0;i<n;i++){g.lineWidth=seg[i][2]+3;g.beginPath();g.moveTo(seg[i][0],seg[i][1]);g.lineTo(seg[i+1][0],seg[i+1][1]);g.stroke()}
   g.strokeStyle=ally?'#fff0c8':'#d9b996'
   for(let i=0;i<n;i++){g.lineWidth=seg[i][2];g.beginPath();g.moveTo(seg[i][0],seg[i][1]);g.lineTo(seg[i+1][0],seg[i+1][1]);g.stroke()}
 }
 // v5.8.15: the re-baked Leviathan (manifest boss.leviathan.art>=2) carries its own three horns and ember eyes, so the
 // painted horns are skipped and the marks follow the new skull, spine and neck heights.
 const nat=(root.BAKED2&&root.BAKED2.boss&&root.BAKED2.boss.leviathan&&root.BAKED2.boss.leviathan.art||0)>=2
 if(!nat){for(const sd of [-1,1])horn([121,sd*13,38],[108,sd*34,50],[92,sd*40,84],9)
 horn([127,0,42],[126,0,56],[119,0,80],7)}
 for(const d of [-1,1]){
   const center=nat?pt(131,17*d,52):pt(129,13*d,40)
   // No shadowBlur: it is a software-raster hotspot. A soft translucent disc gives the same ember/mint bloom for a fraction of the cost.
   if(!low){g.globalAlpha*=.3;g.fillStyle=col;g.beginPath();g.arc(...center,10,0,Math.PI*2);g.fill();g.globalAlpha/=.3}
   g.fillStyle=col;g.beginPath();g.arc(...center,nat?6.5:5,0,Math.PI*2);g.fill()
 }
 if(!ally)return
 // v5.8.15 mint tail smoke: a handful of soft discs drifting off the tail along the baked tail curve (same wave as the model).
 // Cheap: 7 wisps (3 with fxLow), plain fills, no gradients or shadows. Only with the native-art Leviathan, because the tail curve is its own.
 if(nat&&p>.3){
   const pz=root.__game&&root.__game.levMotion&&root.__game.levMotion.pose&&root.__game.levMotion.pose(z),ph=pz?(((pz.phase%1)+1)%1):0,N=low?3:7,K=1.28
   g.globalCompositeOperation='lighter'
   for(let j=0;j<N;j++){
     const u=((j/N)+(t||0)*.26)%1,tt=.46+.7*u
     const yw=Math.sin((ph-tt*1.1)*6.283185)*(1.5+34*tt*tt)*K+Math.sin((t||0)*2.1+j*1.9)*4*u
     const wp=pt((82-tt*168)*K,yw,(20+u*34)*K),rr=(6+17*u)*K*.8,al=Math.min(1,u*6)*(1-u*.8)
     for(let q=low?1:0;q<3;q++){const f=[1,.66,.36][q]; // stacked discs fake a soft falloff without gradients
       g.fillStyle=(q<2?'rgba(60,235,180,':'rgba(170,255,228,')+((q<2?.1:.14)*al).toFixed(3)+')';g.beginPath();g.arc(wp[0]+(1-f)*rr*.2,wp[1]-(1-f)*rr*.25,rr*f,0,6.283185);g.fill()}
   }
   g.globalCompositeOperation='source-over'
 }
 // Restrict accents to the rigid trunk, well clear of the moving tail.
 for(let j=0;j<8;j++){
   let a=84-15*j
   if(p<.14+j*.075)continue
   const h=nat?(a>27?49+(a-27)*.14:49+(a-27)*.22):54-Math.abs(a-22)*.21
   if(j>1&&!low)for(const d of [-1,1]){
     const arc=[pt(a,d*6,h),pt(a-6,d*22,h-6),pt(a-12,d*(31-j),h-20)]
     line('#123337',7,...arc);line('#efe6c8',3.6,...arc)
   }
   poly('#074d43',pt(a+10,0,h),pt(a,10,h),pt(a-10,0,h),pt(a,-10,h))
   poly(col,pt(a+8,0,h),pt(a,6,h),pt(a-8,0,h),pt(a,-6,h))
 }
 if(p>.7){
 if(nat){// broken gold collar just behind the skull: two shards with a snapped gap
 const b1=[pt(86,-30,26),pt(82,-13,55),pt(80,-3,62)],b2=[pt(81,6,59),pt(83,15,52),pt(87,30,25)]
 line('#37211f',11,...b1);line(gold,6,...b1);line('#37211f',11,...b2);line(gold,6,...b2)
 }else{
 const band=[pt(88,-26,19),pt(82,0,49),pt(88,26,19)]
 line('#37211f',11,...band);line(gold,6,...band)
 }
 const [u,v]=nat?pt(74,-8,64):pt(78,0,54)
 poly('#fff5cf',[u,v-10],[u+9,v],[u,v+11],[u-9,v])
 poly('#009774',[u,v-6],[u+5,v],[u,v+6],[u-5,v])
 }
 }finally{g.restore()}
}
root.Soulmark={paint}
})(globalThis)
// Replaces the three small orbit dots. Keep the existing green selection ring.
globalThis.Soulmark.hero=function(g,h,t,low){
 g.save()
 try{
 g.translate(h.x,h.y)
 const level=h.level||1,rad=h.r+10+(h.castT>0?5:0),tier=level>=21?3:level>=13?2:level>=5?1:0
 // Violet ground sigil on the foot pivot, wider than the green selection ring; gains rings with the Necromancer form (Lv5/13/21).
 {const rr=h.r+15+tier*3,fy=h.r*.4,spin=low?0:t*.6
  g.lineCap='round';g.setLineDash([7,5+tier]);g.lineDashOffset=-spin*18
  g.strokeStyle='rgba(205,120,255,'+(.72+.08*tier)+')';g.lineWidth=1.9
  g.beginPath();g.ellipse(0,fy,rr,rr*.56,0,0,7);g.stroke()
  if(tier>=2){g.setLineDash([3,6]);g.strokeStyle=tier>=3?'rgba(255,224,156,.7)':'rgba(197,153,255,.55)';g.beginPath();g.ellipse(0,fy,rr+6,(rr+6)*.56,0,0,7);g.stroke()}
  g.setLineDash([])}
 // The baked Necromancer forms carry their own orbiting skulls and armour; keep only the sigil (hero identity) on top.
 {const b2=globalThis.__baked2;if(b2&&b2.heroModel&&b2.heroModel(h))return}
 for(let i=0;i<3;i++){
  const a=(low?0:t*1.5)+i*Math.PI*2/3
  const x=Math.cos(a)*rad,y=Math.sin(a)*rad*.56
  if(!low){g.fillStyle='rgba(184,83,255,.3)';g.beginPath();g.arc(x,y,level>=5?8:6.5,0,7);g.fill()}
  g.fillStyle='#9439ea';g.beginPath();g.arc(x,y,level>=5?4.6:3.5,0,7);g.fill()
  g.fillStyle='#fff2ff';g.beginPath();g.arc(x,y,level>=5?2.6:1.8,0,7);g.fill()
 }
 for(const d of [-1,1]){
  g.save();g.scale(d,1);g.translate(rad+4,1)
  g.fillStyle=level>=10?'#ffe09c':'#c599ff'
  g.beginPath();g.moveTo(0,0);g.lineTo(6,-7);g.lineTo(4,0);g.lineTo(6,7);g.closePath();g.fill()
  if(level>=15)g.fillRect(9,-3,2,6)
  g.restore()
 }
 }finally{g.restore()}
}
