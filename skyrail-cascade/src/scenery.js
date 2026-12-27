// High-detail Blender-textured cliffs, meadow caps, crossed-card sakura & foliage canopies,
// continuous roadside wildflower ribbons, and sculpted arched Sky Manta gliders.

function makeStratifiedCliffGeo(radialSegs=22,heightSegs=7){
 const g=new T.CylinderGeometry(.98,.72,1,radialSegs,heightSegs,false)
 const pos=g.attributes.position,uv=g.attributes.uv
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
  const r=Math.hypot(x,z)
  if(r>.01){
   const a=Math.atan2(z,x)
   // Organic stratified canyon ledges & faceted buttresses (no low-poly cylinders!)
   const strata=1+.085*Math.sin(y*19+Math.sin(a*3))+.055*Math.cos(a*5+y*7)+.04*Math.sin(a*9-y*11)
   const pinch=1-Math.max(0,-y-.28)*.32
   pos.setX(i,x*strata*pinch);pos.setZ(i,z*strata*pinch)
   uv.setXY(i,uv.getX(i)*3.2,uv.getY(i)*2.4)
  }
 }
 g.computeVertexNormals()
 return g
}
function makeMeadowCapGeo(){
 // Smooth organic cushion dome with gentle wavy rim overhang — zero sharp faceted corners!
 const g=new T.SphereGeometry(1,28,12,0,TAU,0,Math.PI*.58)
 const pos=g.attributes.position,uv=g.attributes.uv
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
  const a=Math.atan2(z,x)
  const rim=1+.065*Math.sin(a*5)+.04*Math.cos(a*8+1.1)
  const h=y>=0?Math.pow(y,.68)*.58:y*.45
  pos.setXYZ(i,x*rim*1.06,h,z*rim*1.06)
  uv.setXY(i,x*1.6+.5,z*1.6+.5)
 }
 g.computeVertexNormals()
 return g
}
function makeFoliageStarGeo(){
 // 3-plane intersecting crossed 3D cluster card with soft upward-biased spherical normals
 const pts=[],nrms=[],uvs=[],idx=[]
 const angles=[0,Math.PI/3,2*Math.PI/3]
 let base=0
 for(const a of angles){
  const ca=Math.cos(a),sa=Math.sin(a)
  const quad=[[-.5,-.5,0,0],[.5,-.5,1,0],[.5,.5,1,1],[-.5,.5,0,1]]
  for(const [qx,qy,u,v] of quad){
   const wx=qx*ca,wz=qx*sa,wy=qy
   pts.push(wx,wy,wz)
   const n=new V(wx*.35,wy*.45+.82,wz*.35).normalize()
   nrms.push(n.x,n.y,n.z);uvs.push(u,v)
  }
  idx.push(base,base+1,base+2,base,base+2,base+3)
  base+=4
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(nrms,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
 g.setIndex(idx)
 return g
}
function makeCurvedMantaGeo(){
 // Graceful sculpted curved crescent wing matching reference video Sky Mantas
 const nx=22,nz=9,pts=[],cols=[],idx=[]
 const orange=new C(0xf84316),cream=new C(0xfffbe8),dark=new C(0xa8210c)
 for(let iz=0;iz<=nz;iz++){
  const v=iz/nz
  for(let ix=0;ix<=nx;ix++){
   const u=ix/nx*2-1,au=Math.abs(u)
   const lead=-1.35+Math.pow(au,1.35)*1.45
   const trail=.95-Math.pow(au,.72)*.52+.38*Math.exp(-Math.pow(au*3.6,2))
   const z=lead+v*(trail-lead),x=u*3.65
   const arch=.65*Math.sin(au*Math.PI*.82)-.26*Math.pow(au,2.1)
   const camber=(1-au*.85)*.22*Math.sin(v*Math.PI)
   pts.push(x,arch+camber,z)
   // Bold coral-orange leading stripes & wingtips with sunlit cream center panels
   const stripe=v<.24||au>.76||au<.13?orange:(v>.82?dark:cream)
   cols.push(stripe.r,stripe.g,stripe.b)
  }
 }
 for(let iz=0;iz<nz;iz++)for(let ix=0;ix<nx;ix++){
  const a=iz*(nx+1)+ix,b=a+1,c=a+nx+1,d=c+1
  idx.push(a,c,b,b,c,d)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 g.setAttribute('color',new T.Float32BufferAttribute(cols,3))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}

const cliffGeo=makeStratifiedCliffGeo(22,7)
const rockButtressGeo=makeStratifiedCliffGeo(12,4)
const meadowGeo=makeMeadowCapGeo()
const foliageStarGeo=makeFoliageStarGeo()
const barkGeo=new T.CylinderGeometry(.55,1,1,8)
const prism=new T.CylinderGeometry(.68,1,1,10)
const petalGeo=new T.PlaneGeometry(1,.72)
const mantaWingGeo=makeCurvedMantaGeo()

function makeTranslucentFoliageMat(map,alphaTest=.38,tint=0xffffff){
 // Prevents DoubleSide backface normal inversion so crossed blossom cards & left/right
 // roadside wildflower strips are ALWAYS evenly sunlit with warm subsurface translucency!
 const mat=new T.MeshLambertMaterial({color:tint,map,alphaTest,side:T.DoubleSide})
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace(
   '#include <normal_fragment_begin>',
   'vec3 normal = normalize( vNormal );\n#ifdef USE_INSTANCING\n#endif\n'
  )
 }
 return mat
}

// Lazy-initialized Blender-baked PBR materials so textures share GPU memory cleanly
let sceneryMats=null
function getSceneryMats(){
 if(sceneryMats)return sceneryMats
 const cliffAlbedo=bakedTex('cliffAlbedo',{srgb:true,repeat:true,anisotropy:8})
 const cliffNormal=bakedTex('cliffNormal',{srgb:false,repeat:true,anisotropy:8})
 const grassAlbedo=bakedTex('grassAlbedo',{srgb:true,repeat:true,anisotropy:8,rx:2.4,ry:2.4})
 const grassNormal=bakedTex('grassNormal',{srgb:false,repeat:true,anisotropy:8,rx:2.4,ry:2.4})
 const sakuraMap=bakedTex('sakuraCluster',{srgb:true,repeat:false,anisotropy:8})
 const foliageMap=bakedTex('foliageCluster',{srgb:true,repeat:false,anisotropy:8})
 const flowersMap=bakedTex('flowersStrip',{srgb:true,repeat:true,anisotropy:8})
 flowersMap.wrapT=T.ClampToEdgeWrapping
 sceneryMats={
  cliff:new T.MeshStandardMaterial({map:cliffAlbedo,normalMap:cliffNormal,normalScale:new T.Vector2(1.25,1.25),roughness:.88,metalness:.04,envMapIntensity:.28}),
  grass:new T.MeshStandardMaterial({color:0x8be626,map:grassAlbedo,normalMap:grassNormal,normalScale:new T.Vector2(1.05,1.05),roughness:.76,metalness:.02,envMapIntensity:.28}),
  bark:new T.MeshStandardMaterial({color:0x4a2030,roughness:.9,metalness:.02}),
  sakura:makeTranslucentFoliageMat(sakuraMap,.38,0xfff2f7),
  foliage:makeTranslucentFoliageMat(foliageMap,.38,0xf6ffe8),
  flowers:makeTranslucentFoliageMat(flowersMap,.34,0xffffff),
  pillar:new T.MeshStandardMaterial({color:0xedf5ff,roughness:.36,metalness:.14}),
  pillarGold:new T.MeshStandardMaterial({color:0xffb526,roughness:.24,metalness:.72,emissive:0x6e3500}),
  pillarCyan:flat(0x52ffff)
 }
 return sceneryMats
}

function instBatcher(parent){
 const buckets=new Map(),dummy=new T.Object3D()
 function add(geo,mat,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
  let key=geo.uuid+':'+mat.uuid
  if(!buckets.has(key))buckets.set(key,{geo,mat,items:[]})
  dummy.position.set(x,y,z);dummy.scale.set(w,h,d)
  dummy.rotation.set(rx,ry,rz);dummy.updateMatrix()
  buckets.get(key).items.push([dummy.matrix.clone(),color])
 }
 function flush(){
  for(const {geo,mat,items} of buckets.values()){
   const o=new T.InstancedMesh(geo,mat,items.length)
   items.forEach(([m,c],i)=>{o.setMatrixAt(i,m);if(c!==null)o.setColorAt(i,new C(c))})
   o.castShadow=false;o.receiveShadow=false
   parent.add(o)
  }
 }
 return {add,flush}
}

const sakuraTints=[0xffffff,0xffecf4,0xffd9eb,0xfff2f7]
const limeTints=[0xffffff,0xf4ffe0,0xe6ffd2,0xffffe4]
const cliffTints=[0xffffff,0xf6e6e8,0xffefe8,0xe8d5e4]

function buildFlowerVerge(parent,at,part,canyon,mat){
 // Continuous double-crossed alpha-cutout wildflower & grass ribbons hugging track guardrails!
 const pts=[],nrms=[],uvs=[],idx=[]
 let vCount=0
 for(const side of [-1,1]){
  for(const [dxOff,tilt,hScale] of [[.18,.18,1.15],[.58,-.12,.92]]){
   let inRun=false,runU=0
   for(let d=0;d<=300;d+=3.2){
    const skip=canyon&&d>=40&&d<=260||Math.sin(d*.047+side+part.i)>.62
    if(skip){inRun=false;continue}
    const w=part.k==='E'?5+smooth(d/230)*3:5
    const xBase=side*(w+.34+dxOff)
    const p0=at(part.start+d,xBase,.04)
    const p1=at(part.start+d,xBase+side*tilt,1.35*hScale)
    pts.push(p0.x,p0.y,p0.z,p1.x,p1.y,p1.z)
    nrms.push(0,1,0,0,1,0)
    uvs.push(runU,0,runU,1)
    if(inRun){
     idx.push(vCount-2,vCount-1,vCount,vCount-1,vCount+1,vCount)
    }
    vCount+=2;runU+=.78;inRun=true
   }
  }
 }
 if(!idx.length)return
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(nrms,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
 g.setIndex(idx)
 mesh(parent,g,mat)
}

function nature(parent,id,part,water,at){
 const M=getSceneryMats()
 const {add,flush}=instBatcher(parent),rand=randomStream(part.i*7919+id*317+909)
 const biome=biomeAt(id,part.start),canyon=!!part.gap
 const mist=[]
 function tree(x,y,z,h,far=false){
  const isSakura=rand()<(biome===2?.95:.65)
  const canopyMat=isSakura?M.sakura:M.foliage
  const tints=isSakura?sakuraTints:limeTints
  const lean=rand()*.24-.12
  add(barkGeo,M.bark,0x4c2132,x,y+h*.26,z,h*.095,h*.62,h*.09,lean,rand()*TAU,.14)
  const branches=far?3:4
  for(let b=0;b<branches;b++){
   const a=b*2.15+z*.3+rand()*.4,rad=b===branches-1?.10:.38
   const dx=Math.cos(a)*rad,dz=Math.sin(a)*rad
   add(barkGeo,M.bark,0x5a2838,x+dx*h*.38,y+.50*h,z+dz*h*.38,h*.052,h*.48,h*.05,Math.atan2(dz,.42),0,-Math.atan2(dx,.42))
   const clusters=far?2:4
   for(let j=0;j<clusters;j++){
    const u=rand(),size=h*(.52+rand()*.32)
    add(foliageStarGeo,canopyMat,tints[Math.floor(u*tints.length)],
     x+(dx+(rand()-.5)*.46)*h,
     y+h*((b===branches-1?.90:.66)+u*.26),
     z+(dz+(rand()-.5)*.44)*h,
     size,size*.82,size,
     (rand()-.5)*.35,rand()*TAU,(rand()-.5)*.35)
   }
  }
 }
 function island(x,y,z,r,side,far){
  const angle=rand()*TAU
  // Smooth Blender-textured stratified cliff body (3 organic overlapping tiers)
  for(let j=0;j<3;j++){
   const rad=r*(1.02-j*.16),ht=r*(1.25+j*.35)
   add(cliffGeo,M.cliff,cliffTints[(j+Math.floor(rand()*4))%4],x,y-(j+.48)*r*1.12,z,rad,ht,rad,0,angle+j*.7)
  }
  // Sculpted cliff buttresses around the perimeter
  const buttresses=far?5:9
  for(let j=0;j<buttresses;j++){
   const a=j*TAU/buttresses+rand()*.2,len=r*(1.4+rand()*1.9)
   const px=x+r*.82*Math.cos(a),pz=z+r*.82*Math.sin(a)
   add(rockButtressGeo,M.cliff,cliffTints[j%4],px,y-len*.45-r*.08,pz,r*(.32+rand()*.12),len,r*(.34+rand()*.12),.04,a,.03)
   if(j%3===0&&!far)tree(px,y+r*.02,pz,r*(.26+rand()*.28))
  }
  // Lush sunlit Blender-textured meadow cushion cap
  const grassTint=biome===4?0xffcc66:0xffffff
  add(meadowGeo,M.grass,grassTint,x,y-r*.02,z,r*1.12,r*.42,r*1.12,0,angle)
  for(let j=0;j<(far?3:7);j++){
   tree(x+(rand()-.5)*r*1.32,y+r*.12,z+(rand()-.5)*r*1.32,r*(.28+rand()*.36),far)
  }
  if(far||canyon||rand()>.14){
   const height=Math.max(96,r*5.2),width=r*(.38+rand()*.56)
   const a=-side*.86
   const wx=x+r*1.08*Math.sin(a),wz=z+r*1.08*Math.cos(a)
   const fall=mesh(parent,new T.PlaneGeometry(width,height,12,14),water,wx,y-height/2,wz)
   fall.rotation.y=a
   const pos=fall.geometry.attributes.position
   for(let j=0;j<pos.count;j++){
    const t=1-(j%13)/12
    pos.setZ(j,-t*t*1.45+(1-Math.exp(-Math.floor(j/13)*2))*r*.2)
   }
   for(let j=0;j<2;j++)mist.push(glow(parent,wx+rand()*6,y-height*.70,wz,30+rand()*12,0xb4f0ff))
  }
 }
 for(const side of [-1,1]){
  for(let j=0;j<3;j++){
   const s=part.start+j*55+rand()*25,p=centre(id,s)
   const r=11+rand()*13,offset=canyon?20:23
   const y=canyon?centre(id,part.start).y+rand()*23-12:p.y+(rand()-.54)*30
   island(p.x+side*(r+offset+rand()*12),y,(part.start-s)*UNIT,r,side,false)
   island(side*(106+rand()*64),p.y+rand()*66-33,(part.start-s)*UNIT,29+rand()*24,side,true)
  }
 }
 buildFlowerVerge(parent,at,part,canyon,M.flowers)
 if(biome===6||biome===7||biome===1){
  for(const side of [-1,1]){
   const p=at(part.start+154,side*19,-8)
   add(prism,M.pillar,null,p.x,p.y,p.z,2.6,41,2.6)
   add(prism,M.pillarGold,null,p.x,p.y+21,p.z,1.9,2.1,1.9)
   add(cube,M.pillarCyan,null,p.x,p.y+8,p.z+2.24,.47,21,.5)
  }
 }
 if(canyon&&'DH'.includes(part.k)){
  const p=at(part.start+169,0,-31)
  for(let i=0;i<7;i++){
   const rainbow=mesh(parent,new T.TorusGeometry(32-i*.54,.44,6,64,Math.PI),flat([0xff5560,0xff9a42,0xffed44,0x60ff93,0x65dcff,0x528fff,0xe658ff][i],{transparent:true,opacity:.34,depthWrite:false}),p.x,p.y,p.z)
   rainbow.rotation.y=.2
  }
 }
 flush()
 return t=>mist.forEach((o,i)=>{o.material.opacity=.07+Math.sin(t*2+i)*.03})
}

function wildlife(scene){
 const petals=new T.InstancedMesh(petalGeo,flat(0xff8ec2,{side:T.DoubleSide}),420),dummy=new T.Object3D()
 petals.frustumCulled=false;scene.add(petals)
 const mantaMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.08,side:T.DoubleSide})
 const gliders=[]
 for(let i=0;i<5;i++){
  const o=put(scene,new T.Group())
  const wingMesh=mesh(o,mantaWingGeo,mantaMat)
  // Twin trailing tail streamers matching reference video gliders
  const tails=[]
  for(const side of [-1,1]){
   const tail=mesh(o,rod,flat(0xff6b38),side*.32,.04,1.6,.028,1.9,.028)
   tail.rotation.x=Math.PI/2
   tails.push(tail)
  }
  gliders.push({o,wingMesh,tails})
 }
 return (g,t,p)=>{
  petals.count=g.id===2?420:210
  for(let i=0;i<petals.count;i++){
   dummy.position.set(p.x+Math.sin(i*415+t*.44)*17,p.y+12-((i*5.17+t*1.58)%23),p.z+4-((i*9.413-t*3+5e6)%45))
   dummy.scale.set(.12,.09,.08)
   dummy.rotation.set(i+t*5,i+t*2.4,i+t*3.1);dummy.updateMatrix();petals.setMatrixAt(i,dummy.matrix)
  }
  petals.instanceMatrix.needsUpdate=true
  gliders.forEach(({o,wingMesh,tails},i)=>{
   o.visible=i<(g.id===3?5:3)
   const a=t*.32+i*2.73
   o.position.set(p.x+Math.sin(a)*29,p.y+Math.cos(a*2)*5+3,p.z-16-i*12+Math.sin(a)*7)
   o.rotation.set(Math.sin(a*2)*.08,-Math.cos(a),Math.sin(a)*.36)
   wingMesh.scale.y=1+Math.sin(a*6.5)*.18
   tails.forEach((tl,k)=>tl.rotation.z=Math.sin(a*9+k)*.16)
  })
 }
}
