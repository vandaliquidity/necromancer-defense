const assert=require('node:assert/strict')
require('../soulmark.js')
let balance=0,count=0
const g=new Proxy({save(){balance++},restore(){balance--},globalAlpha:1},{get(o,k){return k in o?o[k]:(...v)=>{for(const a of v)if(typeof a==='number')assert(Number.isFinite(a))}}})
for(const low of [false,true])for(let i=0;i<32;i++)for(const own of [true,false])for(let j=0;j<=12;j++){
 let z=Object.freeze({utype:own?'rboss':null,rise:1.2-j/10})
 Soulmark.paint(g,z,300,410,45.7,i*Math.PI/16,own?j/12:1,3,1,low)
 assert.equal(balance,0);count++
}
for(const level of [1,5,10,15])Soulmark.hero(g,Object.freeze({x:30,y:50,r:18,level}),1,false)
assert.equal(balance,0);console.log(count,'boss samples and 4 hero levels passed')
