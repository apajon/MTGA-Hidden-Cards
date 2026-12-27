const {test}=require('node:test'),assert=require('node:assert/strict'),atlas=require('../dist/sync.js')
test('Éditions, image manquante, deuxième impression et réédition',async()=>{
 const sample={name:'Test',set:'sta',games:['arena']}
 const request=async url=>{
 const q=decodeURIComponent(url)
 const data=q.includes('date>=')?[sample]:q.includes('unique=prints')?[{...sample,image_uris:{normal:'a'}},{...sample,image_uris:{normal:'b'}}]:[sample]
 return {ok:true,json:async()=>({data})}
 }
 const loaded=await atlas.refresh(['Test'],{},request,()=>{})
 assert.equal(loaded.regular.test,'STA')
 const img={}
 atlas.paint(img,loaded.items.test.c,()=>assert.fail())
 assert.equal(img.src,'a')
 img.onerror();assert.equal(img.src,'b')
 assert(loaded.items.test.cube)
})
test('Conserver la dernière version en cas de panne',async()=>{
 const old={items:{test:{c:{name:'Test'}}}}
 const copy=structuredClone(old)
 await assert.rejects(atlas.refresh([],old,async()=>({status:429}),()=>{}))
 assert.deepEqual(old,copy)
})
test('Couleurs de carte, terrains et multicolores',()=>{
 const f=atlas.category
 assert.equal(f({type_line:'Legendary Land',colors:[]}), 'L')
 assert.equal(f({card_faces:[{type_line:'Sorcery',colors:['B']},{type_line:'Land'}]}),'L')
 assert.equal(f({colors:[],color_identity:['U','B']}),'C')
 assert.equal(f({colors:['B'],color_identity:['B','R']}),'B')
 assert.equal(f({colors:['R','U','W']}),'M')
})
test('Invités spéciaux sur Arena, pagination, rééditions et dates',async()=>{
 const sample={name:'Test',set:'spg',games:['arena'],colors:['B'],released_at:'2026-12-10',collector_number:'101',image_uris:{normal:'a'}}
 const fetchPage=async url=>{
 if(url==='next')return {ok:true,json:async()=>({data:[{...sample,released_at:'2025-03-09',image_uris:{normal:'b'}},{...sample,name:'Deux'}]})}
 assert.match(decodeURIComponent(url),/set:spg game:arena/)
 return {ok:true,json:async()=>({data:[sample,{...sample,name:'Papier',games:['paper']}],has_more:true,next_page:'next'})}
 }
 const {results}=await atlas.guests(fetchPage,()=>{})
 assert.equal(Object.keys(results).length,2)
 assert.deepEqual(results.test.images,['a','b'])
 assert.equal(results.test.category,'B')
 assert(atlas.recentGuest(results.test,Date.parse('2026-12-24')))
 assert(!atlas.recentGuest(results.test,Date.parse('2027-01-20')))
 await assert.rejects(atlas.guests(async()=>({ok:false,status:429})))
})
test('Baloth Prime retrouve automatiquement le recto sans dépendre du lot Arena',async()=>{
 const name='Baloth Prime',img={}
 const request=async url=>{
  assert.equal(new URL(url).searchParams.get('q'),'!"Baloth Prime"')
  return {ok:true,json:async()=>({data:[
   {name,image_status:'placeholder',image_uris:{normal:'bad'}},
   {name,image_status:'highres_scan',set:'eoc',image_uris:{normal:'recto',large:'large'}}
  ]})}
 }
 await atlas.paint(img,{name,images:['https://cards.scryfall.io/normal/back/card.jpg','https://gatherer.wizards.com/Handlers/Image.ashx']},()=>assert.fail(),n=>atlas.lookup(n,request))
 assert.match(img.src,/named.*Baloth%20Prime/)
 await img.onerror()
 assert.equal(img.src,'recto')
 await img.onerror()
 assert.equal(img.src,'large')
})
test('Aucune image disponible, montrer le lien plutôt que le dos',async()=>{
 let failed=false
 const img={}
 await atlas.paint(img,{name:'Test'},()=>{failed=true},async()=>[])
 await img.onerror()
 assert.match(img.src,/gatherer/)
 await img.onerror()
 assert(failed)
})
test('Noms imprimés français et cartes recto verso',async()=>{
 const names=await atlas.french([{name:'Test'}],async()=>({ok:true,json:async()=>({data:[
 {lang:'fr',name:'Test',printed_name:'Essai'},
 {lang:'fr',name:'A // B',card_faces:[{printed_name:'Face A'}]},
 {lang:'en',name:'Test',printed_name:'Wrong'}]})}),()=>{})
 assert.deepEqual(names,{test:'Essai',a:'Face A'})
})
test('Dictionnaire français hors ligne, Cube et Hors série',()=>{
 require('../dist/fr.js')
 const names=globalThis.atlasNames
 assert.equal(names['baloth prime'],'Premier baloth')
 assert.equal(names['grave titan'],'Titan des tombes')
 assert.equal(names.daze,'Hébétude')
 assert(Object.keys(names).length>15000)
})

