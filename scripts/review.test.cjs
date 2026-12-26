const {test}=require('node:test')
const assert=require('node:assert/strict')
const {plan,publish}=require('./review-sets.cjs')
const main={sets:{ABC:{status:'visible'},OMB:{status:'unknown'},OLD:{status:'hidden'}}}
const expansion={name:'New set',type:'expansion',count:240,standard:230}
const report={XYZ:expansion, OLD:expansion, OMB:expansion, YXY:{...expansion,type:'alchemy',count:20,standard:0},
 CCC:{...expansion,type:'commander'}, RET:{...expansion,standard:10}, COR:{...expansion,type:'core'}}
test('Propose likely filters conservatively and never reclassify known codes',()=>{
 const {registry,added,text}=plan(report,main)
 assert.deepEqual(added,['CCC','COR','RET','XYZ','YXY'])
 assert.match(text,/-e:abc -e:cor -e:xyz -e:yxy/)
 for(const code of ['CCC','RET','OMB'])assert.equal(registry.sets[code].status,'unknown')
 assert.equal(registry.sets.OLD.status,'hidden')
 assert(!main.sets.XYZ)
 assert.throws(()=>plan({'BAD NAME':expansion},main))
})
test('Repeated runs, human changes, new codes, merge and closure',async()=>{
 let issue,pr,branch,registry=structuredClone(main)
 const writes=[]
 const bot={login:'github-actions[bot]'}
 const call=(method,path,data)=>{
  if(method==='GET'){
   if(path==='git/ref/heads/main')return {object:{sha:'master1'}}
   if(path.startsWith('contents/')){
    const base=path.endsWith('master1')
    return {sha:base?'v1':'v2',content:Buffer.from(JSON.stringify(base?registry:branch)).toString('base64')}
   }
   if(path.startsWith('issues?'))return issue?[issue]:[]
   if(path.startsWith('pulls?'))return pr?[pr]:[]
   assert.fail(path)
  }
  writes.push(method+' '+path)
  if(path==='issues')issue={...data,user:bot,number:1}
  else if(path==='issues/1')Object.assign(issue,data)
  else if(path==='git/refs')assert.equal(data.sha,'master1')
  else if(path==='contents/scripts/arena_sets.json'){
   assert.equal(data.sha,pr?'v2':'v1')
   branch=JSON.parse(Buffer.from(data.content,'base64'))
  }else if(path==='pulls')pr={...data,number:2,user:bot,head:{ref:data.head,repo:{full_name:process.env.GITHUB_REPOSITORY}}}
  else if(path==='pulls/2')Object.assign(pr,data)
  else assert.fail(path)
 }
 await publish({OMB:expansion},call)
 assert.deepEqual(writes,['POST issues'])
 await publish(report,call)
 assert.equal(pr.base,'main')
 writes.length=0
 await publish(report,call)
 assert.equal(writes.length,0)
 branch.sets.XYZ.status='hidden'
 await publish({...report,NEW:expansion},call)
 assert.equal(branch.sets.XYZ.status,'hidden')
 assert.equal(branch.sets.NEW.status,'visible')
 assert(!writes.some(w=>w.startsWith('POST')))
 assert(!pr.body.includes('-e:xyz'))
 registry=branch
 pr=null
 writes.length=0
 await publish({OMB:expansion},call)
 assert.deepEqual(writes,['PATCH issues/1'])
 await publish({},call)
 assert.equal(issue.state,'closed')
})
test('Bulk scan deduplicates names, ignores known filters and reuses the Arena-only cache',t=>{
 const fs=require('node:fs'), path=require('node:path')
 const {execFileSync}=require('node:child_process')
 const {gzipSync,gunzipSync}=require('node:zlib')
 const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'arena-audit-'))
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}))
 const input=path.join(tmp,'input.gz'), cache=path.join(tmp,'cache.gz')
 const sample={name:'First',set:'zzz',set_name:'Example',set_type:'commander',games:['arena'],legalities:{standard:'legal'}}
 const cards=Array.from({length:15000},(_,i)=>({name:'Known '+i,set:'fdn',games:['arena']}))
 cards.push(sample,sample,{...sample,name:'Second',legalities:{}},{...sample,games:['paper'],name:'Third'})
 fs.writeFileSync(input,gzipSync(cards.map(x=>JSON.stringify(x)).join('\n')))
 fs.mkdirSync(path.join(tmp,'scripts'))
 fs.writeFileSync(path.join(tmp,'scripts','arena_sets.json'),JSON.stringify({sets:{FDN:{status:'visible'}}}))
 const data=JSON.parse(execFileSync('python3',[path.resolve('scripts/arena_bulk.py'),cache,input],{cwd:tmp}))
 assert.deepEqual(data,{ZZZ:{name:'Example',type:'commander',standard:1,count:2}})
 assert.equal(gunzipSync(fs.readFileSync(cache)).toString().trim().split('\n').length,15003)
})
