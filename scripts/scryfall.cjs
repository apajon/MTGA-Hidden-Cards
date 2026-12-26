const {setTimeout:sleep}=require('node:timers/promises')

// The catalogue worker only makes sequential GETs. Each retry needs a fresh timeout.
module.exports=function client(request=fetch,wait=sleep,log=console.warn){
 let exhausted=false
 return async (url,options={})=>{
  if(exhausted)throw Error('Scryfall HTTP 429: request budget exhausted')
  for(let attempt=0;;attempt++){
   const response=await request(url,{...options,signal:AbortSignal.timeout(20000)})
   if(response.status!==429)return response
   await response.body?.cancel()
   const value=response.headers.get('retry-after')?.trim()||''
   const delay=/^\d+$/.test(value)?Number(value)*1000:Date.parse(value)-Date.now()
   const ms=Math.max(15000*2**attempt,Number.isNaN(delay)?0:delay)
   if(attempt>=3||ms>180000){
    exhausted=true
    throw Error('Scryfall HTTP 429: retry budget exceeded, Retry-After '+(value||'missing'))
   }
   log('Scryfall HTTP 429, retry '+(attempt+1)+'/3 in '+Math.ceil(ms/1000)+'s')
   await wait(ms)
  }
 }
}
