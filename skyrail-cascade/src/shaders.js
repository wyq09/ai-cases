const T=THREE,V=T.Vector3,C=T.Color
function texture(w,h,paint){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
 paint(canvas.getContext('2d'),w,h)
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
 return tex
}
const bakedCache=new Map(),bakedLoads=[]
function bakedTex(key,{srgb=true,repeat=true,anisotropy=8,rx=1,ry=1}={}){
 const cacheKey=key+':'+(srgb?1:0)+':'+(repeat?1:0)+':'+rx+':'+ry
 if(bakedCache.has(cacheKey))return bakedCache.get(cacheKey)
 const tex=new T.Texture()
 tex.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace
 tex.wrapS=tex.wrapT=repeat?T.RepeatWrapping:T.ClampToEdgeWrapping
 tex.repeat.set(rx,ry)
 tex.anisotropy=anisotropy
 tex.generateMipmaps=true
 tex.minFilter=T.LinearMipmapLinearFilter
 tex.magFilter=T.LinearFilter
 const src=window.__SKYRAIL_ASSETS__&&window.__SKYRAIL_ASSETS__[key]
 if(src){
  const img=new Image()
  const p=new Promise(resolve=>{
   img.onload=()=>{tex.image=img;tex.needsUpdate=true;resolve()}
   img.onerror=()=>resolve()
  })
  img.src=src
  bakedLoads.push(p)
 }
 bakedCache.set(cacheKey,tex)
 return tex
}
window.__SKYRAIL_ASSETS_READY__=()=>Promise.all(bakedLoads)

const palettes=[
 [0x0c49bf,0x2b92ff,0xaee6ff],[0x0b42bd,0x2e94ff,0xfff4d4],
 [0x504be2,0xff8fc4,0xffe8d2],[0x044078,0x09b8c8,0xcdfee0],
 [0x533394,0xff6d48,0xffd778],[0x11259c,0x1f76f5,0xc6e6ff],
 [0x461db2,0x8f7cff,0xffd7e8],[0x1b45a4,0x5cb6f8,0xffc774],
 [0x170d48,0x5c2fa6,0xff488a]]

function clouds(){
 const rand=randomStream(1216)
 const tex=texture(4096,1024,(c,w,h)=>{
  for(let i=0;i<64;i++){
   const x=rand()*w,y=438-rand()**2*360,r=28+rand()*94
   for(let j=0;j<52;j++){
    const a=rand()*2-1,b=rand()*(1-a*a),size=r*(.12+rand()*.37)
    const px=x+a*r*1.62,py=y-b*r*.88
    for(const off of [0,px<260?w:-w]){
     if(px+off<-size||px+off>w+size)continue
     const grad=c.createRadialGradient(px+off-size*.28,py-size*.48,0,px+off,py,size)
     grad.addColorStop(0,'#ffffff')
     grad.addColorStop(.55,b>.42?'#fffef8':'#e1ecff')
     grad.addColorStop(.82,b>.38?'#ecf4ff':'#93b0e6')
     grad.addColorStop(1,'#8fb2ea00')
     c.fillStyle=grad;c.fillRect(px+off-size,py-size,size*2,size*2)
    }
   }
  }
  c.save();c.translate(0,h);c.scale(1,-1);c.drawImage(c.canvas,0,0,w,h/2,0,0,w,h/2);c.restore()
 })
 tex.wrapS=T.RepeatWrapping
 tex.anisotropy=8
 return tex
}
function grainTexture(){
 const r=randomStream(893),n=256,data=new Uint8Array(n*n)
 for(let i=0;i<data.length;i++)data[i]=r()*256
 const tex=new T.DataTexture(data,n,n,T.RedFormat)
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;return tex
}
const grain=grainTexture()
const skyCode=`
 uniform sampler2D cloudMap,grain;
 uniform vec3 highColor,midColor,lowColor;
 uniform float clockTime;
 vec3 skyAt(vec3 d){
  float h=abs(d.y);
  vec3 c=mix(lowColor,midColor,smoothstep(0.,.17,h));
  c=mix(c,highColor,smoothstep(.08,.44,h));
  vec2 p=vec2(atan(d.x,-d.z)/6.283185+.5+clockTime*.001,.5+asin(clamp(d.y,-1.,1.))*.48);
  vec2 q=p*vec2(1.12,.32);
  vec2 wind=vec2(0.);
  float amp=.018;
  for(int i=0;i<4;i++){
    wind+=(vec2(texture2D(grain,q).r,texture2D(grain,q+.37).r)-.5)*amp;
    q*=2.16;amp*=.46;
  }
  vec4 cl=texture2D(cloudMap,p+wind*vec2(.28,1.));
  cl.rgb*=.95+.10*texture2D(grain,q*.22).r;
  c=mix(c,cl.rgb*(1.04+lowColor*.16),cl.a*smoothstep(.022,.125,h));
  float sun=max(0.,dot(d,normalize(vec3(-.63,.46,-1.))));
  return c+vec3(1.,.88,.58)*(.55*pow(sun,36.)+4.5*pow(sun,1200.));
 }`
