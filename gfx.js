import * as T from './three.js'
// Shared picture pipeline: HDR frame, progressive averaging, bloom, film curve.
export const coarse=globalThis.matchMedia?.('(pointer:coarse)').matches
const eyeCam=new T.OrthographicCamera(-1,1,1,-1,0,1),tri=new T.BufferGeometry()
tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
const vertexShader='varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}'
const pass=(uniforms,fragmentShader)=>{
 const mesh=new T.Mesh(tri,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:'varying vec2 vUv;\n'+fragmentShader,depthTest:false,depthWrite:false}))
 mesh.frustumCulled=false;return mesh
}
const u=value=>({value})
const target=(samples=0,depth=false)=>new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples,depthBuffer:depth,minFilter:T.LinearFilter,magFilter:T.LinearFilter})

export function pipeline(renderer,{samples=4,bloom=.5,threshold=.8,exposure=1,film=true,vignette=.22}={}){
 const frame=target(samples,true),levels=[0,1,2,3,4,5].map(()=>target())
 let sum=target(),next=target(),count=0
 const mixer=pass({now:u(null),old:u(null),k:u(1)},'uniform sampler2D now,old;uniform float k;void main(){vec3 a=min(texture2D(now,vUv).rgb,vec3(60.));gl_FragColor=vec4(k>=1.?a:mix(texture2D(old,vUv).rgb,a,k),1.);}')
 const down=pass({map:u(null),px:u(new T.Vector2()),cut:u(0)},`uniform sampler2D map;uniform vec2 px;uniform float cut;
  vec3 s(float x,float y){vec3 c=min(texture2D(map,vUv+px*vec2(x,y)).rgb,vec3(24.));
   if(cut>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(cut*.55,cut*1.6,l);c/=1.+.12*l;}return c;}
  void main(){gl_FragColor=vec4(s(0.,0.)*.25+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+(s(-2.,0.)+s(2.,0.)+s(0.,2.)+s(0.,-2.))*.0625,1.);}`)
 const up=pass({map:u(null),px:u(new T.Vector2())},`uniform sampler2D map;uniform vec2 px;vec3 s(float x,float y){return texture2D(map,vUv+px*vec2(x,y)).rgb;}
  void main(){gl_FragColor=vec4((s(0.,0.)*4.+(s(1.,0.)+s(-1.,0.)+s(0.,1.)+s(0.,-1.))*2.+s(1.,1.)+s(-1.,1.)+s(1.,-1.)+s(-1.,-1.))/16.,1.);}`)
 Object.assign(up.material,{blending:T.AdditiveBlending,transparent:true})
 const out=pass({map:u(null),glow:u(null),bloom:u(bloom),exposure:u(exposure),film:u(film?1:0),vignette:u(vignette),seed:u(0)},`uniform sampler2D map,glow;uniform float bloom,exposure,film,vignette,seed;
  float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33+seed);return fract((q.x+q.y)*q.z);}
  vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);
   return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
  void main(){vec3 c=texture2D(map,vUv).rgb+texture2D(glow,vUv).rgb*bloom;vec2 d=vUv-.5;c*=exposure*(1.-vignette*smoothstep(.1,.62,dot(d,d)*1.5));
   if(film>.5)c=aces(c);else c=mix(c,.62+.38*(1.-exp(-(c-.62)/.38)),step(.62,c));
   c=mix(c*12.92,1.055*pow(max(c,vec3(.0001)),vec3(1./2.4))-.055,step(.0031308,c));
   gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)*.014,1.);}`)
 function draw(mesh,to,clear=true){const old=renderer.autoClear;renderer.autoClear=clear;renderer.setRenderTarget(to);renderer.render(mesh,eyeCam);renderer.autoClear=old}
 function show(map){
  let source=map
  levels.forEach((l,i)=>{const v=down.material.uniforms;v.map.value=source.texture;v.px.value.set(1/source.width,1/source.height);v.cut.value=i?0:threshold;draw(down,l);source=l})
  for(let i=levels.length-1;i>0;i--){const v=up.material.uniforms;v.map.value=levels[i].texture;v.px.value.set(1/levels[i].width,1/levels[i].height);draw(up,levels[i-1],false)}
  const v=out.material.uniforms;v.map.value=map.texture;v.glow.value=levels[0].texture;v.seed.value=film?0:(v.seed.value+.37)%7
  draw(out,null)
 }
 return {
  uniforms:out.material.uniforms,
  get count(){return count},
  reset(){count=0},
  size(w,h){
   for(const t of [frame,sum,next])t.setSize(w,h)
   levels.forEach((l,i)=>l.setSize(Math.max(2,w>>i+1),Math.max(2,h>>i+1)));count=0
  },
  // Live scenes: one frame in, one picture out.
  render(scene,camera){renderer.setRenderTarget(frame);renderer.render(scene,camera);show(frame)},
  // Still scenes: every call adds one light sample to the average.
  add(scene,camera){
   renderer.setRenderTarget(frame);renderer.render(scene,camera)
   const v=mixer.material.uniforms;v.now.value=frame.texture;v.old.value=sum.texture;v.k.value=1/++count
   draw(mixer,next);[sum,next]=[next,sum]
  },
  show(){show(sum)}
 }
}
// Low-discrepancy numbers: light samples cover each lamp evenly.
export const halton=(i,b)=>{let f=1,r=0;for(i++;i>0;i=Math.floor(i/b)){f/=b;r+=f*(i%b)}return r}

