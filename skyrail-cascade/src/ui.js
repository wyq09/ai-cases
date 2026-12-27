const $=id=>document.getElementById(id)
const pad=n=>String(n).padStart(2,'0')
const clock=t=>Math.floor(t/60)+':'+pad(Math.floor(t%60))+'.'+String(Math.floor(t*1000)%1000).padStart(3,'0')
const saveKey='skyrail-cascade-v1'
let book={}
try{book=JSON.parse(localStorage.getItem(saveKey))||{}}catch{}
function save(){try{localStorage.setItem(saveKey,JSON.stringify(book))}catch{}}
function preferences(){
 $('mute').innerHTML='<svg viewBox="0 0 24 24"><path d="M2 9h4l6-5v16l-6-5H2Z"/><path d="'+(book.mute?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8m3-11q7 7 0 14')+'"/></svg>'
 $('quality').textContent=book.quality||'AUTO'
}
const btn=(id,text,primary=false)=>'<button data-action="'+id+'" class="'+(primary?'primary':'')+'">'+text+'</button>'
function screen(mode,g){
 const menu=$('menu'),playing=mode==='playing',title=mode==='title'
 $('hud').hidden=!playing;$('pause').hidden=!playing;$('quality').hidden=playing
 menu.hidden=playing;menu.className=title?'':'panel'
 preferences()
 if(playing){$('pop').textContent='';return}
 if(title){
  menu.innerHTML='<div id="title"><div class="kicker">天空滑道　/　'+pad(g.id+1)+'</div><h1>SKYRAIL<br><span>CASCADE</span></h1><div class="choose">'+
  btn('play','PLAY <span>开始飞驰　❯</span>',true)+btn('stages','STAGES <span>选择关卡　08</span>')+btn('endless','ENDLESS <span>无限模式　∞</span>')+'</div></div><div class="guide">A D　转向　　 SPACE　跳跃　　 SHIFT　加速　　 P　暂停</div>'
  return
 }
 const home=btn('home','主菜单')
 let body='',actions=home
 if(mode==='stages'){
  body='<h2>STAGE SELECT</h2><div class="cards">'+stages.map(({index:i,name,cn,color})=>
  '<button class="card" data-action="'+i+'" style="--accent:#'+color.toString(16).padStart(6,'0')+'"><b>'+pad(i+1)+'</b>'+name+'<small>'+cn+'　'+(book[i]?book[i].grade+' '+clock(book[i].time):'—')+'</small></button>').join('')+'</div>'
 }else if(mode==='paused'){
  body='<h2>PAUSED</h2>'+(stages[g.id]?.name||'ENDLESS CASCADE')+'　'+clock(g.time)+'<p>转向 A / D　·　跳跃 SPACE　·　加速 SHIFT</p>'
  actions=btn('resume','继续',true)+btn('restart','重试')+btn('tips','提示 '+(book.hideTips?'OFF':'ON'))+(g.id<0?btn('end','结算'):home)
 }else{
  if(g.id<0){
   body='<h2>ENDLESS CASCADE</h2><div class="summary">'+Math.floor(g.s)+' M　'+g.rings+' RINGS　×'+g.maxCombo+'</div><p>BEST DIST　'+(book.s||0)+' M　 /　BEST RINGS　'+(book.rings||0)+'　 /　MAX COMBO　'+(book.maxCombo||0)+'</p>'
  }else{
   const r=result(g)
   body='<h2>'+stages[g.id].name+'　'+r.grade+'</h2><div class="summary">'+clock(g.time)+'　·　'+g.score+' PTS<br>'+g.rings+' RINGS　'+Math.round(r.rate*100)+'%　 /　MAX ×'+g.maxCombo+'</div>'
   actions=(g.id<7?btn('next','NEXT　❯',true):'')+btn('endless','无限模式')+actions
  }
  actions+=btn('restart','重试')+btn('stages','选择关卡')
 }
 menu.innerHTML='<section>'+body+'<div class="actions">'+actions+'</div></section>'
}
function hud(g){
 $('rings').textContent=g.rings
 $('combo').textContent=g.combo?'×'+g.combo:''
 $('charge').style.width=g.boost+'%'
 $('boost').classList.toggle('full',g.boost>=99)
 $('timer').textContent=clock(g.time)
 $('sector').textContent=g.id<0?'SECTOR '+pad(1+Math.floor(g.s/900))+' · '+Math.floor(g.s)+' M':g.split===2&&g.id===0?'SUN ENGINE':stages[g.id].name
 const marks=$('progress').querySelectorAll('i')
 const segments=stages[g.id]?.plan.length||3
 for(let j=1;j<=2;j++)marks[j-1].style.left=100*Math.round(segments*j/3)/segments+'%'
 $('distance').style.width=(g.id<0?g.s%900/9:100*g.s/g.length)+'%'
 $('speed').textContent=Math.round(g.speed)
 $('velocity').style.width=g.speed/4+'%'
 const labels={rail:'RAIL BOOST!',sun:'SUN ENGINE!',hoop:'OVERDRIVE!',clean:'CLEAN JUMP!',hit:'IMPACT!',split:(g.id<0?'SECTOR ':'SPLIT ')+pad(g.split)+'　'+clock(g.time)}
 for(const action of g.actions)if(labels[action]){
  const pop=$('pop');pop.textContent=labels[action];pop.style.animation='none';void pop.offsetWidth;pop.style.animation='pop 1.24s both'
 }
 let tip=''
 if(!book.hideTips){
  const mobile=getComputedStyle($('touch')).display!=='none'
  if(g.s<94)tip=mobile?'拖动转向　·　上滑跳跃':'A / D　Steer　　SPACE　Jump'
  for(const part of g.chunks.values())for(const e of part.events){
   if(e.s<=g.s||e.s-g.s>104)continue
   if(e.type==='barrier'&&!g.grinding)tip=mobile?'前方路障　·　上滑跳跃':'Barrier ahead　·　SPACE to jump'
   if(e.type==='rail')tip=(e.x>0?'▶　':'◀　')+'Golden rail'
   if(e.type==='ramp')tip='The Drop　·　Ride the pink ramp'
   if(e.type==='hoop'&&g.dive)tip=mobile?'左右拖动穿环':'A / D　Steer through the hoop'
  }
 }
 $('hint').textContent=tip
}
