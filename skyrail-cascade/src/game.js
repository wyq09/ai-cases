function makePostPipeline(renderer){
 const isWebGL2=renderer.capabilities.isWebGL2
 const fsQuadGeo=new T.PlaneGeometry(2,2)
 const postCam=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const postScene=new T.Scene()
 const quad=new T.Mesh(fsQuadGeo)
 postScene.add(quad)

 const vtx=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
 const extractMat=new T.ShaderMaterial({
  uniforms:{tDiffuse:{value:null},threshold:{value:1.08}},
  vertexShader:vtx,depthTest:false,depthWrite:false,
  fragmentShader:`varying vec2 vUv;uniform sampler2D tDiffuse;uniform float threshold;
  void main(){
   vec3 c=texture2D(tDiffuse,vUv).rgb;
   float l=dot(c,vec3(.2126,.7152,.0722));
   float k=smoothstep(threshold,threshold+.55,l);
   gl_FragColor=vec4(c*k,1.);
  }`
 })
 const blurMat=new T.ShaderMaterial({
  uniforms:{tDiffuse:{value:null},dir:{value:new T.Vector2(1,0)}},
  vertexShader:vtx,depthTest:false,depthWrite:false,
  fragmentShader:`varying vec2 vUv;uniform sampler2D tDiffuse;uniform vec2 dir;
  void main(){
   vec3 sum=texture2D(tDiffuse,vUv).rgb*.227027;
   sum+=texture2D(tDiffuse,vUv+dir*1.3846).rgb*.316216;
   sum+=texture2D(tDiffuse,vUv-dir*1.3846).rgb*.316216;
   sum+=texture2D(tDiffuse,vUv+dir*3.2307).rgb*.070270;
   sum+=texture2D(tDiffuse,vUv-dir*3.2307).rgb*.070270;
   gl_FragColor=vec4(sum,1.);
  }`
 })
 const compMat=new T.ShaderMaterial({
  uniforms:{tScene:{value:null},tBloom:{value:null},texel:{value:new T.Vector2(1/1280,1/720)},exposure:{value:1.06},bloomStrength:{value:.34}},
  vertexShader:vtx,depthTest:false,depthWrite:false,
  fragmentShader:`varying vec2 vUv;uniform sampler2D tScene,tBloom;uniform vec2 texel;uniform float exposure,bloomStrength;
  vec3 aces(vec3 x){
   const float a=2.51,b=.03,c=2.43,d=.59,e=.14;
   return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.,1.);
  }
  void main(){
   vec3 c=texture2D(tScene,vUv).rgb;
   // Subtle cinema clarity micro-sharpen on crisp edges
   vec3 n=texture2D(tScene,vUv+vec2(0.,texel.y)).rgb;
   vec3 s=texture2D(tScene,vUv-vec2(0.,texel.y)).rgb;
   vec3 e=texture2D(tScene,vUv+vec2(texel.x,0.)).rgb;
   vec3 w=texture2D(tScene,vUv-vec2(texel.x,0.)).rgb;
   vec3 sharp=c+(c-(n+s+e+w)*.25)*.22;
   sharp=max(sharp,vec3(0.));
   vec3 b=texture2D(tBloom,vUv).rgb;
   vec3 hdr=(sharp+b*bloomStrength)*exposure;
   vec3 col=aces(hdr);
   // Vibrant Nintendo/Sonic daylight saturation pop
   float lum=dot(col,vec3(.2126,.7152,.0722));
   col=clamp(mix(vec3(lum),col,1.08),0.,1.);
   gl_FragColor=vec4(pow(col,vec3(1./2.2)),1.);
  }`
 })

 const rtOpts={type:isWebGL2?T.HalfFloatType:T.UnsignedByteType,minFilter:T.LinearFilter,magFilter:T.LinearFilter}
 const sceneRT=new T.WebGLRenderTarget(1,1,{...rtOpts,samples:isWebGL2?4:0})
 const bloomA=new T.WebGLRenderTarget(1,1,rtOpts)
 const bloomB=new T.WebGLRenderTarget(1,1,rtOpts)
 const reflRT=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter})

 return {
  sceneRT,reflRT,
  resize(pw,ph){
   sceneRT.setSize(pw,ph)
   const bw=Math.max(1,pw>>2),bh=Math.max(1,ph>>2)
   bloomA.setSize(bw,bh);bloomB.setSize(bw,bh)
   reflRT.setSize(Math.max(1,Math.round(pw*.52)),Math.max(1,Math.round(ph*.52)))
   compMat.uniforms.texel.value.set(1/Math.max(1,pw),1/Math.max(1,ph))
  },
  composite(pw,ph){
   const bw=Math.max(1,pw>>2),bh=Math.max(1,ph>>2)
   quad.material=extractMat;extractMat.uniforms.tDiffuse.value=sceneRT.texture
   renderer.setRenderTarget(bloomA);renderer.render(postScene,postCam)
   quad.material=blurMat;blurMat.uniforms.tDiffuse.value=bloomA.texture;blurMat.uniforms.dir.value.set(1.3/bw,0)
   renderer.setRenderTarget(bloomB);renderer.render(postScene,postCam)
   blurMat.uniforms.tDiffuse.value=bloomB.texture;blurMat.uniforms.dir.value.set(0,1.3/bh)
   renderer.setRenderTarget(bloomA);renderer.render(postScene,postCam)
   quad.material=compMat;compMat.uniforms.tScene.value=sceneRT.texture;compMat.uniforms.tBloom.value=bloomA.texture
   renderer.setRenderTarget(null);renderer.render(postScene,postCam)
  }
 }
}

