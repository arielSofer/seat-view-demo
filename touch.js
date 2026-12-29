// All screen coordinates are CSS pixels. Zoom and pan keep the selected eye
// position fixed, so the 3D seat, projection and hit test always agree.
export function installTouch(canvas,camera,state,layout){
 const points=new Map(),controls=document.querySelector('#tools')
 let zoom=1,x=0,y=0,moved=false
 const clamp=(v,m)=>Math.max(-m,Math.min(m,v))
 function apply(){
  const w=innerWidth,h=innerHeight
  const eye=state.mode==='eye'
  x=clamp(x,w*(zoom-1)/2+(eye?w*.72:0))
  y=clamp(y,h*(zoom-1)/2+(eye?h*.27:0))
  camera.setViewOffset(w*zoom,h*zoom,w*(zoom-1)/2-x,h*(zoom-1)/2-y,w,h)
  layout()
 }
 function change(next,cx=0,cy=0){
  const z=Math.max(1,Math.min(4,next))
  x=cx+(x-cx)*z/zoom;y=cy+(y-cy)*z/zoom;zoom=z;apply()
 }
 function reset(){
  zoom=1;x=y=0;camera.clearViewOffset()
  document.body.classList.remove('immersive')
  document.querySelector('#expand').textContent='⛶'
  layout()
 }
 controls.querySelector('#plus').onclick=()=>change(zoom*1.4)
 controls.querySelector('#minus').onclick=()=>change(zoom/1.4)
 controls.querySelector('#home').onclick=reset
 controls.querySelector('#expand').onclick=async e=>{
  const on=document.body.classList.toggle('immersive')
  e.currentTarget.textContent=on?'×':'⛶'
  if(!on){zoom=1;x=y=0;apply()}
 }
 const distance=()=>{const [a,b]=points.values();return Math.hypot(a.x-b.x,a.y-b.y)}
 canvas.addEventListener('pointerdown',e=>{
  if(state.flight||state.tour||state.mode==='ticket')return
  if(!points.size)moved=false
  points.set(e.pointerId,{x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY})
  canvas.setPointerCapture(e.pointerId)
 })
 canvas.addEventListener('pointermove',e=>{
  const p=points.get(e.pointerId)
  if(!p)return
  const old=points.size===2?distance():0,dx=e.clientX-p.x,dy=e.clientY-p.y
  p.x=e.clientX;p.y=e.clientY
  if(old>0){
   moved=true;const [a,b]=points.values()
   change(zoom*distance()/old,(a.x+b.x-innerWidth)/2,(a.y+b.y-innerHeight)/2)
  }else if(Math.hypot(p.x-p.ox,p.y-p.oy)>6){
   moved=true;x+=dx;y+=dy;apply()
  }
 })
 for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>points.delete(e.pointerId))
 canvas.addEventListener('click',e=>{if(moved){e.stopImmediatePropagation();moved=false}},true)
 return reset
}
