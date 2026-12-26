const AtlasSync=(()=>{
const api='https://api.scryfall.com/cards/',week=7*86400000
const key=name=>name.split(' // ')[0].trim().toLowerCase().replace(/[’']/g,"")
const setList='vma ema vis usg fem 2xm 2x2 ima uma mma mm2 mm3 ddd ddl pza sth exo'.split(' ')
const special='game:arena ('+setList.map(s=>'set:'+s).join(' or ')+')'
const front=url=>!!url&&!/(\/back\/|card[-_]?back|placeholder|gatherer\.wizards\.com)/i.test(url)
function images(c){
 if(['missing','placeholder'].includes(c.image_status))return []
 const x=c.image_uris||c.card_faces?.[0]?.image_uris||{}
 return [x.normal,x.large,x.small,x.png].filter(front)
}
function category(c,fallback=''){
 if(/\bLand\b/.test(c.type_line||'')||c.card_faces?.some(face=>/\bLand\b/.test(face.type_line)))return 'L'
 const colors=c.colors??c.card_faces?.[0]?.colors
 if(!colors)return fallback
 return colors.length>1?'M':colors[0]||'C'
}
function sources(card){
 return [...new Set([card.img,...(card.images||[])].filter(front))]
}
const repairs=new Map()
let queue=Promise.resolve(),blocked=false
function lookup(name,request=fetch){
 const k=key(name)
 if(!repairs.has(k)){
  queue=queue.then(async()=>{
   if(blocked)return []
   await new Promise(r=>setTimeout(r,300))
   const q='!"'+name.split(' // ')[0]+'"'
   const res=await request(api+'search?unique=prints&q='+encodeURIComponent(q),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(12000)})
   if(res.status===429||res.status===403)blocked=true
   if(!res.ok)return []
   const page=await res.json()
   return [...new Set(page.data.filter(c=>key(c.name)===k).flatMap(images))]
  }).catch(()=>[])
  repairs.set(k,queue)
 }
 return repairs.get(k)
}
function paint(img,c,onFail,resolve=lookup){
 const urls=sources(c), tried=new Set()
 const encoded=encodeURIComponent(c.name)
 let searched=false, fallback=false
 if(!urls.length)urls.push(api+'named?format=image&version=normal&exact='+encoded)
 async function next(){
  if(!urls.length&&!searched){
   searched=true
   const more=await resolve(c.name)
   urls.push(...more.filter(u=>front(u)&&!tried.has(u)))
  }
  if(!urls.length&&!fallback){
   fallback=true
   urls.push('https://gatherer.wizards.com/Handlers/Image.ashx?type=card&name='+encoded)
  }
  if(urls.length){const url=urls.shift();tried.add(url);img.src=url}
  else {img.onerror=null;onFail()}
 }
 img.onerror=next
 return next()
}
async function guests(request=fetch,pause=()=>new Promise(r=>setTimeout(r,250))){
 const results={}
 let url=api+'search?q='+encodeURIComponent('set:spg game:arena')+'&unique=prints&order=released&dir=desc'
 while(url){
  const res=await request(url,{headers:{Accept:'application/json',...(typeof window==='undefined'?{'User-Agent':'AtlasArena/1.2 (weekly card catalogue)'}:{})},signal:AbortSignal.timeout(20000)})
  if(!res.ok)throw Error('SPG HTTP '+res.status)
  const page=await res.json()
  for(const c of page.data){
   if(c.set!=='spg'||!c.games.includes('arena'))continue
   const k=key(c.name),old=results[k]
   if(old){old.images=[...new Set([...old.images,...images(c)])];continue}
   const {name,rarity,mana_cost,oracle_text,legalities,scryfall_uri,released_at,collector_number}=c
   results[k]={oracle_id:c.oracle_id,name,rarity,mana_cost,oracle_text,legalities,scryfall_uri,released_at,collector_number,category:category(c),images:images(c)}
  }
  url=page.has_more?page.next_page:null
  if(url)await pause()
 }
 if(!Object.keys(results).length)throw Error('SPG vide')
 return {updated:Date.now(),results}
}
function recentGuest(c,now=Date.now()){
 const age=now-Date.parse(c.released_at)
 return age>=0&&age<30*86400000
}
async function refresh(seed,previous={},request=fetch,pause=()=>new Promise(r=>setTimeout(r,220))){
 const items=structuredClone(previous.items||{}),regular={...previous.regular}
 const names=new Map(seed.map(n=>[key(n),n]))
 for(const row of Object.values(items))names.set(key(row.c.name),row.c.name.split(' // ')[0])
 const headers={Accept:'application/json'}
 if(typeof window==='undefined')headers['User-Agent']='AtlasArena/1.1 (weekly card catalogue)'
 async function query(q,optional=false,prints=false){
 let url=api+'search?q='+encodeURIComponent(q)+(prints?'&unique=prints&order=released&dir=asc':''),rows=[]
 while(url){
 await pause()
 const res=await request(url,{headers,signal:AbortSignal.timeout(20000)})
 if(optional&&res.status===404)return []
 if(!res.ok)throw Error('Scryfall HTTP '+res.status)
 const data=await res.json()
 if(!Array.isArray(data.data))throw Error('Invalid response')
 rows.push(...data.data);url=data.has_more?data.next_page:null
 }
 return rows
 }
 function add(c,cube=false){
 let k=key(c.name),old=items[k]
 names.set(k,c.name.split(' // ')[0])
 const {name,rarity,color_identity,mana_cost,oracle_text,legalities,scryfall_uri}=c
 items[k]={cube:cube||!!old?.cube,extra:true,c:{oracle_id:c.oracle_id,category:category(c),name,rarity,color_identity,mana_cost,oracle_text,legalities,scryfall_uri,images:[...new Set([...images(c),...(old?.c.images||[])])].slice(0,6)}}
 }
 const warnings=[]
 for(const [label,q,cube] of [['Cube','is:apcubeprizepack',true],['Hors série',special,false]]){
 try{for(const c of await query(q))add(c,cube)}
 catch(e){if(!/HTTP (400|404|422)$/.test(e.message))throw e;warnings.push(label)}
 }
 const all=[...names.values()]
 for(let i=0;i<all.length;i+=10){
 const q='('+all.slice(i,i+10).map(n=>'!"'+n+'"').join(' or ')+')'
 for(const c of await query('game:arena date>=2017-09-01 (st:core or st:expansion or set:sta or set:otp or set:brr or set:wot or set:mul) '+q,true))regular[key(c.name)]=c.set.toUpperCase()
 const bucket=new Map()
 for(const c of await query(q,true,true)){
 const k=key(c.name)
 if(!names.has(k))continue
 if(!bucket.has(k))bucket.set(k,[])
 bucket.get(k).push(c)
 }
 for(const [k,prints] of bucket){
 let best=prints.find(c=>c.games?.includes('arena')&&images(c).length)||prints.find(c=>images(c).length)
 if(!best)continue
 let previousImages=items[k]?.c.images||[]
 add(best)
 items[k].c.images=[...new Set([...images(best),...prints.filter(c=>c!==best).flatMap(images),...previousImages.filter(front)])].slice(0,8)
 }
 }
 return {schema:3,updated:Date.now(),items,regular,warnings}
}
async function french(cards,request=fetch,pause=()=>new Promise(r=>setTimeout(r,400))){
 const names={},headers={Accept:'application/json'}
 if(typeof window==='undefined')headers['User-Agent']='AtlasArena/1.3 (weekly card catalogue)'
 for(let i=0;i<cards.length;i+=10){
  const batch=cards.slice(i,i+10)
  const q='lang:fr ('+batch.map(c=>c.oracle_id?'oracleid:'+c.oracle_id:'!"'+c.name.split(' // ')[0]+'"').join(' or ')+')'
  await pause()
  const res=await request(api+'search?unique=cards&q='+encodeURIComponent(q),{headers,signal:AbortSignal.timeout(15000)})
  if(res.status===404)continue
  if(!res.ok)throw Error('FR '+res.status)
  for(const c of (await res.json()).data){
   const title=c.printed_name||c.card_faces?.[0]?.printed_name
   if(c.lang==='fr'&&title)names[key(c.name)]=title.split(' // ')[0]
  }
 }
 return names
}
return {french,lookup,guests,recentGuest,category,key,week,refresh,paint,sources}
})()
if(typeof module!=='undefined')module.exports=AtlasSync
