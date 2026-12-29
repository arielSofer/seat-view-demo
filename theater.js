import * as T from './three.js'
const $=s=>document.querySelector(s),params=new URLSearchParams(location.search)
const halls=await (await fetch('api/halls.json')).json()
const hall=halls.find(h=>h.id===params.get('hall'))||halls[0]
$('h1').textContent=hall.name+' · '+hall.city
$('#hall').replaceChildren(...halls.map(h=>new Option(h.name+' · '+h.city,h.id,h===hall,h===hall)))
$('#hall').onchange=()=>location.assign('?hall='+$('#hall').value)
$('#source').href=hall.source
if(hall.sourceLabel)$('#source').textContent=hall.sourceLabel
if(hall.note)$('footer small').textContent=hall.note
const park=hall.type==='park',eyeHeight=park?1.65:1.2

// Row and seat counts come from the hall file. All dimensions below are estimates.
const PITCH=.55,DEPTH=.95,AISLE=1.1
const seats=[],rows=[]
function numbers(r){
 if(r.seatNumbers)return r.seatNumbers.flatMap(([a,b])=>Array.from({length:b-a+1},(_,i)=>a+i))
 const list=Array.from({length:r.seats},(_,i)=>i+1)
 if(/^A,.*B$/.test(r.seatLabels||'')){const n=Array.from({length:r.seats-2},(_,i)=>i+1);return ['A',...n,'B']}
 return list
}
function addBlock(list,name,z0,y0,rise){
 list.forEach((r,i)=>{
  const nums=numbers(r),z=z0+i*DEPTH,y=y0+i*rise
  let at=0
  const xs=nums.map((n,k)=>{
   if(k){
    const jump=typeof n==='number'&&typeof nums[k-1]==='number'?n-nums[k-1]-1:0
    at+=PITCH+(jump>0?jump*PITCH:(r.aislesAfter||[]).includes(k)?AISLE:0)
   }
   return at
  })
  // Seat 1 is on the audience's right (positive x when facing the stage).
  const row={label:(name?name+' · ':'')+'שורה '+r.row,seats:nums.map((n,k)=>({num:n,x:at/2-xs[k],y,z}))}
  row.seats.forEach(s=>{s.row=row;seats.push(s)});rows.push(row)
 })
 return {end:z0+(list.length-1)*DEPTH,top:y0+(list.length-1)*rise}
}
// Venues without a seating plan get an approximate layout built from general dimensions.
function add(label,list){
 const row={label,seats:list};list.forEach(s=>{s.row=row;seats.push(s)});rows.push(row)
}
if(hall.type==='amphi'){
 const blocks=6,span=160*Math.PI/180
 for(let b=0;b<blocks;b++)for(let r=0;r<28;r++){
  const radius=16+r,arc=span/blocks*radius-1.2,n=Math.floor(arc/.6),mid=-span/2+(b+.5)*span/blocks
  add('גוש '+(b+1)+' · שורה '+(r+1),Array.from({length:n},(_,j)=>{
   const a=mid+((n-1)/2-j)*.6/radius
   return {num:j+1,x:radius*Math.sin(a),z:radius*Math.cos(a)-10,y:r*.42}
  }))
 }
}else if(park){
 for(const [name,z,n,w] of [['קרוב לבמה',8,34,26],['מרכז קדמי',18,48,40],['מרכז',34,60,56],['אחורי',55,70,70],['סוף הרחבה',85,80,86]]){
  for(let r=0;r<7;r++)add(name+' · שורה '+(r+1),Array.from({length:n},(_,j)=>({num:j+1,x:w/2-(j+.5)*w/n+((r*7+j*3)%5-2)*.07,z:z+r*1.3+((j*11+r)%5-2)*.1,y:0})))
 }
}
const stalls=hall.orchestra?addBlock(hall.orchestra,'',3,0,.14):{end:0,top:0}
const groups=[...new Set((hall.balcony||[]).map(r=>r.section||'יציע'))]
let base={z:stalls.end*.68,y:stalls.top+2.8}
const slabs=[]
for(const name of groups){
 const list=hall.balcony.filter(r=>(r.section||'יציע')===name)
 const from=seats.length,block=addBlock(list,name,base.z,base.y,.36)
 for(const s of seats.slice(from))s.upper=true
 slabs.push({z0:base.z,z1:block.end,y:base.y})
 base={z:base.z+list.length*DEPTH*.6,y:block.top+2.6}
}

