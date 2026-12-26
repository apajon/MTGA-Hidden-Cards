// Never check out or execute PR code in the write-enabled job.
const fs = require('node:fs')
const {execFileSync} = require('node:child_process')
const exclusion = require('./filter.cjs')
const file = 'scripts/arena_sets.json'
const marker = '<!-- mtga-set-review-v1 -->'
const prefix = 'automation/arena-sets-'

function suggest({type, count, standard}) {
  // A handful of Standard-legal reprints does not make an old set visible.
  if (type === 'alchemy') return 'visible'
  if (['core', 'expansion'].includes(type) && count >= 100 && standard >= count * 0.8)
    return 'visible'
  return 'unknown'
}

function plan(report, main, registry = structuredClone(main)) {
  const added = [], rows = []
  for (const [code, info] of Object.entries(report).sort(([a],[b])=>a.localeCompare(b))) {
    if (!/^[A-Z0-9]{2,12}$/.test(code)) throw Error('Invalid set code')
    if (main.sets[code] && main.sets[code].status !== 'unknown') continue
    // Only append new entries. Respect decisions on main and in the open PR.
    if (!main.sets[code] && !registry.sets[code]) {
      registry.sets[code] = {name:info.name, status:suggest(info), capture:null}
      added.push(code)
    }
    const name = info.name.replace(/[^\p{L}\p{N} .,:’'()-]/gu,' ')
    const status = registry.sets[code]?.status || 'unknown'
    if (!['unknown','special','hidden','visible'].includes(status)) throw Error('Invalid set status')
    rows.push('| '+[code,name,Number(info.count),status].join(' | ')+' |')
  }
  const query = exclusion(registry.sets)
  const text = [
    marker,'## Arena set review','',
    'Verify these codes in the Android expansion filters. Counts are unique Arena card names.',
    'Existing decisions are preserved. Suggested visibility takes effect only after merge.',
    '', '| Code | Set | Cards | Registry or proposal |','|---|---|---:|---|',...rows,
    '', 'Use visible for a dedicated filter, hidden for no filter, or unknown to defer.',
    'Edit scripts/arena_sets.json on the proposal branch. Never assume every Commander set is visible.',
    '', 'Exclusion filter preview','','    '+query
  ].join('\n')
  return {registry, added, text, rows}
}

function api(method,path,data) {
  const args=['api','repos/'+process.env.GITHUB_REPOSITORY+'/'+path,'--method',method]
  if(data)args.push('--input','-')
  if(method==='GET' && path.includes('per_page='))args.push('--paginate','--slurp')
  const result=JSON.parse(execFileSync('gh',args,{input:JSON.stringify(data),encoding:'utf8',maxBuffer:16*1024*1024}))
  return Array.isArray(result)?result.flat():result
}

async function publish(report,call=api) {
  const get=path=>call('GET',path)
  const read=async ref=>{
    const blob=await get('contents/'+file+'?ref='+encodeURIComponent(ref))
    return {registry:JSON.parse(Buffer.from(blob.content,'base64')),sha:blob.sha}
  }
  const base=await get('git/ref/heads/main')
  const snapshot=await read(base.object.sha)
  const main=snapshot.registry
  const owned=x=>x.user.login==='github-actions[bot]' && x.body?.startsWith(marker)
  const issues=await get('issues?state=open&per_page=100')
  const issue=issues.find(x=>!x.pull_request && owned(x))
  const pulls=await get('pulls?state=open&base=main&per_page=100')
  const pr=pulls.find(x=>owned(x) && x.head.ref.startsWith(prefix) && x.head.repo?.full_name===process.env.GITHUB_REPOSITORY)
  const branch=pr?.head.ref || prefix+process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT
  const current=pr?await read(branch):null
  const {registry,added,text,rows}=plan(report,main,current?.registry)
  if(!rows.length){
    if(issue)await call('PATCH','issues/'+issue.number,{state:'closed'})
    return
  }
  const title='[Catalogue] Verify Arena set filters'
  if(!issue)await call('POST','issues',{title,body:text})
  else if(issue.body!==text)await call('PATCH','issues/'+issue.number,{body:text})
  if(!added.length && !pr)return
  if(added.length){
    if(!pr){
      await call('POST','git/refs',{ref:'refs/heads/'+branch,sha:base.object.sha})
    }
    const sha=current?.sha || snapshot.sha
    await call('PUT','contents/'+file,{
      message:'Propose Arena filters for '+added.join(', '),branch,sha,
      content:Buffer.from(JSON.stringify(registry,null,2)).toString('base64')
    })
  }
  if(!pr)await call('POST','pulls',{title:'Review new Arena set classifications',head:branch,base:'main',body:text})
  else if(pr.body!==text)await call('PATCH','pulls/'+pr.number,{body:text})
}

module.exports={plan,publish}
if(require.main===module){
  const report=JSON.parse(fs.readFileSync(process.argv[2],'utf8'))
  if(process.argv.includes('--publish')){
    publish(report).catch(error=>{console.error(error.message);process.exitCode=1})
  }else console.log(plan(report,require('./arena_sets.json')).text)
}
