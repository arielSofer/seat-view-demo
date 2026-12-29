import rows from './shlomo-rows.js'
import {past} from './past.js'
export const venues=[
 {id:'menora',name:'היכל מנורה מבטחים',city:'תל אביב',english:'TEL AVIV',scale:1},
 {id:'holon',name:'היכל טוטו חולון',city:'חולון',english:'HOLON',scale:.84,
  source:'https://totoholon.co.il/he/arena_map/',description:'חלוקת הגושים ושמותיהם מבוססים על מפת ההיכל הרשמית. השורות, הגבהים והמושבים משוערים. הבמה בהדמיה בצד B.'},
 {id:'shlomo',name:'היכל קבוצת שלמה',city:'תל אביב',english:'TEL AVIV',scale:.75,
  source:'https://www.sportpalace.co.il/images/technical-info/shlomo-group-hall/shlomo-sixt-hall-sitting-scatch.pdf',description:'מיקומי הכיסאות במבט מלמעלה נגזרו מסקיצת הישיבה של חברת היכלי הספורט. הבמה בהדמיה בצד יציע 1. הגבהים, חלוקת המחיר ומספרי המושבים משוערים.'}
]
const requested=new URLSearchParams(globalThis.location?.search).get('venue')
export const venue=venues.find(v=>v.id===requested)||venues[0]

// Rows are stored as [distance from centre, positions along row]. The first
// coordinate is perpendicular to the stand. Split price bands on the same rake.
export function stands(){
 if(venue.id==='shlomo'){
  const list=[]
  for(const [side,bank] of Object.entries(rows)){
   const gate={left:4,right:2,bottom:3,top:1}[side]
   const angle={left:-Math.PI/2,right:Math.PI/2,bottom:0,top:Math.PI}[side]
   const cuts=gate%2?[[-Infinity,Infinity]]:[[-Infinity,-11],[-11,10],[10,Infinity]]
   cuts.forEach(([lo,hi],i)=>{
    const label=cuts.length===1?String(gate):gate+['א','ב','ג'][i]
    list.push({gate:label,angle,split:8,bank:bank.map(([d,seats])=>[d,seats.filter(t=>t>=lo&&t<hi)])})
   })
  }
  return list
 }
 // Official Holon map rotated to place end B behind the stage.
 const list=[]
 function bank(gate,angle,mid,width,depth,count,split){
  list.push({gate,angle,split,bank:Array.from({length:count},(_,r)=>{
   const n=Math.floor(width/.52)
   return [depth+r*.8,Array.from({length:n},(_,j)=>mid+(j-(n-1)/2)*.52)]
  })})
 }
 for(const sign of [-1,1]){
  for(let i=1;i<=5;i++){
   const corner=i===1||i===5
   bank((sign===1?'C':'A')+i,sign*Math.PI/2,(i-3)*11.2*(sign===1?1:-1),corner?7.4:10,corner?18.5:12,corner?10:21,corner?0:8)
  }
  for(let i=1;i<=4;i++){
   const corner=i===1||i===4
   bank((sign===1?'D':'B')+i,sign===1?0:Math.PI,(i-2.5)*11*(sign===1?1:-1),corner?6.6:9.6,corner?27.5:16.8,corner?9:24,corner?0:11)
  }
 }
 return list
}

// Never accept a booking address from the page URL.
function selectedShow(){
 const old=past[new URLSearchParams(globalThis.location?.search).get('past')]
 if(old?.venue===venue.id)return old
 if(!globalThis.location||!new URLSearchParams(location.search).has('show'))return null
 try{
  const event=JSON.parse(sessionStorage.getItem('selectedShow:'+new URLSearchParams(location.search).get('show')))
  const u=new URL(event.url)
  if(event.venue===venue.id&&u.protocol==='https:'&&['www.makore.co.il','live.tickchak.co.il','www.leaan.co.il'].includes(u.hostname)&&Date.parse(event.date)>Date.now())return event
 }catch{}
 return null
}
export const show=selectedShow()
if(!show&&globalThis.location&&new URLSearchParams(location.search).has('show'))location.replace('index.html?kind=3d')
