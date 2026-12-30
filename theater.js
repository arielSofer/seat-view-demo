import * as T from './three.js'
import {past} from './past.js'
import {figure} from './people.js'
import {pipeline,coarse,halton,rnd,canvas,surface,noise,reflections,rounded} from './gfx.js'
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
   return {num:j+1,x:radius*Math.sin(a),z:radius*Math.cos(a)-10,y:r*.42,a}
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

const amphi=hall.type==='amphi',indoor=!park&&!amphi
const slabs=[]
let mapEnd=stalls.end
for(const name of groups){
 const list=hall.balcony.filter(r=>(r.section||'יציע')===name)
 const from=seats.length,block=addBlock(list,name,base.z,base.y,.36)
 // In the overview each balcony is laid out behind the block before it.
 const shift={y:.2-base.y,z:mapEnd+3-base.z};mapEnd=block.end+shift.z
 for(const s of seats.slice(from))s.shift=shift
 slabs.push({z0:base.z,rows:list.length,y:base.y,shift})
 base={z:base.z+list.length*DEPTH*.6,y:block.top+2.6}
}
const old=past[params.get('past')]?.venue===hall.id?past[params.get('past')]:null
const concert=!!old||park||amphi

const view3d=$('canvas'),renderer=new T.WebGLRenderer({canvas:view3d,antialias:false,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.12,900)
scene.environment=reflections(renderer);scene.environmentIntensity=indoor?.22:.3
const picture=pipeline(renderer,{samples:coarse?2:4,bloom:.32,threshold:1.1,exposure:1.3})
const SAMPLES=coarse?72:128

// ---------- Materials, painted here so the page needs no image files ----------
const lines=(g,n,alpha)=>{for(let i=0;i<n;i++){g.strokeStyle='rgba(0,0,0,'+rnd()*alpha+')';const y=rnd()*512,x=rnd()*512;g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+60,y+3,x+130,y-3,x+190,y);g.stroke()}}
const cloth=surface(256,g=>noise(g,256,'#dcdcdc',.2,14000),g=>{g.fillStyle='#808080';g.fillRect(0,0,256,256);for(let y=0;y<256;y+=4)for(let x=0;x<256;x+=4){const v=(x/4+y/4)%2?165:95;g.fillStyle=`rgb(${v+rnd()*25},0,0)`;g.fillRect(x,y,4,4)}},1.1)
const boards=(hue,sat,light)=>surface(512,g=>{
 for(let i=0;i<8;i++){g.fillStyle=`hsl(${hue} ${sat}% ${light+rnd()*7-3}%)`;g.fillRect(0,i*64,512,64)}
 lines(g,900,.2);for(let i=0;i<8;i++){g.fillStyle='rgba(0,0,0,.7)';g.fillRect(0,i*64,512,2);g.fillRect(i*197%512,i*64,2,64)}
},g=>{g.fillStyle='#999';g.fillRect(0,0,512,512);lines(g,500,.12);g.fillStyle='#000';for(let i=0;i<8;i++){g.fillRect(0,i*64,512,3);g.fillRect(i*197%512,i*64,3,64)}},1.4)
const blocks=()=>{
 const cells=[];for(let r=0;r<6;r++){let x=-rnd()*90;while(x<512){const w=70+rnd()*90;cells.push([x,r*85.4,w,85.4,rnd()]);x+=w}}
 const paint=(g,f)=>cells.forEach(c=>{f(g,c);})
 return surface(512,g=>{noise(g,512,'#5f5238',.2,2000);paint(g,(g,[x,y,w,h,t])=>{g.fillStyle=`hsl(${36+t*6} ${24+t*12}% ${54+t*15}%)`;g.fillRect(x+3,y+3,w-6,h-6)});for(let i=0;i<30000;i++){g.fillStyle=(rnd()<.6?'rgba(40,25,5,':'rgba(255,240,210,')+rnd()*.16+')';const s=1+rnd()*4;g.fillRect(rnd()*512,rnd()*512,s,s)}},
 g=>{g.fillStyle='#000';g.fillRect(0,0,512,512);paint(g,(g,[x,y,w,h,t])=>{g.fillStyle=`rgb(${150+t*60},0,0)`;g.beginPath();g.roundRect(x+3,y+3,w-6,h-6,9);g.fill()});for(let i=0;i<16000;i++){g.fillStyle='rgba(0,0,0,'+rnd()*.25+')';const s=1+rnd()*4;g.fillRect(rnd()*512,rnd()*512,s,s)}},2.2)
}
const rug=surface(256,g=>noise(g,256,'#35262d',.13,26000),g=>noise(g,256,'#808080',.5,26000),1.6)
const lawn=surface(512,g=>{g.fillStyle='#22401f';g.fillRect(0,0,512,512);for(let i=0;i<34000;i++){g.strokeStyle=`hsl(${84+rnd()*42} ${30+rnd()*22}% ${12+rnd()*22}%)`;const a=rnd()*512,c=rnd()*512;g.beginPath();g.moveTo(a,c);g.lineTo(a+rnd()*5-2.5,c-4-rnd()*8);g.stroke()}},g=>noise(g,512,'#777',.6,50000),2)
const plaster=surface(256,g=>noise(g,256,'#cfc8c0',.06,9000,3),g=>noise(g,256,'#888',.14,9000,3),1)
const mat=o=>new T.MeshStandardMaterial({roughness:.85,...o})
const light=(color,k)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(k)})
function put(o,pos,cast=true){o.position.set(...pos);o.castShadow=cast;o.receiveShadow=true;return o}
function mesh(geo,material,pos=[0,0,0],cast=true,parent=scene){const o=put(new T.Mesh(geo,material),pos,cast);parent.add(o);return o}
const box=(pos,size,material,cast,parent)=>mesh(new T.BoxGeometry(...size),material,pos,cast,parent)
// World-sized texture coordinates for boxes, so that material scale is the same everywhere.
function slab(pos,[w,h,d],material,cast=true,parent=scene,unit=2){
 const g=new T.BoxGeometry(w,h,d),uv=g.attributes.uv,n=g.attributes.normal
 for(let i=0;i<uv.count;i++){const X=Math.abs(n.getX(i))>.5,Y=Math.abs(n.getY(i))>.5;uv.setXY(i,uv.getX(i)*(X?d:w)/unit+pos[0]*.13,uv.getY(i)*(Y?d:h)/unit+pos[2]*.17)}
 return mesh(g,material,pos,cast,parent)
}
function many(geo,material,list,parent=scene,cast=false){
 const o=new T.InstancedMesh(geo,material,Math.max(1,list.length)),d=new T.Object3D();o.count=list.length
 list.forEach(([p,r=[0,0,0],s=[1,1,1],c],i)=>{d.position.set(...p);d.rotation.set(...r);d.scale.set(...s);d.updateMatrix();o.setMatrixAt(i,d.matrix);if(c!=null)o.setColorAt(i,new T.Color(c))})
 o.castShadow=cast;o.receiveShadow=true;o.frustumCulled=false;parent.add(o);return o
}
const width=Math.max(...seats.map(s=>Math.abs(s.x)))*2+3,depth=Math.max(...seats.map(s=>s.z))+2
const stageWidth=hall.stageWidthM||12,TOP=park?1.6:.6,rig=park?12.5:amphi?9:7.7
const steel=mat({color:0x6a6e78,metalness:.85,roughness:.34}),black=mat({color:0x0d0d11,roughness:.7}),gear=mat({color:0x17171c,roughness:.55,metalness:.15})
const night=new T.Group(),room=new T.Group(),stageSet=new T.Group(),plan=new T.Group();scene.add(night,room,stageSet,plan)
scene.background=new T.Color(indoor?0x0b0b12:0x05070f)

