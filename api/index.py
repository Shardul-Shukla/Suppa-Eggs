"""SupEggs server: player IDs, online saves and the referee for online duels.
One address, POST /api, with {"op": "..."} and JSON back. It only uses Python's own library.
Everything is kept in a Redis database (Upstash through Vercel). Without one it answers "off", and the game simply plays offline.
No passwords, emails or real names: a player is a nickname, an ID and a secret recovery code, of which only a hash is kept."""
import hashlib, hmac, json, math, os, random, re, secrets, time, unicodedata, urllib.request
from http.server import BaseHTTPRequestHandler

ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'          # no 0, 1, I or O, they look alike
MAX_BODY, MAX_SAVE = 48000, 32000
STATS = ('atk', 'def', 'spd')
STARS, CAP = {'common': 1, 'uncommon': 2, 'rare': 3, 'epic': 4, 'legendary': 5, 'mythic': 6, 'special': 6}, 10
LEVEL_BONUS, LEVEL_MAX, PAL_BONUS = 0.01, 10, 0.1
TURN, TURN_AWAY, SHOW = 40, 15, 6                 # seconds to choose a card, the same once a player has been away, and the time the fight on screen takes
DUEL_LIFE = 1800
# rarity, HP, Attack, Defense, Speed. The same numbers as in js/characters.js, tools/check_server.py compares them
CARDS = {
    'mossle': ('common', 48, 14, 10, 8), 'pebblo': ('common', 58, 10, 18, 4), 'dotty': ('common', 46, 15, 9, 14), 'nibbin': ('common', 40, 16, 7, 20), 'baku': ('common', 54, 13, 13, 7),
    'kiri': ('uncommon', 72, 26, 18, 20), 'tuffle': ('uncommon', 66, 24, 15, 34), 'zinnia': ('uncommon', 70, 22, 22, 18), 'bramblo': ('uncommon', 78, 28, 26, 10), 'jory': ('uncommon', 74, 25, 20, 24),
    'fennix': ('rare', 96, 44, 28, 40), 'marlo': ('rare', 104, 42, 36, 28), 'glimmoth': ('rare', 88, 40, 26, 52), 'sena': ('rare', 92, 50, 24, 46), 'koralu': ('rare', 110, 38, 34, 32),
    'orla': ('epic', 128, 68, 44, 52), 'thundrik': ('epic', 150, 76, 58, 30), 'vesper': ('epic', 118, 74, 38, 66), 'prismew': ('epic', 122, 70, 42, 70), 'bron': ('epic', 146, 72, 64, 24),
    'draqo': ('legendary', 176, 104, 70, 66), 'solara': ('legendary', 168, 110, 64, 78), 'leovar': ('legendary', 188, 112, 76, 60), 'kaelen': ('legendary', 190, 98, 92, 48), 'unara': ('legendary', 172, 100, 72, 88),
    'aurelia': ('mythic', 232, 148, 96, 110), 'nyxarion': ('mythic', 246, 160, 104, 84), 'seraphine': ('mythic', 224, 142, 98, 112), 'kitsuro': ('mythic', 218, 152, 88, 124), 'tidarion': ('mythic', 250, 146, 112, 76),
    'takku': ('special', 320, 200, 140, 120), 'ary': ('special', 310, 190, 150, 130)}