let seed=7
export const rnd=()=>(seed=seed*16807%2147483647)/2147483647
export function canvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d',{willReadFrequently:true}),w,h);return c}
function wrap(c,x,y,color){
 const t=new T.CanvasTexture(c);if(color)t.colorSpace=T.SRGBColorSpace
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(x,y);t.anisotropy=8;return t
}
// Colour map plus the surface relief computed from its height drawing.
export function surface(size,color,height,strength=2){
 const a=canvas(size,size,color)
 let src;canvas(size,size,g=>{height(g);src=g.getImageData(0,0,size,size).data})
 const n=canvas(size,size,c=>{
  const img=c.createImageData(size,size),at=(x,y)=>src[((y+size)%size*size+(x+size)%size)*4]/255
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const dx=(at(x-1,y)-at(x+1,y))*strength,dy=(at(x,y+1)-at(x,y-1))*strength,l=Math.hypot(dx,dy,1),i=(y*size+x)*4
   img.data[i]=(dx/l*.5+.5)*255;img.data[i+1]=(dy/l*.5+.5)*255;img.data[i+2]=(1/l*.5+.5)*255;img.data[i+3]=255
  }
  c.putImageData(img,0,0)
 })
 return (x=1,y=1)=>({map:wrap(a,x,y,true),normalMap:wrap(n,x,y,false)})
}
export function noise(g,size,base,spread,n,dot=2){
 g.fillStyle=base;g.fillRect(0,0,size,size)
 for(let i=0;i<n;i++){g.fillStyle=(rnd()<.5?'rgba(0,0,0,':'rgba(255,255,255,')+rnd()*spread+')';g.fillRect(rnd()*size,rnd()*size,dot,dot)}
}
// Soft room used only for reflections.
export function reflections(renderer,warm=0xffd9a8,cool=0x5a6cff){
 const s=new T.Scene(),add=(c,k,p,z)=>{const m=new T.Mesh(new T.BoxGeometry(...z),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k)}));m.position.set(...p);s.add(m)}
 s.background=new T.Color(0x0d0c12)
 add(warm,7,[0,6,-4],[3,.1,1.2]);add(warm,4,[-5,5,3],[1,.1,3]);add(warm,4,[5,5,3],[1,.1,3]);add(cool,5,[0,1.5,-8],[7,3,.1]);add(0x40302a,1,[0,-3,0],[20,.1,20])
 const g=new T.PMREMGenerator(renderer),t=g.fromScene(s,.03).texture;g.dispose();return t
}
// A rounded slab, used for cushions, backs and cabinets.
export function rounded(w,h,d,r,curve=4,bevel=2,b=Math.min(.025,d/3)){
 const s=new T.Shape(),x=-w/2,y=-h/2
 s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h)
 s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y)
 const g=new T.ExtrudeGeometry(s,{depth:d-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelOffset:-b,bevelSegments:bevel,curveSegments:curve})
 g.translate(0,0,-(d-2*b)/2)
 const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*2,uv.getY(i)*2)
 return g
}