// ---------- Floor and terraces ----------
if(park){
 const g=mat({...lawn(110,110),roughness:1,color:0xb4b8a4});g.normalScale.set(.7,.7)
 mesh(new T.PlaneGeometry(420,420).rotateX(-Math.PI/2),g,[0,-.02,90],false)
}else if(amphi){
 const rock=mat({...blocks()(1,1),roughness:.95}),R0=15.45
 const sector=(r0,r1,y,h)=>{
  const s=new T.Shape(),A=84*Math.PI/180;s.absarc(0,0,r1,Math.PI/2-A,Math.PI/2+A,false);s.absarc(0,0,r0,Math.PI/2+A,Math.PI/2-A,true)
  const g=new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:72}),uv=g.attributes.uv,p=g.attributes.position,n=g.attributes.normal
  for(let i=0;i<uv.count;i++){const a=Math.atan2(p.getX(i),p.getY(i)),r=Math.hypot(p.getX(i),p.getY(i));uv.setXY(i,a*r0/3.2,(Math.abs(n.getZ(i))>.5?r:p.getZ(i))/3.2)}
  g.rotateX(Math.PI/2);return mesh(g,rock,[0,y,-10],true)
 }
 for(let r=0;r<28;r++)sector(R0+r,R0+r+1.02,r*.42,.5)
 sector(R0+28,R0+30.5,28*.42+1.5,3)
 mesh(new T.CircleGeometry(15.6,72).rotateX(-Math.PI/2),mat({...blocks()(9,9),roughness:.8}),[0,-.06,-10],false)
 const sand=mat({...lawn(60,60),color:0x9a8a66,roughness:1});mesh(new T.PlaneGeometry(500,340).rotateX(-Math.PI/2),sand,[0,-.35,135],false)
 // The theatre faces the sea.
 const sea=mat({color:0x02060d,roughness:.42,envMap:scene.environment,envMapIntensity:.1,...{normalMap:surface(256,g=>g.fillRect(0,0,1,1),g=>{noise(g,256,'#808080',.3,5000,7)},2.5)(60,40).normalMap}})
 mesh(new T.PlaneGeometry(1400,700).rotateX(-Math.PI/2),sea,[0,-3,-372],false)
}else{
 const carpet=mat({...rug(1,1),roughness:1}),lamp=[],w=width-.2
 slab([0,-.36,1.2],[w,.7,3],carpet,false)
 const terrace=(z0,y0,rise,n,parent)=>{for(let i=0;i<n;i++){
  slab([0,y0+i*rise-.3,z0+i*DEPTH+.12],[w,.6,DEPTH+(i===n-1?1.4:.01)],carpet,true,parent)
  if(rise>.2)for(const x of [-1,1])lamp.push([[x*(w/2-.25),y0+i*rise+.012,z0+i*DEPTH-.33],parent])
 }}
 terrace(3,0,.14,hall.orchestra.length,scene)
 for(const s of slabs){
  s.group=new T.Group();scene.add(s.group);terrace(s.z0,s.y,.36,s.rows,s.group)
  const wood=mat({...boards(24,42,30)(1,1),roughness:.42})
  slab([0,s.y+.02,s.z0-.72],[w,1.35,.14],wood,true,s.group)
  box([0,s.y+.72,s.z0-.74],[w,.05,.24],mat({color:0xb78a4a,metalness:.7,roughness:.35}),true,s.group)
  box([0,s.y-.62,s.z0-.8],[w,.035,.03],light(0xffb066,1.6),false,s.group)
 }
 for(const [p,parent] of lamp)box(p,[.3,.012,.03],light(0xffc98a,1.8),false,parent)
}

// ---------- Room ----------
if(indoor){
 const top=Math.max(9,...seats.map(s=>s.y+4.6)),W=width/2+.35,back=depth+1.4,open=stageWidth/2+1.1
 const oak=boards(25,40,27),panel=mat({...oak(1,1),roughness:.5}),plain=mat({...plaster(3,3),color:0x3a2f33,roughness:.95}),trim=mat({color:0xb78a4a,metalness:.75,roughness:.32})
 // Angled timber panels along both sides, washed by light from below.
 const wash=canvas(64,256,(g,w,h)=>{const f=g.createLinearGradient(0,h,0,0);f.addColorStop(0,'#fff');f.addColorStop(.35,'#6b6b6b');f.addColorStop(1,'#080808');g.fillStyle=f;g.fillRect(0,0,w,h);const e=g.createLinearGradient(0,0,w,0);e.addColorStop(0,'rgba(0,0,0,.85)');e.addColorStop(.5,'rgba(0,0,0,0)');e.addColorStop(1,'rgba(0,0,0,.85)');g.fillStyle=e;g.fillRect(0,0,w,h)})
 const glowMap=new T.CanvasTexture(wash);glowMap.colorSpace=T.SRGBColorSpace
 const timber=mat({...oak(1,2.4),roughness:.48,emissive:0xff9a4a,emissiveMap:glowMap,emissiveIntensity:.95})
 for(const side of [-1,1]){
  box([side*(W+.3),top/2-.4,back/2-3],[.2,top+.8,back+9],plain,false,room)
  const n=Math.ceil((back-1)/2.3)
  for(let i=0;i<n;i++){
   const o=box([side*(W+.02),top*.5-.2,1.6+i*2.3],[.12,top-.9,2.12],timber,false,room);o.rotation.y=side*.13
   box([side*(W-.12),.12,1.6+i*2.3],[.12,.05,1.1],light(0xffa75c,1.3),false,room)
  }
 }
 slab([0,top/2-.4,back+.2],[W*2,top+.8,.2],plain,false,room)
 // Ceiling with curved acoustic shells and small downlights.
 box([0,top+.35,back/2-3],[W*2+1,.2,back+9],mat({color:0x0c0a0d}),false,room)
 const shell=mat({...oak(3,1),roughness:.55,side:T.DoubleSide}),spots=[]
 for(let i=0,z=3.6;z<back-1;i++,z+=4.2){
  const g=new T.CylinderGeometry(7,7,W*1.7,28,1,true,-.27,.54);g.rotateZ(Math.PI/2);g.rotateX(Math.PI/2);mesh(g,shell,[0,top+6.55,z],false,room)
  for(let x=-W*.72;x<=W*.73;x+=W*.36)spots.push([[x,top-.28,z+2.1]])
 }
 many(new T.CylinderGeometry(.09,.09,.05,14),light(0xffd9a8,5),spots,room)
 // Proscenium.
 const side=W-open
 if(side>.1)for(const s of [-1,1])slab([s*(open+side/2),top/2-.4,-.35],[side,top+.8,.5],panel,false,room)
 slab([0,(top+rig)/2,-.35],[W*2,Math.max(.3,top-rig),.5],panel,false,room)
 for(const s of [-1,1])box([s*open,rig/2,-.08],[.2,rig,.16],trim,false,room);box([0,rig,-.08],[open*2+.2,.2,.16],trim,false,room)
}

