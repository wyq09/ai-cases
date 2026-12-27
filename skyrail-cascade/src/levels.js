// Distances in race metres. Geometry and collisions use the same centreline.
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)), mix=(a,b,t)=>a+(b-a)*t
const smooth=t=>clamp(t)**2*(3-2*clamp(t)), TAU=2*Math.PI, UNIT=.52, CHUNK=300
function randomStream(seed){
 let n=seed|0
 return ()=>{n=(Math.imul(n,1664525)+1013904223)|0;return (n>>>0)/4294967296}
}
const stages=[
 ['CASCADE RIM','瀑崖云道','PSBFRDPGLBSUFPE',0x13dfff],
 ['SUN ENGINE','烈阳引擎','TBASGLFBHRTUSUPE',0xffbd21],
 ['SAKURA VIADUCT','绯樱长桥','FLGWRSLFHGLWRUTE',0xff82bd],
 ['TURBINE CANYON','涡流大峡谷','VTARSH TVGAH VTHUFE',0x00ffcc],
 ['AMBER HORIZON','琥珀云海','TMXWAGMDSXMLVXHUTE',0xff8635],
 ['AZURE HELIX','苍穹螺旋','QGLQMHVQRLGHQVHUUTE',0x6385ff],
 ['PRISM CITADEL','棱镜圣殿','AMJLWMHDJRMXAHHUUUTE',0xe2a0ff],
 ['APEX RADIANCE','辉光之巅','TQAJLXHVMRQGLMHDAUQUZE',0xffda49]
].map(([name,cn,plan,color],index)=>({name,cn,plan:plan.replaceAll(' ',''),color,index,length:plan.replaceAll(' ','').length*CHUNK}))
const biomes=['SUMMER','SOLAR','SAKURA','LAGOON','AMBER','AZURE','PRISM','DAWN','TWILIGHT']
const cycle=[0,2,4,3,8,7]
function biomeAt(id,s){return id<0?cycle[Math.floor(Math.max(0,s)/900)%cycle.length]:id}
function template(id,i){
 if(i<0)return 'F'
 if(id>=0)return stages[id].plan[i]||'F'
 if(i<6)return 'PBGDSU'[i]
 const bag=i<12?'FPSBRLGWHUTD':'PMGHJLRWXUQTAVDZ'
 return bag[Math.floor(randomStream(Math.imul(i,176357))()*bag.length)]
}
const isGap=k=>'DHUZ'.includes(k)
function depth(id,k){return k==='D'?62:k==='H'?(id===3?99:78):k==='U'||k==='Z'?22:0}
function ridge(s,step,phase){
 let j=Math.floor(s/step),t=s/step-j
 const f=n=>Math.sin(n*1.54+phase)+.42*Math.sin(n*.81+phase*3)
 let a=f(j-1),b=f(j),c=f(j+1),d=f(j+2)
 return b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*(b-c)+d-a)))
}
function centre(id,s){
 const i=Math.floor(s/CHUNK),k=template(id,i),u=s/CHUNK-i,phase=id*.83
 let x=ridge(s,170,phase)*24+9*Math.sin(s*.023+phase)
 let y=ridge(s,205,phase+1)*10- depth(id,template(id,i-1))*(1-smooth(u))
 y-=depth(id,k)*smooth((u-.22)/.59)
 if(k==='V')y+=25*Math.sin(TAU*u)*Math.sin(Math.PI*u)
 if(k==='Q'){x+=32*Math.sin(TAU*u)*Math.sin(Math.PI*u);y+=29*Math.sin(Math.PI*u)**2}
 if(isGap(k))y+=(k==='Z'||k==='U'?23:9)*Math.sin(Math.PI*clamp((u*300-45)/210))**2
 return {x,y}
}
function frame(id,s){
 let p=centre(id,s),a=centre(id,s-1),b=centre(id,s+1)
 const dx=(b.x-a.x)*.5,dy=(b.y-a.y)*.5
 return {...p,s,yaw:-Math.atan2(dx,UNIT),pitch:Math.atan2(dy,Math.hypot(dx,UNIT)),bank:clamp((b.x+a.x-2*p.x)*-19,-.42,.42)}
}
function railPose(r,s){
 const u=clamp((s-r.s)/(r.end-r.s)),h=smooth(Math.min(u*5,(1-u)*5))
 return {x:r.x*(1+h*1.72),y:.16+h*(4+2*Math.sin(Math.PI*u))}
}
function barrierX(e,time){return e.x+(e.move?Math.sin(time*3.8+e.s)*2.8:0)}
function moduleAt(id,i){
 const start=i*CHUNK,k=template(id,i),events=[]
 const add=(type,d,x=0,y=0,props={})=>events.push({type,s:start+d,x,y,...props})
 const wall=(d,x=0,width=10,move=false)=>add('barrier',d,x,0,{width,move})
 const pad=(d,x=0)=>add('pad',d,x)
 const gap=isGap(k)?{start:start+45,end:start+255}:null
 let rail=null
 if(gap){
  add('ramp',35)
  const sun=k==='U'||k==='Z'
  if(sun)add('sun',141,0,1.6,{double:k==='Z'})
  const line=k==='D'?[[105,0],[196,2]]:sun?[[83,-1],[207,1]]:[[88,2],[151,-2.4],[218,1.6]]
  for(const [d,x] of line)add('hoop',d,x,1.45)
 }else{
  if('GLXJ'.includes(k)){
   rail={s:start+(k==='J'?95:44),end:start+265,x:k==='L'?-2.55:2.55}
   add('rail',rail.s-start,rail.x,0,{end:rail.end})
   if(k==='J')wall(62)
   if(k==='X'){pad(129);let p=railPose(rail,start+165);add('sun',165,p.x,p.y+1.4,{upper:true})}
   else wall(175)
  }
  if(k==='P'||k==='S')pad(k==='P'?99:180)
  if(k==='B')wall(154)
  if(k==='T'||k==='V'){pad(48);pad(185)}
  if(k==='A'){wall(83,-1.7,6.8);wall(201,1.7,6.8)}
  if(k==='M'){wall(68,0,4.5,true);wall(180,0,5,true)}
  if(k==='R'){wall(78,2.5,5);pad(155,-2);wall(239,-2.5,5)}
  if(k==='Q'){pad(62);wall(222)}
  if(k==='W'){pad(142,2.5);pad(142,-2.5)}
  if(k==='E')pad(55)
  if(id<0&&i>=12&&'PSFT'.includes(k))wall(244,0,5,true)
 }
 const total=id<0?Infinity:stages[id].plan.length
 if(i===total-1)add('finish',300)
 else if(id<0?(i+1)%3===0:[Math.round(total/3),Math.round(total*2/3)].includes(i+1))
  add('split',300,0,0,{number:id<0?(i+1)/3:Math.round((i+1)*3/total)})
 const step=id===7?8:10
 for(let d=step;d<=300;d+=step){
  if(i===0&&d<17)continue
  let x=0,y=1.05
  if('SFQ'.includes(k))x=2.4*Math.sin(TAU*d/300)
  if(k==='R')x=d<160?-2.5:2.5
  if(k==='W'){x=2.5;add('ring',d,-x,y)}
  for(const e of events){
   const diff=Math.abs(start+d-e.s)
   if(e.type==='barrier')y+=2.55*Math.max(0,1-(diff/34)**2)
   if(e.type==='hoop')x+=e.x*smooth(1-diff/39)
  }
  if(rail){
   if(d<rail.s-start)x=rail.x*smooth(d/(rail.s-start))
   else if(start+d<=rail.end){
    const p=railPose(rail,start+d)
    add('ring',d,p.x,p.y+1.1,{grind:true})
   }
  }
  add('ring',d,x,y)
 }
 return {i,k,start,gap,rail,events:events.sort((a,b)=>a.s-b.s)}
}
function stream(map,id,s){
 const i=Math.floor(s/CHUNK)
 for(const n of map.keys())if(n<i-1||n>i+2)map.delete(n)
 for(let n=Math.max(0,i-1);n<=i+2;n++)if(!map.has(n)&&(id<0||n<stages[id].plan.length))map.set(n,moduleAt(id,n))
 return map
}
