const {sets}=require('./arena_sets.json')
function exclusion(registry=sets){
 const codes=Object.keys(registry).filter(k=>['visible','special'].includes(registry[k].status))
 if(!codes.length||codes.some(k=>!/^\w+$/.test(k)))throw Error('Invalid Arena filter registry')
 return codes.sort().map(k=>'-e:'+k.toLowerCase()).join(' ')
}
module.exports=exclusion