const vert=`varying vec3 vWorld; varying vec2 vTex;
 void main(){vTex=uv;vec4 wp=modelMatrix*vec4(position,1.);vWorld=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}`
const endShader=`
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`
function atmosphere(scene,renderer){
 const maxAniso=Math.min(16,renderer.capabilities.getMaxAnisotropy())
 const dummyRefl=new T.DataTexture(new Uint8Array([180,215,255,255]),1,1,T.RGBAFormat)
 dummyRefl.needsUpdate=true
 const uniforms={
  grain:{value:grain},cloudMap:{value:clouds()},clockTime:{value:0},rider:{value:new V()},
  uReflMap:{value:dummyRefl},uReflMatrix:{value:new T.Matrix4()},uReflStrength:{value:0}
 }
 const keys=['highColor','midColor','lowColor']
 keys.forEach((key,i)=>uniforms[key]={value:new C(palettes[0][i])})
 const sky=new T.Mesh(new T.SphereGeometry(520,40,24),new T.ShaderMaterial({uniforms,side:T.BackSide,depthWrite:false,vertexShader:vert,
 fragmentShader:skyCode+`varying vec3 vWorld;
 void main(){gl_FragColor=vec4(skyAt(normalize(vWorld-cameraPosition)),1.);`+endShader}))
 sky.renderOrder=-10
 const env=new T.Scene();env.add(sky)
 const pmrem=new T.PMREMGenerator(renderer)
 scene.environment=pmrem.fromScene(env,0,.1,680).texture;pmrem.dispose()
 scene.environmentIntensity=.76;scene.add(sky)

 const deckNormal=bakedTex('trackNormal',{srgb:false,repeat:true,anisotropy:maxAniso,rx:1/3.33,ry:1/5.2})
 const deck=new T.MeshStandardMaterial({
  color:0xd2dce8,roughness:.18,metalness:.56,side:T.DoubleSide,
  normalMap:deckNormal,normalScale:new T.Vector2(.36,.36)
 })
 deck.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,uniforms)
  shader.vertexShader='varying vec2 roadUV;\nvarying vec4 vReflCoord;\nuniform mat4 uReflMatrix;\n'+shader.vertexShader
   .replace('#include <uv_vertex>','#include <uv_vertex>\nroadUV=uv;')
   .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvReflCoord=uReflMatrix*(modelMatrix*vec4(transformed,1.));')
  shader.fragmentShader=skyCode+'varying vec2 roadUV;varying vec4 vReflCoord;uniform vec3 rider;uniform sampler2D uReflMap;uniform float uReflStrength;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    vec2 tile=roadUV/vec2(3.33,5.2)+vec2(.5,0.);
    vec2 line=abs(fract(tile+.5)-.5)/max(fwidth(tile),vec2(.0001));
    float seam=1.-smoothstep(.0,1.25,min(line.x,line.y));
    float ndv=abs(dot(normal,normalize(vViewPosition)));
    float fr=pow(max(0.,1.-ndv),2.2);
    vec3 reflected=skyAt(ray);
    // Perspective-exact real-time planar mirror reflection of finish arch, pylons, cliffs & hero rover!
    if(uReflStrength>.01 && vReflCoord.w>.001){
      vec2 ruv=vReflCoord.xy/vReflCoord.w;
      ruv+=vec2(normal.x,normal.z)*.008;
      float inside=step(.002,ruv.x)*step(ruv.x,.998)*step(.002,ruv.y)*step(ruv.y,.998);
      vec3 planar=texture2D(uReflMap,clamp(ruv,vec2(.002),vec2(.998))).rgb;
      reflected=mix(reflected,planar,inside*uReflStrength);
    }
    // Crisp wet-lacquer skyway specular sheen + architectural panel seam shading
    float wetPatch=.84+.24*texture2D(grain,roadUV*vec2(.09,.035)).r;
    outgoingLight=mix(outgoingLight*.90,reflected*.96,clamp((.28+fr*.46)*wetPatch,.18,.78));
    outgoingLight*=1.-seam*.34;
    vec2 q=roadUV-rider.xy;q.y=mod(q.y+78.,156.)-78.;
    float fade=exp(-rider.z*1.3);
    outgoingLight*=1.-.82*exp(-dot(q,q)*.84)*fade;
    vec2 hull=(q+vec2(0.,1.55))*vec2(1.55,1.08);
    float mask=(1.-smoothstep(.4,1.22,length(hull)))*fade;
    outgoingLight=mix(outgoingLight,mix(vec3(.24,.038,.055),vec3(.04,.84,1.02),1.-smoothstep(.15,.52,length(hull))),mask*(.55-.25*uReflStrength));
    outgoingLight*=1.-.45*fade*exp(-16.*pow(abs(abs(q.x)-.78),2.)-abs(q.y+.52));
    outgoingLight+=vec3(.02,1.95,3.1)*exp(-6.5*pow(abs(abs(q.x)-.74),2.)-abs(q.y+1.38)*.69)*fade;
    outgoingLight+=vec3(0.,1.1,1.15)*exp(-q.x*q.x*5.2-abs(q.y+1.6)*1.9)*fade;
    #include <opaque_fragment>`)
 }
 const water=new T.ShaderMaterial({uniforms,transparent:true,side:T.DoubleSide,depthWrite:false,vertexShader:vert,
 fragmentShader:`varying vec2 vTex;varying vec3 vWorld;uniform float clockTime;
 void main(){
 float x=vTex.x,y=vTex.y+clockTime*.46;
 float a=sin(x*168.+sin(y*18.+x*16.))*.5+.5;
 float b=sin(x*42.+sin(y*9.)+sin(x*92.))*.5+.5;
 float foam=pow(a,7.)*(.38+.30*sin(y*58.+x*20.))+smoothstep(.955,1.,vTex.y)*1.25;
 vec3 col=mix(vec3(.006,.28,.48),vec3(.04,.90,1.22),b);
 col+=vec3(foam);
 gl_FragColor=vec4(mix(col,vec3(.38,.70,1.),smoothstep(115.,360.,distance(vWorld,cameraPosition))),(.78+.20*b)*smoothstep(.0,.25,vTex.y));
 `+endShader})
 return {deck,water,uniforms,sky,update(g,time,cam){
  sky.position.copy(cam.position)
  uniforms.clockTime.value=time;uniforms.rider.value.set(g.x,g.s%300*UNIT,g.y)
  let a=biomeAt(g.id,g.s),b=biomeAt(g.id,g.s+900),t=smooth((g.s%900-700)/200)
  keys.forEach((key,i)=>uniforms[key].value.setHex(palettes[a][i]).lerp(new C(palettes[b][i]),t))
  scene.fog.color.copy(uniforms.midColor.value).lerp(uniforms.lowColor.value,.28)
 }}
}
