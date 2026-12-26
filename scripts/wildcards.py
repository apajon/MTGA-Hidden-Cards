"""Estimate wildcard costs from downloaded data. No per-card exceptions."""
import html
import re
import sys
import urllib.request
from collections import defaultdict

ORDER = ('common', 'uncommon', 'rare', 'mythic')
BASE = 'https://magic.wizards.com/en/news/mtg-arena/'
FEEDS = (BASE+'mtg-arena-announcements-november-4-2024',
         BASE+'announcements-february-10-2025')


def parse(page):
    # Only accept explicit card/rarity pairs from Special Guests crafting sections.
    for section in re.split(r'<hr\b[^>]*>|<h2\b[^>]*>', page.split('window.__NUXT__')[0], flags=re.I):
        text = ' '.join(html.unescape(re.sub('<[^>]+>', ' ', section)).split())
        if not re.search('special guests', text, re.I) or 'wildcard' not in text.lower():
            continue
        for row in re.findall(r'<(?:li|tr)\b[^>]*>(.*?)</(?:li|tr)>', section, re.I|re.S):
            card = re.search(r'<auto-card\b[^>]*>([^<]+)</auto-card>', row, re.I)
            if not card:
                continue
            tail = html.unescape(re.sub('<[^>]+>', ' ', row[card.end():]))
            rarity = ' '.join(tail.lower().strip(' -*\n\t\r').split())
            if rarity == 'mythic rare':
                rarity = 'mythic'
            if rarity in ORDER:
                yield html.unescape(card[1]).strip(), rarity


def download():
    costs = defaultdict(list)
    for url in FEEDS:
        try:
            request = urllib.request.Request(url, headers={'User-Agent':'MTGAHiddenCards/2 (+https://github.com/apajon/MTGA-Hidden-Cards)'})
            with urllib.request.urlopen(request, timeout=15) as response:
                pairs = list(parse(response.read().decode()))
            if not pairs:
                raise ValueError('No crafting rows')
            for name, rarity in pairs:
                costs[name].append((rarity, url))
            print(f'{len(pairs)} wildcard entries from {url}', file=sys.stderr)
        except (OSError, ValueError) as exc:
            print(f'::warning::Using Scryfall fallback for {url}: {exc}', file=sys.stderr)
    return costs


def index(groups, wanted, costs):
    best = {}
    regular = set()
    for prints in groups.values():
        for c in prints:
            oid = c.get('oracle_id')
            if not oid or oid not in wanted or 'arena' not in c.get('games', []):
                continue
            if c.get('oversized') or c.get('layout') in ('token','emblem','art_series'):
                continue
            choices = []
            if c.get('rarity') in ORDER:
                if not c.get('promo'):
                    regular.add(oid)
                choices.append((c['rarity'], c.get('scryfall_uri',''), 'scryfall'))
            if c['set']=='spg':
                choices.extend((r, url, 'wizards') for r,url in costs.get(c['name'], []))
            for rarity, url, source in choices:
                rank = (ORDER.index(rarity), source!='wizards', c['set'], c['collector_number'])
                if oid not in best or rank < best[oid][0]:
                    best[oid] = (rank,dict(cost=rarity, source=source, url=url.split('?')[0],
                                           printing=c['set'].upper()+' #'+c['collector_number']))
    for oid, (_, row) in best.items():
        if oid not in regular and row['source']=='scryfall':
            row['promoOnly'] = True
    return {'cards': {oid:best[oid][1] for oid in sorted(best)}}
