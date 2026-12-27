const english=localStorage.getItem('atlasLanguage')!=='fr'
const t=(fr,en)=>english?en:fr
const language=document.getElementById('lang')
language.value=english?'en':'fr'
language.onchange=()=>{
 localStorage.setItem('atlasLanguage',language.value)
 sessionStorage.setItem('atlasView',JSON.stringify([tab,$('search').value,$('color').value,$('rar').value,$('wild').value]))
 location.reload()
}
if(english){
 document.documentElement.lang='en'
 document.title='MTGA Hidden Cards · Special releases in MTG Arena'
 function labels(selector,...labels){document.querySelectorAll(selector).forEach((el,i)=>el.textContent=labels[i])}
 labels('#refresh','Refresh')
 labels('h1','Special releases')
 labels('h1 + p','Arena cards that are easy to miss. Open a card to read its rules and see its printings.')
 labels('#color option','All colours','White','Blue','Black','Red','Green','Colourless','Lands','Multicolour / Gold')
 labels('#wild option','Arena wildcard','Common','Uncommon','Rare','Mythic','Check in Arena')
 labels('#craftHelp','Arena wildcard · Lowest rarity found for Arena. Estimates can differ from actual costs. Check the client before crafting.')
 document.getElementById('wild').setAttribute('aria-label','Arena wildcard')
 labels('#rar option','Reference rarity','Common','Uncommon','Rare','Mythic','Unknown')
 labels('#tabs button','Hidden cards','Cube','Special releases','New to the atlas','★ Favourites','Available via filters','Special Guests','Arena arrivals · 30 days','Late additions')
 labels('#guestStatus','Syncing…')
 labels('#guestsInfo a','View on Scryfall')
 labels('summary','Sources and limitations')
 labels('details p',
 'Special Guests (SPG) are sorted by printing date, including reprints. Arena sorting uses documented waves, including reprints. Arena availability may differ. Each Wednesday, the targeted scan and the full Arena print index are checked against the Android set filters. Cube prizes and Special Guests keep their own tabs. Missing filters do not guarantee craftability. Refresh reloads the published data.',
 'Dates indicate documented arrivals or prize waves, which may be later than first availability. After your first visit, newly discovered cards are marked for 30 days. Favourites and history stay on this device.',
 'Cards found in accessible sets are grouped separately, including alternate artwork. Detection is partial and does not check your collection. Filters use card colours. Lands include cards with a land face. Artwork loads automatically and may use other printings. Images and rarity may differ from Arena. Check wildcard costs and any missing Competitive Brawl legality in the client. Cube draft availability alone does not qualify a card for inclusion.')
 labels('details a','Prizes on Scryfall','Wizards announcements','Arena sets','MTGJSON (MIT)')
 labels('#order option','Default order','Name · A → Z','Name · Z → A','Arena · Newest first','Arena · Oldest first')
 labels('#exclude','Copy Arena exclusion filter')
 labels('#copy','Copy filtered list')
 labels('#coffee','☕ Buy me a coffee')
 labels('#credits','Independent catalogue · Artwork © Wizards of the Coast and respective artists · Data from Scryfall, MTGJSON and Wizards of the Coast. Unaffiliated with Wizards.')
 document.querySelector('#search').placeholder='EN / FR name or English rules text'
 for(const [id,label] of Object.entries({search:'Search',color:'Colour or land',rar:'Rarity'}))document.getElementById(id).setAttribute('aria-label',label)
}
const $=id=>document.getElementById(id),get=k=>JSON.parse(localStorage.getItem(k)||'{}'),put=(k,x)=>localStorage.setItem(k,JSON.stringify(x)),cards=new Map(),fav=get('stars'),seen=get('seen'),initial=!Object.keys(seen).length
const commonSets={}
let sources={}
const late=new Map()
const pendingCards=new Set()
function visible(k){
 if(pendingCards.has(k))return tab===4
 return tab===5?!!commonSets[k]:tab===4||!commonSets[k]
}
const translations=get('atlasFR2')
const fr=Object.assign(Object.create(null),translations.names,globalThis.atlasNames)
const fold=s=>key(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
const title=c=>english?c.name:fr[AtlasSync.key(c.name)]||c.name
let timer,working=false,pending=false
function translate(){
 clearTimeout(timer)
 timer=setTimeout(async()=>{
  if(working){pending=true;return}
  working=true
  const saved=translations.names||{}
  const batch=[...new Map([...cards,...guests,...late])].filter(([k])=>!fr[k])
  try{
   for(let i=0;i<batch.length;i+=10){
    const part=batch.slice(i,i+10)
    let names
    try{names=await AtlasSync.french(part.map(([,c])=>c))}
    catch(error){if(/429|403/.test(error.message))break;continue}
    Object.assign(fr,names)
    Object.assign(saved,names)
    try{put('atlasFR2',{names:saved})}catch{}
    if(Object.keys(names).length){
     if($('search').value||$('order').value!=='auto')draw()
     else for(const update of captions)update()
    }
   }
  }catch{}finally{working=false;if(pending){pending=false;translate()}}
 },500)
}
let captions=[]
let guests=new Map()
let tab=0,list=[],busy=false
const key=s=>s.toLowerCase().replace(/[’']/g,''),api='https://api.scryfall.com/cards/',enc=encodeURIComponent
function seed(s){
let group,source,date
for(let row of s.trim().split('\n')){
if(!row.trim())continue
if(row.startsWith('#')){[group,source,date]=row.slice(1).split('|').map(x=>x.trim());continue}
let [name,col,cost,d,r]=row.split('|'),k=key(name)
col=cost==="Terrain"?"L":col.length>1?"M":col
cards.set(k,{name,col,cost,date:d||date,r,group,source})
}}
function ingest(c,cube=false,extra=false,target=cards){
let name=c.name.split(' // ')[0],k=key(name),legal=Object.entries(c.legalities||{}).find(([x])=>/comp.*brawl|brawl.*comp/i.test(x))?.[1]
if(!target.has(k)&&!cube&&!extra)return
let old=target.get(k)||{name,group:'Hors série',source:'Scryfall'}
target.set(k,{...old,fullName:c.name,oracle_id:c.oracle_id,...(cube?{group:'Cube',source:old.source||'Scryfall'}:{}),col:c.category||old.col||'?',r:old.r||c.rarity,cost:c.mana_cost?.replace(/[{}]/g,'')||old.cost,text:c.oracle_text,images:c.images,img:c.image_uris?.normal||c.card_faces?.[0]?.image_uris?.normal,legal,uri:c.scryfall_uri})
}
const order=$('order')
order.value=localStorage.getItem('atlasOrder')||'auto'
if(!order.value)order.value='auto'
order.onchange=()=>{localStorage.setItem('atlasOrder',order.value);draw()}
$('exclude').onclick=async()=>{
 const field=$('query')
 const note=$('filterNote')
 field.hidden=false
 try{
  await navigator.clipboard.writeText(field.value)
  note.textContent=t('Filtre copié.','Filter copied.')
 }catch{
  field.focus();field.select()
  note.textContent=t('Copie manuelle nécessaire.','Copy manually.')
 }
 note.textContent+=t(' Expérimental · Colle dans la recherche de la collection Arena. Vérifie la fin du texte et les codes des anthologies.',' Experimental · Paste into Arena collection search. Check for truncation and anthology codes.')
}
function mark(){
for(let k of cards.keys())seen[k]??=initial?0:Date.now()
try{put('seen',seen)}catch{}}
function fresh(k){return Date.now()-seen[k]<2592000000}
let wildcardIndex={}
function showCost(article,entry){
 const label=english?{common:'Common',uncommon:'Uncommon',rare:'Rare',mythic:'Mythic'}:
  {common:'Commun',uncommon:'Peu commun',rare:'Rare',mythic:'Mythique'}
 const line=document.createElement('small')
 line.className='craft '+(entry?.promoOnly?'promo':entry?.source||'unknown')
 const cost=label[entry?.cost]||t('À vérifier','Check in Arena')
 line.textContent=t('Joker · ','Wildcard · ')+cost
 if(entry){
  line.textContent+=t(' (estimé) · ',' (est.) · ')
  const source=document.createElement('a')
  if(/^https:\/\/(magic\.wizards\.com|scryfall\.com)\//.test(entry.url)){
   source.href=entry.url
   source.target='_blank'
   source.rel='noopener'
  }
  source.textContent=entry.source==='wizards'?'Wizards':entry.printing
  line.append(source)
  if(entry.promoOnly)line.append(t(' · Promo uniquement, vérifier en jeu',' · Promo only, check in Arena'))
 }
 article.append(line)
}
function draw(){
captions=[];let q=fold($('search').value.trim()),col=$('color').value,r=$('rar').value
$('guestsInfo').hidden=tab!==6
let pool=new Map(cards)
for(const [k,c] of guests)if(pool.has(k)&&!pool.get(k).date)pool.set(k,{...pool.get(k),wave:AtlasOrder.date(c)})
if(tab===6)pool=new Map(guests)
else if(tab===0){for(const k of guests.keys())pool.delete(k)}
else if([3,4,7].includes(tab))for(const [k,c] of guests){
 if(tab===7&&AtlasOrder.recent(c)||!pool.has(k))pool.set(k,c)
}
if(tab===8)pool=new Map(late)
if(tab===4)for(const [k,c] of late)if(!pool.has(k))pool.set(k,c)
const wildcard=$('wild').value
const costOf=c=>wildcardIndex.cards?.[c.oracle_id]
list=[...pool].filter(([k,c])=>(tab===8||tab===6||[3,7].includes(tab)&&c.spg||visible(k))&&(!tab||[false,c.group==='Cube',c.group!=='Cube',fresh(k),fav[k],true,true,AtlasOrder.recent(c),true][tab])&&(!col||c.col===col)&&(!wildcard||wildcard===(costOf(c)?.cost||'unknown'))&&(!r||r===(c.r||'unknown'))&&fold((c.fullName||c.name)+' '+(fr[k]||'')+' '+(c.text||'')+' '+(sources[k]||[]).join(' ')).includes(q)).sort(order.value!=='auto'||tab===7||tab===8?AtlasOrder.compare(order.value,english?'en':'fr',title):([i,a],[j,b])=>(tab===6?(b.date||'').localeCompare(a.date||''):(seen[j]-seen[i]))||(b.date||'').localeCompare(a.date||'')||a.name.localeCompare(b.name))
const dated=['new','old'].includes(order.value)||tab===7
$('orderNote').textContent=[
 tab===3?t('Découvertes sur cet appareil depuis 30 jours, même pour les cartes anciennes.','First detected on this device in the last 30 days, including older cards.'): '',
 tab===8?t('Première détection dans une extension déjà filtrable. La date réelle d’arrivée sur Arena peut différer.', 'First detected in a previously filterable set. Actual Arena availability may differ.'):dated?t('Vagues Arena documentées, rééditions incluses. Dates inconnues en fin de liste.','Documented Arena waves, including reprints. Unknown dates last.'):''
].filter(Boolean).join(' ')
$('count').textContent=list.length+t(' CARTES · ',' CARDS · ')+[...cards.keys()].filter(k=>commonSets[k]).length+t(' VIA LES FILTRES',' IN FILTERED SETS')
Array.from($('tabs').children).forEach((b,i)=>b.setAttribute('aria-pressed',tab===i))
let box=$('grid');box.replaceChildren()
if(!list.length)box.textContent=tab===7?t('Aucune arrivée documentée sur 30 jours avec ces filtres.','No documented arrivals in the last 30 days with these filters.'):tab===3?t('Aucune nouveauté détectée avec ces filtres.','No new arrivals match these filters.'):tab===4?t('Ajoute une carte avec son étoile.','Tap a star to add a favourite.'):t('Aucun résultat.','No results.')
for(let [k,c] of list){
let a=document.createElement('article')
a.innerHTML='<a target="_blank" rel="noopener"><div></div><strong></strong><small></small><small></small><small></small></a><button></button>'
let link=a.firstChild,frame=link.firstChild,star=a.lastChild
link.href=c.uri||'https://scryfall.com/search?q='+enc('!"'+c.name+'"')
let img=new Image();img.loading='lazy';img.alt=title(c)
frame.append(img)
AtlasSync.paint(img,c,()=>{frame.textContent=title(c)+' · '+t('Voir la fiche','View card')})
const caption=()=>{
 const label=title(c)
 link.children[1].textContent=label
 link.title=c.name
 img.alt=label
 star.setAttribute('aria-label',t('Favori ','Favourite ')+label)
}
captions.push(caption);caption()
link.children[2].textContent=[c.cost==="Terrain"?t("Terrain","Land"):c.cost,(english?{rare:'Rare',mythic:'Mythic',common:'Common',uncommon:'Uncommon'}:{rare:'Rare',mythic:'Mythique',common:'Commune',uncommon:'Unco'})[c.r]||t('Rareté à vérifier','Unknown rarity')].filter(Boolean).join(' · ')
link.children[3].textContent=c.spg?((fresh(k)?t('Nouveau · ','New · '):'')+'SPG #'+c.collector_number+' · '+c.date):commonSets[k]?t('Déjà disponible · ','Already available · ')+commonSets[k]:(fresh(k)?t('Nouveau · ','New · '):'')+(english&&c.group==='Hors série'?'Special releases':c.group)+(c.date?' · '+c.date:'')
if(dated)link.children[3].textContent=(c.spg?'SPG #'+c.collector_number:'MTGA')+' · '+(AtlasOrder.date(c)||t('Date inconnue','Unknown date'))
if(pendingCards.has(k))link.children[3].textContent=t('Édition à vérifier','Set under review')
if(!c.spg&&!commonSets[k]&&sources[k]?.length)link.children[3].textContent+=' · '+sources[k].join(', ')
if(c.detected)link.children[3].textContent=c.source+t(' · Détectée le ',' · Detected ')+c.detected
link.children[4].textContent=t('Brawl compétitif · ','Competitive Brawl · ')+(english?{legal:'legal',not_legal:'not legal',banned:'banned'}:{legal:'légal',not_legal:'non légal',banned:'banni'})[c.legal]
if(!['legal','not_legal','banned'].includes(c.legal))if(c.detected)link.children[3].textContent=c.source+t(' · Détectée le ',' · Detected ')+c.detected
link.children[4].textContent=t('Brawl compétitif à vérifier','Competitive Brawl legality unknown')
star.textContent=fav[k]?'★':'☆';star.setAttribute('aria-pressed',!!fav[k])
star.onclick=()=>{fav[k]=!fav[k];put('stars',fav);if(tab===4)draw();else{star.textContent=fav[k]?'★':'☆';star.setAttribute('aria-pressed',!!fav[k])}}
showCost(a,costOf(c))
a.append(star)
box.append(a)
}}
for(let i of ['search','color','rar','wild'])$(i).oninput=draw
Array.from($('tabs').children).forEach((b,i)=>b.onclick=()=>{tab=i;draw()})
$('refresh').onclick=()=>location.reload()
$('copy').onclick=async()=>{let payload=list.map(([,c])=>'1 '+c.name).join('\n');if(!payload)return;try{await navigator.clipboard.writeText(payload);$('copy').textContent=t('Liste copiée','List copied');setTimeout(()=>$('copy').textContent=t('Copier la liste filtrée','Copy filtered list'),1800)}catch{prompt(t('Liste à copier','Copy list'),payload)}}
async function loadGuests(remote,forced,published=false){
 const status=$('guestStatus')
 let data=get('spg')
 if(published||remote?.updated>(data.updated||0))data=remote
 function display(){
 guests=new Map(Object.entries(data.results||{}).map(([k,c])=>[k,{...c,spg:true,date:c.released_at,group:'SPG',col:c.category,r:c.rarity,cost:c.mana_cost?.replace(/[{}]/g,''),text:c.oracle_text,uri:c.scryfall_uri,legal:Object.entries(c.legalities||{}).find(([x])=>/comp.*brawl|brawl.*comp/i.test(x))?.[1]}]))
 const known=get('atlasGuestHistory')
 for(const k of guests.keys())seen[k]??=known.ready?Date.now():0
 try{put('seen',seen);put('atlasGuestHistory',{ready:true})}catch{}
 status.textContent=guests.size+t(' cartes · Dernière sortie ',' cards · Latest release ')+[...guests.values()].map(c=>c.date).sort().at(-1)
 draw();translate()
 }
 if(data.results)display()
 if(published)return
 if(!forced&&Date.now()-data.updated<AtlasSync.week)return
 try{data=await AtlasSync.guests();display();try{put('spg',data)}catch{}}
 catch{status.textContent=guests.size?t('Synchronisation indisponible · Historique conservé','Sync unavailable · Saved data retained'):t('Invités indisponibles · Réessaie avec Actualiser','Special Guests unavailable · Try Refresh')}
}
async function start(){
 const view=sessionStorage.getItem('atlasView')
 if(view){
  sessionStorage.removeItem('atlasView')
  ;[tab,$('search').value,$('color').value,$('rar').value,$('wild').value='']=JSON.parse(view)
 }
 const msg=$('status')
 const s=await fetch('cards.txt',{cache:'no-store'}).then(r=>r.text())
 seed(s)
 let data=get('weekly');
 let remote=await fetch('catalog.json',{cache:'no-store'}).then(r=>r.json()).catch(()=>({}))
 Object.assign(fr,remote.fr,globalThis.atlasNames)
 // Published results are authoritative, even if a V1 browser cache is newer.
 if(remote.discovery){
   data=remote
   try{put('weekly',data)}catch{}
 }else if(!data.discovery && remote.updated>(data.updated||0))data=remote
 const apply=()=>{
 $('query').value=data.exclusion||''
 $('exclude').disabled=!data.exclusion
 const overlay=data.discovery
 wildcardIndex=overlay?.wildcards||{}
 Object.assign(commonSets,data.regular,overlay?.regular)
 for(const k of overlay?.protected||[])delete commonSets[k]
 for(const {c,cube,extra} of Object.values(data.items||get('cards')))ingest(c,cube,extra)
 for(const c of Object.values(overlay?.filtered||{}))ingest(c,false,true)
 for(const c of Object.values(overlay?.extra||{}))ingest(c,false,true)
 pendingCards.clear()
 for(const [k,c] of Object.entries(overlay?.pendingCards||{})){
   ingest(c,false,true)
   pendingCards.add(k)
 }
 sources={...overlay?.sources}
 late.clear()
 for(const [k,entry] of Object.entries(overlay?.late||{})){
   ingest(entry.card,false,true,late)
   Object.assign(late.get(k),{date:entry.detected,detected:entry.detected,source:entry.set})
   sources[k]??=[entry.set]
 }
 $('tabs').children[8].hidden=late.size===0
 if(tab===8&&!late.size)tab=0
 mark();draw();translate()
 }
 const stamp=()=>data.updated?t('Catalogue du ','Catalogue updated ')+new Date(data.updated).toLocaleDateString(english?'en-CA':'fr-CA')+(data.warnings?.length?t(' · Sources indisponibles ',' · Sources unavailable ')+data.warnings.map(x=>english&&x==='Hors série'?'Special releases':x).join(', '):''):t('Index de départ','Initial index')
 let forced=sessionStorage.getItem('force')
 sessionStorage.removeItem('force')
 apply()
 if(data.discovery){
   await loadGuests(data.guests,false,true)
   msg.textContent=stamp()+(remote.discovery?'':t(' · Copie locale',' · Cached copy'))
   return
 }
 loadGuests(remote.guests,forced).catch(()=>{})
 if(!forced&&data.schema===3&&data.updated&&Date.now()-data.updated<AtlasSync.week){msg.textContent=stamp();return}
 msg.textContent=t('Recherche des éditions et illustrations…','Looking up sets and artwork…')
 $('refresh').disabled=true
 try{
 data=await AtlasSync.refresh([...cards.values()].map(c=>c.name),data)
 apply()
 msg.textContent=stamp()
 try{localStorage.removeItem('cards');put('weekly',data)}catch{msg.textContent+=t(' · Stockage local saturé',' · Local storage full')}
 }catch(error){draw();msg.textContent=stamp()+t(' · Actualisation indisponible, données conservées.',' · Refresh unavailable, saved data retained.')}
 $('refresh').disabled=false
}
$('refresh').onclick=()=>{sessionStorage.setItem('force','1');location.reload()}
start().catch(()=>$('status').textContent=t('Chargement interrompu. Recharge la page.','Loading interrupted. Reload the page.'))