const canvas=$('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true})
const scene=new T.Scene();scene.background=new T.Color(0x090a13)
const camera=new T.PerspectiveCamera(60,1,.1,400)
const cube=new T.BoxGeometry(1,1,1)
const box=(pos,size,color)=>{const m=new T.Mesh(cube,new T.MeshBasicMaterial({color}));m.position.set(...pos);m.scale.set(...size);scene.add(m);return m}
const width=Math.max(...seats.map(s=>Math.abs(s.x)))*2+3,depth=Math.max(...seats.map(s=>s.z))+2
const stageWidth=hall.stageWidthM||12
box([0,-.4,depth/2],[width,.2,depth+8],park?0x14241a:hall.type==='amphi'?0x4a3f30:0x171925)
box([0,.1,-3],[stageWidth+2,1,6],0x3a2a22)
box([0,4,-6],[stageWidth,6.8,.2],0x1d2036)
const screen=box([0,3.8,-5.85],[stageWidth*.62,3.4,.1],0x5f7fd6)
// The show name is drawn on the screen behind the stage.
function marquee(text){
 const c=document.createElement('canvas');c.width=1024;c.height=Math.round(1024*3.4/(stageWidth*.62))
 const g=c.getContext('2d'),fill=g.createLinearGradient(0,0,1024,c.height);fill.addColorStop(0,'#2b2f7a');fill.addColorStop(1,'#a4356b');g.fillStyle=fill;g.fillRect(0,0,c.width,c.height)
 g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.direction='rtl'
 let size=130;do g.font='800 '+(size-=6)+'px Heebo,Arial';while(g.measureText(text).width>940&&size>30)
 g.fillText(text,512,c.height/2)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 screen.material=new T.MeshBasicMaterial({map})
}
if(park)for(const side of [-1,1])box([side*(stageWidth/2+6),6,-4],[6,4,.2],0x5f7fd6)
for(const side of [-1,1])box([side*(stageWidth/2+.6),4,-4],[1.2,8,4],0x3b1420)
box([0,1.5,-2],[.45,1.1,.3],0xf2d3b8);box([0,2.25,-2],[.3,.36,.3],0xf2d3b8)
const slabMeshes=slabs.map(s=>box([0,s.y-.45,(s.z0+s.z1)/2],[width-1,.18,s.z1-s.z0+1.2],0x232636))
const upper=seats.filter(s=>s.upper),shift=upper.length?stalls.end+2.5-Math.min(...upper.map(s=>s.z)):0
const mapY=s=>s.upper?.2:s.y,mapZ=s=>s.upper?s.z+shift:s.z
const mapDepth=Math.max(depth,...seats.map(mapZ))+2
const seatMesh=new T.InstancedMesh(cube,new T.MeshBasicMaterial(),seats.length)
const backMesh=new T.InstancedMesh(cube,new T.MeshBasicMaterial(),seats.length)
const m=new T.Matrix4(),red=new T.Color(park?0x3c4a6e:hall.type==='amphi'?0xb39a72:0x9c2f45),dark=new T.Color(park?0xc59a7c:hall.type==='amphi'?0x6f5c40:0x6e2032),pick=new T.Color(0xffd34d)
function place(map){
 seats.forEach((s,i)=>{
  const y=map?mapY(s):s.y,z=map?mapZ(s):s.z
  if(park){
   const h=1.15+(i*13%9)*.025
   m.makeScale(.42,h,.28).setPosition(s.x,y+h/2,z);seatMesh.setMatrixAt(i,m)
   m.makeScale(.2,.24,.2).setPosition(s.x,y+h+.16,z);backMesh.setMatrixAt(i,m)
   if(s===chosen){m.makeScale(0,0,0);seatMesh.setMatrixAt(i,m);backMesh.setMatrixAt(i,m)}
   return
  }
  m.makeScale(.46,.14,.46).setPosition(s.x,y+.45,z);seatMesh.setMatrixAt(i,m)
  m.makeScale(.44,.46,.1).setPosition(s.x,y+.7,z+.24);backMesh.setMatrixAt(i,m)
 })
 seatMesh.instanceMatrix.needsUpdate=backMesh.instanceMatrix.needsUpdate=true
 slabMeshes.forEach(o=>o.visible=!map)
}
// Alternate the shade by row so that rows stay readable from a seat.
const redAlt=new T.Color(park?0x59446b:hall.type==='amphi'?0xd2bc93:0xb23a52),darkAlt=new T.Color(park?0x8a634d:hall.type==='amphi'?0x4c3e2a:0x3f111e)
const shade=s=>rows.indexOf(s.row)%2?[redAlt,darkAlt]:[red,dark]
seats.forEach((s,i)=>{const [a,b]=shade(s);seatMesh.setColorAt(i,a);backMesh.setColorAt(i,b)})
scene.add(seatMesh,backMesh)

let chosen=null,yaw=0,pitch=0,mode='map'
function paint(s,a,b){const i=seats.indexOf(s);seatMesh.setColorAt(i,a);backMesh.setColorAt(i,b);seatMesh.instanceColor.needsUpdate=backMesh.instanceColor.needsUpdate=true}
function aim(){
 const portrait=innerWidth<innerHeight
 camera.fov=mode==='eye'?(portrait?72:50):50
 camera.updateProjectionMatrix()
 if(mode==='map'){
  const d=Math.max(width/camera.aspect,mapDepth*1.25)*1.05
  camera.position.set(0,d*.95,mapDepth*.5+d*.55);camera.lookAt(0,0,mapDepth*.55)
 }else{
  camera.position.set(chosen.x,chosen.y+eyeHeight,chosen.z)
  camera.lookAt(0,2,-4);camera.rotateOnWorldAxis(new T.Vector3(0,1,0),yaw);camera.rotateX(pitch)
 }
 seatMesh.visible=backMesh.visible=true
 renderer.render(scene,camera)
}
function view(seat){
 if(chosen)paint(chosen,...shade(chosen))
 chosen=seat;yaw=pitch=0;mode=seat?'eye':'map';place(!seat)
 if(seat){
  paint(seat,pick,pick)
  $('#row').value=rows.indexOf(seat.row);fill();$('#seat').value=seat.row.seats.indexOf(seat)
  $('#status').textContent=seat.row.label+(park?' · נקודה ':' · כיסא ')+seat.num+' · כ־'+Math.round(Math.hypot(seat.x,seat.y,seat.z+2))+' מ׳ מהבמה (משוער)'
 }else $('#status').textContent=park?'בחרו אזור ונקודת עמידה':seats.length+' כיסאות'+(hall.type==='amphi'?' בדגם':'')+' · בחרו שורה וכיסא, או הקישו על כיסא'
 aim()
}
function fill(){
 const row=rows[$('#row').value]
 $('#seat').replaceChildren(...[...row.seats].map((s,i)=>new Option((park?'נקודה ':'כיסא ')+s.num,i)))
 $('#seat').value=Math.floor(row.seats.length/2)
}
$('#row').replaceChildren(...rows.map((r,i)=>new Option(r.label,i)))
$('#row').onchange=fill;fill()
$('form').onsubmit=e=>{e.preventDefault();view(rows[$('#row').value].seats[$('#seat').value])}
$('#map').onclick=()=>view(null)
let down=null
canvas.onpointerdown=e=>{down={x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY};canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{
 if(!down||mode!=='eye')return
 yaw=Math.max(-1.6,Math.min(1.6,yaw+(e.clientX-down.px)*.004));pitch=Math.max(-.7,Math.min(.7,pitch+(e.clientY-down.py)*.003))
 down.px=e.clientX;down.py=e.clientY;aim()
}
canvas.onpointerup=e=>{
 if(down&&mode==='map'&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<8){
  const v=new T.Vector3();let best=null,d=14
  for(const s of seats){
   v.set(s.x,mapY(s)+.5,mapZ(s)).project(camera)
   const q=Math.hypot((v.x+1)*innerWidth/2-e.clientX,(1-v.y)*innerHeight/2-e.clientY)
   if(q<d){d=q;best=s}
  }
  if(best)view(best)
 }
 down=null
}
// Fixed list, so a link cannot put arbitrary text on the screen.
const demo={evening:'ערב שירי קיץ',festival:'פסטיבל בפארק',play:'הצגת בכורה',standup:'ערב סטנדאפ'}[params.get('demo')]
if(demo){$('#event').textContent=demo+' · הופעה לדוגמה, לא מופע אמיתי';await document.fonts.load('800 100px Heebo');marquee(demo)}
// The booking address is only taken from the list the visitor clicked, never from the URL.
try{
 const event=JSON.parse(sessionStorage.getItem('selectedShow:'+params.get('show')))
 const u=new URL(event.url)
 if(event.venue===hall.id&&u.protocol==='https:'&&['www.makore.co.il','live.tickchak.co.il','www.leaan.co.il'].includes(u.hostname)){
  $('#event').textContent=event.title+' · '+new Date(event.date).toLocaleString('he-IL',{timeZone:'Asia/Jerusalem',dateStyle:'short',timeStyle:'short'})
  await document.fonts.load('800 100px Heebo');marquee(event.title)
  $('#buy').textContent='לאתר המוכר ↗';$('#buy').href=event.url;$('#buy').hidden=false
 }
}catch{}
function resize(){renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(innerWidth,innerHeight,false);camera.aspect=innerWidth/innerHeight;aim()}
onresize=resize;resize();view(null)
