// SPG printing date -> Arena release of its associated expansion.
// Wizards MTG Arena Announcements on the Monday before each launch.
// Never infer future launches from paper release dates.
const AtlasOrder=(()=>{
 const waves={
  '2024-02-09':'2024-02-06','2024-04-19':'2024-04-16',
  '2024-06-14':'2024-06-11','2024-08-02':'2024-07-30',
  '2024-09-27':'2024-09-24','2024-11-15':'2024-11-12',
  '2025-02-14':'2025-02-11','2025-04-11':'2025-04-08',
  '2025-08-01':'2025-07-29','2026-01-23':'2026-01-20',
  '2026-04-24':'2026-04-21','2026-10-02':'2026-09-29'
 }
 function date(c){
  return (c.spg?waves[c.date]:c.date||c.wave)||''
 }
 function recent(c,now=Date.now()){
  const age=now-Date.parse(date(c))
  return age>=0&&age<30*86400000
 }
 function compare(mode,locale,title){
  const names=new Intl.Collator(locale,{sensitivity:'base'})
  return ([,a],[,b])=>{
   const alpha=names.compare(title(a),title(b))||names.compare(a.name,b.name)
   if(mode==='az'||mode==='za')return mode==='az'?alpha:-alpha
   const x=date(a),y=date(b)
   if(!x||!y)return Number(!x)-Number(!y)||alpha
   return (mode==='old'?x.localeCompare(y):y.localeCompare(x))||alpha
  }
 }
 return {date,recent,compare}
})()
if(typeof module!=='undefined')module.exports=AtlasOrder
