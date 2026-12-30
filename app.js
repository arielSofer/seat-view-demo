import {installTouch} from './touch.js'
import {venues,venue,show} from './venues.js'
import * as T from './three.js'
import {eye,view,tiers,available,example,singer} from './geometry.js'
await document.fonts.load('900 120px Heebo')
const {camera,renderer,roof,highlight,clearSeats,render,focus,resize:setSize}=await import('./world.js?v=438d3d70b0')
const $=q=>document.querySelector(q),v=p=>new T.Vector3(...p)
const selector=$('#venue')
selector.replaceChildren(...venues.map(v=>new Option(v.name+' · '+v.city,v.id,v===venue,v===venue)))
selector.onchange=()=>location.assign('?venue='+selector.value)
window.addEventListener('pageshow',()=>{selector.value=venue.id})
document.title='מור רביעי • '+venue.name
$('header strong').textContent='LIVE IN '+venue.english
if(venue.source){
 const a=document.createElement('a')
 a.href=venue.source;a.target='_blank';a.textContent='מפת הישיבה הרשמית'
 $('#source').replaceChildren(venue.description+' ',a)
}
if(show){
 document.body.dataset.real='yes'
 $('h1').textContent=show.title
 document.title=show.title+' • '+venue.name
 $('#showDate').textContent=venue.name+' · '+new Date(show.date).toLocaleString('he-IL',{timeZone:'Asia/Jerusalem',dateStyle:'short',...(!show.past&&{timeStyle:'short'})})+(show.past?' · התקיימה':'')+' · הדמיה בלבד'
 $('header strong').textContent='הדמיית אולם'
}
if(document.referrer.startsWith(location.origin+'/')&&document.referrer!==location.href){
 const ref=new URL(document.referrer)
 if(ref.pathname==='/index.html'||(ref.pathname==='/'&&!ref.searchParams.has('venue')))$('#catalog').href=ref.href
}
if(show)$('#catalog').href=$('#catalog').href.includes('?')?$('#catalog').href:'index.html?kind=3d'
const state={mode:'sky',section:null,seat:null,hover:null,flight:null,tour:null}
const tip=$('#tip'),hint=$('aside'),card=$('article'),labels=$('#labels'),canvas=$('canvas')
const money=p=>'₪'+p
const pair=s=>[s.num,s.pair.num].sort((a,b)=>a-b).join('–')
const compact=()=>innerWidth<760
const resetView=installTouch(canvas,camera,state,layout)
function pose(){
 const {mode,section:s,seat}=state
 const ratio=innerWidth/innerHeight,extra=Math.max(1,.90/ratio)
 let pos,aim,fov=48
 if(mode==='sky'){
  pos=v([35,92,83]).multiplyScalar(extra*venue.scale);aim=v([0,6,6])
 }else if(mode==='section'){
  const [x,y,z]=s.center
  const width=s.lines?Math.max(...s.lines.map(l=>l.length))+2:s.level===2?18:Math.max(...s.seats.map(t=>t.num))*.54+2
  const dist=Math.max(s.level===2?7:s.lines?15:20,width/ratio*1.36)
  aim=v([x,y+.6,z]);pos=aim.clone().add(v([-Math.sin(s.angle)*.51,.86,-Math.cos(s.angle)*.51]).multiplyScalar(dist))
  if(s.level===2)pos=aim.clone().add(v([0,.87, .5]).multiplyScalar(dist))
 }else{
  pos=v(eye(seat));aim=v([0,compact()?1.4:4.4,singer[2]-2])
  fov=(s.level===2?68:46)+(compact()?25:0)
 }
 const cam=new T.PerspectiveCamera();cam.position.copy(pos);cam.lookAt(aim)
 return {pos,q:cam.quaternion,fov}
}
// Slow devices step down to fewer pixels.
let quality=2,slow=0,lastFrame=0
function pace(now){
 const d=now-lastFrame;lastFrame=now
 if(d>48&&d<1000&&!state.flight)slow++;else slow=Math.max(0,slow-2)
 if(slow>24&&quality>1){quality=Math.max(1,quality*.8);slow=0;setSize(quality)}
}
function resize(){
 resetView();setSize(quality=Math.min(quality,2,devicePixelRatio))
 camera.aspect=innerWidth/innerHeight
 const p=pose();camera.position.copy(p.pos);camera.quaternion.copy(p.q);camera.fov=p.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
 state.flight=null;update(1);layout()
}
function project(p){
 const q=v(p).project(camera);return [(q.x+1)*innerWidth/2,(1-q.y)*innerHeight/2]
}
function layout(){
 labels.hidden=state.mode!=='sky'||!!state.flight
 if(labels.hidden)return
 for(const s of available){
  const [x,y]=project(s.center);s.tag.style.left=x+'px';s.tag.style.top=y+'px'
 }
}
function hover(obj,x,y){
 if(state.hover!==obj){
  highlight(state.hover,false);highlight(obj,true);state.hover=obj
  canvas.style.cursor=obj?'pointer':'default'
  if(show){
   tip.textContent=obj?(obj.section?'שורה '+obj.row+' · מושבים '+pair(obj):obj.label)+' · הדמיה':''
  }else tip.innerHTML=obj?'<b style="--c:'+ (obj.section||obj).color+'">'+money((obj.section||obj).price)+'</b><span>'+(obj.section?'שורה '+obj.row+'<br>מושבים '+pair(obj):obj.label+'<br>'+obj.left+' מושבים פנויים')+'</span>':''
 }
 if(obj){
  tip.style.left=Math.max(5,Math.min(innerWidth-tip.offsetWidth-6,x+20))+'px'
  tip.style.top=Math.max(5,Math.min(innerHeight-tip.offsetHeight-6,y-tip.offsetHeight-12))+'px'
 }
}
function go(mode,section=null,seat=null,duration=1150){
 resetView();hover(null)
 const previous=state.mode
 Object.assign(state,{mode,section,seat})
 const end=pose()
 state.flight=mode==='ticket'||matchMedia('(prefers-reduced-motion:reduce)').matches?null:{
  from:camera.position.clone(),q:camera.quaternion.clone(),fov:camera.fov,end,start:performance.now(),duration,previous}
 if(!state.flight){camera.position.copy(end.pos);camera.quaternion.copy(end.q);camera.fov=end.fov;camera.updateProjectionMatrix()}
 update(state.flight?0:1);ui()
}
function update(p){
 const {section:s,seat,mode}=state
 roof.visible=(mode==='eye'||mode==='ticket')&&camera.position.y<19
 focus(s);clearSeats(s,seat,p)
}
const picker=$('#picker'),[rowList,pairList]=picker.querySelectorAll('select')
function populate(s){
 const choices=s.seats.filter(o=>o.pair)
 const rows=[...new Set(choices.map(o=>o.row))]
 rowList.replaceChildren(...rows.map(r=>new Option('שורה '+r,r)))
 rowList.onchange=()=>{
  const pairs=choices.filter(o=>o.row===+rowList.value&&o.num<o.pair.num)
  pairList.replaceChildren(...pairs.map(o=>new Option('מושבים '+pair(o),o.num)))
 }
 rowList.onchange()
 picker.onsubmit=e=>{
  e.preventDefault()
  const seat=choices.find(o=>o.row===+rowList.value&&o.num===+pairList.value)
  if(seat)manual('eye',s,seat)
 }
}
function ui(){
 const {mode,section:s,seat}=state
 picker.hidden=mode!=='section'||!!state.tour
 if(!picker.hidden)populate(s)
 document.body.dataset.mode=mode
 layout()
 hint.textContent=mode==='sky'?'בחרו אזור כדי לראות את המושבים':s.label+' · בחרו זוג מושבים בצבע'
 $('#demo').classList.toggle('playing',!!state.tour)
 $('#demo').textContent=state.tour?'■ עצירת הסיור':'▶ סיור של 16 שניות'
 card.hidden=mode!=='ticket'&&mode!=='eye'
 if(card.hidden)return
 const total=money(s.price*2),title=s.label+(s.level===2?'':' · שורה '+seat.row)+' · מושבים '+pair(seat)
 if(show){
  card.replaceChildren()
  const summary=document.createElement('div'),link=document.createElement('a'),btn=document.createElement('button'),note=document.createElement('p')
  summary.textContent=title
  const metrics=view(seat)
  note.textContent='כ־'+Math.round(metrics.distance)+' מ׳ מהבמה · מושבים להמחשה בלבד'
  link.href=show.url;link.className='buy';link.id='booking';link.target='_blank';link.rel='noopener noreferrer'
  link.textContent=show.past?'לכתבה על ההופעה ↗':show.source==='מה קורה'?'פרטי המופע במה קורה ↗':'מעבר לאתר '+show.source+' ↗'
  btn.textContent='שינוי מושב';btn.onclick=()=>manual('section',s)
  card.append(summary,note,link,btn)
 }else if(mode==='ticket'){
  card.innerHTML='<h2>כרטיס לדוגמה</h2>מור רביעי · '+venue.name+'<hr>'+title+'<br>זוג כרטיסים · '+total+'<i></i>כרטיס הדגמה בלבד'
 }else{
  const {distance,blocked}=view(seat)
  card.innerHTML=title+'<b style="--c:'+s.color+'">'+money(s.price)+'</b>לכרטיס · כ־'+Math.round(distance)+' מ׳ מהזמרת<p '+(blocked>25?'style="background:#712820"':'')+'>'+(blocked>25?'ראות מוגבלת · '+Math.round(blocked)+'% מהמסך מוסתר':blocked>=1?'הסתרה חלקית · '+Math.round(blocked)+'% מהמסך':'קו ראייה פנוי במודל · קהל עומד לא נבדק')+'</p><button class="buy">הדמיית כרטיס לזוג · '+total+'</button><div><button id="change">שינוי מושב</button><button id="front">'+(s.level===2?'כל האזורים':'שורה ראשונה')+'</button></div>'
  $('.buy').onclick=()=>manual('ticket',s,seat)
  $('#change').onclick=()=>manual('section',s)
  $('#front').onclick=()=>s.level===2?manual('sky'):manual('eye',example(2).section,example(2))
 }
 card.animate([{translate:'0 50px',opacity:0},{translate:'0 0',opacity:1}],{duration:320,delay:state.flight?state.flight.duration-240:0,fill:'backwards'})
}
function manual(...args){state.tour=null;go(...args)}
for(const s of available){
 const tag=document.createElement('button');s.tag=tag;tag.textContent=s.level===2?'שורה 1':s.gate
 tag.setAttribute('aria-label',s.label);tag.style.setProperty('--c',s.color)
 tag.onpointerenter=e=>hover(s,e.clientX,e.clientY);tag.onpointerleave=()=>hover(null)
 tag.onclick=()=>manual('section',s);labels.append(tag)
}
tiers.forEach((tier,i)=>{
 const b=document.createElement('button');b.style.setProperty('--c',tier.color);b.innerHTML=show?tier.name:'<b style="--c:'+tier.color+'">'+money(tier.price)+'</b>'+tier.name
 b.onclick=()=>compact()&&i!==2?openList(i):manual('section',example(i).section);$('#prices').append(b)
})
function openList(level){
 const panel=$('#sections'),options=$('#options')
 options.replaceChildren()
 for(const s of available.filter(o=>level==null||o.level===level)){
  const b=document.createElement('button')
  b.textContent=s.label+(!show?' · '+money(s.price):'')
  b.style.setProperty('--c',s.color)
  b.onclick=()=>{panel.close();manual('section',s)}
  options.append(b)
 }
 panel.showModal()
}
$('#areas').onclick=()=>openList()
function pick(e){
 if(state.flight||state.tour||!['sky','section'].includes(state.mode))return null
 const sky=state.mode==='sky'
 let best=null,d=sky?100:Math.max(9,innerHeight*0.028)
 for(const s of sky?available:[state.section]){
  for(const seat of s.seats){
   const [x,y]=project([seat.x,seat.y+.65,seat.z]),distance=Math.hypot(x-e.clientX,y-e.clientY)
   if(distance<d){best=sky?s:seat;d=distance}
  }
 }
 return sky?d<Math.min(innerWidth,innerHeight)*.036?best:null:best?.pair?best:null
}
canvas.onpointermove=e=>{if(e.pointerType!=='touch'&&!e.buttons)hover(pick(e),e.clientX,e.clientY)}
canvas.onpointerleave=()=>hover(null)
canvas.onclick=e=>{
 const obj=pick(e);if(!obj)return
 if(obj.section)manual('eye',obj.section,obj);else manual('section',obj)
}
$('#all').onclick=()=>manual('sky')
$('#info').onclick=()=>$('dialog').showModal()
onkeydown=e=>{
 if($('dialog[open]'))return
 if(e.key==='Escape')manual('sky')
 if(state.mode==='section'&&!state.tour&&!e.target.closest('select,dialog,form')){
  const choices=state.section.seats.filter(s=>s.pair)
  if(e.key.startsWith('Arrow')){
   e.preventDefault();const i=choices.indexOf(state.hover),s=choices[(i+(e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1)+choices.length)%choices.length]
   hover(s,...project([s.x,s.y,s.z]))
  }else if(e.key==='Enter'&&state.hover?.pair){e.preventDefault();manual('eye',state.section,state.hover)}
 }
}
const route=[[0,'sky'],[1.5,'section',0,1550],[3.5,'eye',0],[6,'section',1],[7.5,'eye',1],[10,'eye',2],[12.75,'ticket',2],[14.5,'sky',null,1500]]
$('#demo').onclick=()=>{
 if(state.tour)return manual('sky')
 state.tour={start:performance.now(),index:0}
}
function frame(now){
 const tour=state.tour
 if(tour){
  const elapsed=(now-tour.start)/1000,step=route[tour.index]
  if(step&&elapsed>=step[0]){
   const [,mode,level,ms]=step,s=level==null?null:example(level)
   if(!(show&&mode==='ticket'))go(mode,s?.section,mode==='section'?null:s,ms||1000);tour.index++
  }
  if(elapsed>=16){state.tour=null;ui()}
 }
 const f=state.flight
 if(f){
  const t=T.MathUtils.clamp((now-f.start)/f.duration,0,1),p=t*t*(3-2*t)
  camera.position.lerpVectors(f.from,f.end.pos,p)
  if(f.previous!=='sky'&&state.mode!=='sky')camera.position.y+=Math.sin(p*Math.PI)*3
  camera.quaternion.slerpQuaternions(f.q,f.end.q,p)
  camera.fov=T.MathUtils.lerp(f.fov,f.end.fov,p);camera.updateProjectionMatrix()
  update(p)
  if(t===1){state.flight=null;layout()}
 }
 pace(now);render(now/1000);requestAnimationFrame(frame)
}
onresize=resize;resize();update(1);ui();requestAnimationFrame(frame)
const params=new URLSearchParams(location.search),s=available.find(s=>s.id===params.get('section'))
if(s){
 const seat=s.seats.find(t=>t.row===+params.get('row')&&t.num===+params.get('seat')&&t.pair)
 go(seat?'eye':'section',s,seat)
}
