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
