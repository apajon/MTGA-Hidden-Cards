"""Build the discovery overlay without feeding new entries into the targeted scan."""
import json, sys
from late import track
from collections import defaultdict
from pathlib import Path
from arena_bulk import cards
from wildcards import index, download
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
for c in cards(sys.argv[1] if len(sys.argv)>1 else None):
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
catalogue = [x['c'] for x in d['items'].values()] + list(d['guests']['results'].values())
for section in (extra, filtered, pending_cards):
    catalogue.extend(section.values())
if 'history' in d:
    visible_sets = {k for k,v in registry.items() if v['status']=='visible'}
    result['late'], result['history'] = track(groups, visible_sets, d['history'],
                                             previous.get('late', {}), compact)
    catalogue.extend(entry['card'] for entry in result['late'].values())
result['wildcards'] = index(groups, {c.get('oracle_id') for c in catalogue}, download() if d.get("fetchWizardCosts") else {})
print(f'{len(groups)} Arena names, +{len(extra)} discoveries, {len(result["reclassified"])} reclassified',file=sys.stderr)
if unknown:
    print('::warning::Check Arena filters for '+', '.join(sorted(unknown)),file=sys.stderr)
json.dump(result,sys.stdout,ensure_ascii=False)