test('The two catalogues remain independent and a visible reprint wins',()=>{
 const d=require('../dist/catalog.json')
 const v=d.discovery
 assert(v && Object.keys(v.extra).length>0)
 const registry=require('./arena_sets.json').sets
 const protectedNames=new Set(v.protected)
 for(const [k,c] of Object.entries(v.extra)){
  assert.equal(atlas.key(c.name),k)
  assert(!d.items[k]&&!d.guests.results[k]&&!v.regular[k])
  assert(v.sources[k].length && v.sources[k].every(s=>registry[s].status==='hidden'))
 }
 for(const k of v.reclassified){
  assert(v.regular[k] && !protectedNames.has(k))
  assert(v.sources[k].some(s=>registry[s].status==='visible'))
 }
 for(const k of Object.keys(v.review))assert(!v.extra[k])
})
test('Android filters distinguish anthologies, Commander sets and Special Guests',()=>{
 const sets=require('./arena_sets.json').sets
 for(const s of ['AA3','HA3','SOC','PZA'])assert.equal(sets[s].status,'visible')
 assert.equal(sets.SPG.status,'special')
})

test('Bulk discovery keeps both faces and preserves reprints across weekly runs',t=>{
 const fs=require('node:fs'),path=require('node:path')
 const {execFileSync}=require('node:child_process')
 const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'mtga-review-'))
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}))
 const bulk=path.join(tmp,'cards.jsonl.gz')
 const base={games:['arena'],set:'dgm',legalities:{brawl:'legal'},rarity:'rare',
   type_line:'Sorcery',released_at:'2020-01-01',scryfall_uri:'https://example.org'}
 const split={...base,name:'Breaking // Entering',card_faces:[
   {oracle_text:'Target player mills eight cards.'},{oracle_text:'It gains haste.'}]}
 // Keep the production minimum-size check enabled.
 const padding=Array.from({length:15000},(_,i)=>JSON.stringify({
   name:'Sample '+i,set:'fdn',games:['arena'],legalities:{}
 })).join('\n')
 const seed=require('node:fs').readFileSync('dist/cards.txt','utf8').split('\n')
    .filter(x=>x&&!x.startsWith('#')).map(x=>JSON.stringify({...base,name:x.split('|')[0]}))
 function run(discovery,reprint){
  const printings=[split,{...base,name:'Original',oracle_text:'Full rules',card_faces:split.card_faces}]
  if(reprint)printings.push({...split,set:reprint===true?'fdn':reprint})
  const lines=[padding,...seed,...printings.map(c=>JSON.stringify(c))]
  fs.writeFileSync(bulk,require('node:zlib').gzipSync(lines.join('\n')))
  return JSON.parse(execFileSync('python3',['scripts/discover.py',bulk],{
   input:JSON.stringify({items:{},guests:{results:{}},regular:{},discovery}),
   stdio:['pipe','pipe','pipe']
  }))
 }
 const first=run(undefined,false)
 assert.match(first.extra.breaking.oracle_text,/mills.*gains haste/s)
 assert.equal(first.extra.original.oracle_text,'Full rules')
 const second=run(first,true)
 for(const current of [second,run(second,true)]){
  assert.equal(current.extra.breaking,undefined)
  assert.equal(current.regular.breaking,'FDN')
  assert.deepEqual(current.filtered.breaking,first.extra.breaking)
 }
 const pending=run(first,'test-unmapped')
 const repeated=run(pending,'test-unmapped')
 for(const snapshot of [pending,repeated,run(second,'test-unmapped')]){
  assert.deepEqual(snapshot.pendingCards.breaking,first.extra.breaking)
  assert.deepEqual(snapshot.review.breaking,['TEST-UNMAPPED'])
  assert(!snapshot.extra.breaking && !snapshot.filtered.breaking && !snapshot.regular.breaking)
 }
 assert(!run(undefined,'test-unmapped').pendingCards.breaking)
 assert.deepEqual(run(repeated,true).filtered.breaking,first.extra.breaking)
 assert.deepEqual(run(repeated,false).extra.breaking,first.extra.breaking)
 const restored=run(second,false)
 assert(!restored.filtered.breaking && restored.extra.breaking)
})

