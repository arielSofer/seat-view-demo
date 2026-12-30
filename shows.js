const $=s=>document.querySelector(s)
const names=['איתי לוי','מור רביעי','אייל גולן','משה פרץ','אושר כהן','עדן חסון','ששון שאולוב','מני עוזרי','מיקי גבע','אורי חזקיה']
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n}
const norm=s=>(s||'').replace(/[\u0591-\u05BD״׳"'\s,.־–-]/g,'').toLowerCase()
const tz='Asia/Jerusalem'
const local=d=>new Date(d).toLocaleDateString('sv-SE',{timeZone:tz})
const fmt=(date,opts)=>new Date(date).toLocaleString('he-IL',{...opts,timeZone:tz})
let halls=[]
const venueFor=e=>{
 const p=norm(e.place)
 const town=norm(e.city)
 const hall=halls.find(h=>h.match.some(m=>p===norm(m)||p===norm(m+e.city))&&(town?town.includes(norm(h.city)):p.includes(norm(h.city))))
 if(hall)return hall.id
 if(/היכלמנורה|מנורהמבטחים/.test(p))return 'menora'
 if(/היכלטוטוחולון|היכלהטוטוחולון|היכלהספורטטוטוחולון/.test(p))return 'holon'
 if(/היכלקבוצתשלמה|היכלשלמהתלאביב/.test(p))return 'shlomo'
}
let direct=[],artists=[],programs=[],api=[],kind='',request=0,cursor,more=35,notice='',warning='',pending=false
const q=$('#query'),date=$('#date')
date.min=local(Date.now())
function sourceLink(e){
 const a=el('a',e.source==='מה קורה'?'פרטים במה קורה ↗':e.source+' · לכרטיסים ↗')
 a.href=e.url;a.target='_blank';a.rel='noopener noreferrer';return a
}
function row(e){
 const r=el('div','','row'),when=el('time',fmt(e.date,{weekday:'short'})),text=el('div','','details'),actions=el('div','','actions')
 when.dateTime=e.date;when.append(el('b',fmt(e.date,{day:'2-digit',month:'2-digit'})),fmt(e.date,{hour:'2-digit',minute:'2-digit'}))
 text.append(el('h3',e.title),el('small',e.place+(e.city&&!norm(e.place).includes(norm(e.city))?' · '+e.city:'')))
 const venue=venueFor(e)
 if(venue){
  const a=el('a','מבט ב־3D','preview')
  a.href=(halls.some(h=>h.id===venue)?'theater.html?hall=':'arena.html?venue=')+venue+'&show='+encodeURIComponent(e.url)
  a.onclick=()=>sessionStorage.setItem('selectedShow:'+e.url,JSON.stringify({...e,venue}))
  actions.append(a)
 }
 actions.append(sourceLink(e));r.append(when,text,actions);return r
}
function draw(){
 $('#archive').hidden=!!(q.value.trim()||kind||date.value)
 const term=norm(q.value),match=e=>[e.title,e.place,e.city].some(t=>norm(t).includes(term))
 const unique=new Map()
 const slug=['itay-levi','','eyal-golan','moshe-peretz','osher-cohen','eden-hason','sasson-ifram-shaulov','meni-ozeri','miki-geva',''][names.findIndex(n=>norm(n)===term)]
 for(const e of [...direct,...api]){
  if(!term&&!kind&&e.kind==='other')continue
  if(!match(e)||Date.parse(e.date)<Date.now()||date.value&&local(e.date)!==date.value)continue
  if(kind==='3d'?!venueFor(e):kind&&kind!==e.kind)continue
  const key=venueFor(e)?[venueFor(e),Date.parse(e.date),halls.find(h=>h.id===venueFor(e))?.unsureHall?norm(e.title):''].join('|'):e.url
  if(!unique.has(key))unique.set(key,e)
 }
 const results=[...unique.values()].sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))
 $('#list').replaceChildren(...results.slice(0,more).map(row))
 $('#message').textContent=[results.length?results.length+' רשומות ממקורות שונים · שעון ישראל':pending?'מחפשים מופעים…':'לא נמצאה התאמה במקורות שנטענו. נסו שם אחר או נקו סינון.',notice,warning].filter(Boolean).join(' · ')
 if(slug){
  const a=el('a','לוח האמן בטיקצ׳אק ↗')
  a.href='https://live.tickchak.co.il/'+slug;a.target='_blank';a.rel='noopener'
  $('#message').append(' · ',a)
 }
 const extra=kind||date.value?[]:programs.filter(match)
 $('#bravo').hidden=!extra.length
 $('#bravo summary').textContent='לוחות מופעים בבראבו ('+extra.length+')'
 $('#bravo').open=!!term&&extra.length>0&&results.length===0
 const renderPrograms=()=>$('#programs').replaceChildren(...extra.map(e=>{
  const a=el('a',e.title);a.href=e.url;a.target='_blank';a.rel='noopener'
  a.append(el('small',e.dates+' · '+(e.city||'לפרטים בבראבו')))
  return a
 }))
 $('#bravo').ontoggle=()=>{if($('#bravo').open)renderPrograms()}
 if($('#bravo').open)renderPrograms()
 $('#next').hidden=more>=results.length&&!cursor
 const profiles=kind==='shows'||kind==='3d'||date.value?[]:artists.filter(match)
 $('#artistTitle').hidden=!profiles.length
 $('#artists').replaceChildren(...profiles.map(e=>{const a=sourceLink(e);a.textContent=e.title+' ↗';return a}))
}
async function lookup(){more=35;draw()}
async function unused(append=false){
 const id=++request
 if(!append){api=[];cursor=null;more=35}
 pending=true;warning='';draw()
 const params=new URLSearchParams({query:q.value.trim(),date:date.value,kind})
 if(kind==='3d'&&!q.value.trim())params.set('query','מנורה')
 if(cursor)params.set('cursor',cursor)
 try{
  const r=await fetch('/api/search?'+params)
  if(!r.ok)throw Error()
  const data=await r.json()
  if(id!==request)return
  api.push(...data.events);cursor=data.cursor
 }catch{if(id===request)warning='החיפוש במה קורה אינו זמין כרגע'}
 finally{if(id===request){pending=false;draw()}}
}
async function load(){
 try{
  const res=await fetch('api/events.json')
  const data=await res.json()
  direct=data.events;warning='';artists=data.artists;programs=data.programs||[];notice='רשימת המופעים נשמרה ב־'+new Date(data.updated).toLocaleDateString('he-IL')
 }catch{notice='לוחות הקופות לא נטענו'}
 draw()
}
function search(){
 const params=new URLSearchParams({query:q.value,kind,date:date.value})
 history.replaceState(null,'','?'+params)
 for(const b of document.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',b.dataset.kind===kind)
 lookup()
}
for(const name of names){
 const button=el('button',name)
 button.onclick=()=>{q.value=name;kind='';date.value='';search()}
 $('#quick').append(button)
}
const params=new URLSearchParams(location.search)
q.value=params.get('query')||'';kind=params.get('kind')||'';date.value=params.get('date')||''
$('form').onsubmit=e=>{e.preventDefault();search();q.blur()}
q.oninput=()=>{request++;pending=false;api=[];cursor=null;draw()}
q.onsearch=()=>{if(!q.value)search()}
date.onchange=search
$('#reset').onclick=()=>{q.value=date.value=kind='';search()}
for(const b of document.querySelectorAll('[data-kind]'))b.onclick=()=>{kind=b.dataset.kind;search()}
$('#next').onclick=()=>{more+=35;if(cursor&&!pending)lookup(true);else draw()}
fetch('api/halls.json').then(r=>r.json()).then(list=>{halls=list;draw()}).catch(()=>{})
load();search()
let updated=Date.now()
function refresh(){
 if(!document.hidden&&Date.now()-updated>=900000){updated=Date.now();load();lookup()}
}
setInterval(refresh,60000)
document.addEventListener('visibilitychange',refresh)