PALS = {'biscuits': ('baku', 'nibbin'), 'puddles': ('mossle', 'kiri'), 'maps': ('jory', 'orla'), 'cafe': ('takku', 'ary')}
BAD_NAMES = ('fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'rape', 'porn', 'nazi', 'hitler', 'penis', 'vagina', 'chutiy', 'madarch', 'bhenchod', 'behench', 'bhosd', 'gaand', 'randi', 'admin', 'supeggs')


class Oops(Exception):
    """Something to tell the player. code is for the game, text for people."""
    def __init__(self, code, text, status=400, **more):
        super().__init__(text); self.status, self.body = status, dict(more, ok=False, code=code, text=text)


# ---------- database ----------
class Upstash:
    def __init__(self, url, token): self.url, self.token = url.rstrip('/') + '/pipeline', token

    def __call__(self, *cmds):
        req = urllib.request.Request(self.url, json.dumps([[str(x) for x in c] for c in cmds]).encode(), {'Authorization': 'Bearer ' + self.token, 'Content-Type': 'application/json'})
        with urllib.request.urlopen(req, timeout=8) as r: out = json.loads(r.read())
        for o in out:
            if 'error' in o: raise RuntimeError(o['error'])
        return [o.get('result') for o in out]


_db = None


def db(*cmds):
    global _db
    if _db is None:
        env = os.environ.get; url, token = env('KV_REST_API_URL') or env('UPSTASH_REDIS_REST_URL'), env('KV_REST_API_TOKEN') or env('UPSTASH_REDIS_REST_TOKEN')
        if not url or not token: raise Oops('off', 'Online play is not switched on yet.', 503)
        _db = Upstash(url, token)
    return _db(*cmds)


def load(raw): return json.loads(raw) if raw else None
def dump(v): return json.dumps(v, separators=(',', ':'), ensure_ascii=False)
def digest(secret): return hashlib.sha256(secret.encode()).hexdigest()
def code(n): return ''.join(secrets.choice(ABC) for _ in range(n))
def now(): return time.time()
def today(back=0): return time.strftime('%Y-%m-%d', time.gmtime(now() + 19800 - back * 86400))          # days change at midnight in India, for counting only
def tally(what, *more):
    """Commands that count something for today. Kept for 40 days."""
    k = '%s:%s' % (what, today()); return [['SADD', k, *more] if more else ['INCR', k], ['EXPIRE', k, 40 * 86400]]


def limit(what, who, most, secs):
    """At most this many tries in this many seconds."""
    k = 'r:%s:%s:%d' % (what, hashlib.sha256(who.encode()).hexdigest()[:16], now() // secs)
    if db(['INCR', k], ['EXPIRE', k, secs])[0] > most: raise Oops('slow', 'Too many tries. Please wait a little.', 429)


# ---------- players ----------
def clean_name(v):
    v = ' '.join(unicodedata.normalize('NFKC', v if isinstance(v, str) else '').split())
    if not 2 <= len(v) <= 14: raise Oops('name', 'Use 2 to 14 letters.')
    if not all(ch in " _-'." or unicodedata.category(ch)[0] in 'LMN' for ch in v) or not any(ch.isalpha() for ch in v): raise Oops('name', 'Only letters, numbers and spaces, please.')
    flat = re.sub(r'[\W_]', '', v.lower()).translate(str.maketrans('013457@$', 'oieastas'))
    if any(b in flat for b in BAD_NAMES): raise Oops('name', 'Please choose another name.')
    return v


def who(b):
    """The signed in player, with the save that is stored."""
    pid, secret = b.get('id'), b.get('secret')
    if not isinstance(pid, str) or not isinstance(secret, str) or not re.fullmatch('[%s]{6}' % ABC, pid) or len(secret) > 40: raise Oops('auth', 'This ID and code do not belong together.', 401)
    raw, save = db(['GET', 'u:' + pid], ['GET', 's:' + pid]); u = load(raw)
    if not u or not hmac.compare_digest(u['hash'], digest(secret)): raise Oops('auth', 'This ID and code do not belong together.', 401)
    u['id'] = pid; return u, load(save)


def check_save(s):
    if s is None: return None
    if not isinstance(s, dict) or s.get('v') != 1 or not isinstance(s.get('rev'), int) or not 0 <= s['rev'] <= 10 ** 9 or len(dump(s)) > MAX_SAVE: raise Oops('save', 'This save looks broken.')
    return s


def op_ping(b, ip): return {'news': post(load(db(['GET', 'post'])[0]))['news']}


def op_create(b, ip):
    name, save = clean_name(b.get('name')), check_save(b.get('save')); limit('new', ip, 8, 3600)
    for _ in range(6):
        pid, secret = code(6), code(16)
        if db(['SET', 'u:' + pid, dump({'name': name, 'hash': digest(secret), 'at': int(now())}), 'NX'])[0]:
            if save: save['uid'] = pid; db(['SET', 's:' + pid, dump(save)])
            db(['SADD', 'ids', pid], ['LPUSH', 'new', pid], ['LTRIM', 'new', 0, 49], *tally('n'), *tally('a', pid))
            return {'id': pid, 'secret': secret, 'name': name}
    raise Oops('busy', 'Please try again.', 503)


def op_login(b, ip):
    limit('login', ip, 300, 600); u, save = who(b); wins, box, all_ = db(['GET', 'w:' + u['id']], ['HGETALL', 'g:' + u['id']], ['GET', 'post'], *tally('a', u['id']))[:3]; p = post(load(all_))
    got = ((save or {}).get('x') or {}).get('got'); got = got if isinstance(got, list) else []
    return {'id': u['id'], 'name': u['name'], 'wins': int(wins or 0), 'save': save, 'news': p['news'], 'gifts': [g for g in [json.loads(v) for v in (box or [])[1::2]] + [g for g in p['gifts'] if u['at'] <= g['at']] if g['id'] not in got]}


def op_got(b, ip):
    """The game has put these gifts into its save, so they can leave the player's box."""
    u, _ = who(b); ids = b.get('ids')
    if isinstance(ids, list) and 0 < len(ids) <= 60 and all(isinstance(i, str) and re.fullmatch('[%s]{8}' % ABC, i) for i in ids): db(['HDEL', 'g:' + u['id'], *ids])
    return {}


def post(p):
    """What is sent to everybody: a message and gifts, as long as they last."""
    p = p or {}; n = p.get('news'); return {'news': n if n and n['until'] > now() else None, 'gifts': [g for g in p.get('gifts', []) if g['until'] > now()]}


def op_save(b, ip):
    new = check_save(b.get('save')); u, old = who(b)
    if not new: raise Oops('save', 'This save looks broken.')
    if old and old['rev'] > new['rev']: return {'kept': False, 'save': old}          # another device is further, it wins
    new['uid'] = u['id']; db(['SET', 's:' + u['id'], dump(new)]); return {'kept': True}


def op_rename(b, ip):
    name = clean_name(b.get('name')); u, _ = who(b); limit('name', u['id'], 5, 3600); pid = u.pop('id'); u['name'] = name; db(['SET', 'u:' + pid, dump(u)]); return {'name': name}


def erase(p):
    q = load(db(['GET', 'q'])[0]); db(['DEL', 'u:' + p, 's:' + p, 'w:' + p, 'm:' + p, 'g:' + p], ['SREM', 'ids', p], ['LREM', 'new', 0, p], *[['SREM', 'a:' + today(d), p] for d in range(41)])
    if q and q['id'] == p: db(['DEL', 'q'])


def op_delete(b, ip): u, _ = who(b); erase(u['id']); return {}


# ---------- online duels ----------
def js_round(x): return math.floor(x + 0.5)       # the way the game rounds


def make_team(ids, save):
    """The three cards with the numbers they really have, from the player's own stored save."""
    found, x = (save or {}).get('found') or {}, (save or {}).get('x') or {}; lv, pals = x.get('lv') or {}, x.get('friends') or []
    if not isinstance(ids, list) or len(ids) != 3 or any(not isinstance(i, str) for i in ids) or len(set(ids)) != 3 or any(i not in CARDS or not found.get(i) for i in ids): raise Oops('team', 'Pick three of your own cards.')
    if sum(STARS[CARDS[i][0]] for i in ids) > CAP: raise Oops('team', 'That team has too many stars.')
    pal = next((p for k, p in PALS.items() if k in pals and all(i in ids for i in p)), ()); out = []
    for i in ids:
        n = lv.get(i, 1); n = max(1, min(LEVEL_MAX, n)) if isinstance(n, int) else 1; v = [js_round(s * (1 + (n - 1) * LEVEL_BONUS)) for s in CARDS[i][1:]]
        if i in pal: v = [js_round(s * (1 + PAL_BONUS)) for s in v]
        out.append(dict(zip(('hp', 'atk', 'def', 'spd'), v), id=i, lv=n, pal=i in pal))
    return out


def start_duel(a, z):
    """a and z: {id, name, lv, team}. Returns the new duel's name, or None when z was taken by somebody else a moment ago."""
    d = code(12); order = list(STATS); random.SystemRandom().shuffle(order)
    db(['SET', 'd:' + d, dump({'p': [a, z], 'order': order, 'coin': [secrets.randbelow(2) for _ in STATS], 't': now()}), 'EX', DUEL_LIFE])          # first the duel, then the call, so nobody is called to a duel that is not there yet
    if not db(['SET', 'm:' + a['id'], d, 'NX', 'EX', 60])[0]: db(['DEL', 'd:' + d]); return None
    if not db(['SET', 'm:' + z['id'], d, 'NX', 'EX', 60])[0]: db(['DEL', 'd:' + d, 'm:' + a['id']]); return None
    return d


def ticket(b, u, save):
    if u.get('off'): raise Oops('blocked', 'Online duels are switched off for this ID.', 403)
    lv = b.get('lv'); return {'id': u['id'], 'name': u['name'], 'lv': max(1, min(999, lv)) if isinstance(lv, int) else 1, 'team': make_team(b.get('team'), save), 't': now()}


def called(pid):
    d = db(['GET', 'm:' + pid])[0]; return d if d and db(['EXISTS', 'd:' + d])[0] else None


def op_find(b, ip):
    """Asked again and again while waiting. One place to wait: whoever comes second is matched with whoever sits there."""
    u, save = who(b); me = ticket(b, u, save); d = called(u['id'])
    if d:
        q = load(db(['GET', 'q'])[0])
        if q and q['id'] == u['id']: db(['DEL', 'q'])
        return {'duel': d}
    q = load(db(['GETDEL', 'q'])[0])
    if q and q['id'] != u['id'] and now() - q['t'] < 9:
        d = start_duel(me, q)
        if d: return {'duel': d}
    db(['SET', 'q', dump(me), 'EX', 12]); return {'duel': None}


def op_leave(b, ip):
    """Stop waiting."""
    u, _ = who(b); q = load(db(['GET', 'q'])[0])
    if q and q['id'] == u['id']: db(['DEL', 'q'])
    c = b.get('room')
    if isinstance(c, str) and re.fullmatch('[%s]{4}' % ABC, c):
        r = load(db(['GET', 'c:' + c])[0])
        if r and r['id'] == u['id']: db(['DEL', 'c:' + c])
    return {}


def op_room(b, ip):
    """A room for a friend: a code of four letters that works for ten minutes."""
    u, save = who(b); limit('room', u['id'], 30, 600); me = ticket(b, u, save); db(['DEL', 'm:' + u['id']])
    for _ in range(8):
        c = code(4)
        if db(['SET', 'c:' + c, dump(me), 'NX', 'EX', 600])[0]: return {'room': c}
    raise Oops('busy', 'Please try again.', 503)


def op_wait(b, ip): u, _ = who(b); return {'duel': called(u['id'])}


def op_join(b, ip):
    u, save = who(b); limit('join', u['id'], 30, 600); me = ticket(b, u, save); c = str(b.get('room') or '').upper().strip()
    host = load(db(['GET', 'c:' + c])[0]) if re.fullmatch('[%s]{4}' % ABC, c) else None
    if not host: raise Oops('room', 'No duel with this code. Codes work for 10 minutes.', 404)
    if host['id'] == u['id']: raise Oops('room', 'This is your own code. Send it to a friend.')
    if not db(['GETDEL', 'c:' + c])[0]: raise Oops('room', 'Somebody else was faster.', 404)
    db(['DEL', 'm:' + u['id']]); d = start_duel(me, host)
    if not d: raise Oops('room', 'Your friend is already in a duel.')
    return {'duel': d}


def power(c, stat, cheer): return c[stat] + (max(1, js_round(c['hp'] / 10)) if cheer else 0)


def play_out(m, picks, t):
    """Works the whole duel out from what both sides chose, so nothing can get mixed up. Also says which picks are overdue."""
    start, left, cheer, wins, away, rounds, late = m['t'] + 2, [[0, 1, 2], [0, 1, 2]], [True, True], [0, 0], [False, False], [], []
    gone = next((s for s in (0, 1) if picks.get('x%d' % s)), None)
    for n, stat in enumerate(m['order']):
        if max(wins) == 2: break
        got = [picks.get('%d%d' % (n, s)) for s in (0, 1)]; ends = [start + (TURN_AWAY if away[s] else TURN) + (SHOW if n else 0) for s in (0, 1)]
        if not all(got):
            if gone is not None: break
            for s in (0, 1):
                if not got[s] and t > ends[s]: late.append(('%d%d' % (n, s), max(left[s], key=lambda i: m['p'][s]['team'][i][stat])))
            return {'rounds': rounds, 'wins': wins, 'got': got, 'ends': ends, 'left': left, 'cheer': cheer, 'late': late, 'over': False, 'n': n}
        c = [m['p'][s]['team'][got[s]['c']] for s in (0, 1)]; p = [power(c[s], stat, got[s]['h']) for s in (0, 1)]
        w = 0 if p[0] > p[1] else 1 if p[1] > p[0] else 0 if c[0]['hp'] > c[1]['hp'] else 1 if c[1]['hp'] > c[0]['hp'] else m['coin'][n]
        for s in (0, 1):
            left[s].remove(got[s]['c']); cheer[s] = cheer[s] and not got[s]['h']; away[s] = away[s] or bool(got[s].get('auto'))
        wins[w] += 1; rounds.append({'c': [g['c'] for g in got], 'h': [bool(g['h']) for g in got], 'w': w, 'coin': p[0] == p[1] and c[0]['hp'] == c[1]['hp']}); start = max(g['t'] for g in got)
    if max(wins) < 2 and gone is not None: wins = [2 if s != gone else wins[s] for s in (0, 1)]
    return {'rounds': rounds, 'wins': wins, 'over': True, 'gone': gone, 'late': []}


def read_duel(d):
    raw, flat = db(['GET', 'd:' + d], ['HGETALL', 'p:' + d]); m = load(raw)
    if not m: raise Oops('gone', 'This duel is over.', 404)
    return m, {flat[i]: json.loads(flat[i + 1]) for i in range(0, len(flat or []), 2)}


def op_duel(b, ip):
    """Look at the duel, and with round and card also play. Each side only ever sees a choice once both are in."""
    d = b.get('duel')
    if not isinstance(d, str) or not re.fullmatch('[%s]{12}' % ABC, d): raise Oops('gone', 'This duel is over.', 404)
    pid, secret = b.get('id'), b.get('secret'); raw = db(['GET', 'u:' + str(pid)])[0]; u = load(raw)          # the save is not needed here, and this is asked often
    if not u or not isinstance(secret, str) or not hmac.compare_digest(u['hash'], digest(secret)): raise Oops('auth', 'This ID and code do not belong together.', 401)
    m, picks = read_duel(d); me = next((s for s in (0, 1) if m['p'][s]['id'] == pid), None)
    if me is None: raise Oops('gone', 'This is not your duel.', 403)
    t = now(); st = play_out(m, picks, t); put = []
    if not st['over']:
        put = [(k, {'c': c, 'h': False, 't': t, 'auto': 1}) for k, c in st['late']]
        if b.get('quit'): put.append(('x%d' % me, 1))
        elif 'card' in b and b.get('round') == st['n'] and not st['got'][me] and not any(k == '%d%d' % (st['n'], me) for k, _ in put):
            if b['card'] not in st['left'][me] or isinstance(b['card'], bool): raise Oops('card', 'You cannot play this card now.')
            put.append(('%d%d' % (st['n'], me), {'c': b['card'], 'h': bool(b.get('cheer')) and st['cheer'][me], 't': t}))
    if put:
        db(*([['HSETNX', 'p:' + d, k, dump(v)] for k, v in put] + [['EXPIRE', 'p:' + d, DUEL_LIFE]])); m, picks = read_duel(d); st = play_out(m, picks, now())
    foe = 1 - me; out = {'me': m['p'][me]['team'], 'foe': m['p'][foe]['team'], 'name': m['p'][foe]['name'], 'pid': m['p'][foe]['id'], 'lv': m['p'][foe]['lv'], 'order': m['order'], 'over': st['over'],
        'rounds': [{'mine': r['c'][me], 'foe': r['c'][foe], 'myCheer': r['h'][me], 'foeCheer': r['h'][foe], 'win': r['w'] == me, 'coin': r['coin']} for r in st['rounds']]}
    if st['over']:
        out.update(won=st['wins'][me] == 2, left='foe' if st['gone'] == foe else 'me' if st['gone'] == me else '')
        if db(['SET', 'e:' + d, 1, 'NX', 'EX', DUEL_LIFE])[0]:
            db(['INCR', 'w:' + m['p'][0 if st['wins'][0] == 2 else 1]['id']], *tally('o'))       # counted once
            ks = ['m:' + p['id'] for p in m['p']]; old = [k for k, v in zip(ks, db(*[['GET', k] for k in ks])) if v == d]
            if old: db(['DEL'] + old)
    else: out.update(chosen=bool(st['got'][me]), ready=bool(st['got'][foe]), secs=max(0, math.ceil(st['ends'][me] - now())))
    return out


# ---------- the admin page, see admin/index.html ----------
# Each admin has an own code, set as an environment variable and never written down here. Without them nobody gets in.
ADMINS = (('Ary', 'ADMIN_CODE_ARY'), ('Takku', 'ADMIN_CODE_TAKKU')); CODE_MIN, TRIES, LOCKED = 16, 8, 900
GIFT_MAX = {'kaudi': 100000, 'gems': 500}; EGGS_MAX, GIFT_DAYS = 10, 14


def boss(b, ip):
    """Who is asking? The codes are compared in constant time, and after a few wrong ones this connection has to wait."""
    codes = [(n, os.environ.get(k) or '') for n, k in ADMINS]; codes = [(n, c) for n, c in codes if len(c) >= CODE_MIN]
    if not codes: raise Oops('nocode', 'No admin codes are set yet.', 503)
    k = 'af:' + hashlib.sha256(ip.encode()).hexdigest()[:16]
    if int(db(['GET', k])[0] or 0) >= TRIES: raise Oops('slow', 'Too many wrong codes. Please wait 15 minutes.', 429)
    given = b.get('code'); given = digest(given) if isinstance(given, str) and len(given) <= 200 else ''; found = [n for n, c in codes if hmac.compare_digest(digest(c), given)]
    if not found: db(['INCR', k], ['EXPIRE', k, LOCKED]); raise Oops('admin', 'That code is not right.', 401)
    return found[0]


def num(v, lo=0, hi=10 ** 9): return max(lo, min(hi, int(v))) if isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and abs(v) < 1e15 else lo
def words(v, most): return ''.join(ch for ch in ' '.join(v.split()) if unicodedata.category(ch)[0] != 'C' or ch == '\u200d')[:most] if isinstance(v, str) else ''
def note(who_, what, pid=''): db(['LPUSH', 'h', dump({'t': int(now()), 'who': who_, 'what': what, 'id': pid})], ['LTRIM', 'h', 0, 199])


def target(b):
    pid = b.get('pid'); pid = pid.upper().strip().lstrip('#') if isinstance(pid, str) else ''; raw = db(['GET', 'u:' + pid])[0] if re.fullmatch('[%s]{6}' % ABC, pid) else None
    if not raw: raise Oops('nobody', 'There is no player with this ID.', 404)
    return pid, load(raw)


def sure(b):
    if b.get('sure') is not True: raise Oops('sure', 'Please confirm this first.')


def count_old():
    """Once: players from before the admin page are put on the list too."""
    if not db(['SET', 'ids:done', 1, 'NX'])[0]: return
    cur, pids = '0', []
    while True:
        cur, ks = db(['SCAN', cur, 'MATCH', 'u:*', 'COUNT', 500])[0]; pids += [k[2:] for k in ks]
        if str(cur) == '0': break
    pids = list(dict.fromkeys(pids)); known = set(db(['LRANGE', 'new', 0, -1])[0])
    if not pids: return
    db(['SADD', 'ids', *pids]); us = [(load(r) or {}).get('at', 0) for i in range(0, len(pids), 200) for r in db(['MGET', *['u:' + p for p in pids[i:i + 200]]])[0]]
    old = [p for _, p in sorted(zip(us, pids), reverse=True) if p not in known][:50]
    if old: db(['RPUSH', 'new', *old], ['LTRIM', 'new', 0, 49])


def adm_home(b, me):
    count_old(); days = [today(d) for d in range(7)]; r = db(['SCARD', 'ids'], ['LRANGE', 'new', 0, 19], ['LRANGE', 'h', 0, 39], ['GET', 'post'], *[c for d in days for c in (['GET', 'n:' + d], ['SCARD', 'a:' + d], ['GET', 'o:' + d])])
    pids, p = r[1] or [], post(load(r[3])); us = db(['MGET', *['u:' + i for i in pids]])[0] if pids else []; us = [(i, load(v)) for i, v in zip(pids, us) if v]
    return {'players': int(r[0] or 0), 'days': [{'day': d, 'new': int(r[4 + i * 3] or 0), 'played': int(r[5 + i * 3] or 0), 'duels': int(r[6 + i * 3] or 0)} for i, d in enumerate(days)],
        'newest': [{'id': i, 'name': u['name'], 'at': u['at'], 'off': bool(u.get('off'))} for i, u in us], 'log': [json.loads(v) for v in r[2] or []], 'news': p['news'], 'gifts': p['gifts']}


def adm_player(b, me):
    pid, u = target(b); s, w, box = db(['GET', 's:' + pid], ['GET', 'w:' + pid], ['HGETALL', 'g:' + pid]); s = load(s) or {}; part = lambda k: s[k] if isinstance(s.get(k), dict) else {}      # a save comes from the player's phone, so nothing in it is trusted
    return {'id': pid, 'name': u['name'], 'at': u['at'], 'off': bool(u.get('off')), 'wins': int(w or 0), 'saved': num(s.get('savedAt'), 0, 10 ** 13) // 1000, 'xp': num(part('x').get('xp')), 'kaudi': num(part('w').get('kaudi')), 'gems': num(part('w').get('gems')),
        'duels': num(part('x').get('duels')), 'found': {i: num(part('found').get(i)) for i in CARDS if num(part('found').get(i))}, 'eggs': {r: num(part('inv').get(r)) for r in STARS if num(part('inv').get(r))}, 'gifts': [json.loads(v) for v in (box or [])[1::2]]}


def adm_gift(b, me):
    """To one player, or with pid 'all' to everybody who has an ID now. The page makes the gift's id, so pressing twice still sends it once."""
    gid, eggs = b.get('gid'), b.get('eggs') if isinstance(b.get('eggs'), dict) else {}; g = {k: num(b.get(k), 0, m) for k, m in GIFT_MAX.items()}; g['eggs'] = {r: num(eggs.get(r), 0, EGGS_MAX) for r in STARS if num(eggs.get(r), 0, EGGS_MAX)}
    if not isinstance(gid, str) or not re.fullmatch('[%s]{8}' % ABC, gid): raise Oops('bad', 'Could not read that.')
    if not g['kaudi'] and not g['gems'] and not g['eggs']: raise Oops('empty', 'Put something in the gift first.')
    everyone = b.get('pid') == 'all'; sure(b); t = int(now()); g.update(id=gid, note=words(b.get('note'), 120), by=me, at=t, until=t + GIFT_DAYS * 86400)
    what = ', '.join(['%d %s' % (g[k], n) for k, n in (('kaudi', 'Kaudi'), ('gems', 'Gems')) if g[k]] + ['%d %s egg%s' % (n, r, '' if n == 1 else 's') for r, n in g['eggs'].items()])
    if everyone:
        p = post(load(db(['GET', 'post'])[0]))
        if any(x['id'] == gid for x in p['gifts']): return {}
        if len(p['gifts']) >= 5: raise Oops('many', 'Five gifts to everyone are still open. Take one back first.')
        p['gifts'].append(g); db(['SET', 'post', dump(p)]); note(me, 'gift to everyone: ' + what); return {}
    pid, _ = target(b)
    if db(['HSETNX', 'g:' + pid, gid, dump(g)])[0]: note(me, 'gift: ' + what, pid)
    return {}


def adm_takeback(b, me):
    """Stops a gift. Whoever has opened it already keeps it."""
    gid = b.get('gid')
    if not isinstance(gid, str): raise Oops('bad', 'Could not read that.')
    if b.get('pid') == 'all':
        p = post(load(db(['GET', 'post'])[0])); left = [g for g in p['gifts'] if g['id'] != gid]
        if len(left) < len(p['gifts']): p['gifts'] = left; db(['SET', 'post', dump(p)]); note(me, 'took back a gift to everyone')
        return {}
    pid, _ = target(b)
    if db(['HDEL', 'g:' + pid, gid])[0]: note(me, 'took back a gift', pid)
    return {}


def adm_news(b, me):
    """A message for everybody. An empty one takes the old one away."""
    text, p = words(b.get('text'), 160), post(load(db(['GET', 'post'])[0])); sure(b); p['news'] = {'id': code(8), 'text': text, 'until': int(now()) + num(b.get('days'), 1, 30) * 86400} if text else None
    db(['SET', 'post', dump(p)]); note(me, 'message: ' + text if text else 'removed the message'); return {}


def adm_rename(b, me): name = clean_name(b.get('name')); pid, u = target(b); u['name'] = name; db(['SET', 'u:' + pid, dump(u), 'XX']); note(me, 'changed a name', pid); return {'name': name}


def adm_block(b, me):
    pid, u = target(b); off = b.get('off') is True; u.pop('off', None)
    if off: u['off'] = 1
    db(['SET', 'u:' + pid, dump(u), 'XX']); note(me, 'online duels ' + ('off' if off else 'on'), pid); return {'off': off}


def adm_delete(b, me): pid, _ = target(b); sure(b); erase(pid); note(me, 'deleted an ID', pid); return {}


JOBS = {k[4:]: f for k, f in list(globals().items()) if k.startswith('adm_')}


def op_admin(b, ip):
    me = boss(b, ip); job = JOBS.get(b.get('do')) if isinstance(b.get('do'), str) else None
    if not job: raise Oops('bad', 'Could not read that.')
    return dict(job(b, me), me=me)


OPS = {k[3:]: f for k, f in list(globals().items()) if k.startswith('op_')}


def answer(raw, ip):
    """bytes in, (status, dict) out"""
    try:
        try: b = json.loads(raw)
        except ValueError: raise Oops('bad', 'Could not read that.')
        op = OPS.get(b.get('op')) if isinstance(b, dict) and isinstance(b.get('op'), str) else None
        if not op: raise Oops('bad', 'Could not read that.')
        return 200, dict(op(b, ip), ok=True)
    except Oops as e: return e.status, e.body
    except Exception as e:
        print('error', type(e).__name__, e); return 500, {'ok': False, 'code': 'broken', 'text': 'Something went wrong. Please try again.'}


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try: n = int(self.headers.get('Content-Length') or 0)
        except ValueError: n = -1
        if not 0 < n <= MAX_BODY: return self.reply(413, {'ok': False, 'code': 'big', 'text': 'Too much at once.'})
        ip = (self.headers.get('x-real-ip') or self.headers.get('x-forwarded-for') or self.client_address[0]).split(',')[0].strip()
        self.reply(*answer(self.rfile.read(n), ip))

    def do_GET(self): self.reply(200, {'ok': True, 'name': 'SupEggs'})

    def reply(self, status, body):
        out = dump(body).encode(); self.send_response(status)
        for k, v in (('Content-Type', 'application/json; charset=utf-8'), ('Cache-Control', 'no-store'), ('Content-Length', len(out))): self.send_header(k, str(v))
        self.end_headers(); self.wfile.write(out)

    def log_message(self, *a): pass