const order=require('../dist/order.js')
test('Exclude filterable sets including anthologies and SPG, preserve hidden and unknown',()=>{
 const query=require('./filter.cjs')()
 assert.equal(query,require('../dist/catalog.json').exclusion)
 const tokens=query.split(' ')
 for(const code of ['aa3','ha3','spg','trk'])assert(tokens.includes('-e:'+code))
 for(const code of ['lrw','lcc','omb'])assert(!tokens.includes('-e:'+code))
 assert.equal(tokens.length,new Set(tokens).size)
})
test('Documented Arena waves sort in both directions, undated last',()=>{
 const a={spg:true,date:'2024-02-09'},b={date:'2026-12-08'},c={spg:true,date:'2030-01-01'}
 assert.equal(order.date(a),'2024-02-06')
 assert.equal(order.date({wave:order.date(a)}),'2024-02-06')
 assert(!order.recent(c,Date.parse('2030-01-02')))
 assert(order.recent(b,Date.parse('2026-12-26')))
 assert(!order.recent(b,Date.parse('2026-12-07')))
 assert(!order.recent(b,Date.parse('2027-01-07')))
 const sorted=mode=>[c,b,a].map(x=>['',x]).sort(order.compare(mode,'en',()=>'' )).map(x=>x[1])
 assert.deepEqual(sorted('new'),[b,a,c])
 assert.deepEqual(sorted('old'),[a,b,c])
})
test('Alphabetical order uses the translated caption',()=>{
 const cards=[['a',{en:'Apple',fr:'Pomme'}],['b',{en:'Sword',fr:'Épée'}]]
 for(const [lang,mode,first] of [['fr','az','b'],['fr','za','a'],['en','az','a']])
 assert.equal([...cards].sort(order.compare(mode,lang,c=>c[lang]))[0][0],first)
})

const scryfall=require('./scryfall.cjs')
test('429 respects Retry-After and renews the timeout',async()=>{
 const waits=[],signals=[]
 const client=scryfall(async (_,opts)=>{
  signals.push(opts.signal)
  return signals.length===1?new Response(null,{status:429,headers:{'Retry-After':'55'}}):new Response()
 },async ms=>waits.push(ms),()=>{})
 assert.equal((await client('test')).status,200)
 assert.deepEqual(waits,[55000])
 assert.notEqual(signals[0],signals[1])
})
test('Repeated throttling stops after three retries and blocks further queries',async()=>{
 const waits=[]
 let count=0
 const client=scryfall(async()=>{count++;return new Response(null,{status:429})},async ms=>waits.push(ms),()=>{})
 await assert.rejects(client('test'),/429/)
 await assert.rejects(client('next'),/429/)
 assert.equal(count,4)
 assert.deepEqual(waits,[15000,30000,60000])
})
test('Long server cooldown aborts instead of retrying early',async()=>{
 const client=scryfall(async()=>new Response(null,{status:429,headers:{'Retry-After':'600'}}),assert.fail)
 await assert.rejects(client('test'),/429/)
})