// A static LED backdrop, generated once so it adds no work to the render loop.
export function stageArt(g,w,h,title=''){
 const sky=g.createLinearGradient(0,0,0,h)
 ;['#07111b','#233645','#ac7960','#ffcf8e','#362126'].forEach((c,i)=>sky.addColorStop(i/4,c))
 g.fillStyle=sky;g.fillRect(0,0,w,h)
 const sun=g.createRadialGradient(w*.67,h*.68,0,w*.67,h*.68,h*.68)
 sun.addColorStop(0,'#fff6d9');sun.addColorStop(.28,'#ffa45985');sun.addColorStop(1,'#ff954000')
 g.fillStyle=sun;g.fillRect(0,0,w,h)
 // Backlit ridges at successive depths, with a repeatable fine silhouette.
 ;['#986352','#71474a','#46333c','#262532','#101621','#060b12'].forEach((tone,j)=>{
  g.fillStyle=tone;g.beginPath();g.moveTo(0,h)
  for(let x=0;x<=w;x++){
   const u=x/w
   let y=.61+j*.066-.28*Math.abs(u-.65)
   for(let k=1;k<1024;k*=2)y+=.064*Math.sin(u*k*7+j*29+k*31)/k**.75
   g.lineTo(x,y*h)
  }
  g.lineTo(w,h);g.fill()
 })
 if(title){
  g.direction='rtl';g.textAlign='center';g.textBaseline='middle'
  g.font='500 '+Math.min(w*.084,h*.19)+'px Heebo,Arial'
  g.fillStyle='#fffaf3';g.fillText(title,w*.5,h*.31,w*.78)
 }
 g.fillStyle='#05080e30'
 for(let i=0;i<h;i+=4)g.fillRect(0,i,w,1)
 for(let i=0;i<w;i+=4)g.fillRect(i,0,1,h)
}

// Closed upholstery surface. The contour runs from the front centre, over
// the piping and around the edge, to the back centre. Local front is +Z.
export function upholstery(kind,w,h,d,segments=32){
 const pan=kind==='pan',shell=kind==='shell',rigid=shell||kind==='moulded'
 const profile=rigid?[[0,1],[.42,1],[.78,1],[.95,1],[1,.55],[1,0],[1,-.6],[.96,-1],[.74,-1],[.4,-1],[0,-1]]:
 [[0,.93],[.23,.95],[.49,1],[.73,1.04],[.82,1],[.855,.89],[.88,1.01],[.91,1],[.96,.85],[.99,.58],[1,.17],[.99,-.5],[.95,-.87],[.84,-1],[.54,-1],[.25,-1],[0,-1]]
 const points=[],uv=[],idx=[],shading=[]
 let last
 profile.forEach(([r,t],j)=>{
  const start=points.length/3
  for(let i=0;i<(r?segments:1);i++){
   const angle=i*2*Math.PI/segments,a=angle+.09*Math.sin(4*angle),c=Math.cos(a),s=Math.sin(a)
   const k=r/Math.pow(c**6+s**6,1/6),u=k*c,v=k*s
   const x=u*w*.5*(pan?1-.045*v:.96+.04*v),y=v*h*.5
   // A rolled front edge and thigh bolsters, or a wrapping lumbar support.
   const bend=pan?.024*u*u-.017*Math.max(0,-v)**4-.011*(1-r*r):
    .036*u*u+.013*Math.exp(-((v+.42)**2)/.11)-.012*v*v
   // Occlusion at the recessed welt, slightly lighter worn piping.
   const tone=rigid?1:r===.855?.4:r===.88?1.17:r===.82?.89:t<0?.88:1
   shading.push(tone,tone,tone)
   points.push(x,y,t*d*.5+bend)
   // Let the cloth wrap along the edge depth instead of flattening it
   // into the last few pixels of the front projection.
   const wrapDepth=d*.5*Math.max(0,1-Math.abs(t))
   const length=Math.hypot(x,y)||1
   const scale=(1+wrapDepth/length)/.50
   uv.push(.5+x*scale,.5+y*scale)
  }
  if(j)for(let i=0;i<segments;i++){
   const next=(i+1)%segments
   if(j===1)idx.push(last,start+i,start+next)
   else if(!r)idx.push(last+i,start,last+next)
   else idx.push(last+i,start+i,start+next,last+i,start+next,last+next)
  }
  last=start
 })
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('color',new T.Float32BufferAttribute(shading,3))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}

