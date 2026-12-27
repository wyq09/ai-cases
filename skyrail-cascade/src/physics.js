function race(id,s=0){
 let length=id<0?Infinity:stages[id].length
 s=clamp(s,0,length-.01)
 const chunks=stream(new Map(),id,s),part=chunks.get(Math.floor(s/300))
 const grinding=part.rail&&s>=part.rail.s&&s<part.rail.end?part.rail:null
 const split=id<0?Math.floor(s/900):[1,2].filter(i=>s>=300*Math.round(stages[id].plan.length*i/3)).length
 const dive=!!(part.gap&&s>=part.gap.start&&s<part.gap.end)
 return {id,s,length,chunks,time:0,rings:0,combo:0,maxCombo:0,score:0,boost:68,speed:260,
  x:0,y:0,vx:0,vy:0,buffer:0,coyote:.11,drive:0,turbo:0,stun:0,inv:0,air:dive,dive,grinding,locked:null,
  done:false,split,actions:[],...(grinding?railPose(grinding,s):{})}
}
function jump(g){g.buffer=.12}
function nitro(g){
 if(g.boost>=25&&g.turbo<=0&&!g.stun){
  g.boost-=25;g.turbo=1.6;g.actions.push('boost');return true
 }
 return false
}
function tick(g,dt,steer=0){
 if(g.done)return
 const old=g.s
 for(const key of ['turbo','drive','stun','inv'])g[key]=Math.max(0,g[key]-dt)
 const cruise=g.id<0?258+Math.min(63,Math.floor(g.s/900)*3):255+5*g.id
 const target=g.stun?161:Math.max(cruise,g.turbo?350:0,g.drive?g.power:0,g.grinding?334:0,g.dive?307:0)
 g.speed=mix(g.speed,target,1-Math.exp(-dt*5))
 g.s=Math.min(g.length,g.s+g.speed*dt/3.6)
 g.time+=(g.s-old)*3.6/g.speed
 stream(g.chunks,g.id,g.s)
 const part=g.chunks.get(Math.floor(old/300)),r=part.rail
 const emit=type=>g.actions.push(type)
 function reward(type,pts,charge){
  g.combo++;g.maxCombo=Math.max(g.maxCombo,g.combo)
  g.score+=pts*(1+Math.floor(g.combo/20))
  g.boost=Math.min(100,g.boost+charge);emit(type)
 }
 function impulse(power,t){g.drive=t;g.power=power}
 if(g.buffer>0&&(!g.air||g.coyote>0||g.grinding)){
  g.vy=13;g.air=true;g.coyote=g.buffer=0
  g.locked=g.grinding;g.grinding=null;emit('jump')
 }
 g.buffer=Math.max(0,g.buffer-dt)
 if(part.gap&&g.s>=part.gap.start&&old<part.gap.start){
  g.dive=g.air=true;emit('launch')
 }
 if(g.dive&&(!part.gap||g.s>=part.gap.end)){
  g.dive=false;g.y=g.vy=0;g.air=false;emit('land')
 }
 if(g.grinding&&g.s>=g.grinding.end){
  g.grinding=null;g.air=true;g.vy=6;g.coyote=.11
 }
 if(r&&g.locked!==r&&!g.grinding&&g.s>=r.s&&g.s<r.end-15){
  let p=railPose(r,g.s)
  if(Math.abs(g.x-p.x)<1.6&&Math.abs(g.y-p.y)<(g.air?3.4:1.15)){
   g.grinding=r;g.air=false;g.vx=g.vy=0;reward('rail',300,11)
  }
 }
 if(g.grinding)Object.assign(g,railPose(g.grinding,g.s))
 else{
  const wind=g.id===2&&part.k==='W'?Math.sin(g.time*4)*1.6:0
  g.vx=mix(g.vx,clamp(steer,-1,1)*11+wind,1-Math.exp(-dt*16))
  const limit=g.dive?5.8:4.26
  g.x+=g.vx*dt
  if(Math.abs(g.x)>limit)g.x=Math.sign(g.x)*Math.max(limit,Math.abs(g.x)-dt*14)
  if(g.air){
   g.vy-=dt*32;g.y+=g.vy*dt;g.coyote=Math.max(0,g.coyote-dt)
   if(g.y<=0){
    g.vy=g.y=0
    if(!g.dive){g.air=false;emit('land')}
   }
  }else g.coyote=.11
 }
 for(const e of part.events){
  if(e.s<=old||e.s>g.s)continue
  let dx=Math.abs(g.x-e.x)
  switch(e.type){
   case 'ring':
    if(dx<1.45&&Math.abs(g.y+1-e.y)<1.56){g.rings++;reward('ring',10,1.4)}
    break
   case 'pad':if(dx<2.1&&g.y<1){impulse(327,1.35);reward('pad',100,15)}break
   case 'barrier':
    if(!g.inv&&!g.grinding&&Math.abs(g.x-barrierX(e,g.time))<=e.width/2+.44){
     if(g.y>.82)reward('clean',250,13)
     else {g.stun=.63;g.inv=1.02;g.drive=g.turbo=g.combo=0;g.speed=165;emit('hit')}
    }break
   case 'hoop':case 'sun':
    if(Math.hypot(dx,g.y+1-e.y)<(e.type==='sun'?5:3.05)){
     impulse(e.type==='sun'?399:368,1.95);reward(e.type,500,19)
     if(g.dive)g.vy=5
    }break
   case 'split':g.split=e.number;emit('split');break
   case 'finish':g.done=true;emit('finish');break
  }
 }
}
function result(g){
 const count=Array.from({length:stages[g.id].plan.length},(_,i)=>moduleAt(g.id,i).events.filter(e=>e.type==='ring').length).reduce((a,b)=>a+b)
 const rate=g.rings/count
 return {rate,grade:rate>.82?'S':rate>.62?'A':rate>.4?'B':'C'}
}
function record(book,g){
 if(g.id<0){
  for(const key of ['s','rings','maxCombo','score'])book[key]=Math.max(book[key]||0,Math.floor(g[key]))
 }else if(g.done){
  const prev=book[g.id],grade=result(g).grade
  book[g.id]={time:Math.min(prev?.time||Infinity,g.time),grade:prev&&'SABC'.indexOf(prev.grade)<'SABC'.indexOf(grade)?prev.grade:grade}
 }
 return book
}
