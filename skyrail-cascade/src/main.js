const gameView=renderer3d(),audio=synthesizer(),keys=new Set(),pointers=new Map()
let g,mode,chosen=0,steerInput=0,t=0,last=0,fps=60,frames=0,sample=0
function show(next){
 mode=next;screen(next,g);keys.clear();pointers.clear();steerInput=0
 for(const b of document.querySelectorAll('#touch button'))b.classList.remove('down')
 if(next!=='playing')$('streaks').style.opacity=0
}
function start(id=chosen,s=0){
 if(!Number.isInteger(id)||id< -1||id>=stages.length||!Number.isFinite(s))throw new RangeError('Unknown course or distance')
 frozen=false;if(id>=0)chosen=id
 gameView.reset();g=race(id,s);g.practice=s>0;show('playing');last=performance.now()
}
function home(){ frozen=false;
 gameView.reset();g=race(0,3330);show('title');document.querySelector('.kicker').textContent='天空滑道　/　'+pad(chosen+1)
}
function pause(){
 if(mode==='playing'){if(g.id<0&&!g.practice){record(book,g);save()}show('paused')}
 else if(mode==='paused')show('playing')
}
function finish(){
 if(!g.practice){record(book,g);save()}
 show('results')
}
function steer(){
 let v=steerInput+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))
 for(const p of pointers.values())v+=p.v
 return clamp(v,-1,1)
}
$('menu').onclick=e=>{
 const a=e.target.closest('button')?.dataset.action
 if(!a)return
 if(a==='home')home()
 else if(a==='play')start()
 else if(a==='stages')show('stages')
 else if(a==='resume')pause()
 else if(a==='tips'){book.hideTips=!book.hideTips;save();screen(mode,g)}
 else if(a==='end')finish()
 else if(a==='next')start(g.id+1)
 else if(a==='restart')start(g.id)
 else if(a==='endless')start(-1)
 else start(Number(a))
}
$('pause').onclick=pause
$('mute').onclick=()=>{book.mute=!book.mute;save();preferences()}
$('quality').onclick=()=>{
 book.quality={AUTO:'HIGH',HIGH:'ECO',ECO:'AUTO'}[book.quality||'AUTO']
 save();preferences();resizeGame()
}
addEventListener('keydown',e=>{
 if(e.repeat)return
 audio.unlock()
 const k=e.code
 if(['Space','ArrowUp','ArrowLeft','ArrowRight'].includes(k))e.preventDefault()
 if(k==='KeyP'||k==='Escape'){if(mode==='stages')home();else pause();return}
 if(k==='KeyR'&&['playing','paused','results'].includes(mode)){start(g.id);return}
 if(mode==='title'&&['Space','Enter'].includes(k)){start();return}
 if(mode!=='playing')return
 keys.add(k)
 if(['Space','KeyW','ArrowUp'].includes(k))jump(g)
 if(k.startsWith('Shift'))nitro(g)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('pointerdown',e=>{
 audio.unlock()
 if(mode!=='playing'||e.target.closest('nav'))return
 let id=e.target.id
 if(id==='jump')jump(g)
 if(id==='boost')nitro(g)
 if(e.target.closest('#touch'))e.target.classList.add('down')
 pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,v:id==='left'?-1:id==='right'?1:0,drag:id==='view',el:e.target})
 e.target.setPointerCapture(e.pointerId)
})
addEventListener('pointermove',e=>{
 const p=pointers.get(e.pointerId)
 if(!p||!p.drag)return
 p.v=clamp((e.clientX-p.x)/43,-1,1)
 if(p.y-e.clientY>43){jump(g);p.y= -Infinity}
})
for(const type of ['pointerup','pointercancel','lostpointercapture'])addEventListener(type,e=>{
 pointers.get(e.pointerId)?.el.classList.remove('down');pointers.delete(e.pointerId)
})
function resizeGame(){
 gameView.resize()
 if(frozen||mode==='paused')gameView.render(g,t,0,false)
}
addEventListener('resize',resizeGame)
addEventListener('blur',()=>{if(mode==='playing')pause()})
addEventListener('pagehide',()=>{if(g.id<0&&!g.practice){record(book,g);save()}})
function loop(now){
 const dt=clamp((now-last)/1000,0,.1);last=now
 frames++
 if(now-sample>1500){fps=Math.round(frames*1000/(now-sample));sample=now;frames=0;if(!frozen&&mode!=='paused')gameView.adapt(fps)}
 const playing=mode==='playing'&&!frozen
 if(playing){
  const prev=Math.floor(g.s/900)
  for(let remain=dt;remain>0;remain-=1/120)tick(g,Math.min(remain,1/120),steer())
  if(g.id<0&&!g.practice&&prev!==Math.floor(g.s/900)){record(book,g);save()}
  hud(g);$('streaks').style.opacity=clamp((g.speed-297)/300)
 }
 audio.update(g,playing,book.mute,mode==='results')
 if(mode!=='paused'&&!frozen){
  t+=dt;gameView.render(g,t,dt,mode==='title'||mode==='stages')
 }
 g.actions.length=0
 if(g.done&&playing)finish()
 requestAnimationFrame(loop)
}
let frozen=false
function state(){
 return {mode,stageIndex:g.id,s:g.s,length:g.length,speedKmh:g.speed,rings:g.rings,combo:g.combo,maxCombo:g.maxCombo,boost:g.boost,fps,isAirborne:g.air,isGrinding:!!g.grinding,biome:biomes[biomeAt(g.id,g.s)],x:g.x,y:g.y,time:g.time,score:g.score,chunks:g.chunks.size}
}
window.__SKYRAIL__={get state(){return state()},getState:state,startStage:start,startEndless:()=>start(-1),start,
 jump:()=>jump(g),boost:()=>nitro(g),steer:v=>steerInput=v,pause,home,
 teleport(t){start(g.id,t<=1?t*(g.id<0?900:g.length):t)},
 seek(s){start(g.id,s)},stages,events:(id=g.id)=>Array.from({length:stages[id]?.plan.length||18},(_,i)=>moduleAt(id,i).events.filter(e=>e.type!=='ring')).flat(),
 freeze(v=true){frozen=v;if(v){hud(g);gameView.render(g,t,0,mode==='title')}},
 advance(seconds){
  if(mode!=='playing'||!Number.isFinite(seconds)||seconds<0||seconds>120)return
  frozen=true;g.practice=true
  for(let i=0;i<Math.round(seconds*120)&&!g.done;i++){
   tick(g,1/120,steer())
   if(i%12===0&&i<seconds*120-20)g.actions.length=0
  }
  t+=seconds;hud(g);gameView.render(g,t,1/15,false);g.actions.length=0
  if(g.done)finish()
  return state()
 },
 stats:()=>({...gameView.stats.memory,...gameView.stats.render})}
home();requestAnimationFrame(loop)
