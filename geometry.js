import {venue,stands} from './venues.js'
export const tiers=[
 {name:'יציע',price:149,color:'#8dd7ff',rows:12,start:14.1,y:8.45,rise:.48},
 {name:'אולם',price:249,color:'#ffb442',rows:16,start:0,y:1,rise:.30},
 {name:'שורה ראשונה',price:449,color:'#ff612b',rows:1}
]
if(venue.id!=='menora'){
 tiers[0].name='שורות אחוריות'
 tiers[1].name='שורות קדמיות'
}
export const stage={z:-19,width:16,height:9,base:1.6}, singer=[0,2.35,-14]
export const tau=2*Math.PI
// Half-width and half-length samples by bay, in metres from the court centre.
// 20140224, sheet 1, 1:200. Interpolate between the inner aisle and upper tier.
// Gate boundaries follow the radial stairways. Coordinates are approximate.
const inner=[[0,25.8],[7,23.4],[11.8,15.2],[13.6,0]]
const balcony=[[0,39.5],[13.6,35.9],[21.9,21],[25,0]]
export function point(a,d,y){
 const u=Math.acos(Math.abs(Math.cos(a)))*6/Math.PI,i=Math.min(2,Math.floor(u)),t=u-i
 function coord(k){
  const sample=j=>inner[j][k]+(balcony[j][k]-inner[j][k])*d/12.25
  const tangent=j=>j===0?(k===0?sample(1):0):j===3?(k===1?-sample(2):0):(sample(j+1)-sample(j-1))*.5
  return sample(i)*(1-t)**2*(1+2*t)+sample(i+1)*t*t*(3-2*t)
    +t*(1-t)*((1-t)*tangent(i)-t*tangent(i+1))
 }
 return [Math.sign(Math.sin(a))*coord(0),y,Math.sign(Math.cos(a))*coord(1)]
}
// Cross-section of signed permit 20150982, corroborated by the Lerman section. The balcony lip projects over the rear stalls.
export const lip={d:12.25,bottom:8.15,top:9.01}
export const sections=[]
export function eye(s){return [s.x,s.y+1.18,s.z]}
export function view(s){
 const [x,y,z]=eye(s)
 // Test the rendered head ellipsoids near the viewer. Far crowd posture is unknown.
 const near=sections.flatMap(sec=>sec.seats).filter(o=>o!==s&&Math.hypot(o.x-x,o.z-z)<3)
 let hits=0
 for(let i=0;i<100;i++){
  const dx=stage.width*((i+.5)/100-.5)-x,dz=stage.z-z
  for(let j=0;j<30;j++){
   const dy=stage.base+stage.height*(j+.5)/30-y
   const vx=dx/.107,vy=dy/.145,vz=dz/.116
   if(near.some(o=>{
    const u=(o.x-x)/.107,w=(o.z-z)/.116,h=(o.y+1.2-y)/.145
    const t=(u*vx+h*vy+w*vz)/(vx*vx+vy*vy+vz*vz)
    return t>0&&t<1&&(u-t*vx)**2+(h-t*vy)**2+(w-t*vz)**2<1
   })){hits++;continue}
   if(venue.id==='menora' && s.section.level===1 && dy>0){
    const t=(lip.bottom-y)/dy
    if(t>0 && t<1 && ((x+dx*t)/25)**2+((z+dz*t)/39.5)**2>1) hits++
   }
  }
 }
 return {blocked:hits/30,distance:Math.hypot(x,y-singer[1],z-singer[2])}
}
let seed=456
const rand=()=> (seed=seed*16807%2147483647)/2147483647
function addBank({gate,angle,bank,split},level){
 const lines=level===0?bank.slice(split):bank.slice(0,split)
 if(!lines.length)return
 const side=Math.abs(Math.sin(angle))>.5
 const sign=Math.sign(side?Math.sin(angle):Math.cos(angle))
 const section={...tiers[level],gate,level,angle,rows:lines.length,lines:[],seats:[],id:(level?'L':'U')+gate,label:'יציע '+gate+' · '+tiers[level].name}
 lines.forEach(([depth,seats],i)=>{
  if(!seats.length)return
  const row=i+1+(level===0?split:0),y=.45+(row-1)*.36
  const coords=t=>side?[sign*depth,y,t]:[t,y,sign*depth]
  const mid=(seats[0]+seats.at(-1))/2
  section.lines.push({pos:coords(mid),length:seats.at(-1)-seats[0]+.5})
  const members=seats.map((t,k)=>{
   const [x,,z]=coords(t)
   return {section,x,y,z,row,num:k+1,a:angle,free:rand()<.73}
  })
  members.forEach((seat,k)=>{
   const next=[k+1,k-1].find(j=>members[j]?.free&&Math.abs(seats[j]-seats[k])<.66)
   if(seat.free&&next!==undefined)seat.pair=members[next]
  })
  section.seats.push(...members)
 })
 if(!section.seats.length)return
 const center=['x','y','z'].map(key=>{const vals=section.seats.map(s=>s[key]);return (Math.min(...vals)+Math.max(...vals))/2})
 section.center=center
 section.open=Math.atan2(Math.abs(center[0]),center[2]-stage.z)<75*Math.PI/180
 for(const seat of section.seats){
  if(!section.open)seat.pair=null
  seat.free=!!seat.pair
 }
 section.left=section.seats.filter(t=>t.free).length
 section.open=section.left>0
 sections.push(section)
}
if(venue.id!=='menora')for(const stand of stands())for(const level of [0,1])addBank(stand,level)
for(const [level,tier] of tiers.entries()){
 if(level!==2&&venue.id!=='menora')continue
 for(let i=0;i<(level===2?1:12);i++){
  const angle=(-.5-i)*tau/12,front=level===2,mid=tier.start+(tier.rows-1)*.4
  const center=front?[0,0,-7]:point(angle,mid,tier.y+tier.rise*(tier.rows-1)/2)
  const gate=(i+5)%12+1
  const section={...tier,level,gate,angle,center,id:front?'front':(level?'L':'U')+gate,label:tier.name+(front?'':' '+gate),seats:[],open:Math.atan2(Math.abs(center[0]),center[2]-stage.z)<75*Math.PI/180}
  sections.push(section)
  for(let r=0;r<tier.rows;r++){
   const d=tier.start+r*.8
   const ends=[point(angle-tau/24,d,0),point(angle+tau/24,d,0)]
   const length=Math.hypot(...ends[0].map((v,k)=>v-ends[1][k]))*12/tau
   const n=front?32:Math.floor((length*tau/12-1.65)/.54)
   const row=[]
   for(let k=0;k<n;k++){
    const offset=(k-(n-1)/2)*.54,a=front?0:angle+offset/length
    const [x,y,z]=front?[offset,0,-7]:point(a,d,tier.y+tier.rise*r)
    const free=section.open&&(front&&Math.abs(offset)<2|| (k%2===0?rand()<.49:row[k-1].free))
    const seat={section,x,y,z,a,row:r+1,num:k+1,free}
    section.seats.push(seat);row.push(seat)
   }
   row.forEach((s,k)=>{if(s.free)s.pair=row[k+1]?.free?row[k+1]:row[k-1]?.free?row[k-1]:null})
  }
  for(const s of section.seats)if(!s.pair)s.free=false
  section.left=section.seats.filter(s=>s.pair).length
 }
}
export const available=sections.filter(s=>s.open)
export function example(level){
 const target={menora:[6,4],holon:['D2','C4'],shlomo:['3','2ב']}[venue.id][level]
 const sec=available.find(s=>s.level===level&&(level===2||s.gate===target))
 return sec.seats.filter(s=>s.pair).sort((a,b)=>Math.abs(a.x-sec.center[0])+Math.abs(a.row-6)-Math.abs(b.x-sec.center[0])-Math.abs(b.row-6))[0]
}
