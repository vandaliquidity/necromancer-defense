const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
    page.on('pageerror',e=>{errors.push(String(e));console.error(e);});
    // Inspect opening balances before live production or combat can spend them.
    await page.addInitScript(()=>{
      const schedule=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=callback=>schedule(time=>{if(window.__game?.G?.siege)window.__game.G.paused=true;callback(time);});
    });
    await page.goto((process.env.GAME_URL||'http://127.0.0.1:8768')+'/?lowmem=1');
    await page.waitForFunction(()=>!!window.__game?.siege&&__assetGate.ready,null,{timeout:180000});
    const fixture=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../necromancer-play-session/victory-save.json'),'utf8'));
    const expected=await page.evaluate(d=>{
      loadGameData(d);G.paused=true;
      G.gold=28431;G.souls=517;G.goldF=.625;G.soulF=.375;
      const carry=act2Carry();showOverlay('win');
      return {gold:G.gold,souls:G.souls,goldF:G.goldF,soulF:G.soulF,level:G.hero.level,army:carry.army.length,bosses:carry.army.filter(u=>u.t==='rboss').length,hp:carry.army.map(u=>u.maxHp),equipment:G.hero.inv.map(it=>it?.id||null),research:Object.keys(G.res).length};
    },fixture);
    await page.waitForFunction(()=>__assetGate.ready,null,{timeout:180000});
    await page.click('#act2Btn');
    await page.waitForURL('**/?act=2',{timeout:60000});
    await page.locator('#siegeBegin').waitFor({timeout:60000});
    await page.waitForFunction(()=>__assetGate.ready,null,{timeout:180000});
    await page.click('#siegeBegin');
    await page.evaluate(()=>{const begin=startGame;startGame=function(...args){const result=begin(...args);G.paused=true;return result;};});
    const base=await page.evaluate(()=>({x:(21.5*T-cam.x)*cam.z,y:(66.5*T-cam.y)*cam.z}));
    await page.mouse.click(base.x,base.y);
    await page.waitForFunction(()=>!!G.siege,null,{timeout:60000});
    const actual=await page.evaluate(()=>{G.paused=true;return {gold:G.gold,souls:G.souls,goldF:G.goldF,soulF:G.soulF,level:G.hero.level,army:units.filter(u=>u.utype!=='hero').length,bosses:units.filter(u=>u.utype==='rboss').length,hp:units.filter(u=>u.utype!=='hero').map(u=>u.maxHp),equipment:G.hero.inv.map(it=>it?.id||null),research:Object.keys(G.res).length};});
    assert.deepEqual(actual,expected,'Real Act I victory carries hero, equipment, research, veteran stats and revived bosses through page navigation');
    console.log('PASS Act I victory transfer through the real Continue button',actual);
    const saved=await page.evaluate(()=>{
      const b=buildings.find(b=>b.type==='barracks');window.__game.siege.queue(b,'mage');updateBuilding(b,.1);
      G.groups={F3:units.filter(u=>u.utype==='rboss')};const d=serializeGame();sessionStorage.setItem(PEND_KEY,JSON.stringify(d));return {gold:G.gold,souls:G.souls,army:units.length,group:G.groups.F3.length};
    });
    await page.reload();await page.waitForFunction(()=>!!G.siege,null,{timeout:60000});
    assert(await page.evaluate(e=>{G.paused=true;return G.gold===e.gold&&G.souls===e.souls&&units.length===e.army&&G.groups.F3.length===e.group&&G.groups.F3.every(u=>units.includes(u))&&buildings.some(b=>b.type==='barracks'&&b.training?.type==='mage');},saved),'Pending save resumes only after campaign types are registered');
    console.log('PASS Full-page save resume preserves resources, references and active production');
    const resourceChecks=await page.evaluate(()=>{
      G.paused=true;const seedCarry=act2Carry(),passed=[];
      for(const [gold,souls]of [[0,0],[57,12],[987654,123456]]){
        const c={...seedCarry,gold,souls,goldF:.625,soulF:.375,soulFraction:.875};
        newGame(false);G.a2carry=c;chooseDoctrine(c.doc);startGame(20,65);G.paused=true;
        if(G.gold!==gold||G.souls!==souls||G.goldF!==.625||G.soulF!==.375||G.siege.soulFraction!==.875)throw Error('Resource balance changed during transfer: '+gold+'/'+souls);
        G.siege.won=true;
        if(!__game.siege.nextStronghold())throw Error('Cannot continue campaign');
        startGame(20,65);G.paused=true;
        if(G.gold!==gold||G.souls!==souls||G.goldF!==.625||G.soulF!==.375||G.siege.soulFraction!==.875)throw Error('Resource balance changed between strongholds');
        passed.push(`Full balances ${gold} gold / ${souls} souls survive deployment and the next stronghold`);
      }
      return passed;
    });
    resourceChecks.forEach(c=>console.log('PASS '+c));
    assert(await page.evaluate(()=>{
      const c=act2Carry();c.mission=5;newGame(false);G.a2carry=c;chooseDoctrine(c.doc);startGame(20,65);G.paused=true;
      const king=G.siege.general;killZ(king,'hero');killZ(G.siege.heart,'hero');
      return G.siege.mission===5&&king.name==='The Undead King'&&G.siege.won&&!document.getElementById('siegeNext')&&!window.__game.siege.nextStronghold();
    }),'Final King encounter ends the campaign without looping to another map');
    console.log('PASS Final Undead King encounter completes the campaign');
    assert.deepEqual(errors,[],'No transfer or pending-load runtime errors');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
