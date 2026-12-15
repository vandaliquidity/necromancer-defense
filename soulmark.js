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
 // Horns on the head. The short central blade stays legible in profile.
 for(const side of [-1,0,1]){
   const a=side*16
   poly('#211725',pt(116,a-7,36),pt(157+(side?0:9),a*1.65,54),pt(116,a+7,36))
   poly(ally?'#fff3ce':'#e2bfa0',pt(118,a-4,36),pt(153+(side?0:9),a*1.65,52),pt(119,a+4,36))
 }
 for(const d of [-1,1]){
   const center=pt(129,13*d,40)
   if(!low){g.shadowColor=col;g.shadowBlur=10}
   g.fillStyle=col;g.beginPath();g.arc(...center,5,0,Math.PI*2);g.fill()
   g.shadowBlur=0
 }
 if(!ally)return
 // Restrict accents to the rigid trunk, well clear of the moving tail.
 for(let j=0;j<8;j++){
   let a=84-15*j
   if(p<.14+j*.075)continue
   const h=54-Math.abs(a-22)*.21
   if(j>1&&!low)for(const d of [-1,1]){
     const arc=[pt(a,d*6,h),pt(a-6,d*22,h-6),pt(a-12,d*(31-j),h-20)]
     line('#123337',7,...arc);line('#efe6c8',3.6,...arc)
   }
   poly('#074d43',pt(a+10,0,h),pt(a,10,h),pt(a-10,0,h),pt(a,-10,h))
   poly(col,pt(a+8,0,h),pt(a,6,h),pt(a-8,0,h),pt(a,-6,h))
 }
 if(p>.7){
 const band=[pt(88,-26,19),pt(82,0,49),pt(88,26,19)]
 line('#37211f',11,...band);line(gold,6,...band)
 const [u,v]=pt(78,0,54)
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
 const level=h.level||1,rad=h.r+10+(h.castT>0?5:0)
 for(let i=0;i<3;i++){
  const a=(low?0:t*1.5)+i*Math.PI*2/3
  const x=Math.cos(a)*rad,y=Math.sin(a)*rad*.56
  if(!low){g.shadowBlur=7;g.shadowColor='#b853ff'}
  g.fillStyle='#9439ea';g.beginPath();g.arc(x,y,level>=5?4.6:3.5,0,7);g.fill()
  g.fillStyle='#fff2ff';g.beginPath();g.arc(x,y,level>=5?2.6:1.8,0,7);g.fill()
 }
 g.shadowBlur=0
 for(const d of [-1,1]){
  g.save();g.scale(d,1);g.translate(rad+4,1)
  g.fillStyle=level>=10?'#ffe09c':'#c599ff'
  g.beginPath();g.moveTo(0,0);g.lineTo(6,-7);g.lineTo(4,0);g.lineTo(6,7);g.closePath();g.fill()
  if(level>=15)g.fillRect(9,-3,2,6)
  g.restore()
 }
 }finally{g.restore()}
}