// One repeatable material tile. Linear channels hold woven yarn, skin grain,
// combed hair and low frequency dye variation. Mipmaps filter distant fibres.
let textileTile
export function fibres(){
 if(textileTile)return textileTile
 const size=256,data=new Uint8ClampedArray(size*size*4)
 let seed=7159
 const random=()=>((seed=seed*16807%2147483647)/2147483647)-.5
 const lattice=Float32Array.from({length:size*size},random)
 const sample=(x,y,n,m=n)=>{
  x*=n;y*=m
  const i=Math.floor(x),j=Math.floor(y)
  let a=x-i,b=y-j;a*=a*(3-2*a);b*=b*(3-2*b)
  const x0=i&(n-1),x1=(i+1)&(n-1),y0=(j&(m-1))*size,y1=((j+1)&(m-1))*size
  return (1-b)*((1-a)*lattice[y0+x0]+a*lattice[y0+x1])+b*((1-a)*lattice[y1+x0]+a*lattice[y1+x1])
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=4*(y*size+x),u=x/size,v=y/size,warp=sample(u,v,4),nap=sample(u,v,16)
  const a=Math.PI*(x+.45*nap)/2,b=Math.PI*(y+.5*warp)/2
  const weave=Math.cos(a)*Math.cos(b)+.4*Math.sin(a+b*.5)
  const strand=u+.043*sample(u,v,4,2)+.006*sample(u,v,16,4)
  data[i]=128+55*weave+49*random()+32*sample(u,v,8,64)
  data[i+1]=128+56*sample(u,v,64)+56*random()+44*nap
  data[i+2]=132+112*sample(strand,v,128,4)+87*sample(strand,v,32,2)+52*sample(strand,v,8,2)
  data[i+3]=128+102*warp+70*nap+41*sample(u,v,32)
 }
 const t=new T.DataTexture(new Uint8Array(data.buffer),size,size,T.RGBAFormat)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter
 t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true
 return textileTile=t
}

// Derive colour, relief and roughness from the same fibres so highlights
// follow the threads. Moulded seats use a shallow stipple instead of cloth.
export function seatFinish(moulded=false){
 const {data,width:n}=fibres().image
 const draw=mode=>g=>{
  const im=g.createImageData(n,n)
  for(let i=0;i<data.length;i+=4){
   const thread=data[i]-128,grain=data[i+1]-128,dye=data[i+3]-128
   const height=moulded?grain*.26:thread*.57+grain*.27+dye*.09
   const tint=moulded?230+grain*.17+dye*.14:226+thread*.37+dye*.19+grain*.19
   const v=mode==='height'?128+height:mode==='rough'?(moulded?130:222)-height*.65-dye*.36:tint
   im.data[i]=im.data[i+1]=im.data[i+2]=v;im.data[i+3]=255
  }
  g.putImageData(im,0,0)
 }
 const maps=surface(n,draw('colour'),draw('height'),1.35)(2,2)
 return {...maps,roughness:1,roughnessMap:wrap(canvas(n,n,draw('rough')),2,2,false)}
}

// A single sheet of bent veneer for the backs and armrests, without
// the joints of the stage floorboards.
export function veneer(){
 const {data,width:n}=fibres().image
 const draw=height=>g=>{
  const image=g.createImageData(n,n)
  for(let i=0;i<data.length;i+=4){
   const grain=data[i+2]-128,pores=data[i+1]-128
   const v=height?128+.28*grain+.18*pores:86+.52*grain+.14*pores
   image.data[i]=v;image.data[i+1]=height?v:v*.54
   image.data[i+2]=height?v:v*.32;image.data[i+3]=255
  }
  g.putImageData(image,0,0)
 }
 return {...surface(n,draw(false),draw(true),.65)(2,1),roughness:.39}
}