// ---------- Stage ----------
const L=o=>{o.traverse(k=>k.layers.enable(1));return o}
const deep=park?13:amphi?9:8.4,floorMat=mat({...boards(26,34,indoor?25:20)(stageWidth/3.4,deep/3.4),roughness:.42})
if(!indoor)floorMat.color.set(0x9b9aa2)
slab([0,TOP/2-.35,-deep/2],[stageWidth+2,TOP+.62,deep],indoor?mat({...boards(22,40,17)(1,1),roughness:.5}):black)
const floor=mesh(new T.PlaneGeometry(stageWidth+2,deep).rotateX(-Math.PI/2),floorMat,[0,TOP,-deep/2],false)
box([0,TOP-.03,.02],[stageWidth+2,.035,.04],light(0xffa95a,1.7),false,stageSet)
const velvetMap=(hue,sat,k)=>new T.CanvasTexture(canvas(8,256,(g,w,h)=>{const f=g.createLinearGradient(0,0,0,h);f.addColorStop(0,`hsl(${hue} ${sat}% ${k}%)`);f.addColorStop(1,`hsl(${hue} ${sat}% ${k*1.5}%)`);g.fillStyle=f;g.fillRect(0,0,w,h)}))
const velvet=mat({map:velvetMap(348,68,20),roughness:.72,side:T.DoubleSide}),drape=mat({color:0x111015,roughness:.95,side:T.DoubleSide})
velvet.map.colorSpace=T.SRGBColorSpace
function curtain(x,y,w,h,z,m,fold=.3){
 const g=new T.PlaneGeometry(w,h,Math.ceil(w/fold*9),10),p=g.attributes.position
 for(let i=0;i<p.count;i++){const X=p.getX(i),t=.5-p.getY(i)/h,s=X/fold*Math.PI*2;p.setZ(i,(Math.sin(s)+.35*Math.sin(s*2.3+1)+.3*Math.sin(X*1.7))*fold*.3*(.75+.4*t));p.setX(i,X+Math.sin(s*2)*fold*.06)}
 g.computeVertexNormals();return mesh(g,m,[x,y,z],true,stageSet)
}
const screenW=stageWidth*(park?.56:.62),screenH=park?6.6:amphi?4.2:3.7,screenY=TOP+(park?1.9:amphi?1.7:1.75)+screenH/2,screenZ=-deep+1.1
if(indoor){
 for(const s of [-1,1]){curtain(s*(stageWidth/2+.25),rig/2+.1,2.1,rig+.2,-.95,velvet,.34);for(const z of [-3,-5.2])curtain(s*(stageWidth/2+.4),rig/2,1.9,rig,z,drape)}
 curtain(0,rig-.45,stageWidth+2.4,1.5,-.8,velvet,.4);curtain(0,rig-.2,stageWidth+2,1.6,-3.4,drape);curtain(0,rig/2,stageWidth+3,rig+1,-deep+.35,drape,.5)
}else if(amphi){
 const rock=mat({...blocks()(1,1),roughness:.95});slab([0,2.1,-deep-.8],[stageWidth+9,5.2,1],rock,true,stageSet,3.2)
 for(const s of [-1,1])for(let i=0;i<3;i++){
  const x=s*(stageWidth/2+.9+i*1.7),col=mat({...plaster(2,3),color:0xcdbb98,roughness:.8})
  mesh(new T.CylinderGeometry(.27,.32,4.3,24),col,[x,2.4,-deep+.2],true,stageSet);box([x,4.65,-deep+.2],[.85,.24,.85],col,true,stageSet)
 }
}else curtain(0,rig/2+TOP/2,stageWidth+1,rig-TOP,-deep+.2,drape,.6)
// Truss: chords with diagonal bracing.
function truss(a,b,size=.32,parent=stageSet){
 const A=new T.Vector3(...a),B=new T.Vector3(...b),dir=B.clone().sub(A),len=dir.length();dir.normalize()
 const n1=new T.Vector3(0,Math.abs(dir.y)>.9?0:1,Math.abs(dir.y)>.9?1:0),n2=dir.clone().cross(n1),list=[],up=new T.Vector3(0,1,0)
 const bar=(p,q,r)=>{const d=q.clone().sub(p),e=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(up,d.clone().normalize()));list.push([p.clone().lerp(q,.5).toArray(),[e.x,e.y,e.z],[r,d.length(),r]])}
 const at=(t,i)=>A.clone().addScaledVector(dir,t).addScaledVector(n1,(i&1?.5:-.5)*size).addScaledVector(n2,(i&2?.5:-.5)*size)
 for(let i=0;i<4;i++)bar(at(0,i),at(len,i),.026)
 const n=Math.max(2,Math.round(len/(size*1.5)));for(let k=0;k<n;k++)for(const [i,j] of [[0,1],[2,3],[0,2],[1,3]])bar(at(len*k/n,k%2?i:j),at(len*(k+1)/n,k%2?j:i),.013)
 many(new T.CylinderGeometry(1,1,1,7),steel,list,parent,true)
}
const half=stageWidth/2+(indoor?.4:1.3),frontZ=indoor?-1.5:-.5,rows3=[frontZ,-deep*.45,-deep+1.9]
for(const z of rows3)truss([-half,rig-.35,z],[half,rig-.35,z],park?.5:.32)
if(!indoor){for(const s of [-1,1]){truss([s*half,0,frontZ],[s*half,rig,frontZ],park?.6:.4);truss([s*half,0,-deep+.6],[s*half,rig,-deep+.6],park?.6:.4)}
 if(park){const roof=box([0,rig+.6,-deep/2],[stageWidth+5,.25,deep+3],black,true,stageSet);roof.rotation.x=-.05}}
