"""First observations in the Arena feed, independent of paper release dates."""
from datetime import datetime, timezone


def track(groups, visible, history, previous, compact, today=None):
    today = today or datetime.now(timezone.utc).date().isoformat()
    names = set(history.get('names', []))
    ids = set(history.get('ids', []))
    established = set(history.get('sets', []))
    current = set()
    observed = set()
    late = dict(previous)
    for name in sorted(groups):
        prints = groups[name]
        codes = {c['set'].upper() for c in prints}
        identities = {c['oracle_id'] for c in prints if c.get('oracle_id')}
        current.update(codes)
        observed.update(identities)
        if name in late:
            entry = late[name]
            match = next((c for c in prints if c['set'].upper() == entry['set']), None)
            if match:
                late[name] = dict(entry, card=compact(match))
            continue
        if name in names or ids & identities or name.startswith('a-') or 'SPG' in codes:
            continue
        eligible = codes & established & visible
        if not eligible or (codes & visible) - established:
            continue
        for c in sorted(prints, key=lambda x: x['set']):
            code = c['set'].upper()
            if code in eligible and any(c['legalities'].get(f) in ('legal', 'restricted')
                    for f in ('standard', 'alchemy', 'historic', 'timeless', 'brawl',
                              'competitivebrawl', 'standardbrawl')):
                late[name] = dict(card=compact(c), set=code, detected=today)
                break
    return late, dict(names=sorted(names.union(groups)), ids=sorted(ids | observed),
                      sets=sorted(established | (current & visible)))
