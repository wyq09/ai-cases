// Original 132 BPM score. All voices share the audio clock.
function synthesizer(){
 let ctx,master,music,hum,motor,noise,next,beat=0
 function unlock(){
  if(!window.AudioContext)return
  if(ctx){if(ctx.state==='suspended')ctx.resume();return}
  ctx=new AudioContext()
  master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination)
  music=ctx.createBiquadFilter();music.frequency.value=1200;music.connect(master)
  motor=ctx.createGain();motor.gain.value=0;motor.connect(master)
  hum=ctx.createOscillator();hum.type='triangle';hum.connect(motor);hum.start()
  noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
  let buf=noise.getChannelData(0)
  for(let i=0;i<buf.length;i++)buf[i]=Math.random()*2-1
  next=ctx.currentTime
 }
 function play(type,f,d,v,end=f,t=ctx.currentTime,out=master){
  const n=type==='noise'?ctx.createBufferSource():ctx.createOscillator(),gain=ctx.createGain()
  if(type==='noise')n.buffer=noise
  else{
   n.type=type;n.frequency.setValueAtTime(f,t)
   n.frequency.exponentialRampToValueAtTime(end,t+d)
  }
  gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(v,t+.009)
  gain.gain.exponentialRampToValueAtTime(.0001,t+d)
  n.connect(gain);gain.connect(out);n.start(t);n.stop(t+d+.01)
 }
 function sound(a,g){
  let t=ctx.currentTime
  if(a==='ring')play('sine',760+g.combo%13*48,.21,.115,1580+g.combo%13*50)
  if(a==='land'||a==='hit'){play('sine',181,.34,.29,39);play('noise',1,a==='hit'?.4:.08,.07)}
  if(a==='jump'||a==='launch')play('triangle',205,.35,.17,1110)
  if(['pad','boost','rail'].includes(a)){play('noise',1,.55,.09);play('sawtooth',70,.49,.09,370)}
  if(['split','finish','clean','hoop','sun'].includes(a)){
   if(a==='sun'||a==='hoop')play('sine',180,.94,.46,28)
   const chord=a==='finish'?[392,494,587,784,988,1175,1568]:[523,659,784,1046]
   chord.forEach((f,i)=>play('triangle',f,.57,.163,f,t+i*(a==='finish'?.125:.052)))
  }
 }
 function update(g,running,muted,finish){
  if(!ctx)return
  const t=ctx.currentTime
  master.gain.setTargetAtTime(muted||!running&&!finish?0:.53,t,.035)
  motor.gain.setTargetAtTime(running?.072:0,t,.05)
  hum.frequency.setTargetAtTime(g.speed*.48+Math.sin(t*23)*2,t,.04)
  if(!running||muted)return
  g.actions.forEach(a=>sound(a,g))
  music.frequency.setTargetAtTime(g.turbo||g.drive?4800:1190,t,.18)
  next=Math.max(next,t)
  while(next<t+.12){
   const b=beat%16,root=[146.83,174.61,130.81,196][Math.floor(beat/16)%4]
   const note=(type,f,d,v,end=f)=>play(type,f,d,v,end,next,music)
   if(b%4===0)note('sine',156,.28,.4,39)
   if(b%8===4)note('noise',1,.13,.115)
   if(b%2===0)note('noise',1,.045,.045)
   if(b%4===2||b===13)note('triangle',root*.5,.34,.29)
   if(b%8===2)for(let k of [1,1.5,2.25])note('sawtooth',root*k,.73,.041)
   if([1,4,6,9,10,14].includes(b))note('triangle',root*[2,3,4,4.5,3,2.5][[1,4,6,9,10,14].indexOf(b)],.31,.102)
   if(g.grinding){note('noise',1,.097,.083);note('sine',1700+Math.random()*900,.05,.04)}
   beat++;next+=60/132/4
  }
 }
 return {unlock,update}
}