// Moving heads, with lenses that bloom.
const HUES=[[0xffd9a6,0xff5f7d,0x5b7cff,0xffb057],[0xffe0b5,0x3fc8ff,0x9a62ff,0xff8a4a],[0xffd6a0,0xff7a3d,0xff4470,0x6fa0ff]]
const title0=old?.title||hall.name,hues=HUES[[...title0].reduce((a,c)=>a+c.charCodeAt(0),0)%3]
const lamps=[],nLamp=park?10:7
for(const [row,z] of rows3.entries())for(let i=0;i<nLamp;i++){
 if(row===1&&i%2)continue
 const x=(i/(nLamp-1)-.5)*(stageWidth*(indoor?.72:.94)),p=new T.Vector3(x,rig-.72,z)
 const aim=row===0?new T.Vector3(x*.28,TOP+.8,-3.2-(i%2)):new T.Vector3(x*(1.15+.2*(i%3)),row===2?-1:TOP,row===2?6+3*(i%3):-2.4)
 lamps.push({p,aim,row,color:new T.Color(hues[row===0?(i%3===1?1:0):1+(i+row)%3])})
}
const heads=[],lens=[]
for(const l of lamps){
 const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,-1,0),l.aim.clone().sub(l.p).normalize()),e=new T.Euler().setFromQuaternion(q)
 heads.push([l.p.toArray(),[e.x,e.y,e.z]]);const f=l.p.clone().add(new T.Vector3(0,-.2,0).applyQuaternion(q));lens.push([f.toArray(),[e.x,e.y,e.z],[1,1,1],l.color.clone().multiplyScalar(l.row===2?9:3.5)])
}
many(new T.CylinderGeometry(.12,.16,.36,16),gear,heads,stageSet,true);many(new T.CylinderGeometry(.13,.13,.03,18),new T.MeshBasicMaterial(),lens,stageSet)
// Beams: brighter along the axis, fading with distance, with slow haze.
const beamMat=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,uniforms:{power:{value:1}},
 vertexShader:'attribute vec3 tint;varying vec3 vN,vV,vT,vP;varying float vL;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vL=.5-position.y;vN=normalize(mat3(instanceMatrix)*normal);vV=normalize(cameraPosition-w.xyz);vT=tint;vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
 fragmentShader:'uniform float power;varying vec3 vN,vV,vT,vP;varying float vL;void main(){float a=pow(abs(dot(normalize(vN),normalize(vV))),2.6);float h=.72+.28*sin(vP.x*1.3+sin(vP.y*1.7)*1.4+vP.z*.8)*sin(vP.y*2.1+vP.z*1.1);gl_FragColor=vec4(vT*a*h*power*exp(-vL*2.6)*(1.-smoothstep(.8,1.,vL)),1.);}'})
{
 const g=new T.CylinderGeometry(.13,1,1,36,1,true),tint=[],list=[],used=lamps.filter((l,i)=>l.row!==1||i%2===0)
 for(const l of used){
  const d=l.aim.clone().sub(l.p),len=l.row===2?d.length()*1.5:d.length();d.normalize();const e=new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,-1,0),d)),r=len*(l.row===2?.055:.1)
  list.push([l.p.clone().addScaledVector(d,len/2+.2).toArray(),[e.x,e.y,e.z],[r,len,r]]);tint.push(...l.color.clone().multiplyScalar(l.row===2?.34:.13).toArray())
 }
 g.setAttribute('tint',new T.InstancedBufferAttribute(new Float32Array(tint),3));const o=many(g,beamMat,list);o.receiveShadow=false;o.renderOrder=5
}
// LED wall artwork. The show name is drawn on it.
const wall=mesh(new T.PlaneGeometry(screenW,screenH),light(0x20222c,1),[0,screenY,screenZ],false,stageSet)
box([0,screenY,screenZ-.12],[screenW+.24,screenH+.24,.16],black,true,stageSet)
const sideScreens=park?[-1,1].map(s=>{box([s*(stageWidth/2+6.4),6.6,-1.2],[8.4,5,.3],black,true,stageSet);truss([s*(stageWidth/2+2.6),0,-1.4],[s*(stageWidth/2+2.6),10.4,-1.4],.5);truss([s*(stageWidth/2+10.2),0,-1.4],[s*(stageWidth/2+10.2),10.4,-1.4],.5);truss([s*(stageWidth/2+2.6),10,-1.4],[s*(stageWidth/2+10.2),10,-1.4],.5);return mesh(new T.PlaneGeometry(8.1,4.7),wall.material,[s*(stageWidth/2+6.4),6.6,-1.03],false,stageSet)}):[]
const mean=new T.Color(hues[1]).lerp(new T.Color(hues[2]),.45)
function marquee(text){
 const w=1536,art=h=>{const c=canvas(w,h,g=>{
  const css=(v,k=1)=>'#'+new T.Color(v).multiplyScalar(k).getHexString(),f=g.createLinearGradient(0,0,w,h);f.addColorStop(0,css(hues[2],.16));f.addColorStop(.5,css(hues[1],.3));f.addColorStop(1,css(hues[3],.34));g.fillStyle=f;g.fillRect(0,0,w,h)
  g.globalCompositeOperation='lighter'
  for(let i=0;i<26;i++){const a=-Math.PI*(i+.5)/26+rnd()*.05,x=w/2,y=h*1.12;g.save();g.translate(x,y);g.rotate(a);const k=g.createLinearGradient(0,0,w*.8,0);k.addColorStop(0,css(hues[i%3+1],.5));k.addColorStop(1,'transparent');g.fillStyle=k;g.globalAlpha=.25+rnd()*.3;g.beginPath();g.moveTo(0,0);g.lineTo(w*.8,-14-rnd()*26);g.lineTo(w*.8,14+rnd()*26);g.fill();g.restore()}
  for(let i=0;i<130;i++){const r=4+rnd()**3*h*.17,x=rnd()*w,y=rnd()*h,k=g.createRadialGradient(x,y,r*.1,x,y,r);k.addColorStop(0,css(hues[i%4],.5));k.addColorStop(.82,css(hues[i%4],.34));k.addColorStop(1,'transparent');g.globalAlpha=.1+rnd()*.3;g.fillStyle=k;g.fillRect(x-r,y-r,r*2,r*2)}
  g.globalAlpha=1;g.globalCompositeOperation='source-over'
  const calm=g.createRadialGradient(w/2,h/2,h*.1,w/2,h/2,w*.52);calm.addColorStop(0,'rgba(6,5,16,.74)');calm.addColorStop(.6,'rgba(6,5,16,.5)');calm.addColorStop(1,'rgba(6,5,16,.12)');g.fillStyle=calm;g.fillRect(0,0,w,h)
  g.textAlign='center';g.textBaseline='middle';g.direction='rtl';let size=h*.44;do g.font='900 '+(size-=6)+'px Heebo,Arial';while(g.measureText(text).width>w*.88&&size>34)
  g.shadowColor=css(hues[1]);g.shadowBlur=34;g.fillStyle='#fff';g.fillText(text,w/2,h/2);g.shadowBlur=0
  g.fillStyle='rgba(0,0,0,.13)';for(let y=0;y<h;y+=4)g.fillRect(0,y,w,1.3);for(let x=0;x<w;x+=4)g.fillRect(x,0,1.3,h)
 });const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return new T.MeshBasicMaterial({map:t,color:new T.Color(1.12,1.12,1.12)})}
 wall.material=art(Math.round(w*screenH/screenW));if(park){const m=art(Math.round(w*4.7/8.1));sideScreens.forEach(o=>o.material=m)}
 dirty()
}
// Performer and instruments: generic figures, not a likeness.
const people=mat({vertexColors:true,roughness:.78,side:T.DoubleSide})
const singer=mesh(figure(2,true,true,{long:false,n:28,skin:0xb98363,hair:0x1d1512,coat:0x20222e,trousers:0x15151c}),people,[0,TOP+1.75,-2.4],true,stageSet)
singer.rotation.y=Math.PI
const chrome=mat({color:0xc9ccd4,metalness:1,roughness:.2}),tube=(a,b,r,m=chrome)=>{const A=new T.Vector3(...a),d=new T.Vector3(...b).sub(A),o=mesh(new T.CylinderGeometry(r,r,d.length(),10),m,A.clone().addScaledVector(d,.5).toArray(),true,stageSet);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o}
tube([.55,TOP,-2.1],[.55,TOP+1.35,-2.1],.012);mesh(new T.CylinderGeometry(.15,.17,.03,24),gear,[.55,TOP+.015,-2.1],true,stageSet)
for(const s of concert?[-3,-1,1,3]:[-1,1]){const g=new T.CylinderGeometry(.34,.34,.62,3);g.rotateZ(Math.PI/2);const o=mesh(g,gear,[s*(stageWidth*.11),TOP+.17,-.75],true,stageSet);o.rotation.x=.5;o.scale.y=.8}
if(concert){
 const back=-deep+2.6,ris=TOP+.42;slab([0,TOP+.21,back],[3.4,.42,2.5],black,true,stageSet)
 const drum=(r,h,p,rot=[0,0,0],c=0x8c1f2c)=>{const o=mesh(new T.CylinderGeometry(r,r,h,30,1,true),mat({color:c,roughness:.25,metalness:.35,side:T.DoubleSide}),p,true,stageSet);o.rotation.set(...rot);for(const y of [-1,1]){const k=mesh(new T.CylinderGeometry(r*1.02,r*1.02,.025,30),y>0?mat({color:0xe9e6df,roughness:.6}):chrome,[0,y*h/2,0],true,o)}L(o)}
 drum(.29,.42,[0,ris+.31,back+.35],[Math.PI/2,0,0]);drum(.15,.2,[-.24,ris+.82,back+.3],[.35,0,0]);drum(.16,.22,[.2,ris+.82,back+.3],[.35,0,0]);drum(.2,.36,[.62,ris+.36,back-.05]);drum(.18,.14,[-.55,ris+.62,back],[.1,0,0],0xc9ccd4)
 for(const [x,y,z] of [[-.85,1.02,.15],[.9,1.25,.1],[-.42,1.38,.35]]){const o=mesh(new T.CylinderGeometry(.24,.25,.012,34),mat({color:0xd9a441,metalness:1,roughness:.25}),[x,ris+y,back+z],true,stageSet);o.rotation.z=x*.2;tube([x,ris,back+z],[x,ris+y,back+z],.011)}
 const crew=[[0,ris+1.42,back-.5,0x2a2a33],[-stageWidth*.25,TOP+1.74,-deep*.5,0x3a2530],[stageWidth*.25,TOP+1.74,-deep*.5,0x23303a]]
 crew.forEach(([x,y,z,c],i)=>{const o=mesh(figure(i?4:0,true,false,{n:22,coat:c,long:i===1,sleeves:true,hair:0x1c1512}),people,[x,y,z],true,stageSet);o.rotation.y=Math.PI+x*.03})
 for(const s of [-1,1]){
  const x=s*stageWidth*.25,z=-deep*.5+.42,body=mesh(rounded(.42,.33,.05,.14,8,2),mat({color:s<0?0xb0561e:0x1f3f6e,roughness:.2,metalness:.1}),[x,TOP+.98,z-.2],true,stageSet);body.rotation.z=.35*s
  const neck=box([x+s*.42,TOP+1.17,z-.2],[.7,.045,.03],mat({color:0x3b2415,roughness:.5}),true,stageSet);neck.rotation.z=.35*s
  for(const y of [0,1])mesh(rounded(.78,.72,.36,.04),gear,[x+s*1.25,TOP+.38+y*.74,-deep*.5-.9],true,stageSet)
 }
 const kx=-stageWidth*.36;box([kx,TOP+.95,-3.1],[1.35,.11,.36],gear,true,stageSet).rotation.y=.5
}
// Flown loudspeakers.
for(const s of [-1,1])for(let j=0;j<(park?11:6);j++){
 const k=park?1.5:.85,o=mesh(rounded(.95*k,.27*k,.42*k,.03),gear,[s*(indoor?stageWidth/2+1.35:stageWidth/2+2.1),(indoor?rig+.1:rig-.8)-j*.29*k,(indoor?.5:.3)+.013*j*j*k],true,stageSet);o.rotation.x=.02+j*.035
}
L(stageSet)

