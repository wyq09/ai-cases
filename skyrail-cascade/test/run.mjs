import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
const api=vm.runInNewContext(read('src/levels.js')+'\n'+read('src/physics.js')+
 '\n;({stages,moduleAt,centre,frame,race,tick,nitro,jump,stream,biomeAt,result,record,barrierX,railPose})')
const {stages,moduleAt,centre,frame,race,tick,nitro,jump,stream,biomeAt,result,record,barrierX,railPose}=api
let checks=0
function test(name,run){run();console.log('PASS',name);checks++}
function run(g,seconds,axis=0){
 for(let i=0;i<Math.round(seconds*120);i++)tick(g,1/120,axis)
 return g
}
const event=(g,type)=>g.actions.filter(a=>a===type).length
assert.equal(stages.length,8)
for(const {name,index:id,plan,length} of stages){
 test(name+' • spline continuity and authored modules',()=>{
  const entries=Array.from(plan,(_,i)=>moduleAt(id,i))
  const events=entries.flatMap(p=>p.events)
  assert.equal(events.filter(e=>e.type==='split').length,2)
  assert.equal(events.find(e=>e.type==='finish').s,length)
  for(const type of ['sun','hoop','barrier','rail','pad'])assert(events.some(e=>e.type===type),type)
  for(let s=0;s<=length;s++){
   let a=frame(id,s),b=frame(id,s+.001)
   for(const key of ['yaw','pitch','bank','x','y'])assert(Math.abs(a[key]-b[key])<.002,key+' at '+s)
   assert(Math.abs(a.bank)<=.42)
  }
  for(const p of entries){
   if(p.gap)assert(p.events.filter(e=>e.type==='hoop').every(e=>e.s>p.gap.start&&e.s<p.gap.end))
   if(p.rail)assert(Math.abs(railPose(p.rail,p.rail.end).x)<=3)
   assert(p.events.every((e,i)=>e.s>p.start&&e.s<=p.start+300&&(!i||p.events[i-1].s<=e.s)))
  }
 })
 test(name+' • hands-off race reaches finish once',()=>{
  const g=run(race(id),130)
  assert.equal(g.s,length);assert(g.done);assert.equal(event(g,'finish'),1)
  assert.equal(event(g,'split'),2);assert(g.time>50&&g.time<100)
  assert(g.rings>80&&g.score>=g.rings*10);assert(result(g).rate<=1)
 })
}
test('Endless • 3,000 km, bounded window, reproducible seams',()=>{
 const map=new Map(),types=new Set()
 for(let i=0;i<10000;i++){
  const s=i*300
  stream(map,-1,s);assert(map.size<=4);assert(!map.has(i-2))
  assert.equal(map.get(i).k,moduleAt(-1,i).k);types.add(map.get(i).k)
  const a=centre(-1,s-.01),b=centre(-1,s+.01)
  assert(Math.hypot(a.x-b.x,a.y-b.y)<.05)
  assert.equal(map.get(i).events.some(e=>e.type==='split'),i%3===2)
 }
 assert(types.size>=12)
 assert.notEqual(biomeAt(-1,0),biomeAt(-1,900))
 const g=run(race(-1),120)
 assert(!g.done&&g.s>9000&&g.split>=10&&g.chunks.size===4)
})
test('Steer and bound lateral offset',()=>{
 const g=run(race(0),1,1);assert(g.x>4&&g.x<4.5)
 run(g,1,-1);assert(g.x< -4)
})
test('Ring, streak and score',()=>{
 let g=run(race(0),1)
 assert.equal(g.rings,6);assert.equal(g.maxCombo,6);assert.equal(g.score,60)
})
test('Boost energy, lockout, pad impulse and cooldown',()=>{
 let g=race(0);assert(nitro(g));assert.equal(g.boost,43);assert(!nitro(g))
 run(g,.7);assert(g.speed>330);run(g,1.3);assert(event(g,'pad')===1)
 g.boost=24;assert(!nitro(g))
})
test('Jump, no double jump, and buffered landing',()=>{
 const g=race(0);jump(g);run(g,.3);jump(g);run(g,.42)
 assert.equal(event(g,'jump'),1);assert(g.air);jump(g);run(g,.17)
 assert.equal(event(g,'jump'),2);assert.equal(event(g,'land'),1)
})
test('Coyote window opens on takeoff, expires after 110 ms',()=>{
 for(const [delay,can] of [[.09,true],[.14,false]]){
  const g=run(race(0,1544.9),delay);assert(g.dive)
  jump(g);run(g,.01);assert.equal(g.vy>0,can)
 }
})
test('Clean jump vs impact, shield and recovery',()=>{
 let g=race(0,728);jump(g);run(g,.5);assert(event(g,'clean')===1&&g.boost>75)
 g=race(0,728);g.combo=44;run(g,.41)
 assert.equal(g.combo,0);assert(g.inv>0&&g.stun>0&&g.speed<200)
 run(g,2);assert(g.speed>250&&g.inv===0)
 const wall=moduleAt(4,1).events.find(e=>e.move)
 assert.notEqual(barrierX(wall,0),barrierX(wall,1))
})
test('Rail entry, magnetic ride, exit and jump release',()=>{
 const g=race(0,2139);g.x=2.55;run(g,1.2)
 assert(g.grinding&&g.speed>325&&g.y>4&&g.rings>7)
 jump(g);run(g,.25);assert(!g.grinding&&g.air)
 const h=run(race(0,2200),2.8);assert(!h.grinding&&!h.air&&h.y===0)
})
test('Double hoop lift and missed-hoop recovery',()=>{
 const g=run(race(0,1544),1);assert(g.dive&&event(g,'hoop')===1&&g.drive)
 run(g,2.4);assert(!g.dive&&event(g,'hoop')===2&&!g.air)
 const h=run(race(0,1544),4,-1);assert(!event(h,'hoop')&&!h.air&&Math.abs(h.x)<4.5)
})
test('Sun Engine impulse',()=>{
 const g=run(race(0,3436),.75);assert(event(g,'sun')===1&&g.speed>390)
})
test('Best grades, times and independent endless records',()=>{
 const g=run(race(0),90),book=record({},g)
 const time=g.time;g.time++;g.rings=0;record(book,g)
 assert.equal(book[0].time,time)
 record(book,{id:-1,s:977,rings:97,maxCombo:55,score:120})
 record(book,{id:-1,s:1765,rings:87,maxCombo:66,score:110})
 assert.deepEqual([book.s,book.rings,book.maxCombo,book.score],[1765,97,66,120])
})
test('Offline HTML, single valid script and no remote assets',()=>{
 const html=read('index.html');assert(!/https?:\/\//i.test(html))
 const scripts=[...html.matchAll(/<script>([\s\S]+?)<\/script>/g)]
 assert.equal(scripts.length,1);new vm.Script(scripts[0][1])
})
console.log(checks+' checks passed')
