"""Build a local name index from MTGJSON AtomicCards (MIT)."""
import json,sys
from pathlib import Path
data=json.load(sys.stdin)
out={}
for name,faces in data['data'].items():
 for card in faces:
  title=next((x.get('faceName') or x['name'].split(' // ')[0] for x in card.get('foreignData',[]) if x.get('language')=='French' and x.get('name')),None)
  if not title:continue
  key=(card.get('faceName') or name.split(' // ')[0]).lower().replace("'","").replace("’","")
  out.setdefault(key,title)
assert len(out)>15000 and out['grave titan']=='Titan des tombes'
path=Path('dist/fr.js')
path.write_text("globalThis.atlasNames="+json.dumps(out,ensure_ascii=False,separators=(',',':'))+";\n")
print(data['meta']['date'],len(out))
for line in Path('dist/cards.txt').read_text().splitlines():
 if not line or line.startswith('#'):continue
 name=line.split('|')[0]
 if name.lower().replace("'","") not in out:print(name)
