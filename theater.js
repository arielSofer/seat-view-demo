import * as T from './three.js'
import {past} from './past.js'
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
    if(r.gapAfter&&r.gapAfter[0]===k)at+=r.gapAfter[1]*PITCH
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

const amphi=hall.type==='amphi',indoor=!park&&!amphi
const canvas=$('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true})
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
const scene=new T.Scene();scene.background=new T.Color(indoor?0x07070d:0x0a1026)
const camera=new T.PerspectiveCamera(60,1,.1,400)

// Textures are painted here, so the page needs no image files.
let seed=7
const rnd=()=>(seed=seed*16807%2147483647)/2147483647
function texture(draw,repeatX=1,repeatY=1){
 const c=document.createElement('canvas');c.width=c.height=256;draw(c.getContext('2d'))
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeatX,repeatY)
 t.anisotropy=renderer.capabilities.getMaxAnisotropy();return t
}
const speckle=(g,base,spread,n=9000,size=2)=>{
 g.fillStyle=base;g.fillRect(0,0,256,256)
 for(let i=0;i<n;i++){g.fillStyle=(rnd()<.5?'rgba(0,0,0,':'rgba(255,255,255,')+rnd()*spread+')';g.fillRect(rnd()*256,rnd()*256,size,size)}
}
const fabric=()=>texture(g=>{
 speckle(g,'#e8e8e8',.22)
 g.strokeStyle='rgba(0,0,0,.14)';for(let i=0;i<256;i+=5){g.beginPath();g.moveTo(i,0);g.lineTo(i,256);g.moveTo(0,i);g.lineTo(256,i);g.stroke()}
},2,2)
const planks=(tone,x,y)=>texture(g=>{
 for(let i=0;i<8;i++){
  const l=rnd()*14-7;g.fillStyle=`hsl(${tone} ${30+l}%)`;g.fillRect(0,i*32,256,32)
  for(let k=0;k<60;k++){g.strokeStyle='rgba(30,10,0,'+rnd()*.25+')';const yy=i*32+rnd()*32,xx=rnd()*256;g.beginPath();g.moveTo(xx,yy);g.bezierCurveTo(xx+30,yy+2,xx+60,yy-2,xx+90,yy);g.stroke()}
  g.fillStyle='rgba(0,0,0,.55)';g.fillRect(0,i*32,256,1.5);g.fillRect((i*97)%256,i*32,1.5,32)
 }
},x,y)
const stone=(x,y)=>texture(g=>{
 speckle(g,'#b9a684',.3,7000,3);g.strokeStyle='rgba(60,45,25,.55)';g.lineWidth=3
 for(let r=0;r<4;r++){g.strokeRect(-4,r*64,264,64);for(let k=0;k<3;k++){const xx=(k*92+r*47)%256;g.beginPath();g.moveTo(xx,r*64);g.lineTo(xx+rnd()*8-4,r*64+64);g.stroke()}}
},x,y)
const grass=(x,y)=>texture(g=>{
 g.fillStyle='#284a2c';g.fillRect(0,0,256,256)
 for(let i=0;i<9000;i++){g.strokeStyle=`hsl(${95+rnd()*40} 40% ${14+rnd()*24}%)`;const a=rnd()*256,c=rnd()*256;g.beginPath();g.moveTo(a,c);g.lineTo(a+rnd()*3-1.5,c-3-rnd()*5);g.stroke()}
},x,y)
const carpet=(x,y)=>texture(g=>speckle(g,'#3a2434',.35,14000,2),x,y)
const panels=(x,y)=>texture(g=>{
 speckle(g,'#4a3428',.2,5000)
 for(let i=0;i<256;i+=16){g.fillStyle='rgba(0,0,0,.45)';g.fillRect(i,0,5,256);g.fillStyle='rgba(255,220,180,.12)';g.fillRect(i+5,0,2,256)}
},x,y)
const velvet=()=>texture(g=>{
 for(let i=0;i<256;i++){const v=.5+.5*Math.sin(i/256*Math.PI*14);g.fillStyle=`hsl(345 60% ${8+v*20}%)`;g.fillRect(i,0,1,256)}
},1,1)

const mat=(o)=>new T.MeshStandardMaterial({roughness:.85,...o})
function mesh(geo,material,pos,cast=false){
 const o=new T.Mesh(geo,material);o.position.set(...pos);o.castShadow=cast;o.receiveShadow=true;scene.add(o);return o
}
const box=(pos,size,material,cast)=>mesh(new T.BoxGeometry(...size),material,pos,cast)
const width=Math.max(...seats.map(s=>Math.abs(s.x)))*2+3,depth=Math.max(...seats.map(s=>s.z))+2
const stageWidth=hall.stageWidthM||12

