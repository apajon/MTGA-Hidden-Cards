"""Build the discovery overlay without feeding new entries into the targeted scan."""
import gzip, json, sys, tempfile, shutil, urllib.request
from collections import defaultdict
from pathlib import Path
def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'MTGAHiddenCards/2 (+https://github.com/apajon/MTGA-Hidden-Cards)','Accept':'*/*'}),timeout=150)
def lines():
    if len(sys.argv)>1:
        with gzip.open(sys.argv[1]) as stream: yield from stream
        return
    with fetch('https://api.scryfall.com/bulk-data/default_cards') as f: meta=json.load(f)
    url=meta.get('jsonl_download_uri') or meta['download_uri']
    with fetch(url) as r,tempfile.TemporaryFile() as tmp:
        shutil.copyfileobj(r,tmp)
        tmp.seek(0)
        compressed=tmp.read(2)==b'\x1f\x8b'
        tmp.seek(0)
        yield from (gzip.GzipFile(fileobj=tmp) if compressed else tmp)
def key(n):return n.split(' // ')[0].lower().replace("'","").replace('’','')
d=json.load(sys.stdin)
v1=set(d['items'])|{key(l.split('|')[0]) for l in Path('dist/cards.txt').read_text().splitlines() if l and not l.startswith('#')}
guests=set(d['guests']['results'])
seen=v1|guests
visible=seen-set(d['regular'])
registry=json.loads(Path('scripts/arena_sets.json').read_text())['sets']
known={k for k,v in registry.items() if v['status'] in ('visible','special')}
hidden={k for k,v in registry.items() if v['status']=='hidden'}
cube={k for k,x in d['items'].items() if x.get('cube')}
seed=Path('dist/cards.txt').read_text()
cube.update(key(l.split('|')[0]) for l in seed.split('# Hors série')[0].splitlines() if l and not l.startswith('#'))
groups=defaultdict(list)
for raw in lines():
    if b'"arena"' not in raw:
        continue
    c=json.loads(raw.strip().rstrip(b','))
    if 'arena' in c.get('games',[]):
        groups[key(c['name'])].append(c)
if len(groups)<15000 or len(seen&groups.keys())<0.9*len(seen):
    raise ValueError('Bulk data incomplete. Keep previous catalogue.')

def playable(c):
    return any(c['legalities'].get(f) in ('legal','restricted') for f in
               ('timeless','competitivebrawl','brawl','historic','standard','alchemy','pioneer'))

def compact(c):
    faces=c.get('card_faces') or []
    front=faces[0] if faces else {}
    rules=c.get('oracle_text') or '\n//\n'.join(
        face['oracle_text'] for face in faces if face.get('oracle_text')
    )
    colors=c.get('colors',front.get('colors',[]))
    art=c.get('image_uris') or front.get('image_uris',{})
    category='L' if 'Land' in c['type_line'] else 'M' if len(colors)>1 else next(iter(colors),'C')
    return dict(name=c['name'],category=category,rarity=c['rarity'],oracle_id=c.get('oracle_id'),
                mana_cost=c.get('mana_cost') or front.get('mana_cost'),
                oracle_text=rules,
                images=[art[x] for x in ('normal','large','small') if x in art],
                legalities={'competitivebrawl':c['legalities'].get('competitivebrawl')},
                scryfall_uri=c['scryfall_uri'])

extra,regular,sources,review={},{},{},{}
# Retain V2 metadata across every transition, including unresolved reprints.
previous=d.get('discovery') or {}
published={**previous.get('pendingCards',{}),**previous.get('filtered',{}),**previous.get('extra',{})}
pending_cards={}
filtered={}
unknown=set()
for k,prints in sorted(groups.items()):
    codes={c['set'].upper() for c in prints}
    mapped=codes&known
    pending=codes-known-hidden
    unknown.update(pending)
    if k in seen:
        sources[k]=sorted(codes)
        if mapped and k not in guests|cube:
            regular[k]=', '.join(sorted(mapped))
        elif pending and not mapped:
            review[k]=sorted(pending)
        continue
    if mapped and k in published:
        filtered[k]=published[k]
        regular[k]=', '.join(sorted(mapped))
        sources[k]=sorted(codes)
        continue
    if pending and k in published:
        pending_cards[k]=published[k]
        review[k]=sorted(pending)
        sources[k]=sorted(codes)
        continue
    valid=[c for c in prints if playable(c)]
    if mapped or not valid or k.startswith('a-'):
        continue
    if pending:
        review[k]=sorted(pending)
        continue
    extra[k]=compact(max(valid,key=lambda c:c['released_at']))
    sources[k]=sorted(codes)

result=dict(extra=extra,filtered=filtered,pendingCards=pending_cards,regular=regular,sources=sources,review=review,
            unknown=sorted(unknown),protected=sorted(guests|cube),
            reclassified=sorted(regular.keys()&visible))
print(f'{len(groups)} Arena names, +{len(extra)} discoveries, {len(result["reclassified"])} reclassified',file=sys.stderr)
if unknown:
    print('::warning::Check Arena filters for '+', '.join(sorted(unknown)),file=sys.stderr)
json.dump(result,sys.stdout,ensure_ascii=False)
