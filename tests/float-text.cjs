// v5.8.2: floating damage / heal / crit / gold-XP numbers are off by default; hit flashes,
// health bars and event banners stay. ☰ menu toggle turns the numbers back on.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const URL='http://127.0.0.1:8768/';
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
  const pass=m=>console.log('PASS',m);
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');localStorage.removeItem('necroDmgTxt580');}catch(e){}});
    await page.goto(URL);await page.waitForFunction(()=>typeof SPR_PROG!=='undefined'&&SPR_PROG.done,null,{timeout:120000});
    const r=await page.evaluate(()=>{newGame(false,4242);chooseDoctrine('commander');
      let best=null;for(let ty=20;ty<40;ty++)for(let tx=30;tx<50;tx++){if(canPlace('base',tx,ty)){const d=Math.hypot(tx-40,ty-30);if(!best||d<best.d)best={tx,ty,d};}}
      startGame(best.tx,best.ty);$('ov').style.display='none';G.paused=false;
      const defOn=__game.dmgTxt580();
      const h=G.hero,z=spawnZombie('shambler',h.x+80,h.y);z.rise=0;z.hp=z.maxHp=1e5;
      texts.length=0;hurtZ(z,40,'hero');const offDmg=texts.slice();
      const flash=z.flash>0;
      texts.length=0;ftext(h.x,h.y-16,12,'#ff6a5a');ftext(h.x,h.y-16,'CRIT','#ffd76a');ftext(h.x,h.y-16,'miss','#bfe6ff');
      ftext(h.x,h.y-16,'+18','#ff6a8a');ftext(h.x,h.y-16,'+40g','#ffd76a',true);ftext(h.x,h.y-16,'+12g · +8 souls','#ffd76a',true);
      const offNums=texts.slice();
      G.fxLow=false;texts.length=0;ftext(h.x,h.y-20,'RAISED ×2','#9fe36d');ftext(h.x,h.y-20,'ENRAGED!','#ff3a2a',true);ftext(h.x,h.y-20,'WAR CRY!','#ff9a5a',true);
      const ev=texts.map(t=>t.txt);
      banner('BRUTE DESTROYED!','#ff9a2a',2);const ban=$('banner').textContent;
      dmgTxtSet580(true);
      texts.length=0;hurtZ(z,40,'hero');ftext(h.x,h.y-16,'CRIT','#ffd76a');ftext(h.x,h.y-16,'+40g','#ffd76a',true);
      const onNums=texts.map(t=>String(t.txt));
      dmgTxtSet580(false);
      const bars={hp:z.hp<z.maxHp,heroBar:h.hp>0,flash2:z.flash>0};
      const row=$('dmgTxt580'),offBtn=row&&row.querySelector('[data-d="0"]'),onBtn=row&&row.querySelector('[data-d="1"]');
      return{defOn,offDmg:offDmg.map(t=>t.txt),flash,offNums:offNums.map(t=>t.txt),ev,ban,onNums,bars,
        ui:!!(row&&offBtn&&onBtn),offOn:offBtn&&offBtn.classList.contains('on'),onOn:onBtn&&onBtn.classList.contains('on'),setting:__game.dmgTxt580()};
    });
    assert.equal(r.defOn,false,'damage numbers start off');
    assert.deepEqual(r.offDmg,[],'no floating damage numbers on a hit when the setting is off');
    assert.ok(r.flash,'the unit still flashes on a hit');
    assert.deepEqual(r.offNums,[],'heal, crit, miss and gold/XP pops are suppressed');
    assert.deepEqual(r.ev.sort(),['ENRAGED!','RAISED ×2','WAR CRY!'].sort(),'event labels still float');
    assert.ok(r.ban.includes('BRUTE DESTROYED!'),'event banners still show: '+r.ban);
    assert.ok(r.onNums.some(t=>t==='CRIT')&&r.onNums.some(t=>t==='+40g')&&r.onNums.some(t=>/^\d+$/.test(t)),'turning the setting on restores numbers '+JSON.stringify(r.onNums));
    assert.ok(r.ui&&r.offOn&&!r.onOn&&r.setting===false,'☰ menu shows Damage numbers Off as the current choice');
    assert.ok(r.bars.hp&&r.bars.heroBar,'health is still tracked for the bars');
    pass('Damage numbers off by default; flashes, bars and banners remain; toggle restores them');
    assert.deepEqual(errors,[],'no browser runtime errors');pass('No browser runtime errors');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