// Ground, stage and backdrop.
const ground=park?mat({map:grass(width/4,depth/4),roughness:1}):amphi?mat({map:stone(width/5,depth/5)}):mat({map:carpet(width/3,depth/3),roughness:1})
box([0,-.4,depth/2],[width,.2,depth+8],ground)
box([0,.1,-3],[stageWidth+2,1,6],mat({map:planks('24 45%',3,1.5),roughness:.45,metalness:.05}))
box([0,.55,.02],[stageWidth+2,.06,.06],mat({color:0xffc27a,emissive:0xff9a45,emissiveIntensity:1.6}))
box([0,4,-6],[stageWidth,6.8,.2],amphi?mat({map:stone(4,2)}):mat({color:0x1b1d33,roughness:.9}))
const screen=box([0,3.8,-5.82],[stageWidth*.62,3.4,.1],new T.MeshBasicMaterial({color:0x5f7fd6,toneMapped:false}))
// The show name is drawn on the screen behind the stage.
function marquee(text){
 const c=document.createElement('canvas');c.width=1024;c.height=Math.round(1024*3.4/(stageWidth*.62))
 const g=c.getContext('2d'),fill=g.createLinearGradient(0,0,1024,c.height);fill.addColorStop(0,'#2b2f7a');fill.addColorStop(1,'#a4356b');g.fillStyle=fill;g.fillRect(0,0,c.width,c.height)
 g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.direction='rtl'
 let size=130;do g.font='800 '+(size-=6)+'px Heebo,Arial';while(g.measureText(text).width>940&&size>30)
 g.fillText(text,512,c.height/2)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 screen.material=new T.MeshBasicMaterial({map,toneMapped:false})
}
if(park)for(const side of [-1,1])box([side*(stageWidth/2+6),6,-4],[6,4,.2],new T.MeshBasicMaterial({color:0x5f7fd6,toneMapped:false}))
// Curtains are folded cloth, not flat blocks.
function curtain(x,y,w,h,z){
 const geo=new T.PlaneGeometry(w,h,48,1),p=geo.attributes.position
 for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(p.getX(i)*11)*.16)
 geo.computeVertexNormals()
 mesh(geo,mat({map:velvet(),roughness:.75,side:T.DoubleSide}),[x,y,z],true)
}
if(!amphi){for(const side of [-1,1])curtain(side*(stageWidth/2+.2),4,2.2,8,-3.6);curtain(0,7.6,stageWidth+2.6,1.4,-3.5)}
// Lighting truss with lamps.
const metal=mat({color:0x555a66,metalness:.8,roughness:.35})
for(const y of [7.9,8.25])box([0,y,-1.2],[stageWidth+3,.08,.08],metal)
for(const side of [-1,1])box([side*(stageWidth/2+1.5),4.1,-1.2],[.14,8.2,.14],metal,true)
const performer=mat({color:0xf2e6dc,roughness:.6})
mesh(new T.CapsuleGeometry(.22,.75,6,14),mat({color:0x24202c,roughness:.5,metalness:.2}),[0,1.2,-2],true)
mesh(new T.SphereGeometry(.17,18,14),performer,[0,2.05,-2],true)
mesh(new T.CylinderGeometry(.015,.015,1.3,8),metal,[.34,1.25,-1.8],true)

// Side walls, only for indoor halls and only from a seat.
const walls=[]
if(indoor){
 const h=Math.max(8,...seats.map(s=>s.y+4)),wall=mat({map:panels((depth+10)/4,h/4),side:T.DoubleSide})
 for(const side of [-1,1]){
  const o=mesh(new T.PlaneGeometry(depth+10,h),wall,[side*(width/2+.4),h/2-.4,depth/2-1]);o.rotation.y=-side*Math.PI/2;walls.push(o)
  for(let z=3;z<depth;z+=5){walls.push(mesh(new T.SphereGeometry(.14,10,8),new T.MeshBasicMaterial({color:0xffd9a0,toneMapped:false}),[side*(width/2+.2),3.2,z]))}
 }
}else{
 const n=900,pos=new Float32Array(n*3)
 for(let i=0;i<n;i++){const a=rnd()*Math.PI*2,e=.08+rnd()*1.4;pos.set([Math.cos(a)*Math.cos(e)*300,Math.sin(e)*300,Math.sin(a)*Math.cos(e)*300],i*3)}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3))
 scene.add(new T.Points(geo,new T.PointsMaterial({color:0xbfd0ff,size:1.2,sizeAttenuation:false})))
}

// Light: soft room light, one shadow-casting key light and coloured stage spots.
scene.add(new T.HemisphereLight(0xaab4ff,0x2a1a14,indoor?.75:.95))
const key=new T.DirectionalLight(0xfff0dc,1.5)
const span=Math.max(width,depth+8)*.62
key.position.set(-span*.5,span*1.1,depth*.5+span*.35);key.target.position.set(0,0,depth*.45)
key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0004;key.shadow.normalBias=.03
Object.assign(key.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:span*4})
scene.add(key,key.target)
const glow=(color)=>new T.MeshBasicMaterial({color,transparent:true,opacity:.03,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
for(const [x,color] of [[-.42,0x6a7dff],[0,0xfff1d0],[.42,0xff5f8f]]){
 const from=new T.Vector3(x*stageWidth,7.9,-1.2),to=new T.Vector3(x*stageWidth*.2,.6,-2.2)
 const spot=new T.SpotLight(color,110,20,.42,.55,1.6);spot.position.copy(from);spot.target.position.copy(to)
 if(!x){spot.castShadow=true;spot.shadow.mapSize.set(1024,1024);spot.shadow.bias=-.0005}
 scene.add(spot,spot.target)
 mesh(new T.CylinderGeometry(.16,.22,.34,14),metal,[from.x,7.78,from.z])
 const d=to.clone().sub(from),beam=new T.Mesh(new T.ConeGeometry(1.5,d.length(),28,1,true),glow(color))
 beam.position.copy(from).addScaledVector(d,.5);beam.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),d.normalize());scene.add(beam)
}

