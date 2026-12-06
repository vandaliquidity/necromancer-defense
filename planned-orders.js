'use strict';
// Orders are data while paused; the existing simulation executes them after Resume.
(()=>{
 const old={issue:issueOrder,unit:updateUnit,hud:updateHUD,rings:drawShopRings,right:rightClick};
 const finite=new Set(['move','amove','attack','regroup','garrison']);let append=false,dispatching=false;
 rightClick=function(x,y,shift){const previous=append;append=!!shift;try{return old.right(x,y);}finally{append=previous;}};
 function start(u,task){
  if(G.paused&&u.host){u.pendingPlannedOrder={...task};u.plannedAction={...task};return;}
  dispatching=true;try{old.issue([u],task.type,task.x,task.y,task.target);}finally{dispatching=false;}
  u.plannedAction={...u.order};
 }
 function queue(list,type,x,y,target){
  const living=list.filter(u=>!u.dead),n=living.length,cols=Math.ceil(Math.sqrt(n));let added=0;
  living.forEach((u,k)=>{
   u.orderQueue||=[];if(u.orderQueue.length>=8)return;
   const task={type,x,y,target};if(type==='move'||type==='amove'){task.x+=(n>1?k%cols-(cols-1)/2:0)*24;task.y+=(n>1?Math.floor(k/cols)-(cols-1)/2:0)*24;}
   if(!finite.has(u.order.type)&&!u.plannedAction)start(u,task);
   else{u.plannedAction||={...u.order};u.orderQueue.push(task);}
   added++;
  });
  if(added)toast(`${G.paused?'Plan ready':'Order queued'} · ${type}. Resume to execute paused plans.`,'#c4d2b0');
  return added;
 }
 issueOrder=function(list,type,x,y,target,shift){
  if((append||shift||input.keys.Shift)&&!dispatching&&G.mode==='play')return queue(list,type,x,y,target);
  for(const u of list){u.orderQueue=[];delete u.plannedAction;delete u.pendingPlannedOrder;}
  const aboard=G.paused?list.filter(u=>u.host&&!u.dead):[];
  for(const u of aboard)start(u,{type,x,y,target});
  const direct=list.filter(u=>!aboard.includes(u)),result=old.issue(direct,type,x,y,target);
  for(const u of direct)if(!u.dead&&finite.has(type))u.plannedAction={...u.order};
  return result;
 };
 function completed(u,task){
  if(task.type==='attack')return !task.target?.alive||task.target.hidden;
  if(finite.has(task.type)&&task.x!=null)return dist(u.x,u.y,task.x,task.y)<(__game.siege?.general(u)?20:12);
  return false;
 }
 updateUnit=function(u,dt){
  if(u.pendingPlannedOrder&&!G.paused){const task=u.pendingPlannedOrder;delete u.pendingPlannedOrder;start(u,task);}
  const result=old.unit(u,dt);if(u.dead||!u.plannedAction||!u.orderQueue?.length)return result;
  if(completed(u,u.plannedAction)){
   let task=u.orderQueue.shift();while(task?.type==='attack'&&(!task.target?.alive||task.target.hidden))task=u.orderQueue.shift();
   if(task)start(u,task);else delete u.plannedAction;
  }return result;
 };
 updateHUD=function(...args){
  const result=old.hud(...args),panel=$('selP');
  if(panel.style.display!=='none'&&G.sel.length&&!G.selB&&!G.selC&&!G.selE){
   let note=$('plannedOrders');if(!note){note=document.createElement('div');note.id='plannedOrders';note.style.cssText='font:11px/1.5 Georgia;color:#b8c49e;margin-top:6px';panel.appendChild(note);}
   const queued=G.sel.reduce((n,u)=>n+(u.orderQueue?.length||0),0);
   note.textContent=`${G.paused?'PAUSED — plan your orders. ':''}Shift + right-click: queue · ${queued} waiting. Normal orders replace the plan.`;
  }return result;
 };
 drawShopRings=function(t){
  old.rings(t);if(G.mode!=='play'||(!G.paused&&!input.keys.Shift))return;
  ctx.save();ctx.setLineDash([5,8]);ctx.lineWidth=1.5;
  G.sel.filter(u=>!u.dead).slice(0,6).forEach((u,index)=>{
   const tasks=[u.plannedAction,...(u.orderQueue||[])].filter(o=>o&&o.x!=null&&o.type!=='attack');if(!tasks.length)return;
   ctx.strokeStyle=index?'#a1b38b55':'#c5d69acc';ctx.beginPath();ctx.moveTo(u.x,u.y);for(const task of tasks)ctx.lineTo(task.x,task.y);ctx.stroke();
   if(!index)tasks.forEach((task,k)=>{ctx.fillStyle='#d2dcb1';ctx.beginPath();ctx.arc(task.x,task.y,5,0,7);ctx.fill();ctx.font='11px Georgia';ctx.fillText(String(k+1),task.x+9,task.y-7);});
  });ctx.restore();
 };
 window.__game.plannedOrders={queue,completed,get limit(){return 8;}};
 Object.assign(window.__game,{issueOrder:(...args)=>issueOrder(...args),updateUnit:(...args)=>updateUnit(...args)});
})();
