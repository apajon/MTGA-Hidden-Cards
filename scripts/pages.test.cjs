const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'), os=require('node:os'), path=require('node:path')
const build=require('./pages.cjs')
function target(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mtga-site-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 return path.join(dir,'_site')
}
test('Without a site token, Pages keeps the original catalogue and no beacon',t=>{
 const dir=target(t)
 build('dist',dir)
 const html=fs.readFileSync(dir+'/index.html','utf8')
 assert.equal(html.replace(/\.js\?v=[a-f0-9]{16}/g,'.js'),fs.readFileSync('dist/index.html','utf8'))
 assert.doesNotMatch(html,/cloudflareinsights/)
 assert.doesNotMatch(fs.readFileSync(dir+'/go/reddit/index.html','utf8'),/data-cf-beacon/)
})
test('Production site and campaign links each load one beacon and share all catalogue assets',t=>{
 const dir=target(t), token='ab'.repeat(16)
 build('dist',dir,token)
 for(const route of ['','go/brawl-hub/','go/mtg-fr/','go/reddit/']){
  const html=fs.readFileSync(path.join(dir,route,'index.html'),'utf8')
  assert.equal(html.match(/data-cf-beacon/g).length,1)
  assert.equal(JSON.parse(html.match(/data-cf-beacon='([^']+)'/)[1]).token,token)
  const base=new URL(html.match(/<base href="([^"]+)"/)?.[1]||'.','https://apajon.github.io/MTGA-Hidden-Cards/'+route)
  assert.equal(base.pathname,'/MTGA-Hidden-Cards/')
  for(const file of ['catalog.json','cards.txt','fr.js','order.js','app.js','sync.js'])assert(fs.existsSync(path.join(dir,file)))
 }
 assert(!fs.readFileSync('dist/index.html','utf8').includes(token))
})
test('Reject malformed configuration before creating any artifact',t=>{
 const dir=target(t)
 assert.throws(()=>build('dist',dir,'<script>'),/site token/)
 assert(!fs.existsSync(dir))
})
test('Only modified scripts change URL across deployments and all entry points',t=>{
 const source=target(t)
 fs.cpSync('dist',source,{recursive:true})
 function versions(token){
  const dir=target(t)
  build(source,dir,token)
  const expected={}
  for(const name of ['app.js','fr.js','sync.js','order.js']){
   expected[name]=require('node:crypto').createHash('sha256')
    .update(fs.readFileSync(path.join(dir,name))).digest('hex').slice(0,16)
  }
  for(const route of ['','go/brawl-hub','go/mtg-fr','go/reddit']){
   const html=fs.readFileSync(path.join(dir,route,'index.html'),'utf8')
   for(const [name,hash] of Object.entries(expected))assert.ok(html.includes('src="'+name+'?v='+hash+'"'))
   assert(!html.includes('beacon.min.js?v='))
  }
  return expected
 }
 const first=versions()
 assert.deepEqual(versions('ab'.repeat(16)),first)
 fs.appendFileSync(path.join(source,'app.js'),'\n// Changed script\n')
 const next=versions()
 assert.notEqual(next['app.js'],first['app.js'])
 assert.deepEqual(next,{...first,'app.js':next['app.js']})
})
