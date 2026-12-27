const armor=new T.MeshPhysicalMaterial({color:0xc82022,metalness:.46,roughness:.24,clearcoat:.85,clearcoatRoughness:.14})
const bone=solid(0xf5f0e6,.15,.40),black=solid(0x131d36,.65,.28)
// HDR emissive cyan & rich polished solar gold for crisp bloom & reflections
const neon=new T.MeshBasicMaterial({color:new C(0.28,1.95,2.25),toneMapped:false})
const golden=new T.MeshPhysicalMaterial({color:0xffb41a,metalness:.82,roughness:.18,clearcoat:.7,clearcoatRoughness:.12,emissive:0x7c3a00})
const apricot=new T.MeshPhysicalMaterial({color:0xfc4c1c,metalness:.36,roughness:.20,clearcoat:.9,clearcoatRoughness:.10})
const stripe=flat(0xffffff,{map:texture(512,64,(c,w,h)=>{
 c.fillStyle='#15142a';c.fillRect(0,0,w,h)
 c.fillStyle='#ff3144'
 for(let x=0;x<=w;x+=64){c.beginPath();c.moveTo(x,0);c.lineTo(x+32,0);c.lineTo(x,h);c.lineTo(x-32,h);c.fill()}
})})
const arrows=flat(0xffffff,{map:texture(256,512,(c,w,h)=>{
 c.fillStyle='#061f33';c.fillRect(0,0,w,h);c.fillStyle='#32ffff'
 for(let y=8;y<h;y+=132){
  c.beginPath();c.moveTo(0,y+55);c.lineTo(128,y);c.lineTo(w,y+55);c.lineTo(w,y+116);c.lineTo(128,y+61);c.lineTo(0,y+116);c.fill()
 }
})})
function hexGeometry(){
 const shape=new T.Shape(),hole=new T.Path()
 for(const [path,r] of [[shape,.52],[hole,.33]])for(let i=0;i<=6;i++)path[i?'lineTo':'moveTo'](Math.cos(i*TAU/6)*r,Math.sin(i*TAU/6)*r)
 shape.holes.push(hole)
 return new T.ExtrudeGeometry(shape,{depth:.122,bevelSegments:3,bevelSize:.04,bevelThickness:.042}).center()
}
const hex=hexGeometry()
function hoop(p,r=3.25){
 for(const [scale,t,m] of [[1,.042,neon],[1.092,.048,black],[1.16,.036,neon]]){
  mesh(p,new T.TorusGeometry(r*scale,r*t,12,72),m)
 }
 for(let i=0;i<8;i++){
  const a=i*TAU/8
  box(p,golden,Math.cos(a)*r*1.075,Math.sin(a)*r*1.075,0,.28,.43,.65).rotation.z=a
 }
}
function engine(parent,double){
 const p=put(parent,new T.Group())
 for(const [r,w,m] of [[8,1.19,golden],[8.04,1.205,black],[7.47,.78,golden],[8.64,.65,golden],[7,.24,golden],[9.28,.21,golden],[6.58,.065,neon],[9.79,.09,golden]]){
  mesh(p,new T.TorusGeometry(r,w,14,96),m)
 }
 const {add,flush}=instBatcher(p)
 for(let i=0;i<48;i++){
  const a=i*TAU/48,x=Math.cos(a),y=Math.sin(a)
  if(i%2===0){
   add(prism,golden,0xea8111,x*10.1,y*10.1,0,.72,2.4,.7,0,0,a-Math.PI/2)
   mesh(p,new T.ConeGeometry(.94,i%6?3.2:5.2,6),golden,x*11.1,y*11.1,0).rotation.z=a-Math.PI/2
   box(p,neon,x*8,y*8,1.28,.4,.94,.21).rotation.z=a
  }
  add(cube,golden,0xffb838,x*8,y*8,1.29,1.78,.09,.12,0,0,a+.065)
  if(i%12===0){
   box(p,golden,x*8,y*8,1,2.73,2.2,.88).rotation.z=a
   box(p,black,x*8,y*8,1.5,1.62,1.52,.19).rotation.z=a
   box(p,neon,x*8,y*8,1.66,.88,.95,.12).rotation.z=a
   glow(p,x*8,y*8,1.82,2.8)
  }
 }
 flush();hoop(parent)
 if(double){const outer=put(parent,new T.Group(),0,0,-5);hoop(outer,15)}
 return p
}
function gate(p,label){
 const sign=texture(768,144,(c,w,h)=>{
  c.fillStyle='#071734';c.fillRect(0,0,w,h);c.fillStyle='white';c.textAlign='center';c.font='italic 900 92px Arial';c.fillText(label,w/2,105)
  c.fillStyle='#45ffff';for(let i=0;i<3;i++)for(const x of [17+i*14,w-24-i*14])c.fillRect(x,16,6,112)
 })
 sign.anisotropy=8
 for(const side of [-1,1]){
  const leg=put(p,new T.Group(),side*5,0,0)
  box(leg,black,0,2,0,.78,4,1).castShadow=true
  box(leg,armor,side*.25,2.2,0,.75,4.4,1.13).castShadow=true
  box(leg,neon,-side*.21,2.1,.59,.122,3.65,.1)
  box(leg,armor,-side*.97,5.05,0,1,3.52,1).rotation.z=side*.75
  box(leg,black,0,.5,0,1.5,1,1.54)
  box(leg,neon,0,.38,.8,1.25,.19,.1)
  mesh(leg,new T.ConeGeometry(.47,4,5),golden,side*.71,4.81,0).rotation.z=-side*.39
  const pillar=put(p,new T.Group(),side*10,0,0)
  const col=mesh(pillar,prism,bone,0,3.5,0,1.9,15,1.91)
  col.castShadow=true
  mesh(pillar,prism,golden,0,11.5,0,1.4,1.64,1.38)
  box(pillar,black,0,4.1,1.35,.95,9,.51).rotation.z=side*.06
  box(pillar,neon,0,4.3,1.64,.36,7,.15).rotation.z=side*.06
 }
 box(p,golden,0,6.25,0,6.88,1.53,1.28).castShadow=true
 box(p,neon,0,5.47,0,6,.18,.97)
 mesh(p,new T.PlaneGeometry(6.62,1.29),flat(0xffffff,{map:sign}),0,6.25,.66)
}
function orientation(f){return new T.Quaternion().setFromEuler(new T.Euler(f.pitch,f.yaw,f.bank,'YXZ'))}
function position(f,origin,x=0,y=0){
 return new V(x,y,0).applyQuaternion(orientation(f)).add(new V(f.x,f.y,(origin-f.s)*UNIT))
}
const shared=new Set([cube,sphere,rod,cliffGeo,rockButtressGeo,meadowGeo,foliageStarGeo,barkGeo,prism,petalGeo,mantaWingGeo,hex,armor,bone,black,neon,golden,apricot,stripe,arrows,glowMap])
function isSharedMat(m){
 if(shared.has(m))return true
 if(sceneryMats)for(const v of Object.values(sceneryMats))if(v===m)return true
 return false
}
function section(scene,id,part,sky){
 const root=put(scene,new T.Group()),start=part.start,frames=new Map()
 const get=s=>{if(!frames.has(s))frames.set(s,frame(id,s));return frames.get(s)}
 const at=(s,x=0,y=0)=>position(get(s),start,x,y)
 const mount=(s,x,y)=>{
  const p=put(root,new T.Group());p.position.copy(at(s,x,y));p.quaternion.copy(orientation(get(s)));return p
 }
 const natureTick=nature(root,id,part,sky.water,at)
 const from=part.i===0?-35:start,to=part.k==='E'?start+400:start+300
 const spans=part.gap?[[from,part.gap.start],[part.gap.end,to]]:[[from,to]]
 function tube(points,r,m){
  mesh(root,new T.TubeGeometry(new T.CatmullRomCurve3(points),points.length,r,9,false),m)
 }
 for(const [a,b] of spans){
  const pts=[],uv=[],indices=[],samples=[]
  for(let i=0,n=Math.ceil((b-a)/2.5);i<=n;i++){
   const s=mix(a,b,i/n),w=part.k==='E'?5+smooth((s-start)/230)*3:5
   samples.push({s,w})
   for(const side of [-1,1]){
    pts.push(...at(s,w*side).toArray());uv.push(w*side,(s-start)*UNIT)
   }
   const j=i*2
   if(i)indices.push(j-2,j-1,j,j-1,j+1,j)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals()
  const deckMesh=mesh(root,geo,sky.deck)
  deckMesh.receiveShadow=true
  for(const side of [-1,1]){
   for(const [dx,y,r,m] of [[.02,-.21,.34,black],[.063,.106,.225,apricot],[-.166,.086,.048,neon],[.077,.31,.040,bone]])
    tube(samples.map(({s,w})=>at(s,side*(w+dx),y)),r,m)
  }
  for(let s=a+20;s<b;s+=55){
   const p=at(s,0,-.9)
   mesh(root,prism,bone,p.x,p.y-29,p.z,1.04,58,1.04)
   for(const side of [-1,1]){
    const end=at(clamp(s+side*24,a,b),0,-.72)
    tube(Array.from({length:14},(_,i)=>new V(mix(p.x,end.x,(i/13)**2),mix(p.y-17,end.y,smooth(i/13)),mix(p.z,end.z,(i/13)**2))),.63,bone)
    beam(root,bone,p.clone().add(new V(0,-6,0)),at(s,side*4.8,-.5),.48)
   }
  }
 }
 if(part.rail){
  const r=part.rail,coords=[]
  for(let s=r.s;s<=r.end;s+=2){
   const p=railPose(r,s),v=at(s,p.x,p.y-.16);coords.push(v)
   if((s-r.s)%30===12)beam(root,bone,at(s,Math.sign(r.x)*3,-.54),v,.138)
  }
  tube(coords,.24,golden);tube(coords.map(p=>p.clone().add(new V(0,.21,0))),.065,new T.MeshBasicMaterial({color:new C(1.7,1.45,.45),toneMapped:false}))
 }
 const rings=part.events.filter(e=>e.type==='ring'),items=[]
 const coins=new T.InstancedMesh(hex,golden,rings.length);root.add(coins);coins.frustumCulled=false
 const dummy=new T.Object3D()
 for(const e of part.events){
  if(e.type==='ring'||e.type==='rail')continue
  const p=mount(e.s,e.x,e.y)
  switch(e.type){
   case 'pad':case 'ramp':{
    const ramp=e.type==='ramp',w=ramp?9.6:3.8
    box(p,black,0,.05,0,w,.11,6)
    mesh(p,new T.PlaneGeometry(w-.25,5.77),ramp?flat(0xff4293):arrows,0,.12,0).rotation.x=-Math.PI/2
    for(const side of [-1,1])box(p,ramp?flat(0xfffaff):neon,side*(w/2-.12),.14,0,.1,.12,5.9)
    if(ramp)for(let j=-2;j<=2;j++)box(p,bone,0,.17,j*1.12,8,.07,.24)
    break
   }
   case 'barrier':{
    const o=put(p,new T.Group())
    box(o,black,0,.56,0,e.width,1.11,.45).castShadow=true
    box(o,stripe,0,.55,.24,e.width,.86,.04)
    box(o,new T.MeshBasicMaterial({color:new C(1.85,.18,.30),toneMapped:false}),0,1.11,0,e.width,.08,.43)
    for(let j=1;j<4;j++)box(o,armor,0,.055,j*.81,e.width,.05,.14)
    if(e.move)items.push(t=>o.position.x=barrierX(e,t))
    break
   }
   case 'hoop':hoop(p);break
   case 'sun':{const spin=engine(p,e.double);items.push(t=>spin.rotation.z=t*.21);break}
   default:gate(p,e.type==='finish'?'FINISH':(id<0?'SECTOR ':'SPLIT ')+String(e.number).padStart(2,'0'))
  }
 }
 const poses=rings.map(e=>({position:at(e.s,e.x,e.y),q:orientation(get(e.s))}))
 return {root,update(g,t){
  natureTick(t);items.forEach(fn=>fn(g.time))
  coins.count=0
  rings.forEach((e,i)=>{
   if(e.s<g.s||e.s>g.s+360)return
   dummy.position.copy(poses[i].position);dummy.quaternion.copy(poses[i].q)
   dummy.rotateY(Math.sin(t*3+e.s*.035)*.61);dummy.updateMatrix()
   coins.setMatrixAt(coins.count++,dummy.matrix)
  })
  coins.instanceMatrix.needsUpdate=true
 },dispose(){
  scene.remove(root)
  root.traverse(o=>{
   if(o.isInstancedMesh)o.dispose()
   if(o.geometry&&!shared.has(o.geometry)&&!o.isSprite)o.geometry.dispose()
   const m=o.material
   if(m&&!isSharedMat(m)&&m!==sky.deck&&m!==sky.water){
    if(m.map&&!shared.has(m.map))m.map.dispose()
    m.dispose()
   }
  })
 }}
}
