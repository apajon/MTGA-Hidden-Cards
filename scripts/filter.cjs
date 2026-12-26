const {sets}=require('./arena_sets.json')
function exclusion(registry=sets){
 const codes=Object.keys(registry).filter(k=>['visible','special'].includes(registry[k].status))
 if(!codes.length||codes.some(k=>!/^\w+$/.test(k)))throw Error('Invalid Arena filter registry')
 return codes.sort().map(k=>'-e:'+k.toLowerCase()).join(' ')
}
module.exports=exclusion

// Build the deployed query directly from the registry before offline checks.
// Weekly sync persists the same value in Git without PR conflicts on catalog.json.
if(require.main===module){
 const fs=require('node:fs')
 const file='dist/catalog.json'
 const data=JSON.parse(fs.readFileSync(file))
 for(const [code,entry] of Object.entries(sets)){
  if(!/^[A-Z0-9]+$/.test(code)||!['visible','unknown','special','hidden'].includes(entry.status))
   throw Error('Invalid set entry '+code)
 }
 data.exclusion=exclusion()
 fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n')
}