const slabMeshes=slabs.map(s=>box([0,s.y-.45,(s.z0+s.z1)/2],[width-1,.18,s.z1-s.z0+1.2],mat({map:carpet(8,3)}),true))
const upper=seats.filter(s=>s.upper),shift=upper.length?stalls.end+2.5-Math.min(...upper.map(s=>s.z)):0
const mapY=s=>s.upper?.2:s.y,mapZ=s=>s.upper?s.z+shift:s.z
const mapDepth=Math.max(depth,...seats.map(mapZ))+2

// A rounded slab, used for cushions and backs.
function rounded(w,h,d,r){
 const s=new T.Shape(),x=-w/2,y=-h/2
 s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h)
 s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y)
 const b=Math.min(.025,d/3),g=new T.ExtrudeGeometry(s,{depth:d-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelOffset:-b,bevelSegments:2,curveSegments:4})
 g.translate(0,0,-(d-2*b)/2)
 const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*2,uv.getY(i)*2)
 return g
}
function instances(geo,material,count=seats.length){
 const o=new T.InstancedMesh(geo,material,count);o.castShadow=o.receiveShadow=true;o.frustumCulled=false;scene.add(o);return o
}
const cloth=park?null:amphi?stone(1,1):fabric()
const seatGeo=park?new T.CapsuleGeometry(.19,.62,4,10):rounded(.47,.47,.13,.09).rotateX(-Math.PI/2)
const backGeo=park?new T.SphereGeometry(.125,12,10):rounded(.47,.56,.11,.17)
const seatMesh=instances(seatGeo,mat({map:cloth,roughness:.9}))
const backMesh=instances(backGeo,mat({map:cloth,roughness:.9}))
const arms=park||amphi?null:instances(new T.BoxGeometry(.055,.22,.4),mat({color:0x2a1c18,roughness:.4}))
const m=new T.Matrix4(),red=new T.Color(park?0x46598c:amphi?0xc9b28a:0xb03050),dark=new T.Color(park?0xd3a583:amphi?0x8d7a58:0x82213a),pick=new T.Color(0xffd34d)
function place(map){
 seats.forEach((s,i)=>{
  const y=map?mapY(s):s.y,z=map?mapZ(s):s.z
  if(park){
   const h=(i*13%9)*.028
   m.makeTranslation(s.x,y+.62+h,z);seatMesh.setMatrixAt(i,m)
   m.makeTranslation(s.x,y+1.25+h,z);backMesh.setMatrixAt(i,m)
   if(s===chosen){m.makeScale(0,0,0);seatMesh.setMatrixAt(i,m);backMesh.setMatrixAt(i,m)}
   return
  }
  m.makeTranslation(s.x,y+.45,z);seatMesh.setMatrixAt(i,m)
  m.makeRotationX(.14).setPosition(s.x,y+.74,z+.27);backMesh.setMatrixAt(i,m)
  if(arms){m.makeTranslation(s.x+.262,y+.56,z+.03);arms.setMatrixAt(i,m)}
 })
 for(const o of [seatMesh,backMesh,arms])if(o)o.instanceMatrix.needsUpdate=true
 slabMeshes.forEach(o=>o.visible=!map)
 walls.forEach(o=>o.visible=!map)
 renderer.shadowMap.needsUpdate=true
}
// Alternate the shade by row so that rows stay readable from a seat.
const redAlt=new T.Color(park?0x6d4f86:amphi?0xe0caa0:0xc43c5c),darkAlt=new T.Color(park?0x9a6e55:amphi?0x6b5a3e:0x63172b)
const shade=s=>rows.indexOf(s.row)%2?[redAlt,darkAlt]:[red,dark]
seats.forEach((s,i)=>{const [a,b]=shade(s);seatMesh.setColorAt(i,a);backMesh.setColorAt(i,b)})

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
// Past shows come from a fixed list, so a link cannot put arbitrary text on the screen.
const old=past[params.get('past')]
if(old?.venue===hall.id){
 $('#event').textContent=old.title+' · התקיימה ב־'+new Date(old.date).toLocaleDateString('he-IL',{timeZone:'Asia/Jerusalem'})+' · הדמיה'
 await document.fonts.load('800 100px Heebo');marquee(old.title)
 $('#buy').textContent='לכתבה על ההופעה ↗';$('#buy').href=old.url;$('#buy').hidden=false
}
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
