const fs=require('node:fs'),atlas=require('../dist/sync.js')
const {execFileSync}=require('node:child_process')
const file='dist/catalog.json',old=JSON.parse(fs.readFileSync(file))
const names=fs.readFileSync('dist/cards.txt','utf8').split('\n').filter(l=>l&&!l.startsWith('#')).map(l=>l.split('|')[0])
async function targeted(){
 const request=require("./scryfall.cjs")()
 const pause=()=>new Promise(resolve=>setTimeout(resolve,500))
 const guests=await atlas.guests(request,pause)
 const data=await atlas.refresh(names,old,request,pause)
 data.guests=guests
 data.fr={...old.fr}
 const pool=[...Object.values(data.items).map(x=>x.c),...Object.values(guests.results)]
 try{Object.assign(data.fr,await atlas.french(pool,request,pause))}catch(e){if(e.message.includes("429"))throw e;console.warn('FR',e.message)}
 if(Object.keys(data.items).length<names.length/2)throw Error('Données insuffisantes')
 return data
}
async function build(){
 const data=process.argv.includes('--reuse-targeted')?old:await targeted()
 data.exclusion=require("./filter.cjs")()
 const historyFile='scripts/arena-history.json'
 const history=fs.existsSync(historyFile)?JSON.parse(fs.readFileSync(historyFile)):{}
 const bulk=process.env.SCRYFALL_BULK
 data.discovery=JSON.parse(execFileSync('python3',['scripts/discover.py',...(bulk?[bulk]:[])],{
   input:JSON.stringify({...data,history,discovery:old.discovery,fetchWizardCosts:!process.argv.includes("--offline")}),maxBuffer:16*1024*1024,stdio:['pipe','pipe','inherit']
 }))
 const snapshot=data.discovery.history
 delete data.discovery.history
 // Only the sync job commits these two files together after validation.
 fs.writeFileSync(historyFile+'.tmp',JSON.stringify(snapshot,null,1)+'\n')
 fs.writeFileSync(file+'.tmp',JSON.stringify(data,null,2)+'\n')
 fs.renameSync(file+'.tmp',file)
 fs.renameSync(historyFile+'.tmp',historyFile)
}
build().catch(err=>{console.error(err.message);process.exitCode=1})