const biasMatrix=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1)
function reflectPoint(pt,planePoint,planeNormal){
 const d=pt.clone().sub(planePoint).dot(planeNormal)
 return pt.clone().addScaledVector(planeNormal,-2*d)
}
function reflectDir(dir,planeNormal){
 return dir.clone().addScaledVector(planeNormal,-2*dir.dot(planeNormal))
}

function renderer3d(){
 const renderer=new T.WebGLRenderer({canvas:$('view'),antialias:true,powerPreference:'high-performance'})
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(63,1,.12,680)
 const reflCam=new T.PerspectiveCamera(63,1,.12,680)
 // Crisp aerial blue perspective (less milky washout so cliffs & waterfalls stay razor-sharp!)
 scene.fog=new T.FogExp2(0x88d4ff,.00235)
 const sky=atmosphere(scene,renderer)
 const post=makePostPipeline(renderer)
 scene.add(new T.HemisphereLight(0xf6fbff,0x924a78,1.18))
 const sun=put(scene,new T.DirectionalLight(0xfff1d0,2.75),-50,86,33)
 sun.castShadow=true
 sun.shadow.mapSize.set(2048,2048)
 sun.shadow.camera.near=5;sun.shadow.camera.far=210
 const d=48
 sun.shadow.camera.left=-d;sun.shadow.camera.right=d;sun.shadow.camera.top=d;sun.shadow.camera.bottom=-d
 sun.shadow.bias=-.0005;sun.shadow.normalBias=.04
 scene.add(sun.target)

 const rover=makeRover(scene),life=wildlife(scene),fx=effects(scene),sections=new Map()
 let quality=1,origin=0,shake=0,angle=new T.Quaternion(),offset=new V(),velocity=new V(),snap=true
 let pixelW=1,pixelH=1
 function resize(){
  const mode=book.quality||'AUTO'
  const ratio=mode==='ECO'?Math.min(devicePixelRatio,1.15):mode==='HIGH'?Math.min(devicePixelRatio,2):Math.min(devicePixelRatio,2)*quality
  renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight,false)
  pixelW=Math.max(1,Math.round(innerWidth*ratio));pixelH=Math.max(1,Math.round(innerHeight*ratio))
  post.resize(pixelW,pixelH)
  cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()
 }
 resize()
 function reset(){
  sections.forEach(v=>v.dispose());sections.clear()
  snap=true;shake=0;fx.reset();velocity.setScalar(0)
 }
 const clipPlane=new T.Plane()
 const reflMat=new T.Matrix4()
 function render(g,t,dt,title){
  const base=Math.floor(g.s/300)*300
  if(origin!==base){origin=base;fx.reset()}
  for(const [i,v] of sections)if(!g.chunks.has(i)){v.dispose();sections.delete(i)}
  for(const [i,part] of g.chunks){
   if(!sections.has(i))sections.set(i,section(scene,g.id,part,sky))
   const v=sections.get(i);v.root.position.z=(origin-part.start)*UNIT
   v.root.visible=part.start+300>=g.s-34&&part.start<g.s+482
   if(v.root.visible)v.update(g,t)
  }
  const f=frame(g.id,g.s),q=orientation(f),p=position(f,origin,g.x,g.y)
  rover(g,t,snap?0:dt,p,q);life(g,t,p)
  // Follow-player crisp directional shadows
  sun.target.position.copy(p)
  sun.position.set(p.x-42,p.y+72,p.z+28)
  sun.target.updateMatrixWorld()

  const portrait=cam.aspect<.8
  const look=frame(g.id,g.s+(g.dive?10:4))
  const rot=orientation({...look,bank:look.bank*.58-g.vx*.004})
  angle.slerp(rot,snap?1:1-Math.exp(-dt*12))
  const target=new V(title?Math.sin(t*.37)*.69:-g.vx*.052,
   (title?2.69:3.91)+(g.dive?1:0)-(g.air&&!g.dive?g.y*.48:0),
   (title?6.32:7.98)+(g.dive?1.08:0)+(portrait?2.45:0))
  if(snap)offset.copy(target)
  for(let remaining=dt;remaining>0;remaining-=.01){
   const h=Math.min(.01,remaining)
   velocity.addScaledVector(target.clone().sub(offset),150*h).multiplyScalar(Math.exp(-20*h))
   offset.addScaledVector(velocity,h)
  }
  cam.position.copy(offset).applyQuaternion(angle).add(p)
  if(g.actions.some(a=>['hit','pad','boost','hoop','sun'].includes(a)))shake=.13
  shake*=Math.exp(-dt*8)
  cam.position.y+=shake*Math.sin(t*152)
  cam.up.set(0,1,0).applyQuaternion(angle)
  const aim=new V(0,title?1.37:1.6,-8).applyQuaternion(angle).add(p)
  cam.lookAt(aim)
  const fov=title?57:62+14*clamp((g.speed-260)/120)+(portrait?7:0)
  cam.fov=mix(cam.fov,fov,snap?1:1-Math.exp(-dt*7))
  if(title)cam.setViewOffset(innerWidth,innerHeight,portrait?0:-innerWidth*.166,portrait?innerHeight*.105:0,innerWidth,innerHeight)
  else cam.clearViewOffset()
  cam.updateProjectionMatrix();cam.updateMatrixWorld()

  sky.update(g,t,cam);fx.update(g,dt,p.clone().add(new V(0,.84,0)),q)
  sun.color.setHex(0xfff1d4).lerp(scene.fog.color,.08)

  const eco=book.quality==='ECO'
  // 1. Real-time planar mirror reflection on the glossy silver track (disabled only in ECO or mid-canyon dive)
  if(!eco&&!g.dive){
   const trackPt=position(f,origin,0,.02)
   const trackUp=new V(0,1,0).applyQuaternion(q).normalize()
   const rPos=reflectPoint(cam.position,trackPt,trackUp)
   const rAim=reflectPoint(aim,trackPt,trackUp)
   const rUp=reflectDir(cam.up,trackUp)
   reflCam.fov=cam.fov;reflCam.aspect=cam.aspect;reflCam.near=cam.near;reflCam.far=cam.far
   if(title)reflCam.setViewOffset(innerWidth,innerHeight,portrait?0:-innerWidth*.166,portrait?innerHeight*.105:0,innerWidth,innerHeight)
   else reflCam.clearViewOffset()
   reflCam.position.copy(rPos);reflCam.up.copy(rUp);reflCam.lookAt(rAim)
   reflCam.updateMatrixWorld();reflCam.updateProjectionMatrix()
   reflMat.copy(biasMatrix).multiply(reflCam.projectionMatrix).multiply(reflCam.matrixWorldInverse)
   sky.uniforms.uReflMap.value=post.reflRT.texture
   sky.uniforms.uReflMatrix.value.copy(reflMat)
   sky.uniforms.uReflStrength.value=.72

   // Clip geometry underneath the road deck so viaduct columns don't bleed into reflection
   clipPlane.setFromNormalAndCoplanarPoint(trackUp,trackPt.clone().addScaledVector(trackUp,-.15))
   const prevShadows=renderer.shadowMap.enabled
   renderer.shadowMap.enabled=false
   renderer.clippingPlanes=[clipPlane]
   sky.deck.visible=false
   sky.sky.position.copy(reflCam.position)
   renderer.toneMapping=T.NoToneMapping
   renderer.setRenderTarget(post.reflRT)
   renderer.render(scene,reflCam)
   sky.deck.visible=true
   sky.sky.position.copy(cam.position)
   renderer.clippingPlanes=[]
   renderer.shadowMap.enabled=prevShadows
  }else{
   sky.uniforms.uReflStrength.value=0
  }

  // 2. Main crisp HDR MSAA render + selective cinema bloom & ACES contrast pass
  if(!eco){
   renderer.toneMapping=T.NoToneMapping
   renderer.setRenderTarget(post.sceneRT)
   renderer.render(scene,cam)
   post.composite(pixelW,pixelH)
  }else{
   renderer.toneMapping=T.ACESFilmicToneMapping
   renderer.setRenderTarget(null)
   renderer.render(scene,cam)
  }
  snap=false
 }
 return {resize,render,reset,stats:renderer.info,adapt(fps){
  if(book.quality&&book.quality!=='AUTO')return
  const q=clamp(quality+(fps<38?-.10:fps>56?.05:0),.75,1)
  if(q!==quality){quality=q;resize()}
 }}
}
