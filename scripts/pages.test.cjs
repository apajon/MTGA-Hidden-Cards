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
 assert.equal(html,fs.readFileSync('dist/index.html','utf8'))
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
