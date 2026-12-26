"""Read one Scryfall snapshot for the registry audit and catalogue sync."""
import gzip
import json
import shutil
import sys
import tempfile
import urllib.request
from pathlib import Path


def fetch(url):
    req = urllib.request.Request(url, headers={
        'User-Agent': 'MTGAHiddenCards/2 (+https://github.com/apajon/MTGA-Hidden-Cards)',
        'Accept': '*/*',
    })
    return urllib.request.urlopen(req, timeout=150)


def cards(path=None):
    if path is None:
        with fetch('https://api.scryfall.com/bulk-data/default_cards') as f:
            meta = json.load(f)
        with fetch(meta.get('jsonl_download_uri') or meta['download_uri']) as r, tempfile.TemporaryFile() as tmp:
            shutil.copyfileobj(r, tmp)
            tmp.seek(0)
            yield from records(tmp)
    else:
        with open(path, 'rb') as stream:
            yield from records(stream)


def records(stream):
    compressed = stream.read(2) == b'\x1f\x8b'
    stream.seek(0)
    for raw in gzip.GzipFile(fileobj=stream) if compressed else stream:
        if b'"arena"' in raw:
            card = json.loads(raw.strip().rstrip(b','))
            if 'arena' in card.get('games', []):
                yield card


def scan(source, registry, cache):
    pending = {}
    names = set()
    for card in source:
        cache.write(json.dumps(card, ensure_ascii=False) + '\n')
        name = card['name']
        names.add(name)
        code = card['set'].upper()
        if registry.get(code, {}).get('status') in ('visible', 'special', 'hidden'):
            continue
        entry = pending.setdefault(code, dict(name=card.get('set_name', code),
                                               type=card.get('set_type', 'unknown'),
                                               names=set(), standard=set()))
        entry['names'].add(name)
        if card.get('legalities', {}).get('standard') == 'legal':
            entry['standard'].add(name)
    if len(names) < 15000:
        raise ValueError('Incomplete Arena snapshot')
    for entry in pending.values():
        entry['count'] = len(entry.pop('names'))
        entry['standard'] = len(entry['standard'])
    return pending


if __name__ == '__main__':
    registry = json.loads(Path('scripts/arena_sets.json').read_text())['sets']
    with gzip.open(sys.argv[1], 'wt', encoding='utf-8', compresslevel=1) as cache:
        result = scan(cards(sys.argv[2] if len(sys.argv)>2 else None), registry, cache)
    print(json.dumps(result, sort_keys=True))