// ---------- Sky and surroundings ----------
let dome=null
if(!indoor){
 dome=mesh(new T.SphereGeometry(800,40,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{low:{value:new T.Color(amphi?0x8a4f3a:0x3d2c47)},mid:{value:new T.Color(0x18254c)},high:{value:new T.Color(0x040714)}},
  vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform vec3 low,mid,high;varying vec3 d;float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
   void main(){vec3 v=normalize(d);float e=max(v.y,0.);vec3 c=mix(mix(low,mid,smoothstep(0.,.16,e)),high,smoothstep(.1,.7,e))*.62;
   vec3 g=v*260.,i=floor(g);float s=h(i);float r=length(fract(g)-.5);c+=vec3(.85,.9,1.)*step(.9965,s)*smoothstep(.36,.05,r)*smoothstep(.03,.3,e)*(.4+3.*fract(s*91.));gl_FragColor=vec4(c,1.);}`}),[0,-6,0],false,night)
 dome.receiveShadow=false
 // Tree line and distant town.
 const trees=[],trunks=[],lamps2=[]
 for(let i=0;i<(park?150:46);i++){
  const s=i%2?1:-1,z=park?-25+rnd()*190:20+rnd()*70,x=s*(park?62+rnd()*55:58+rnd()*40),h=5+rnd()*6
  trunks.push([[x,h*.25,z],[0,0,0],[.25,h*.55,.25]]);for(let k=0;k<5;k++)trees.push([[x+rnd()*3.4-1.7,h*(.55+rnd()*.4),z+rnd()*3.4-1.7],[rnd()*3,rnd()*3,0],[1.6+rnd()*1.7,1.3+rnd()*1.4,1.6+rnd()*1.7],new T.Color(0x1d3a20).multiplyScalar(.6+rnd()*.7)])
 }
 const leaf=new T.IcosahedronGeometry(1,3),lp=leaf.attributes.position;for(let i=0;i<lp.count;i++){const v=new T.Vector3().fromBufferAttribute(lp,i),k=1+.17*Math.sin(v.x*9+v.y*5)*Math.sin(v.z*8+v.y*7);lp.setXYZ(i,v.x*k,v.y*k,v.z*k)}leaf.computeVertexNormals()
 many(leaf,mat({color:0xffffff,roughness:1}),trees,night);many(new T.CylinderGeometry(.6,1,1,7),mat({color:0x2b2019}),trunks,night)
 if(park){
  const towers=[];for(let i=0;i<60;i++){const h=18+rnd()**2*90;towers.push([[(i-30)*13+rnd()*8,h/2-4,-210-rnd()*140],[0,rnd()*.4,0],[10+rnd()*9,h,12]])}
  const win=new T.CanvasTexture(canvas(128,512,(g,w,h)=>{g.fillStyle='#04060b';g.fillRect(0,0,w,h);for(let y=4;y<h;y+=9)for(let x=4;x<w;x+=10)if(rnd()<.34){g.fillStyle=rnd()<.75?'#ffcf93':'#bcd8ff';g.globalAlpha=.15+rnd()*.6;g.fillRect(x,y,5,4)}}));win.colorSpace=T.SRGBColorSpace
  many(new T.BoxGeometry(),new T.MeshBasicMaterial({map:win,color:0xb0b0b0}),towers,night)
  for(const s of [-1,1])for(const z of [46,78]){truss([s*24,0,z],[s*24,9,z],.5,night);for(let j=0;j<6;j++)mesh(rounded(1.2,.36,.6,.03),gear,[s*24,8.4-j*.4,z-.55+.02*j*j],true,night)}
 }
}

// ---------- Seats ----------
if(indoor){const g=canvas(256,256,(g,w)=>{const f=g.createRadialGradient(128,128,10,128,128,128);f.addColorStop(0,'#3a3c50');f.addColorStop(.3,'#23242f');f.addColorStop(.6,'#13131b');f.addColorStop(1,'#0b0b12');g.fillStyle=f;g.fillRect(0,0,w,w)}),t=new T.CanvasTexture(g);t.colorSpace=T.SRGBColorSpace;mesh(new T.PlaneGeometry(320,320).rotateX(-Math.PI/2),mat({map:t,roughness:.6}),[0,-.68,depth*.5],false,plan)}
const upper=seats.some(s=>s.shift),mapDepth=Math.max(depth,...seats.map(s=>s.z+(s.shift?.z||0)))+2
const mapY=s=>s.y+(s.shift?.y||0),mapZ=s=>s.z+(s.shift?.z||0)
if(upper){slabs.forEach((k,i)=>{const z0=k.z0+k.shift.z-.7,z1=k.z0+k.shift.z+(k.rows-.2)*DEPTH+1;slab([0,-.35,(z0+z1)/2],[width-.2,.6,z1-z0],mat({...rug(1,1),roughness:1}),true,plan)})}
const N=seats.length,set=(geo,m,n=N,cast=false)=>{const o=new T.InstancedMesh(geo,m,n);o.castShadow=cast;o.receiveShadow=true;o.frustumCulled=false;o.count=0;scene.add(o);return o}
const fabric=mat({...cloth(amphi?1:2,amphi?1:2),roughness:.92}),woodBack=mat({...boards(24,45,24)(1,1),roughness:.38})
if(amphi){fabric.normalMap=null;fabric.map=null;fabric.roughness=.45}
const ghost=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false})
const NEAR=coarse?170:420
function kit(curve,bevel,n){
 const pan=rounded(.47,.47,.13,.09,curve,bevel).rotateX(-Math.PI/2),back=rounded(.47,amphi?.42:.6,amphi?.05:.1,.13,curve,bevel)
 return {n,pan:set(pan,fabric,n),back:set(back,fabric,n),shell:amphi?null:set(rounded(.475,.56,.035,.11,curve,bevel).translate(0,-.03,.066),woodBack,n),arm:amphi?null:set(rounded(.06,.4,.04,.02,curve,1,.01).rotateX(-Math.PI/2),woodBack,n),post:set(new T.BoxGeometry(amphi?.3:.045,.36,amphi?.04:.34),gear,n)}
}
const fine=park?null:kit(6,3,Math.min(N,NEAR)),plainKit=park?null:kit(2,1,N)
const shadowPan=park?null:set(new T.BoxGeometry(.45,.12,.45),ghost,N,true),shadowBack=park?null:set(new T.BoxGeometry(.45,.58,.12),ghost,N,true)
const base2=amphi?[0xb9ab8e,0xa89a7c]:[0x8e1730,0x7d1229],tones=base2.map(c=>new T.Color(c)),pick=new T.Color(0xffc22e)
seats.forEach((s,i)=>{s.i=i;s.tone=tones[rows.indexOf(s.row)%2].clone().multiplyScalar(.9+rnd()*.2)})

// ---------- Audience ----------
const SKIN=[0xc08a68,0xa56f50,0xd9a988,0x7c4e38],HAIR=[0x1d1512,0x35231a,0x5a3b25,0x8a8078],COAT=[0x3c4a63,0x5b3140,0x3a3a40,0x6d6250,0x2f4b46,0x7a7480,0x8a4a3a,0xb7ada0]
const crowdN=park?24:12
const crowds=[],crowdFine=[]
for(let k=0;k<crowdN;k++)for(const near of [0,1]){
 const g=figure(park?[0,1,3,2,6,9,5,7][k%8]:k,park,false,{n:near?26:8,skin:SKIN[k*7%4],hair:HAIR[(k*5+(k>>2))%4],coat:COAT[k*3%8],long:k%3===1,sleeves:k%2===0,trousers:[0x20263a,0x2a2520,0x15161c][k%3]})
 ;(near?crowdFine:crowds).push(set(g,people,near?60:Math.ceil(N/crowdN)+60,true))
}
const guests=seats.filter(()=>rnd()<(park?1:.72)).map(s=>({s,k:Math.floor(rnd()*crowdN),h:park?1.6+rnd()*.24:1.27+rnd()*.1,turn:(rnd()-.5)*.3,w:.93+rnd()*.14,dx:(rnd()-.5)*(park?.2:.05)}))

const m4=new T.Matrix4(),q4=new T.Quaternion(),Y=new T.Vector3(0,1,0),P=new T.Vector3(),ONE=new T.Vector3(1,1,1),local=new T.Matrix4(),tilt=new T.Matrix4().makeRotationX(.16)
let chosen=null,yaw=0,pitch=0,mode='map'
function place(map){
 room.visible=!map;plan.visible=map;stageSet.visible=true
 for(const s of slabs)s.group.position.set(0,map?s.shift.y:0,map?s.shift.z:0)
 for(const o of [...crowds,...crowdFine])o.count=0
 if(!park){
  for(const k of [fine,plainKit])for(const o of Object.values(k))if(o?.isInstancedMesh)o.count=0
  const put1=(o,m,s,c)=>{if(!o)return;o.setMatrixAt(o.count,m);if(c)o.setColorAt(o.count,c);o.count++}
  const order=map?seats:[...seats].sort((a,b)=>Math.hypot(a.x-chosen.x,a.y-chosen.y,a.z-chosen.z)-Math.hypot(b.x-chosen.x,b.y-chosen.y,b.z-chosen.z))
  shadowPan.count=shadowBack.count=0
  order.forEach((s,i)=>{
   const k=!map&&i<fine.n?fine:plainKit,c=s===chosen?pick:s.tone
   m4.compose(P.set(s.x,map?mapY(s):s.y,map?mapZ(s):s.z),q4.setFromAxisAngle(Y,s.a||0),ONE)
   const at=(x,y,z,r)=>{local.makeTranslation(x,y,z);if(r)local.multiply(tilt);return local.premultiply(m4)}
   put1(k.pan,at(0,.43,0),s,c);put1(shadowPan,local,s);put1(k.back,at(0,.77,.25,true),s,c);put1(shadowBack,local,s);put1(k.shell,local,s)
   put1(k.arm,at(.262,.64,.05),s);put1(k.post,amphi?at(0,.19,.02):at(.262,.4,.06),s)
  })
  for(const k of [fine,plainKit])for(const o of Object.values(k))if(o?.isInstancedMesh){o.instanceMatrix.needsUpdate=true;if(o.instanceColor)o.instanceColor.needsUpdate=true}
  shadowPan.instanceMatrix.needsUpdate=shadowBack.instanceMatrix.needsUpdate=true
 }
 if(!map||park)for(const g of guests){
  const s=g.s;if(s===chosen)continue
  let near=0
  if(chosen){
   const dx=s.x-chosen.x,dz=s.z-chosen.z,dy=s.y-chosen.y,d=Math.hypot(dx,dz)
   if(d<(park?.62:.3))continue
   // Seated heads straight ahead are left out: this model does not measure obstruction.
   const ax=-chosen.x,az=-3-chosen.z,l=Math.hypot(ax,az),along=(dx*ax+dz*az)/l,off=Math.abs(dx*az-dz*ax)/l
   if(along>0&&along<(park?2.2:7)&&off<(park?.3:Math.max(along<1.7?.62:0,.2+along*.075))&&Math.abs(dy)<2)continue
   near=d<(park?5.5:4.5)&&along>-1?1:0
  }
  let o=(near?crowdFine:crowds)[g.k];if(near&&o.count>=60)o=crowds[g.k]
  m4.compose(P.set(s.x+g.dx,s.y+g.h,s.z+(park?0:.04)),q4.setFromAxisAngle(Y,(s.a||Math.atan2(s.x,s.z+8)*(park?1:.5))+g.turn),new T.Vector3(g.w,g.h/(park?1.74:1.32),1));o.setMatrixAt(o.count++,m4)
 }
 for(const o of [...crowds,...crowdFine])o.instanceMatrix.needsUpdate=true
 exposure(map)
}

// ---------- Light. Each picture averages many samples of these lamps ----------
const fill=new T.HemisphereLight(0xb8c0ff,0x3a2a22,1);scene.add(fill)
const dir=(size,k)=>{const l=new T.DirectionalLight(0xffffff,k);l.castShadow=true;l.shadow.mapSize.set(size,size);l.shadow.bias=-.0006;l.shadow.normalBias=.035;scene.add(l,l.target);return l}
const spot=(size,angle,pen,decay)=>{const l=new T.SpotLight(0xffffff,1,0,angle,pen,decay);l.castShadow=true;l.shadow.mapSize.set(size,size);l.shadow.bias=-.0008;l.shadow.normalBias=.02;l.shadow.camera.near=.3;l.shadow.camera.far=90;scene.add(l,l.target);return l}
const sky=dir(coarse?1536:2048,1),lamp=spot(1024,.5,.6,1.4),glow=spot(1024,1.25,.9,1.5)
const skyColor=new T.Color(indoor?0xffdcb8:0x9fb4ff),followColor=new T.Color(0xffe6c8)
scene.traverse(o=>{if(o.isLight)o.layers.enable(1)})
const power={sky:1,lamp:1,glow:1}
function exposure(map){
 fill.intensity=map?(indoor?2.3:1.5):indoor?.42:.5
 power.sky=map?(indoor?4.6:3.4):indoor?1.15:1.1;power.lamp=map?.8:1;power.glow=map?.35:1
 beamMat.uniforms.power.value=map?.25:1
 picture.uniforms.vignette.value=map?.12:.3
 const R=map?Math.hypot(width,mapDepth+12)/2+2:Math.min(Math.hypot(width,depth+14)/2+3,amphi||park?46:60),c=map?mapDepth/2-2:Math.min(depth/2-2,R-14)
 sky.target.position.set(0,0,c);sky.userData={R,c};Object.assign(sky.shadow.camera,{left:-R,right:R,top:R,bottom:-R,near:1,far:R*4});sky.shadow.camera.updateProjectionMatrix()
}
const D=new T.Vector3()
function relight(i){
 const a=halton(i,2),b=halton(i,3),c=halton(i,5),d=halton(i,7)
 // Sky: a cosine-weighted direction, which gives soft contact shadows.
 const r=Math.sqrt(i?a*.96:.12),t=b*Math.PI*2+.9,{R,c:cz}=sky.userData;D.set(r*Math.cos(t),Math.sqrt(1-r*r),r*Math.sin(t)+(i?0:.2)).normalize()
 sky.position.set(D.x*R*2,D.y*R*2,cz+D.z*R*2);sky.color.copy(skyColor);sky.intensity=power.sky*2.1
 // Stage: one lamp per sample; every second sample is the follow spot.
 const follow=i%2===0,l=lamps[Math.floor(i/2*7)%lamps.length]
 const at=concertAim(follow),k=park?2.6:1
 if(follow){lamp.position.set((c-.5)*.7,indoor?rig-.6:rig+2.5,park?26:indoor?5.2+d*.5:11+d*.6);lamp.target.position.copy(at);lamp.angle=park?.09:.17;lamp.penumbra=.45;lamp.color.copy(followColor);lamp.intensity=power.lamp*(park?900:indoor?125:190)}
 else{lamp.position.copy(l.p);lamp.position.x+=(c-.5)*.25;lamp.position.z+=(d-.5)*.25;lamp.target.position.copy(l.aim);lamp.angle=.5;lamp.penumbra=.8;lamp.color.copy(l.color);lamp.intensity=power.lamp*k*(l.row===2?190:150)}
 // The LED wall lights the room as an area light.
 glow.position.set((halton(i,3)-.5)*screenW,screenY+(halton(i,5)-.5)*screenH,screenZ+.15);glow.target.position.set(glow.position.x*.6,park?1:.5,14);glow.color.copy(mean).lerp(followColor,.25);glow.intensity=power.glow*(park?330:amphi?150:95)
 renderer.shadowMap.needsUpdate=true
}
const heart=new T.Vector3(0,TOP+1.1,-2.4),concertAim=()=>heart

// Polished stage floor: a mirrored view of the stage set, blurred by roughness.
const mirror=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType}),mirrorCam=new T.PerspectiveCamera(),mirrorU={mirrorMap:{value:mirror.texture},mirrorMatrix:{value:new T.Matrix4()},mirrorSeed:{value:0},mirrorOn:{value:0}}
mirrorCam.matrixAutoUpdate=mirrorCam.matrixWorldAutoUpdate=false;mirrorCam.layers.set(1)
floorMat.onBeforeCompile=s=>{
 Object.assign(s.uniforms,mirrorU)
 s.vertexShader='uniform mat4 mirrorMatrix;varying vec4 vMirror;varying vec3 vWp;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvec4 wpM=modelMatrix*vec4(position,1.);vWp=wpM.xyz;vMirror=mirrorMatrix*wpM;')
 s.fragmentShader='uniform sampler2D mirrorMap;uniform float mirrorSeed,mirrorOn;varying vec4 vMirror;varying vec3 vWp;float mh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
  if(mirrorOn>.5){vec3 mv=normalize(cameraPosition-vWp);float fr=.045+.75*pow(1.-max(mv.y,0.),4.);vec2 uvm=vMirror.xy/vMirror.w;vec3 acc=vec3(0.);
   for(int k=0;k<4;k++){vec2 j=vec2(mh(gl_FragCoord.xy+float(k)*17.+mirrorSeed*7.1),mh(gl_FragCoord.yx+float(k)*31.+mirrorSeed*3.7))-.5;acc+=min(texture2D(mirrorMap,uvm+j*vec2(.012,.045)+normal.xy*.004).rgb,vec3(8.));}
   outgoingLight+=acc*.25*fr;}
  #include <opaque_fragment>`)
}
const flip=new T.Matrix4().makeScale(1,-1,1),plane=new T.Matrix4().set(1,0,0,0,0,-1,0,2*TOP,0,0,1,0,0,0,0,1),bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1)
function reflect(i){
 mirrorU.mirrorOn.value=mode==='eye'&&camera.position.y>TOP+.15?1:0;if(!mirrorU.mirrorOn.value)return
 mirrorCam.matrixWorld.multiplyMatrices(plane,camera.matrixWorld).multiply(flip);mirrorCam.matrixWorldInverse.copy(mirrorCam.matrixWorld).invert()
 mirrorCam.projectionMatrix.copy(camera.projectionMatrix);mirrorCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
 mirrorU.mirrorMatrix.value.copy(bias).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);mirrorU.mirrorSeed.value=i
 renderer.setRenderTarget(mirror);renderer.render(scene,mirrorCam)
}

