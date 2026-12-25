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


def op_ping(b, ip): db(['GET', 'ping']); return {}


def op_create(b, ip):
    name, save = clean_name(b.get('name')), check_save(b.get('save')); limit('new', ip, 8, 3600)
    for _ in range(6):
        pid, secret = code(6), code(16)
        if db(['SET', 'u:' + pid, dump({'name': name, 'hash': digest(secret), 'at': int(now())}), 'NX'])[0]:
            if save: save['uid'] = pid; db(['SET', 's:' + pid, dump(save)])
            return {'id': pid, 'secret': secret, 'name': name}
    raise Oops('busy', 'Please try again.', 503)


def op_login(b, ip):
    limit('login', ip, 300, 600); u, save = who(b); return {'id': u['id'], 'name': u['name'], 'wins': int(db(['GET', 'w:' + u['id']])[0] or 0), 'save': save}


def op_save(b, ip):
    new = check_save(b.get('save')); u, old = who(b)
    if not new: raise Oops('save', 'This save looks broken.')
    if old and old['rev'] > new['rev']: return {'kept': False, 'save': old}          # another device is further, it wins
    new['uid'] = u['id']; db(['SET', 's:' + u['id'], dump(new)]); return {'kept': True}


def op_rename(b, ip):
    name = clean_name(b.get('name')); u, _ = who(b); limit('name', u['id'], 5, 3600); pid = u.pop('id'); u['name'] = name; db(['SET', 'u:' + pid, dump(u)]); return {'name': name}


def op_delete(b, ip):
    u, _ = who(b); p = u['id']; q = load(db(['GET', 'q'])[0]); db(['DEL', 'u:' + p, 's:' + p, 'w:' + p, 'm:' + p, 'g:' + p], ['SREM', 'ids', p], ['LREM', 'new', 0, p])          # the last three are from the admin page, which is put away for now
    if q and q['id'] == p: db(['DEL', 'q'])
    return {}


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
            db(['INCR', 'w:' + m['p'][0 if st['wins'][0] == 2 else 1]['id']])       # counted once
            ks = ['m:' + p['id'] for p in m['p']]; old = [k for k, v in zip(ks, db(*[['GET', k] for k in ks])) if v == d]
            if old: db(['DEL'] + old)
    else: out.update(chosen=bool(st['got'][me]), ready=bool(st['got'][foe]), secs=max(0, math.ceil(st['ends'][me] - now())))
    return out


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
