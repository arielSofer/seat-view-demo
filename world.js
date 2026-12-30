import {cast} from './people.js'
import {pipeline,coarse,reflections,rounded,surface,noise} from './gfx.js'
import {venue,show} from './venues.js'
import * as T from './three.js'
import {sections,stage,singer,point,tau,lip} from './geometry.js'
export const scene=new T.Scene(),camera=new T.PerspectiveCamera(46,1,.04,600)
export const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:false,powerPreference:'high-performance'})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
const picture=pipeline(renderer,{samples:coarse?2:4,bloom:.3,threshold:.72,film:false,vignette:.1,exposure:1.12})
scene.background=new T.Color(0x0c1020)
scene.fog=new T.FogExp2(0x161422,.005)
const vec=(...p)=>new T.Vector3(...p),cube=new T.BoxGeometry(),ball=new T.SphereGeometry(1,8,6)
let seed=65
function random(){return (seed=seed*16807%2147483647)/2147483647}
function basic(color,props){return new T.MeshBasicMaterial({color,...props})}
function mesh(g,m,p=[0,0,0],size=[1,1,1]){
 const o=new T.Mesh(g,m);o.position.set(...p);o.scale.set(...size);scene.add(o);return o
}
const box=(p,size,color)=>mesh(cube,basic(color),p,size)
function texture(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t
}
const glow=texture(128,128,c=>{
 let g=c.createRadialGradient(64,64,0,64,64,64)
 for(const [t,a] of [[0,1],[.05,.68],[.2,.11],[.55,.012],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+a+')')
 c.fillStyle=g;c.fillRect(0,0,128,128)
})
const additive={transparent:true,depthWrite:false,blending:T.AdditiveBlending}
function halo(p,size,color,opacity=1){
 const o=new T.Sprite(new T.SpriteMaterial({map:glow,color,opacity,...additive}))
 o.position.set(...p);o.scale.setScalar(size);scene.add(o);return o
}
// Poured concrete: grain, stains and form lines computed from the position in the hall.
const concrete=new T.MeshStandardMaterial({color:0xffffff,roughness:.93,side:T.DoubleSide})
concrete.onBeforeCompile=s=>{
 s.vertexShader='varying vec3 cp;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  vec4 cw=vec4(position,1.);
  #ifdef USE_INSTANCING
   cw=instanceMatrix*cw;
  #endif
  cp=(modelMatrix*cw).xyz;`)
 s.fragmentShader=`varying vec3 cp;float ch(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
  float cn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(ch(i),ch(i+vec3(1,0,0)),f.x),mix(ch(i+vec3(0,1,0)),ch(i+vec3(1,1,0)),f.x),f.y),mix(mix(ch(i+vec3(0,0,1)),ch(i+vec3(1,0,1)),f.x),mix(ch(i+vec3(0,1,1)),ch(i+vec3(1,1,1)),f.x),f.y),f.z);}
 `+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=.62+.3*cn(cp*1.3)+.24*cn(cp*7.)+.2*cn(cp*43.);')
}
function batch(g,items,lit=false){
 let obj=new T.InstancedMesh(g,lit.isMaterial?lit:lit?new T.MeshLambertMaterial():basic('white'),items.length),temp=new T.Object3D()
 items.forEach(([p,size,color,a=0],i)=>{
  temp.position.set(...p);temp.rotation.y=a;temp.scale.set(...size);temp.updateMatrix()
  obj.setMatrixAt(i,temp.matrix);obj.setColorAt(i,new T.Color(color))
 })
 scene.add(obj);return obj
}
function strip(start,end,path,color,steps=100,lit=null){
 const v=[]
 for(let i=0;i<=steps;i++)v.push(...path(start+(end-start)*i/steps))
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3))
 let idx=[]
 for(let i=0;i<steps*2;i+=2)idx.push(i,i+1,i+2,i+2,i+1,i+3)
 g.setIndex(idx)
 if(lit){g.computeVertexNormals();const n=(steps+1)*2,c=new T.Color(color),col=new Float32Array(n*3);for(let i=0;i<n;i++)c.toArray(col,i*3);g.setAttribute('color',new T.BufferAttribute(col,3));const o=mesh(g,lit);o.receiveShadow=true;return o}
 return mesh(g,basic(color,{side:T.DoubleSide}))
}
function ring(d,y,h,color,d2=d){return strip(0,tau,a=>[...point(a,d,y),...point(a,d2,y+h)],color,160)}
// The closed roof is cut away for navigation. The signed section shows a
// sloped perimeter and a central steel span above the court.
export const roof=new T.Group()
scene.add(roof)
const original=venue.id==='menora',holon=venue.id==='holon'
if(original)roof.add(ring(26.5,17.8,4.3,0x16131e,10))
roof.add(mesh(new T.CylinderGeometry(28,28,.24,96),basic(0x13131b),[0,22,0],[1,1,1.42]))

function chord(a,b){
 const delta=b.clone().sub(a)
 const beam=mesh(cube,basic(0x211d28),a.clone().lerp(b,.5).toArray(),[.11,.12,delta.length()])
 beam.lookAt(b);roof.add(beam)
}
for(let z=-28;z<=28;z+=7){
 const half=Math.sqrt(1-(z/39)**2)*24
 chord(vec(-half,18.4,z),vec(half,18.4,z))
 for(let i=0;i<12;i++)chord(vec(-half+i*half/6,i%2?21.7:18.4,z),vec(-half+(i+1)*half/6,i%2?18.4:21.7,z))
}
const walls=new T.Group()
scene.add(walls)
if(original){
roof.add(ring(24.8,17,1.5,0x211e29))
ring(25,0,18,0x171827);ring(25,18,.2,0x44343a,27);ring(25,18.24,.02,0xffbd74,25.22)
ring(24,15,3,0x24212b,26)
ring(lip.d,lip.bottom,.86,0x19172a)
ring(lip.d-.02,lip.bottom+.58,.12,0xff943d)
ring(lip.d,lip.bottom,0,0x11111a,14.1)
ring(13.1,5.6,2.55,0x191824)
ring(13,6,.08,0xffd480)
}
else {
 const w=holon?31:27,h=holon?38:34,accent=holon?0xb986ff:0xff5340
 if(holon){
  for(const [height,thickness,color] of [[0,16,0x201b34],[11,.18,accent],[15.8,.24,0xffcda2]]){
   walls.add(strip(0,tau,a=>{
    const x=w*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.49,z=h*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.49
    return [x,height,z,x,height+thickness,z]
   },color,144))
  }
 }else{
  for(const sign of [-1,1]){
   walls.add(box([sign*w,8,0],[.3,16,h*2],0x261923))
   walls.add(box([0,8,sign*h],[w*2,16,.3],0x221825))
   for(const y of [9,15.8]){
    walls.add(box([sign*(w-.2),y,0],[.2,.15,h*2],accent))
    walls.add(box([0,y,sign*(h-.2)],[w*2,.15,.2],accent))
   }
  }
 }
 roof.add(box([0,19.8,0],[w*2,.3,h*2],0x11121c))
 if(holon)strip(0,tau,a=>[0,-.01,0,w*Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.49,-.01,h*Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.49],0x171421,144)
 else box([0,-.16,0],[w*2,.3,h*2],0x171421)
}
if(original)mesh(new T.CircleGeometry(30,120),basic(0x171421)).rotation.x=-Math.PI/2
const key=new T.DirectionalLight(0xffc398,2.4);key.position.set(-6,30,-18);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0005;key.shadow.normalBias=.02;Object.assign(key.shadow.camera,{left:-15,right:15,top:15,bottom:-15,near:2,far:90});scene.add(key,key.target,new T.HemisphereLight(0xffedee,0x9198ce,1.25))
const phones=[],persons=[],chairs=[],trim=[]
function person(x,y,z,h,a){
 const standing=h>1.4
 persons.push({x,y,z,h,a:standing?Math.atan2(x,z+14):a,standing})
 if(random()<.21)phones.push(x+.18,y+h+.05+random()*.29,z)
}
const steps=[],terrace=concrete.clone();terrace.vertexColors=true;terrace.onBeforeCompile=concrete.onBeforeCompile
for(const s of sections){
 if(s.lines){
  for(const {pos:[x,y,z],length} of s.lines){
   steps.push([[x,y/2,z],[length,y,.84],0x4a4752,s.angle])
   for(const sign of [-1,1]){
    const t=sign*length/2
    trim.push([[x+t*Math.cos(s.angle),y+.025,z-t*Math.sin(s.angle)],[.045,.05,.78],s.open?0xf7ad57:0x594445,s.angle])
   }
  }
 }else if(s.level!==2){
 const arc=tau/24-.012
 for(let r=0;r<s.rows;r++){
  let d=s.start+r*.8,y=s.y+r*s.rise
  strip(s.angle-arc,s.angle+arc,a=>[...point(a,d-.4,y),...point(a,d+.4,y)],0x4b4853,20,terrace)
  strip(s.angle-arc,s.angle+arc,a=>[...point(a,d-.4,y),...point(a,d-.4,y-s.rise)],0x34323c,20,terrace)
  for(const sign of [-1,1]){
   let a=s.angle+sign*(arc-.016)
   trim.push([point(a,d,y+.02),[.05,.04,.69],s.open?0xe59452:0x594445,a])
  }
 }
 }
 s.startIndex=persons.length
 for(const seat of s.seats){
  let {x,y,z,a}=seat
  seat.index=persons.length;person(x,y,z,1.32,a)
  const tint=seat.free?s.color:'#2a2838'
  chairs.push([[x,y+.43,z],[.45,.1,.42],tint,a],[[x+.19*Math.sin(a),y+.69,z+.19*Math.cos(a)],[.45,.49,.09],tint,a])
 }
}
if(steps.length)batch(cube,steps,concrete).receiveShadow=true
batch(cube,trim)
for(let z=-6.1;z<25;z+=.47)for(let x=-13;x<13;x+=.46){
 if(original?(x/13.1)**2+(z/25)**2<1:Math.abs(x)<10.7&&z<(holon?16:19))person(x+random()*.16,0,z+random()*.18,1.55+random()*.32,0)
}
const audience=cast(scene,persons,singer,random,!!show)
export const clearSeats=audience.clear
// Shared rounded edges for the seat pans and backs.
const shell=new T.BoxGeometry(1,1,1,3,3,3)
const corners=shell.attributes.position
for(let i=0;i<corners.count;i++){
 const v=new T.Vector3().fromBufferAttribute(corners,i)
 for(const k of ['x','y','z'])if(Math.abs(v[k])<.4)v[k]=Math.sign(v[k])*.414
 const base=v.clone().clampScalar(-.414,.414)
 const normal=v.sub(base).normalize()
 base.addScaledVector(normal,.086)
 corners.setXYZ(i,...base.toArray())
 shell.attributes.normal.setXYZ(i,...normal.toArray())
}
const seating=batch(coarse?cube:shell,chairs,true)
// Fixed chair supports, upholstery seams and arm rests.
const supports=[]
for(const s of sections)for(const seat of s.seats){
 const {x,y,z,a}=seat
 supports.push([[x,y+.22,z],[.089,.42,.094],0x15141c,a])
 for(const sign of [-1,1])supports.push([[x+sign*.224*Math.cos(a),y+.61,z-sign*.224*Math.sin(a)],[.032,.047,.37],0x23232e,a])
}
const under=batch(cube,supports,true)
// The chosen section gets full upholstered chairs instead of the distant ones.
const most=Math.max(...sections.map(s=>s.seats.length)),weave=surface(256,g=>noise(g,256,'#dedede',.2,14000),g=>{for(let y=0;y<256;y+=4)for(let x=0;x<256;x+=4){g.fillStyle=(x/4+y/4)%2?'#a5a5a5':'#5f5f5f';g.fillRect(x,y,4,4)}},1.1)
const fabric=new T.MeshStandardMaterial({...weave(2,2),roughness:.88}),plastic=new T.MeshStandardMaterial({color:0x25252d,roughness:.36,metalness:.1})
fabric.envMap=plastic.envMap=reflections(renderer);fabric.envMapIntensity=.25;plastic.envMapIntensity=.6
const part=(g,m)=>{const o=new T.InstancedMesh(g,m,most);o.count=0;o.castShadow=o.receiveShadow=true;o.frustumCulled=false;scene.add(o);return o}
const c1=coarse?3:5,b1=coarse?1:2
const pans=part(rounded(.46,.46,.12,.09,c1,b1).rotateX(-Math.PI/2).translate(0,.43,0),fabric)
const backs=part(rounded(.45,.54,.09,.12,c1,b1).rotateX(.14).translate(0,.74,.21),fabric)
const chairParts=[pans,backs,part(rounded(.46,.56,.03,.12,c1,b1).translate(0,0,.062).rotateX(.14).translate(0,.72,.21),plastic),part(rounded(.05,.36,.035,.018,c1,1,.008).rotateX(-Math.PI/2).translate(.252,.63,.02),plastic),part(new T.BoxGeometry(.04,.6,.09).translate(.252,.32,.12),plastic)]
let focused=null;const wholeSeats=seating.instanceMatrix.array.slice(),wholeUnder=under.instanceMatrix.array.slice()
export function focus(section){
 if(section===focused)return
 focused=section
 for(const [o,all,n] of [[seating,wholeSeats,2],[under,wholeUnder,3]]){
  o.instanceMatrix.array.set(all)
  if(section)for(const s of section.seats)o.instanceMatrix.array.fill(0,s.index*n*16,(s.index+1)*n*16)
  o.instanceMatrix.needsUpdate=true
 }
 const d=new T.Object3D(),list=section?.seats||[]
 list.forEach((s,i)=>{s.detail=i;d.position.set(s.x,s.y,s.z);d.rotation.y=s.a;d.updateMatrix();for(const o of chairParts)o.setMatrixAt(i,d.matrix);const c=new T.Color(s.free?s.section.color:'#3a3850');pans.setColorAt(i,c);backs.setColorAt(i,c)})
 for(const o of chairParts){o.count=list.length;o.instanceMatrix.needsUpdate=true;if(o.instanceColor)o.instanceColor.needsUpdate=true}
 if(section){key.target.position.set(...section.center);key.position.set(section.center[0]-7,section.center[1]+34,section.center[2]-17);renderer.shadowMap.needsUpdate=true}
}
export function highlight(s,on){
 if(!s)return
 for(const seat of s.seats||[s,s.pair]){
  const color=new T.Color(on?(s.seats?s.color:'#ffffff'):seat.free?seat.section.color:'#2a2838')
  if(on)color.multiplyScalar(2.2)
  for(let k=0;k<2;k++)seating.setColorAt(seat.index*2+k,color)
 }
 seating.instanceColor.needsUpdate=true
 for(const seat of s.seats||[s,s.pair])if(seat.section===focused&&seat.detail!=null){const c=new T.Color(on?'#ffffff':seat.free?seat.section.color:'#3a3850');pans.setColorAt(seat.detail,c);backs.setColorAt(seat.detail,c)}
 if(focused)pans.instanceColor.needsUpdate=backs.instanceColor.needsUpdate=true
}
function stars(list,size,color){
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(list,3))
 const points=new T.Points(g,new T.PointsMaterial({map:glow,size,color,...additive}));scene.add(points);return points
}
const lights=stars(phones,.49,0xfff5e8)
const screens=stars(phones,.17,0xffffff)
// LED artwork and stage lighting
const led=texture(2048,1152,(c,w,h)=>{
 c.scale(4/3,4/3);w=1536;h=864
 const g=c.createRadialGradient(768,355,225,768,355,800)
 ;['#fffcdb','#ffc579','#e65e18','#8b240d','#34101b','#140c1a'].forEach((color,i)=>g.addColorStop([0,.04,.16,.37,.7,1][i],color))
 c.fillStyle=g;c.fillRect(0,0,w,h)
 c.fillStyle='#180f17';c.beginPath();c.arc(768,355,220,0,tau);c.fill()
 for(let i=0;i<4800;i++){
  const a=random()*tau,r=221+Math.pow(random(),3)*180
  const x=768+Math.cos(a)*r,y=355+Math.sin(a)*r
  c.fillStyle='rgba(255,196,96,.08)'
  c.beginPath();c.arc(x,y,random()*10,0,tau);c.fill()
 }
 c.globalCompositeOperation='overlay'
 for(let i=0;i<3400;i++){
  const x=random()*w,y=random()*h,r=random()*105
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,random()<.53?'rgba(0,0,0,.19)':'rgba(255,225,184,.17)')
  g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
 }
 c.globalCompositeOperation='source-over'
 for(let i=0;i<2800;i++){
  c.globalAlpha=random();c.fillStyle='#ffcf92';c.fillRect(random()*w,random()*h,random()*4,random()*5)
 }
 c.globalAlpha=1;c.textAlign='center';c.shadowBlur=40;c.shadowColor='#ffbb77';c.fillStyle='#fff8ed'
 c.font='900 245px Heebo,Arial';c.fillText(show?.title||'מור רביעי',768,646,1400)
 c.font='700 52px Arial';c.fillText(('LIVE IN '+venue.english).split('').join(' ') ,768,762)
 c.shadowBlur=0;c.fillStyle='rgba(8,3,7,.23)'
 for(let y=0;y<h;y+=4)c.fillRect(0,y,w,1)
 for(let x=0;x<w;x+=4)c.fillRect(x,0,1,h)
})
box([0,.65,-17.8],[22,1.3,10],0x120f18)
box([0,1.29,-12.76],[22,.07,.08],0xffc470)
mesh(new T.PlaneGeometry(stage.width,stage.height),basic('white',{map:led}),[0,6.1,stage.z])
 // The stage floor mirrors the LED wall: each pixel traces its reflected ray to the screen.
const shine=mesh(new T.PlaneGeometry(22,6.1).rotateX(-Math.PI/2),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{led:{value:led},wall:{value:new T.Vector4(stage.width,stage.height,6.1,stage.z)}},
 vertexShader:'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
 fragmentShader:`uniform sampler2D led;uniform vec4 wall;varying vec3 p;void main(){vec3 v=normalize(p-cameraPosition);v.y=-v.y;float t=(wall.w-p.z)/v.z;if(t<0.)discard;vec3 h=p+v*t;vec2 uv=vec2(h.x/wall.x+.5,(h.y-wall.z)/wall.y+.5);
  float blur=1.5+t*.42;vec3 c=vec3(0.);for(int i=-3;i<=3;i++)c+=textureLod(led,clamp(uv+vec2(0.,float(i)*.011*t*.3),.002,.998),blur).rgb;c/=7.;float edge=smoothstep(-.06,.05,uv.x)*smoothstep(1.06,.95,uv.x)*smoothstep(-.1,.03,uv.y)*smoothstep(1.2,.8,uv.y);
  float f=.07+.75*pow(1.-abs(v.y),3.);float board=.86+.14*step(.03,fract(p.x*1.6));gl_FragColor=vec4(c*edge*f*board,1.);}`}),[0,1.312,-15.75])
shine.renderOrder=2
const portrait=show?led:await new T.TextureLoader().loadAsync('./singer.png')
portrait.colorSpace=T.SRGBColorSpace
portrait.anisotropy=4
for(const sign of [-1,1]){
 const x=sign*10.6
 mesh(new T.PlaneGeometry(4.3,7),basic('white',{map:portrait,side:T.DoubleSide}),[x,5.7,-17.5]).rotation.y=-sign*.42

 for(let i=0;i<7;i++)box([sign*8.34,1.96+i*1.36,-18.7],[.11,1.08,.1],0xffb754)
}
// Touring truss, flown line arrays, stage wedges and runway fixtures.
const metal=[],diodes=[],equipment=[]
for(const sign of [-1,1]){
 for(let j=0;j<10;j++){
  const y=10.6-j*.38,z=-15+.014*j*j
  equipment.push([[sign*8.55,y,z],[.93,.35,.57],0x16131b,sign*-.18])
  metal.push([[sign*8.55,y-.15,z+.29],[.88,.025,.04],0x54423b,sign*-.18])
 }
 for(let j=0;j<3;j++){
  const x=sign*(2.3+3.1*j)
  equipment.push([[x,1.52,-13.28],[1.17,.43,.69],0x17141c,sign*.12])
  metal.push([[x,1.69,-12.94],[1.13,.023,.05],0x795139,sign*.12])
 }
 for(const y of [11.35,11.88])metal.push([[0,y,-16.5],[23,.07,.08],0x493a36])
 for(let j=0;j<22;j++)metal.push([[sign*(j+.5)*.51,11.6,-16.5],[.047,.56,.07],0x63453f])
}
for(let j=0;j<55;j++){
 const x=j*.4-10.8
 equipment.push([[x,.63,-12.72],[.385,1.22,.07],0x14121a])
 diodes.push([[x,1.26,-12.69],[.36,.034,.065],0xffc986])
}
for(let j=0;j<12;j++){
 const x=(j-5.5)*1.86
 equipment.push([[x,11.1,-16.5],[.48,.38,.43],0x221b20])
 diodes.push([[x,11,-16.25],[.19,.14,.06],0xfff6df])
}
batch(cube,metal,true);batch(cube,equipment,true);batch(cube,diodes)
for(const sign of [-1,1])for(let j=0;j<4;j++){
 const x=sign*(1.6+2.42*j)
 halo([x,1.45,-13.6],3.5,0xff8a2a,.66)
}
const beams=[]
const beamTex=texture(128,256,(c,w,h)=>{
 for(let x=0;x<w;x++)for(let y=0;y<h;y++){
 c.fillStyle='rgba(255,255,255,'+(Math.sin(Math.PI*x/w)**4*(1-y/h)**2.4)+')';c.fillRect(x,y,1,1)
 }
})
for(let i=0;i<24;i++){
 const blue=i%3===0,color=blue?0x89bcff:0xff983e
 const origin=vec((i%12-5.5)*1.86,i<12?1.5:11,-16.5)
 halo([origin.x,origin.y,origin.z+.38],5.5,color,.9)
 const g=new T.PlaneGeometry(1,1,1,32);g.translate(0,.5,0)
 const a=g.attributes.position
 for(let j=0;j<a.count;j++)a.setX(j,a.getX(j)*(.045+.955*a.getY(j)))
 const o=mesh(g,basic(color,{...additive,side:T.DoubleSide,map:beamTex,opacity:.42}),origin.toArray())
 beams.push(o)
}
halo([0,6,-16],43,0xff6f20,.3)
for(let j=0;j<12;j++){
 const a=(j+.5)*tau/12
 halo(original?point(a,17,15):[24*Math.sin(a),13,29*Math.cos(a)],16,0x669fff,.48)
}
// Small staggered points give the upper audience visible glints even from the plaza.
const glints=[]
for(let i=0;i<phones.length;i+=12)glints.push(phones[i],phones[i+1],phones[i+2])
const distant=stars(glints,.89,0xbdd9ff)
const sparks=[]
for(let j=0;j<650;j++)sparks.push((random()-.5)*20,random()*12+1.5,-18+random()*5)
const embers=stars(sparks,.159,0xffc370)
const haze=[]
for(let j=0;j<14;j++){
 const puff=halo([(random()-.5)*25,1.9+random()*6,-14+random()*4],10+random()*9,j%3?0xff762c:0x809aff,.135)
 puff.userData.x=puff.position.x;haze.push(puff)
}
// Night streets and glass façades
// A textured plaza, concentric pools of light, lanes and curbside trees.
const outside=new T.Group()
const cityStart=scene.children.length
const asphalt=texture(1024,1024,(c,w,h)=>{
 c.fillStyle='#181822';c.fillRect(0,0,w,h)
 for(let i=0;i<40000;i++){
  c.fillStyle=random()<.5?'#00000026':'#c4b08c0a';c.fillRect(random()*w,random()*h,3,3)
 }
 for(let j=0;j<2;j++){
  for(let i=-5;i<=5;i++){
   const x=512+i*(j?112:98)
   c.fillStyle='#090a12';c.fillRect(x-11,0,22,1024)
   c.fillStyle='#423332';c.fillRect(x-11,0,1,1024)
   c.fillRect(x+11,0,1,1024)
   for(let k=0;k<1024;k+=9)c.fillRect(x,k,1,4)
  }
  c.translate(w,0);c.rotate(Math.PI/2)
 }
 c.fillStyle='#1b1922';c.beginPath();c.ellipse(512,512,212,250,0,0,tau);c.fill()
 for(const r of [174,181,197,207]){
  c.strokeStyle='#4a3731';c.beginPath();c.ellipse(512,512,r,r+40,0,0,tau);c.stroke()
 }
})
mesh(new T.PlaneGeometry(240,240),basic('white',{map:asphalt}),[0,-1.1,0]).rotation.x=-Math.PI/2
const trees=[],lamps=[],lampPoles=[]
for(let i=0;i<52;i++){
 const a=i*tau/52,x=47*Math.sin(a),z=56*Math.cos(a)
 lampPoles.push([[x,1.2,z],[.09,4.6,.09],0x181827])
 lamps.push(x,3.6,z)
 const pool=mesh(new T.PlaneGeometry(15,15),basic(0xffb457,{map:glow,...additive,opacity:.68}),[x,-1,z])
 pool.rotation.x=-Math.PI/2
 for(let j=0;j<4;j++){
  const d=1.07+random()*.15,r=.85+random()*1.8
  trees.push([[x*d+random()*3,r-.6,z*d+random()*4],[r,r*1.25,r],0x172223])
 }
}
batch(ball,trees,true);batch(cube,lampPoles);stars(lamps,5,0xffbe6e);stars(lamps,1.7,0xffedca)
const windows=texture(256,512,(c,w,h)=>{
 c.fillStyle='#101321';c.fillRect(0,0,w,h)
 for(let i=0;i<16;i++)for(let j=0;j<32;j++){
  if(random()<.64)continue
  c.globalAlpha=random()*.88;c.fillStyle=random()<.8?'#ffcb8f':'#b6dcff';c.fillRect(i*16,j*16,11,8)
 }
})
const facade=basic('white',{map:windows}),dark=basic(0x12131e)
const roads=[],cars=[],rooftops=[],red=[]
for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){
 let x=i*23,z=j*26
 if(Math.hypot(x/57,z/63)<1)continue
 let h=5+random()**2*(z<0?57:15)
 const w=12+random()*6,l=16+random()*4
 mesh(cube,[facade,facade,dark,dark,facade,facade],[x,h/2-4,z],[w,h,l])
 rooftops.push([[x,h-3.4,z],[w*.4,1.2,l*.45],0x222231])
 for(let r=0;r<4;r++)rooftops.push([[x+w*.31,h-3.5,z-5+3*r],[1.7,.95,2.1],0x292735])
 if(h>23)red.push(x+w*.46,h-3.6,z+l*.46)
 for(let k=0;k<13;k++)cars.push(x+11+random()*2,0,z+random()*26-13,x+random()*23-12,0,z+12+random()*2)
 roads.push([[x+11,-1,z],[.28,.1,26],0x624232],[[x,-1,z+13],[23,.1,.24],0x7b5039])
}
batch(cube,rooftops,true);stars(red,3.6,0xff3420)
batch(cube,roads);stars(cars,2.9,0xffac5d);stars(cars,.94,0xffead0)
const promenade=[]
for(let j=0;j<160;j++){
 const a=j*tau/160
 let x,z
 if(original)[x,,z]=point(a,26.6,0)
 else{
  const radius=n=>holon?Math.sign(n)*Math.abs(n)**.49:n/Math.max(Math.abs(Math.sin(a)),Math.abs(Math.cos(a)))
  x=(holon?32:28)*radius(Math.sin(a));z=(holon?39:35)*radius(Math.cos(a))
 }
 promenade.push(x,1.25,z)
}
stars(promenade,3.6,0xffbf6f);stars(promenade,.94,0xffeab4)
outside.add(...scene.children.slice(cityStart))
scene.add(outside)
if(original){
const ribs=[]
for(let j=0;j<144;j++){
 let a=j*tau/144
 ribs.push([point(a,25.5,8),[.14,16,.23],j%4===0?0xffbe72:0x51414a,a])
}
batch(cube,ribs)
ring(26,14,.18,0xffb05b);ring(26,10,.17,0x80b8ff)
 }else{
 const ribs=[]
 for(let i=0;i<120;i++){
  const a=i*tau/120
  const coord=n=>holon?Math.sign(n)*Math.abs(n)**.49:n/Math.max(Math.abs(Math.sin(a)),Math.abs(Math.cos(a)))
  ribs.push([[(holon?31.3:27.3)*coord(Math.sin(a)),8,(holon?38.3:34.3)*coord(Math.cos(a))],[.15,16,.15],i%4?0x423b46:holon?0x9974eb:0xea6751,a])
 }
 walls.add(batch(cube,ribs))
}
export function render(t){
 outside.visible=!roof.visible
 walls.scale.y=roof.visible?1.25:(holon?.56:.38)
 for(const m of [seating.material,terrace,concrete,fabric])m.color.setScalar(roof.visible?.12:1)
 plastic.color.setHex(roof.visible?0x08080b:0x25252d)
 scene.fog.density=roof.visible?.005:Math.min(.005,.62/camera.position.length())
 const phase=t*tau/16
 audience.clock.value=phase
 distant.visible=lights.visible;embers.position.y=.36*Math.sin(phase*2)
 for(const o of beams)o.material.opacity=roof.visible?.42:.26
 haze.forEach((o,i)=>{o.material.opacity=.1+.05*Math.sin(i+phase*2);o.position.x=o.userData.x+Math.sin(i+phase)*1.6})
 lights.visible=screens.visible=roof.visible||camera.position.y>42
 lights.material.opacity=.62+.14*Math.sin(phase*15)
 picture.uniforms.bloom.value=roof.visible?.17:.4
 beams.forEach((o,i)=>{
  const d=vec((i%2?1:-1)*(11+i%5*4)+8*Math.sin(phase*2+i),i<12?16:2+4*Math.cos(phase*2+i),15+i%7*4)
  const side=vec().crossVectors(d,camera.position.clone().sub(o.position)).normalize()
  o.scale.set(3.6+i%5,d.length(),1);d.normalize()
  o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(side,d,vec().crossVectors(side,d)))
 })
 picture.render(scene,camera)
}
export function resize(ratio){
 const w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio)
 renderer.setPixelRatio(1);renderer.setSize(w,h,false);picture.size(w,h)
}
