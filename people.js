import * as T from './three.js'

// Cross sections in metres, with the figure looking along the local -Z axis.
function sculpt(){
 const p=[],colors=[],indices=[]
 function loft(rings,col,n=8){
  const color=new T.Color(col),start=p.length/3
  rings.forEach(([y,w,d,x=0,z=0],r)=>{
   for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n
    p.push(x+w*Math.sin(a),y,z+d*Math.cos(a))
    colors.push(color.r,color.g,color.b)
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
  for(const [pos,r] of [[a,r1],[b,r2]])for(let i=0;i<n;i++){
   const t=i*2*Math.PI/n
   p.push(...new T.Vector3(...pos).addScaledVector(u,r*Math.cos(t)).addScaledVector(v,r*Math.sin(t)).toArray())
   colors.push(color.r,color.g,color.b)
   if(pos===b){
    const k=start+n+i,j=start+n+(i+1)%n
    indices.push(k-n,j-n,k,k,j-n,j)
   }
  }
 }
 function finish(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices);g.computeVertexNormals();return g
 }
 return {loft,limb,finish}
}
export function figure(style,standing,artist=false,o={}){
 const {loft,limb,finish}=sculpt()
 const skin=o.skin??(artist?0x5d3934:0xac7558),coat=o.coat??(artist?0x18131d:0x665f69)
 const hair=o.hair??(artist?0x181117:[0x372530,0x241b20,0x72503b,0x231d26][style%4])
 const long=o.long??(artist||style%3===1),n=o.n??(artist?24:8)
 const bottom=standing?-.91:-.85
 loft([[bottom,.157,.113],[-.72,.175,.12],[-.58,artist?.128:.171,.108],[-.4,.19,.133],[-.32,.213,.112],[-.275,.17,.09],[-.24,.077,.07]],coat,n)
 loft([[-.285,.064,.063],[-.16,.062,.06]],skin,n)
 loft([[-.232,.048,.052,0,-.033],[-.182,.083,.094,0,-.018],[-.118,.093,.102],[-.061,.089,.09],[-.02,.047,.048],[-.014,0,0]],skin,n)
 loft([[-.202,.063,.063,0,.043],[-.137,.101,.098,0,.018],[-.087,.103,.115],[-.036,.087,.094],[-.006,.052,.062],[.006,0,0]],hair,n)
 if(long)loft([[-.51,.082,.031,.018,.126],[-.399,.139,.052,-.012,.105],[-.27,.109,.077,0,.085],[-.128,.102,.091,0,.031]],hair,n)
 if(artist&&long)for(let j=0;j<44;j++){
  const a=j*2.4,x=.092*Math.cos(a),z=.04+.082*Math.sin(a)
  loft([[-.45-.12*Math.cos(j),.001,.001,x*1.5+.065,z+.09],[-.37,.012,.014,x*1.32+.018,z+.065],[-.26,.016,.017,x*1.17,z+.04],[-.15,.016,.018,x,z],[-.066,.009,.012,x*.86,z]],hair,5)
 }
 for(const s of [-1,1]){
  if(standing){
   const dx=artist?(s===1?.155:-.106):s*.11
   loft([[-1.74,.053,.108,dx,-.035],[-1.66,.047,.055,dx],[-1.42,.07,.074,dx],[-1.31,.059,.074,s*.112,-.035],[-1.11,.088,.09,s*.091],[-.84,.093,.105,s*.087]],o.trousers??(artist?0x12101b:0x282533),n)
  }
  const singing=artist&&s===1,up=!artist&&standing&&(style===2&&s===1||style===5||style===7&&s===-1)
  const shoulder=[s*.169,-.337,0]
  const elbow=singing?[.31,-.46,-.225]:up?[s*.275,-.08,-.035]:[s*.216,-.593,-.036]
  const wrist=singing?[.089,-.214,-.234]:up?[s*.209,.184,-.094]:[s*.214,-.824,-.149]
  limb(shoulder,elbow,.071,.05,coat,Math.max(6,n*.6|0))
  limb(elbow,wrist,.052,.032,artist||o.sleeves?coat:skin,Math.max(6,n*.6|0))
  const palm=[wrist[0],wrist[1]+(up||singing?.074:-.082),wrist[2]-.014]
  limb(wrist,palm,.029,.036,skin)
  if(up)for(let i=-2;i<=2;i++)limb([palm[0]+i*.012,palm[1],palm[2]],[palm[0]+i*.024,palm[1]+.078-.007*Math.abs(i),palm[2]-.01],.008,.006,skin,4)
 }
 if(artist){
  limb([.17,-.208,-.361],[.012,-.157,-.149],.017,.021,0x171622,12)
  limb([.035,-.164,-.183],[.007,-.157,-.135],.032,.027,0x342c34,16)
 }
 return finish()
}

// Backlight and grazing light from the LED wall. Only the upper body moves.
function material(clock,artist=false){
 const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
 mat.onBeforeCompile=shader=>{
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
   #include <opaque_fragment>
  `)
 }
 mat.customProgramCacheKey=()=>artist?'vocal':'spectators'
 return mat
}
export function cast(scene,persons,singer,random,hideLead){
 const clock={value:0},groups=Array.from({length:12},()=>[]),crowd=[]
 persons.forEach((person,i)=>{
  const variant=person.standing?4+Math.floor(random()*8):Math.floor(random()*4)
  groups[variant].push({...person,i})
 })
 const cloth=material(clock)
 for(const [j,group] of groups.entries()){
  const mesh=new T.InstancedMesh(figure(j<4?j:j-4,j>=4),cloth,group.length)
  // Rounder bodies for the people closest to the viewer.
  mesh.near=new T.InstancedMesh(figure(j<4?j:j-4,j>=4,false,{n:24}),cloth,40);mesh.near.count=0;mesh.near.frustumCulled=false;mesh.near.setColorAt(0,new T.Color());scene.add(mesh.near)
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
