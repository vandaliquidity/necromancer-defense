const assert=require('node:assert/strict')
require('../soulmark.js')
let balance=0,count=0
const g=new Proxy({save(){balance++},restore(){balance--},globalAlpha:1},{get(o,k){return k in o?o[k]:(...v)=>{for(const a of v)if(typeof a==='number')assert(Number.isFinite(a))}}})
for(const low of [false,true])for(let i=0;i<32;i++)for(const own of [true,false])for(let j=0;j<=12;j++){
 let z=Object.freeze({utype:own?'rboss':null,rise:1.2-j/10})
 Soulmark.paint(g,z,300,410,45.7,i*Math.PI/16,own?j/12:1,3,1,low)
 assert.equal(balance,0);count++
}
// native-art Leviathan (manifest art>=2): painted horns skipped, mint tail fire drawn for the risen one only, composite mode always restored
globalThis.BAKED2={boss:{leviathan:{art:2}}};let fires=0
for(const low of [false,true])for(let i=0;i<32;i++)for(const own of [true,false])for(let j=0;j<=12;j++)for(const tm of [0,3.3,7.9]){
 g.globalCompositeOperation='source-over';let lighter=0;const og=g.fill;const gg=new Proxy(g,{get(o,k){return k==='fill'?(...v)=>{if(o.globalCompositeOperation==='lighter')lighter++;return og()}:o[k]},set(o,k,v){o[k]=v;return true}})
 Soulmark.paint(gg,Object.freeze({utype:own?'rboss':null,rise:1.2-j/10}),300,410,45.7,i*Math.PI/16,own?j/12:1,tm,1,low)
 assert.equal(balance,0);assert.equal(g.globalCompositeOperation,'source-over');if(!own)assert.equal(lighter,0);else if(j>5)assert(lighter>=(low?12:30),'fire fills '+lighter);fires+=lighter>0?1:0;count++
}
assert(fires>0);delete globalThis.BAKED2
for(const level of [1,5,10,15])Soulmark.hero(g,Object.freeze({x:30,y:50,r:18,level}),1,false)
assert.equal(balance,0);console.log(count,'boss samples and 4 hero levels passed')