// ---------- Camera ----------
const home=new T.Vector3(),gaze=new T.Quaternion(),right=new T.Vector3(),upv=new T.Vector3()
let W=1,H=1,ratio=1,waiting=false,slow=0,last=0
function aim(){
 const portrait=innerWidth<innerHeight
 camera.fov=mode==='eye'?(portrait?66:park||amphi?46:50):42
 if(mode==='map'){
  const free=portrait?.47:.6
  const a=.93,span=Math.max((width+2)/(2*Math.tan(camera.fov*Math.PI/360)*camera.aspect),(mapDepth+10)*Math.sin(a)/(2*Math.tan(camera.fov*Math.PI/360)*free))+mapDepth*.18
  const cz=(mapDepth-7)/2;home.set(0,Math.sin(a)*span,cz+Math.cos(a)*span);camera.position.copy(home);camera.lookAt(0,0,cz)
 }else{
  home.set(chosen.x,chosen.y+eyeHeight,chosen.z-.05);camera.position.copy(home)
  camera.lookAt(0,park?4.6:amphi?3:2.5,-4);camera.rotateOnWorldAxis(Y,yaw);camera.rotateX(pitch)
 }
 gaze.copy(camera.quaternion);camera.updateMatrixWorld();dirty()
}
const lift=()=>innerWidth<innerHeight?(mode==='map'?.045:.1):mode==='map'?.05:.08
function sample(i){
 const eye=mode==='eye'
 camera.setViewOffset(W,H,i?halton(i,2)-.5:0,(i?halton(i,3)-.5:0)+lift()*H,W,H)
 camera.position.copy(home);camera.quaternion.copy(gaze)
 if(eye&&i){
  // A small lens opening: the stage is sharp, the nearest heads are slightly soft.
  const r=.011*Math.sqrt(halton(i,5)),t=halton(i,7)*Math.PI*2,f=home.distanceTo(heart);right.set(1,0,0).applyQuaternion(gaze);upv.set(0,1,0).applyQuaternion(gaze)
  camera.position.addScaledVector(right,r*Math.cos(t)).addScaledVector(upv,r*Math.sin(t));camera.rotateY(r*Math.cos(t)/f);camera.rotateX(-r*Math.sin(t)/f)
 }
 camera.updateMatrixWorld();relight(i);reflect(i);picture.add(scene,camera)
}
function dirty(){picture.reset();if(!waiting){waiting=true;last=0;requestAnimationFrame(tick)}}
function tick(now){
 // Slow devices get fewer pixels instead of a long wait.
 if(last&&now-last>110&&now-last<2000&&++slow>4&&ratio>1){ratio=Math.max(1,ratio*.75);slow=0;size()}
 last=now;sample(picture.count);picture.show()
 camera.clearViewOffset();camera.position.copy(home);camera.quaternion.copy(gaze);camera.setViewOffset(W,H,0,lift()*H,W,H);camera.updateMatrixWorld()
 view3d.dataset.samples=picture.count
 if(picture.count<SAMPLES)requestAnimationFrame(tick);else waiting=false
}
function view(seat){
 chosen=seat;yaw=pitch=0;mode=seat?'eye':'map';document.body.dataset.mode=mode;place(!seat)
 if(seat){
  $('#row').value=rows.indexOf(seat.row);fill_();$('#seat').value=seat.row.seats.indexOf(seat)
  $('#status').textContent=seat.row.label+(park?' · נקודה ':' · כיסא ')+seat.num+' · כ־'+Math.round(Math.hypot(seat.x,seat.y,seat.z+2))+' מ׳ מהבמה (משוער)'
 }else $('#status').textContent=park?'בחרו אזור ונקודת עמידה':seats.length+' כיסאות'+(hall.type==='amphi'?' בדגם':'')+' · בחרו שורה וכיסא, או הקישו על כיסא'
 aim()
}
function fill_(){
 const row=rows[$('#row').value]
 $('#seat').replaceChildren(...[...row.seats].map((s,i)=>new Option((park?'נקודה ':'כיסא ')+s.num,i)))
 $('#seat').value=Math.floor(row.seats.length/2)
}
$('#row').replaceChildren(...rows.map((r,i)=>new Option(r.label,i)))
$('#row').onchange=fill_;fill_()
$('form').onsubmit=e=>{e.preventDefault();view(rows[$('#row').value].seats[$('#seat').value])}
$('#map').onclick=()=>view(null)
let down=null
view3d.onpointerdown=e=>{down={x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY};view3d.setPointerCapture(e.pointerId)}
view3d.onpointermove=e=>{
 if(!down||mode!=='eye')return
 yaw=Math.max(-1.6,Math.min(1.6,yaw+(e.clientX-down.px)*.004));pitch=Math.max(-.7,Math.min(.7,pitch+(e.clientY-down.py)*.003))
 down.px=e.clientX;down.py=e.clientY;aim()
}
view3d.onpointerup=e=>{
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
if(old){
 $('#event').textContent=old.title+' · התקיימה ב־'+new Date(old.date).toLocaleDateString('he-IL',{timeZone:'Asia/Jerusalem'})+' · הדמיה'
 $('#buy').textContent='לכתבה על ההופעה ↗';$('#buy').href=old.url;$('#buy').hidden=false
}
let sign=old?.title||hall.name.replace(/\s*\(.*?\)/g,'')
// The booking address is only taken from the list the visitor clicked, never from the URL.
try{
 const event=JSON.parse(sessionStorage.getItem('selectedShow:'+params.get('show')))
 const u=new URL(event.url)
 if(event.venue===hall.id&&u.protocol==='https:'&&['www.makore.co.il','live.tickchak.co.il','www.leaan.co.il'].includes(u.hostname)){
  $('#event').textContent=event.title+' · '+new Date(event.date).toLocaleString('he-IL',{timeZone:'Asia/Jerusalem',dateStyle:'short',timeStyle:'short'})
  sign=event.title
  $('#buy').textContent='לאתר המוכר ↗';$('#buy').href=event.url;$('#buy').hidden=false
 }
}catch{}
await document.fonts.load('900 100px Heebo')
function size(){
 W=Math.round(innerWidth*ratio);H=Math.round(innerHeight*ratio);renderer.setPixelRatio(1);renderer.setSize(W,H,false);picture.size(W,H);mirror.setSize(W>>1,H>>1)
}
function resize(){ratio=Math.min(2,devicePixelRatio);size();camera.aspect=innerWidth/innerHeight;aim()}
marquee(sign);onresize=resize;view(null);resize()