test('Read wildcard costs from list and table markup, ignore unrelated lists',()=>{
 const sample=String.raw`
from wildcards import parse
intro='<h2>Special Guests</h2><p>Craft with wildcards</p>'
item='<li><auto-card>A</auto-card> - Uncommon</li>'
table='<tr><td><auto-card>B</auto-card></td><td>Mythic&nbsp;Rare<sup>*</sup></td></tr>'
assert list(parse(intro+item+table+'<hr>'+item))==[('A','uncommon'),('B','mythic')]
assert not list(parse(item))
`
 require('node:child_process').execFileSync('python3',['-c',sample],{cwd:__dirname})
})
test('Compare only Arena printings with the same Oracle ID and flag promo-only evidence',()=>{
 const sample=String.raw`
from wildcards import index
def card(oid, code, rarity, games=['arena'], promo=False):
    return dict(oracle_id=oid,name='Synthetic',set=code,collector_number='1',rarity=rarity,games=games,promo=promo)
rows=[card('a','spg','mythic'),card('a','old','rare'),card('a','other','common',['paper']),
      card('b','promo','common',promo=True),card('c','spg','mythic')]
def run(costs):
    return index({'example':rows},set('abc'),costs)['cards']
data=run({'Synthetic':[('uncommon','source')]})
assert data['a']['cost']=='uncommon' and data['c']['source']=='wizards'
assert data['b']['cost']=='common' and data['b']['promoOnly']
assert run({})['a']['cost']=='rare' and run({})['c']['cost']=='mythic'
assert run({'Synthetic':[('mythic','source')]})['a']['cost']=='rare'
`
 require('node:child_process').execFileSync('python3',['-c',sample],{cwd:__dirname})
})

test('Late additions use cumulative Arena history and exclude first waves and reprints',t=>{
 const fs=require('node:fs'),path=require('node:path')
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'mtga-late-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 for(const folder of ['dist','scripts'])fs.cpSync(folder,path.join(dir,folder),{recursive:true})
 const file=path.join(dir,'dist/catalog.json'),bulk=path.join(dir,'arena.jsonl')
 fs.writeFileSync(file,JSON.stringify({items:{},regular:{},guests:{results:{}}}))
 fs.rmSync(path.join(dir,'scripts/arena-history.json'),{force:true})
 const card=(name,set='msc',oracle_id=name)=>({name,set,oracle_id,games:['arena'],collector_number:'1',
  type_line:'Creature',rarity:'rare',scryfall_uri:'https://scryfall.com/',legalities:{historic:'legal'}})
 const padding=Array.from({length:15000},(_,i)=>JSON.stringify({name:'Sample '+i,set:'fdn',games:['arena'],legalities:{}}))
 const seeds=fs.readFileSync('dist/cards.txt','utf8').split('\n').filter(x=>x&&!x.startsWith('#')).map(x=>JSON.stringify(card(x.split('|')[0])))
 function scan(...cards){
  fs.writeFileSync(bulk,[...padding,...seeds,...cards.map(c=>JSON.stringify(c))].join('\n'))
  require('node:child_process').execFileSync(process.execPath,['scripts/update.cjs','--offline','--reuse-targeted'],
   {cwd:dir,env:{...process.env,SCRYFALL_BULK:bulk},stdio:'pipe'})
  const result=JSON.parse(fs.readFileSync(file)).discovery
  assert.equal(result.history,undefined)
  return result.late
 }
 assert.deepEqual(scan(card('Existing','frc'),card('Another','fdn')),{})
 const late=scan(card('First'),card('Second','frc'),card('Third','fdn'),card('New set','m21'),
   card('Renamed','msc','Existing'),card('Another'),card('Guest','spg'),card('Guest'),
   {...card('Paper'),legalities:{pioneer:'legal'}},card('A-Rebalanced'))
 assert.deepEqual(Object.keys(late),['first','second','third'])
 assert.match(late.first.detected,/^\d{4}-\d{2}-\d{2}$/)
 assert.equal(late.second.set,'FRC')
 assert.deepEqual(scan(card('Existing'),card('First')),late)
 assert.deepEqual(scan(card('First'),card('First','fdn')),late)
})
