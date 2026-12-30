import * as T from './three.js'
import {fibres} from './gfx.js?v=43bc5a1720'

// Cross sections in metres, with the figure looking along the local -Z axis.
function sculpt(style,skin,hair,detail){
 const masks=[]
 function tag(c){
  if(detail)masks.push(c===skin?1:0,c===hair?1:0)
 }
 const p=[],colors=[],indices=[]
 function loft(rings,col,n=8,shape=''){
  // Interpolate the centre line and both radii together. Limit the
  // radius at the crown so a very narrow profile cannot turn inside out.
  if(n>=12&&rings.length>2){
   const src=rings
   rings=[]
   for(let j=0;j<src.length-1;j++){
    rings.push(src[j])
    rings.push(Array.from({length:5},(_,i)=>{
     const a=src[Math.max(0,j-1)][i]??0,b=src[j][i]??0
     const c=src[j+1][i]??0,d=src[Math.min(src.length-1,j+2)][i]??0
     return T.MathUtils.clamp((9*(b+c)-a-d)/16,Math.min(b,c),Math.max(b,c))
    }))
   }
   rings.push(src.at(-1))
  }
  const color=new T.Color(col),start=p.length/3
  rings.forEach(([y,w,d,x=0,z=0],r)=>{
   for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n
    const sin=Math.sin(a),cos=Math.cos(a)
    let u=w*sin,v=d*cos,b=y,shade=1
    if(shape==='hair'){
     const strand=Math.sin(a*11+y*16+style)+.55*Math.cos(a*7-y*23)
     u*=1+.038*strand;v*=1+.04*strand
     if(y>-.14&&y<-.055)b+=.024*Math.max(0,-cos)**2+.009*sin*cos
     b+=.006*sin*(style%5-2) * Math.min(1,w*10)
     shade=.92+.17*strand
    }else if(shape==='shirt'){
     const fold=Math.sin(53*y+3*sin+style)*Math.exp(-((y+.64)**2)/.027)
     v+=.008*cos*fold;u+=.005*sin*fold
     shade=1+.14*fold
    }
    p.push(x+u,b,z+v)
    tag(col)
    colors.push(color.r*shade,color.g*shade,color.b*shade)
    if(r){
     const k=start+r*n+i,next=start+r*n+(i+1)%n
     indices.push(k-n,next-n,k,k,next-n,next)
    }
   }
  })
 }
 function limb(a,b,r1,r2,col,n=6){
  const start=p.length/3,color=new T.Color(col)
  const axis=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
  const u=new T.Vector3(0,0,1)
  if(Math.abs(axis.z)>.9)u.set(1,0,0)
  u.cross(axis).normalize()
  const v=axis.clone().cross(u)
  const profile=n>=10?[[0,r1*.8],[.14,r1],[.38,r1*.83+r2*.25],[.78,r1*.16+r2*.84],[1,r2]]:[[0,r1],[1,r2]]
  for(const [j,[f,r]] of profile.entries())for(let i=0;i<n;i++){
   const pos=a.map((x,k)=>x+f*(b[k]-x))
   const t=i*2*Math.PI/n
   p.push(...new T.Vector3(...pos).addScaledVector(u,r*Math.cos(t)).addScaledVector(v,r*Math.sin(t)).toArray())
   tag(col)
   colors.push(color.r,color.g,color.b)
   if(j){
    const k=start+j*n+i,next=start+j*n+(i+1)%n
    indices.push(k-n,next-n,k,k,next-n,next)
   }
  }
 }
 // Transport one cross section along a bent arm. Shared rings at the
 // elbow keep the silhouette closed even with a raised hand.
 function arm(shoulder,elbow,wrist,shirt,forearm,n){
  const a=new T.Vector3(...shoulder),b=new T.Vector3(...elbow),c=new T.Vector3(...wrist)
  const at=t=>t<=1?a.clone().lerp(b,t):b.clone().lerp(c,t-1)
  const path=[[-.14,.024],[-.08,.052],[.06,.071],[.23,.069],[.51,.059],[.7,.057],[.72,.055],[.85,.05],[1,.047],[1.15,.049],[1.32,.047],[1.62,.039],[1.91,.029],[2.025,.028]]
  const u=new T.Vector3(1,0,0),start=p.length/3
  const centres=path.map(([t])=>at(t))
  centres[8].lerpVectors(at(.93),at(1.07),.5)
  path.forEach(([t,r],j)=>{
   const tangent=centres[Math.min(path.length-1,j+1)].clone().sub(centres[Math.max(0,j-1)]).normalize()
   u.addScaledVector(tangent,-u.dot(tangent)).normalize()
   const v=tangent.clone().cross(u),color=new T.Color(t<.72?shirt:forearm)
   for(let i=0;i<n;i++){
    const theta=i*2*Math.PI/n
    p.push(...centres[j].clone().addScaledVector(u,r*Math.cos(theta)).addScaledVector(v,r*Math.sin(theta)).toArray())
    tag(t<.72?shirt:forearm)
    colors.push(color.r,color.g,color.b)
    if(j){
     const k=start+j*n+i,next=start+j*n+(i+1)%n
     indices.push(k-n,next-n,k,k,next-n,next)
    }
   }
  })
 }
 function finish(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  if(detail)g.setAttribute("finishMask",new T.Float32BufferAttribute(masks,2))
  g.setIndex(indices);g.computeVertexNormals();return g
 }
 return {loft,limb,arm,finish}
}
export function figure(style,standing,artist=false,o={}){
 const skin=o.skin??(artist?0x5d3934:0xac7558),coat=o.coat??(artist?0x18131d:0x665f69)
 const hair=o.hair??(artist?0x181117:[0x372530,0x241b20,0x72503b,0x231d26][style%4])
 const long=o.long??(artist||style%3===1),n=o.n??(artist?24:8)
 const detail=n>=12,bottom=standing?-.91:-.82,trousers=o.trousers??(artist?0x12101b:0x282533)
 const {loft,limb,arm,finish}=sculpt(style,skin,hair,detail)
 const lean=standing?0:-.025-.016*(style%3)
 const width=artist?.94:.92+.038*(style%5)
 const body=[[bottom,.164,.118],[-.72,.173,.115],[-.59,artist?.128:.156,.108],[-.44,.179,.123],[-.35,.197,.12],[-.31,.204,.107],[-.28,.165,.089],[-.245,.077,.064]]
 if(detail)body.splice(1,0,[bottom+.023,.173,.122],[bottom+.038,.164,.115])
 loft(body.map(([y,w,d])=>[y,width*w,d,0,lean*(y-bottom)/(-.245-bottom)]),coat,n,detail?'shirt':'')
 loft([[-.29,.066,.063,0,lean],[-.158,.057,.058,0,lean]],skin,n)
 if(detail)loft([[-.268,.102,.078,0,lean],[-.255,.09,.076,0,lean],[-.237,.069,.065,0,lean]],new T.Color(coat).multiplyScalar(.62),n)
 const head=(rings,c,type)=>loft(rings.map(([y,w,d,x=0,z=0])=>[y,w,d,x,z+lean]),c,n,type)
 head([[-.233,.03,.034,0,-.056],[-.206,.065,.074,0,-.035],[-.158,.083,.099,0,-.011],[-.117,.087,.105],[-.07,.084,.093],[-.02,.047,.048],[-.014,0,0]],skin)
 const length=long?.205:.178-(style%3)*.014
 head([[-length,.061,.042,0,.054],[-.13,.09,.076,0,.03],[-.087,.095,.113],[-.04,.083,.098],[-.009,.051,.063],[.006,0,0]],hair,detail?'hair':'')
 if(long)head([[-.48,.055,.014,.018,.153],[-.405,.128,.042,-.012,.13],[-.29,.11,.063,0,.104],[-.173,.095,.072,0,.052],[-.1,.093,.086,0,.024]],hair,detail?'hair':'')
 if(detail){
  head([[-.177,.011,.009,0,-.11],[-.16,.013,.013,0,-.115],[-.117,.009,.009,0,-.102]],skin)
  for(const side of [-1,1]){
   const x=side*.086
   loft([[-.178,.005,.007,x,lean],[-.158,.013,.016,x,lean],[-.126,.014,.02,x,lean],[-.112,.004,.007,x,lean]],skin,10)
   const eye=side*.034
   limb([eye-.01,-.131,lean-.105],[eye+.01,-.131,lean-.105],.002,.002,0x312324)
   limb([eye-.014,-.12+side*.002,lean-.101],[eye+.014,-.12-side*.002,lean-.101],.0025,.002,hair)
  }
  limb([-.019,-.191,lean-.11],[.019,-.191,lean-.11],.002,.002,0x743f38)
  if(!long&&style%4===3)head([[.001,.032,.042,0,.043],[.03,.054,.055,0,.058],[.068,.036,.04,0,.061],[.077,0,0,0,.062]],hair,'hair')
 }
 if(artist&&long)for(let j=0;j<44;j++){
  const a=j*2.4,x=.092*Math.cos(a),z=.04+.082*Math.sin(a)
  loft([[-.45-.12*Math.cos(j),.001,.001,x*1.5+.065,z+.09],[-.37,.012,.014,x*1.32+.018,z+.065],[-.26,.016,.017,x*1.17,z+.04],[-.15,.016,.018,x,z],[-.066,.009,.012,x*.86,z]],hair,5)
 }
 for(const s of [-1,1]){
  if(standing){
   const dx=artist?(s===1?.155:-.106):s*.11
   loft([[-1.74,.053,.108,dx,-.035],[-1.66,.047,.055,dx],[-1.42,.07,.074,dx],[-1.31,.059,.074,s*.112,-.035],[-1.11,.088,.09,s*.091],[-.84,.093,.105,s*.087]],o.trousers??(artist?0x12101b:0x282533),n)
  }
  if(!standing&&detail){
   const hip=[s*.092,-.75,.014],knee=[s*(.106+.009*(style%3)),-.762,-.37],foot=[knee[0],-1.235,-.32]
   limb(hip,knee,.104,.077,trousers,14)
   limb(knee,foot,.078,.045,trousers,14)
   loft([[-.844,.037,.046,knee[0],-.36],[-.762,.078,.082,knee[0],-.37],[-.689,.044,.04,knee[0],-.36]],trousers,12)
   loft([[-1.318,.047,.123,foot[0],-.38],[-1.29,.056,.139,foot[0],-.38],[-1.26,.052,.117,foot[0],-.37],[-1.21,.043,.053,foot[0],-.32]],0x201e22,12)
  }
  const singing=artist&&s===1,up=!artist&&standing&&(style===2&&s===1||style===5||style===7&&s===-1)
  const shoulder=[s*.166*width,-.327,lean]
  const elbow=singing?[.31,-.46,-.225]:up?[s*.275,-.08,-.035]:standing?[s*.216,-.593,-.036]:[s*.214,-.6,-.048]
  const wrist=singing?[.089,-.214,-.234]:up?[s*.209,.184,-.094]:standing?[s*.214,-.824,-.149]:[s*.134,-.648,-.278]
  if(detail)arm(shoulder,elbow,wrist,coat,artist||o.sleeves?coat:skin,14)
  else{
   limb(shoulder,elbow,.071,.05,coat)
   limb(elbow,wrist,.052,.032,artist||o.sleeves?coat:skin)
  }
  const palm=standing?[wrist[0],wrist[1]+(up||singing?.074:-.082),wrist[2]-.014]:[s*.095,-.66,-.333]
  limb(wrist,palm,.029,.032,skin,detail?10:6)
  if(detail&&!up)for(let i=-2;i<=2;i++){
   const x=palm[0]+i*.012
   limb([x,palm[1],palm[2]],[x-s*.011,palm[1]+(standing?(singing?.03:-.055):-.018),palm[2]-(standing?.01:.048)],.008,.005,skin,5)
  }
  if(up)for(let i=-2;i<=2;i++)limb([palm[0]+i*.012,palm[1],palm[2]],[palm[0]+i*.024,palm[1]+.078-.007*Math.abs(i),palm[2]-.01],.008,.006,skin,4)
 }
 if(artist){
  limb([.17,-.208,-.361],[.012,-.157,-.149],.017,.021,0x171622,12)
  limb([.035,-.164,-.183],[.007,-.157,-.135],.032,.027,0x342c34,16)
 }
 return finish()
}

