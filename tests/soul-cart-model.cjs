const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'models','soul-cart');
(async()=>{
 const bytes=fs.readFileSync(path.join(dir,'reliquary.glb')),manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
 assert.equal(bytes.readUInt32LE(0),0x46546c67);assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);
 const length=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+length).toString());assert.equal(doc.asset.version,'2.0');
 assert.equal(doc.meshes.length,10);assert.equal(doc.materials.length,manifest.materials);assert(doc.materials.length>=16&&doc.materials.length<=20);assert.equal(doc.animations[0].name,'Procession_Walk');
 assert.equal(doc.nodes.filter(n=>n.name.startsWith('HeadSocket_')).length,3);
 assert(doc.nodes.some(n=>n.name==='Horse'));assert(doc.nodes.some(n=>n.name==='Cart'));assert.equal(doc.nodes.filter(n=>n.name.startsWith('Trophy_')).length,8);
 assert.equal(doc.images.length,doc.materials.length);assert(doc.images.every(im=>im.mimeType==='image/png'&&Number.isInteger(im.bufferView)));
 for(const mesh of doc.meshes)for(const p of mesh.primitives)assert.equal(doc.accessors[p.attributes.TEXCOORD_0].count,doc.accessors[p.attributes.POSITION].count);
 for(const channel of doc.animations[0].channels){assert.equal(channel.target.path,'weights');const sampler=doc.animations[0].samplers[channel.sampler];assert.equal(doc.accessors[sampler.output].count,doc.accessors[sampler.input].count*3);}
 assert.equal(manifest.glbBytes,bytes.length);assert(bytes.length<12*1024*1024);assert(manifest.triangles<150000);console.log('PASS Complete GLB contains separate horse/cart, eight trophies, three sockets and a valid walk-loop layout');
 const validator=require(path.join(root,'tools','baker','.bin','model-tools','node_modules','gltf-validator'));
 const report=await validator.validateBytes(new Uint8Array(bytes),{uri:'reliquary.glb',maxIssues:100});
 fs.writeFileSync(path.join(dir,'validation.json'),JSON.stringify(report,null,2)+'\n');
 assert.equal(report.issues.numErrors,0,JSON.stringify(report.issues.messages));assert.equal(report.issues.numWarnings,0,JSON.stringify(report.issues.messages));console.log('PASS Khronos glTF validator: no errors or warnings');
 const obj=fs.readFileSync(path.join(dir,'reliquary.obj'),'utf8'),mtl=fs.readFileSync(path.join(dir,'reliquary.mtl'),'utf8'),vertices=obj.match(/^v /gm).length,faces=[...obj.matchAll(/^f (.+)$/gm)];
 for(const f of faces)for(const pair of f[1].split(' ')){const ids=pair.split('/').map(Number);assert(ids.length===3&&ids.every(n=>n>=1&&n<=vertices));}
 for(const match of mtl.matchAll(/^map_Kd (.+)$/gm))assert(fs.existsSync(path.join(dir,match[1].trim())));
 assert(obj.includes('mtllib reliquary.mtl'));assert(mtl.includes('newmtl bone'));assert(fs.existsSync(path.join(dir,'reliquary-obj.zip')));console.log('PASS Static OBJ has valid faces and matching materials; download bundle includes both');
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],network=[];page.on('pageerror',e=>errors.push(String(e)));page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
  await page.goto(pathToFileURL(path.join(dir,'preview.html')).href);await page.waitForFunction(()=>window.modelInspector?.ready,null,{timeout:30000});
  const initial=await page.evaluate(()=>({...modelInspector}));assert.equal(initial.glError,0);assert.equal(initial.triangles,manifest.triangles);assert.equal(initial.parts,10);
  await page.screenshot({path:path.join(dir,'preview.png')});
  await page.selectOption('#head0','leviathan');assert.equal(await page.evaluate(()=>modelInspector.heads[0]),'leviathan');
  const before=await page.evaluate(()=>modelInspector.camera.yaw);await page.mouse.move(700,520);await page.mouse.down();await page.mouse.move(860,540,{steps:5});await page.mouse.up();
  assert.notEqual(await page.evaluate(()=>modelInspector.camera.yaw),before);console.log('PASS Offline WebGL preview renders real meshes, orbits, and swaps alternate boss heads');
  await page.click('#walk');await page.waitForFunction(()=>modelInspector.playing&&modelInspector.animationWeights.some(n=>n>.1));
  const first=await page.evaluate(()=>modelInspector.animationWeights.join(','));await page.waitForFunction(w=>modelInspector.animationWeights.join(',')!==w,first);assert.equal(await page.evaluate(()=>modelInspector.glError),0);
  await page.click('#wire');assert.equal(await page.evaluate(()=>modelInspector.wireframe),true);await page.screenshot({path:path.join(dir,'wireframe.png')});
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('PASS Walk morphs and wireframe render without WebGL errors; preview makes no network requests');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
