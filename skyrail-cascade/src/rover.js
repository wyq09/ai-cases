function makeRover(scene){
 const root=put(scene,new T.Group()),body=put(root,new T.Group(),0,1.08,0)
 // High-gloss automotive clearcoat lacquer for razor-sharp specular highlights matching reference video!
 const red=new T.MeshPhysicalMaterial({color:0xf01c2d,metalness:.22,roughness:.14,clearcoat:1,clearcoatRoughness:.07,envMapIntensity:1.25})
 const pearl=new T.MeshPhysicalMaterial({color:0xf8fdff,metalness:.18,roughness:.16,clearcoat:1,clearcoatRoughness:.09,envMapIntensity:1.15})
 const gold=new T.MeshStandardMaterial({color:0xffb824,metalness:.82,roughness:.18,emissive:0x422000})
 const rubber=solid(0x131f34,.18,.62),steel=solid(0x425672,.78,.26)
 // HDR emissive cyan/white for cinema selective bloom glow
 const light=new T.MeshBasicMaterial({color:new C(0.18,2.15,2.45),toneMapped:false})
 const white=new T.MeshBasicMaterial({color:new C(1.9,2.2,2.4),toneMapped:false})
 const orb=new T.SphereGeometry(.62,48,32,0,TAU,0,Math.PI*.57)
 mesh(body,orb,red).castShadow=true
 mesh(body,new T.SphereGeometry(.62,48,22,0,TAU,Math.PI*.57,Math.PI*.43),pearl).castShadow=true
 mesh(body,new T.TorusGeometry(.604,.020,10,56),gold,0,-.133,0).rotation.x=Math.PI/2
 for(const side of [-1,1]){
  mesh(body,new T.TorusGeometry(.515,.014,8,48),pearl,side*.35,0,0).rotation.y=Math.PI/2
  beam(body,steel,new V(side*.5,0,0),new V(side*.9,.01,0),.075)
  const wing=mesh(body,sphere,pearl,side*1,.02,0,.38,.055,.15)
  wing.rotation.z=side*.13;wing.castShadow=true
  mesh(body,sphere,red,side*1.25,.055,0,.13,.052,.115)
 }
 const mast=put(body,new T.Group(),0,.58,0)
 beam(mast,rubber,new V(),new V(.045,.25,0),.019)
 mesh(mast,sphere,gold,.045,.25,0,.066,.066,.066)
 const eye=put(body,new T.Group(),0,.02,.558)
 for(const [radius,z,m] of [[.329,0,gold],[.295,.032,pearl],[.27,.067,rubber],[.225,.081,steel],[.205,.098,light],[.168,.11,rubber],[.082,.124,white]]){
  mesh(eye,rod,m,0,0,z,radius,.052,radius).rotation.x=Math.PI*.5
 }
 for(let i=0;i<18;i++){
  const a=i*TAU/18
  box(eye,light,Math.cos(a)*.13,Math.sin(a)*.13,.14,.036,.009,.01).rotation.z=a
 }
 const core=glow(eye,0,0,.19,.82)
 const pods=[]
 for(const side of [-1,1]){
  const pivot=put(root,new T.Group(),side*.25,.79,0)
  beam(pivot,steel,new V(),new V(side*.54,-.43,0),.106)
  beam(pivot,gold,new V(side*.24,-.19,0),new V(side*.31,-.25,0),.121)
  const foot=put(pivot,new T.Group(),side*.54,-.43,0)
  box(foot,steel,0,0,0,.39,.36,1.08).castShadow=true
  for(let i=-5;i<=5;i++)box(foot,rubber,0,.19,i*.109,.432,.085,.094)
  for(let i=-1;i<=1;i++){
   mesh(foot,rod,rubber,0,0,i*.367,.204,.46,.204).rotation.z=Math.PI/2
   mesh(foot,rod,gold,0,0,i*.367,.107,.47,.107).rotation.z=Math.PI/2
  }
  for(const [r,z,m] of [[.211,.52,steel],[.174,.6,gold],[.143,.65,rubber],[.124,.69,light],[.088,.72,white]])
   mesh(foot,rod,m,0,0,z,r,.09,r).rotation.x=Math.PI/2
  glow(foot,0,0,.8,.92)
  const jet=put(foot,new T.Group(),0,0,.76)
  for(const [r,color,opacity] of [[.048,new C(2.2,2.5,2.8),1],[.092,new C(0.15,2.0,2.5),.82],[.17,0x00baff,.36],[.28,0x1988ff,.19]]){
   const mat=new T.MeshBasicMaterial({color,transparent:true,opacity,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
   mesh(jet,new T.ConeGeometry(r,1,12),mat,0,0,.5).rotation.x=Math.PI/2
  }
  pods.push({side,pivot,foot,jet})
 }
 const cloth=texture(512,128,c=>{
  const grd=c.createLinearGradient(0,0,512,0)
  grd.addColorStop(0,'#009d9d');grd.addColorStop(.5,'#14c4c4');grd.addColorStop(1,'#18d8d0')
  c.fillStyle=grd;c.fillRect(0,0,512,128)
  c.fillStyle='#5afff6';c.fillRect(0,4,512,6);c.fillRect(0,118,512,6)
  c.fillStyle='white';c.beginPath();c.moveTo(229,17);c.lineTo(327,55);c.lineTo(373,34);c.lineTo(339,68);c.lineTo(370,94);c.lineTo(310,81);c.lineTo(264,113);c.lineTo(281,70);c.fill()
  c.fillStyle='#ffce48';c.fillRect(443,0,12,128);c.fillRect(497,0,15,128)
 })
 cloth.anisotropy=8
 const geo=new T.PlaneGeometry(1,1,32,8)
 const flag=mesh(body,geo,new T.MeshStandardMaterial({map:cloth,side:T.DoubleSide,roughness:.45,emissiveMap:cloth,emissive:0x2b5858}))
 flag.frustumCulled=false;flag.castShadow=true
 let spread=0,lag=0
 return function animate(g,t,dt,pos,rot){
  root.position.copy(pos);root.quaternion.copy(rot)
  lag=mix(lag,g.vx/11,1-Math.exp(-8*dt))
  spread=mix(spread,g.air?1:0,dt?1-Math.exp(-11*dt):1)
  body.position.y=1.08+.034*Math.sin(t*6)+spread*.08
  body.rotation.z=-lag*.33+g.stun*Math.sin(t*32)
  mast.rotation.x=.23+.14*Math.sin(t*14)
  core.scale.setScalar(.80+.11*Math.sin(t*9)+(g.drive||g.turbo?.36:0))
  root.visible=!g.inv||Math.cos(t*41)>-.5
  for(const {side,pivot,foot,jet} of pods){
   pivot.rotation.z=side*.23*spread
   pivot.position.y=.79-.33*spread
   foot.rotation.x=.22*spread
   jet.scale.z=(4.4+spread*2+(g.turbo||g.drive?2.0:0))*(.95+.06*Math.sin(t*37))
  }
  const attr=geo.attributes.position
  for(let i=0;i<attr.count;i++){
   const u=i%33/32,v=Math.floor(i/33)/8-.5
   const h=u-Math.max(0,u-.81)*(1-Math.abs(v)*2)*.61
   const wave=t*8-h*8
   attr.setXYZ(i,.03+h*(2.27-.67*lag)+Math.sin(wave)*h*.12,
    .37+.45*Math.sin(h*2.5)+h*.23*Math.sin(wave)-v*(.13+.34*h),
    .48+h*.79+.12*Math.sin(wave)+v*.17)
  }
  attr.needsUpdate=true;geo.computeVertexNormals()
 }
}