// Local-space projections stay on the figure while it sways. Skin, fabric
// and hair share one mipmapped texture and one draw call per instanced group.
function dress(shader){
 shader.uniforms.fibreTile={value:fibres()}
 const varying='varying vec3 bodyP, bodyN; varying vec2 surfaceMask;\n'
 shader.vertexShader=varying+'attribute vec2 finishMask;\n'+shader.vertexShader.replace('void main() {',`void main() {
  bodyP=position;bodyN=normal;surfaceMask=finishMask;
 `)
 shader.fragmentShader=varying+'uniform sampler2D fibreTile;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  vec3 w=bodyN*bodyN;w*=w;w/=max(dot(w,vec3(1.)),.00001);
  float skinPart=surfaceMask.x,hairPart=surfaceMask.y;
  float clothPart=1.-skinPart-hairPart;
  vec3 coord=bodyP*vec3(5.,4.,5.);
  vec4 tile=texture2D(fibreTile,coord.zy)*w.x+texture2D(fibreTile,coord.xz)*w.y+texture2D(fibreTile,coord.xy)*w.z-.5;
  float thread=.84*tile.r+.24*tile.a;
  float strand=tile.b*1.85;
  float grain=tile.g*.32+tile.a*.16;
  float relief=clothPart*thread+skinPart*grain+hairPart*strand;
  diffuseColor.rgb*=clamp(1.+relief,.26,1.9);
  diffuseColor.rgb*=mix(vec3(1.),vec3(1.+.19*tile.a,.97,.93),skinPart);
  // Soft shading beneath the jaw, along the collar and on the side seams.
  float chin=exp(-pow(abs(bodyP.y+.236)*29.,2.));
  float seam=exp(-pow(abs(bodyP.z)*145.,2.))*w.x;
  diffuseColor.rgb*=1.-.26*chin-.16*seam*clothPart;
 `).replace('#include <roughnessmap_fragment>',`
  #include <roughnessmap_fragment>
  roughnessFactor=clamp(.84*clothPart+.56*skinPart+.49*hairPart-relief*.19,.26,.98);
 `).replace('#include <normal_fragment_maps>',`
  #include <normal_fragment_maps>
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 tx=cross(dy,normal),ty=cross(normal,dx);
  float det=dot(dx,tx);
  vec3 slope=tx*dFdx(relief)+ty*dFdy(relief);
  normal=normalize(normal-sign(det)*slope*(.00048+.00034*hairPart)/max(abs(det),1e-10));
 `)
}
export function personFinish(){
 const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.8})
 m.onBeforeCompile=dress
 return m
}

// Backlight and grazing light from the LED wall. Only the upper body moves.
function material(clock,artist=false,detail=artist){
 const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 mat.onBeforeCompile=shader=>{
  if(detail)dress(shader)
  shader.uniforms.beat=clock
  shader.vertexShader='uniform float beat; varying vec3 lightTint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    vec3 transformed=position;
    mat4 placement=modelMatrix;
    #ifdef USE_INSTANCING
     placement*=instanceMatrix;
    #endif
    vec3 origin=placement[3].xyz;
    float phase=dot(origin.xz,vec2(8.35,2.42));
    float sway=smoothstep(-.88,.06,position.y);
    transformed.x+=sway*.028*sin(beat*4.+phase);
    transformed.y+=sway*.011*cos(beat*8.+phase);
    vec3 N=normalize(mat3(placement)*normal);
    vec3 wp=(placement*vec4(transformed,1.)).xyz;
    vec3 L=normalize(vec3(0.,7.,-18.)-wp);
    vec3 V=normalize(cameraPosition-wp);
    float rim=pow(1.-abs(dot(N,V)),3.);
    float edge=max(dot(N,L),0.);
    float top=max(N.y,0.);
    float flicker=.8+.2*sin(phase+beat*3.);
    lightTint=vec3(.012,.012,.023)+vec3(.23,.081,.028)*edge*edge
     +vec3(.038,.045,.085)*top+rim*(vec3(.55,.19,.046)*(.4+top+edge)*flicker+vec3(.02,.04,.1));
  `)
  shader.fragmentShader='varying vec3 lightTint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   outgoingLight=outgoingLight*lightTint+lightTint*${artist?'.13':'.042'};
   ${detail?`outgoingLight+=lightTint*(.016+.055*hairPart+.018*skinPart)*clamp(.75+relief,0.,1.65);`:''}
   #include <opaque_fragment>
  `)
 }
 mat.customProgramCacheKey=()=>artist?'vocal':detail?'nearSpectators':'spectators'
 return mat
}
export function cast(scene,persons,singer,random,hideLead){
 const clock={value:0},groups=Array.from({length:12},()=>[]),crowd=[]
 persons.forEach((person,i)=>{
  const variant=person.standing?4+Math.floor(random()*8):Math.floor(random()*4)
  groups[variant].push({...person,i})
 })
 const cloth=material(clock),closeCloth=material(clock,false,true)
 for(const [j,group] of groups.entries()){
  const mesh=new T.InstancedMesh(figure(j<4?j:j-4,j>=4),cloth,group.length)
  // Rounder bodies for the people closest to the viewer.
  mesh.near=new T.InstancedMesh(figure(j<4?j:j-4,j>=4,false,{n:24}),closeCloth,40);mesh.near.count=0;mesh.near.frustumCulled=false;mesh.near.setColorAt(0,new T.Color());scene.add(mesh.near)
  const dummy=new T.Object3D()
  group.forEach(({x,y,z,h,a,i},k)=>{
   dummy.position.set(x,y+h+(random()-.5)*.065,z)
   dummy.rotation.y=a+(random()-.5)*.42
   dummy.scale.set(.88+random()*.19,h/(j<4?1.32:1.74),1)
   dummy.updateMatrix()
   mesh.setMatrixAt(k,dummy.matrix)
   mesh.setColorAt(k,new T.Color([0x978ea4,0x655361,0xcdbbbb,0x8b6460,0x536386,0xe5caa0][Math.floor(random()*6)]))
   persons[i]={mesh,k}
  })
  mesh.original=mesh.instanceMatrix.array.slice()
  crowd.push(mesh);scene.add(mesh)
 }
 const lead=new T.Mesh(figure(1,true,true,hideLead?{long:false,skin:0x8a5a48}:{}),material(clock,true))
 lead.position.set(0,3.04,singer[2]);lead.rotation.y=2.23;scene.add(lead)
 let last=null
 return {crowd,clock,clear(section,seat,progress){
  if(!last&&!section)return
  for(const mesh of crowd){
   mesh.instanceMatrix.array.set(mesh.original)
   mesh.instanceMatrix.needsUpdate=true;mesh.near.count=0
  }
  if(section)for(const s of section.seats){
   const {mesh,k}=persons[s.index]
   const wave=(s.row-section.seats[0].row)/section.rows
   const scale=seat?(s===seat?0:1):1-T.MathUtils.clamp(progress*1.5-.5*wave,0,1)
   for(let i=0;i<12;i++)mesh.instanceMatrix.array[k*16+i]*=scale
  }
  if(seat)for(const mesh of crowd){
   const a=mesh.instanceMatrix.array,near=mesh.near,m=new T.Matrix4(),c=new T.Color()
   for(let k=0;k<mesh.count&&near.count<40;k++){
    if(!a[k*16+5]||Math.hypot(a[k*16+12]-seat.x,a[k*16+13]-seat.y-1.2,a[k*16+14]-seat.z)>6.5)continue
    near.setMatrixAt(near.count,m.fromArray(a,k*16));mesh.getColorAt(k,c);near.setColorAt(near.count++,c);a.fill(0,k*16,k*16+12)
   }
   near.instanceMatrix.needsUpdate=near.instanceColor.needsUpdate=true
  }
  last=section
 }}
}
