const fs=require('node:fs'),atlas=require('../dist/sync.js')
const file='dist/catalog.json',old=JSON.parse(fs.readFileSync(file))
const names=fs.readFileSync('dist/cards.txt','utf8').split('\n').filter(l=>l&&!l.startsWith('#')).map(l=>l.split('|')[0])
atlas.guests().then(async guests=>{
 const data=await atlas.refresh(names,old)
 data.guests=guests
 data.fr={...old.fr}
 const pool=[...Object.values(data.items).map(x=>x.c),...Object.values(guests.results)]
 try{Object.assign(data.fr,await atlas.french(pool))}catch(e){console.warn('FR',e.message)}
 if(Object.keys(data.items).length<names.length/2)throw Error('Données insuffisantes')
 fs.writeFileSync(file+'.tmp',JSON.stringify(data,null,2)+'\n')
 fs.renameSync(file+'.tmp',file)
}).catch(err=>{console.error(err.message);process.exitCode=1})
