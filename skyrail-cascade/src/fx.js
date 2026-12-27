const solid=(color,metalness=.22,roughness=.32)=>new T.MeshStandardMaterial({color,metalness,roughness})
const flat=(color,props={})=>new T.MeshBasicMaterial({color,toneMapped:false,...props})
const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,28,18),rod=new T.CylinderGeometry(1,1,1,12)
function put(parent,obj,x=0,y=0,z=0){
 parent.add(obj);obj.position.set(x,y,z);return obj
}
function mesh(parent,geometry,mat,x,y,z,sx=1,sy=1,sz=1){
 const o=put(parent,new T.Mesh(geometry,mat),x,y,z);o.scale.set(sx,sy,sz);return o
}
const box=(p,m,x,y,z,w,h,d)=>mesh(p,cube,m,x,y,z,w,h,d)
function beam(p,m,a,b,r){
 const v=b.clone().sub(a),c=a.clone().lerp(b,.5)
 const o=mesh(p,rod,m,c.x,c.y,c.z,r,v.length(),r)
 o.quaternion.setFromUnitVectors(new V(0,1,0),v.normalize());return o
}
const glowMap=texture(128,128,c=>{
 const g=c.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'white');g.addColorStop(.21,'#ffffff97');g.addColorStop(1,'#ffffff00')
 c.fillStyle=g;c.fillRect(0,0,128,128)
})
function glow(p,x,y,z,size,color=0x32ecff){
 const o=put(p,new T.Sprite(new T.SpriteMaterial({color,map:glowMap,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})),x,y,z)
 o.scale.setScalar(size);return o
}
function effects(scene){
 const count=440,parts=[],dummy=new T.Object3D()
 const sparks=new T.InstancedMesh(cube,flat(0xffffff),count)
 sparks.frustumCulled=false;scene.add(sparks)
 const wave=mesh(scene,new T.TorusGeometry(1,.025,5,64),flat(0xffffff,{transparent:true,depthWrite:false}))
 wave.visible=false
 let cursor=0
 function burst(p,n,color,force){
  for(let i=0;i<n;i++){
   const v=new V(Math.random()-.5,Math.random()*.9,Math.random()*.6).multiplyScalar(force)
   parts[cursor]={p:p.clone(),life:.19+Math.random()*.4,v}
   sparks.setColorAt(cursor,new C(color));cursor=(cursor+1)%count
  }
  sparks.instanceColor.needsUpdate=true
 }
 return {reset(){parts.length=0;cursor=0;wave.visible=false},
 update(g,dt,p,q){
  for(let a of g.actions){
   if(['pad','boost','hoop','sun','finish'].includes(a)){
    wave.visible=true;wave.position.copy(p);wave.quaternion.copy(q);wave.scale.setScalar(.5);wave.material.opacity=1
    burst(p,44,0x44ffff,13)
   }
   if(a==='ring'||a==='hit'||a==='clean')burst(p,a==='ring'?9:38,a==='hit'?0xff5634:0xffd52b,7)
   if(a==='finish')for(const c of [0xff5490,0xffca00,0x35ffff])burst(p,99,c,26)
  }
  if(g.grinding||Math.random()<.24)burst(p.clone().add(new V(0,-.7,0)),g.grinding?8:1,0xffcc21,6)
  if(wave.visible){wave.scale.addScalar(dt*24);wave.material.opacity-=dt*2.3;if(wave.material.opacity<0)wave.visible=false}
  sparks.count=parts.length
  parts.forEach((a,i)=>{
   a.life-=dt;a.p.addScaledVector(a.v,dt);a.v.y-=dt*12
   dummy.position.copy(a.p);dummy.scale.set(.034,.034,.23).multiplyScalar(clamp(a.life*6))
   dummy.lookAt(a.p.clone().add(a.v));dummy.updateMatrix();sparks.setMatrixAt(i,dummy.matrix)
  })
  sparks.instanceMatrix.needsUpdate=true
 }}
}
