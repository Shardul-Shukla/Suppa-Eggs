"""SupEggs server: player IDs, friends, online saves and the referee for online duels.
One address, POST /api, with {"op": "..."} and JSON back. It only uses Python's own library.
Everything is kept in a Redis database (Upstash through Vercel). Without one it answers "off", and the game simply plays offline.
No passwords, emails or real names: a player is a name nobody else has, a User ID that never changes, and a secret recovery code, of which only a hash is kept.
What is stored, always under the User ID: u: the player, s: the save, w: wins, a: last seen and level, f: friends, i: friend requests received, o: friend requests sent.
And n:<name> says which User ID has that name.
A player can connect a Google account, to come back without the code. Only a hash of Google's account number is kept, never the email, name or picture:
y:<hash> says which User ID it opens, j: which hash belongs to the player, and h: the hashes of the extra secret codes that coming back this way gives."""
import base64, hashlib, hmac, json, math, os, random, re, secrets, time, unicodedata, urllib.request
from http.server import BaseHTTPRequestHandler

ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'          # no 0, 1, I or O, they look alike
MAX_BODY, MAX_SAVE = 48000, 32000
STATS = ('atk', 'def', 'spd')
STARS, CAP = {'common': 1, 'uncommon': 2, 'rare': 3, 'epic': 4, 'legendary': 5, 'mythic': 6, 'special': 6}, 10
LEVEL_BONUS, LEVEL_MAX, PAL_BONUS = 0.01, 10, 0.1
TURN, TURN_AWAY, SHOW = 40, 15, 6                 # seconds to choose a card, the same once a player has been away, and the time the fight on screen takes
DUEL_LIFE = 1800
NAME_GEMS = 5                                     # price of a new name, the same as nameGems in js/config.js
XP_BASE, XP_STEP, XP_MAX = 20, 10, 100            # the player's level, the same as player in js/config.js
CODES = 5                                         # how many extra secret codes work at the same time, the oldest stops first
FRIENDS, ASKS, ASK_AGAIN = 50, 30, 7 * 86400      # most friends, most open requests, and how long a declined player has to wait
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
UNSEEN = '\u034f\u115f\u1160\u17b4\u17b5\u180b\u180c\u180d\u180f\u3164\uffa0'          # letters that show nothing, so two names could look the same
TWINS = str.maketrans('\u0430\u0435\u043e\u0440\u0441\u0443\u0445\u0456\u0458\u0455\u03bf\u03b1', 'aeopcyxijsoa')          # Russian and Greek letters that look like ours


def name_key(name):
    """Ary, ARY, a r y and A-r-y are the same name."""
    v = unicodedata.normalize('NFKC', name).casefold(); return 'n:' + ''.join(ch for ch in v if unicodedata.category(ch)[0] in 'LMN').translate(TWINS)


def clean_name(v):
    v = ' '.join(unicodedata.normalize('NFKC', v if isinstance(v, str) else '').split())
    if not 2 <= len(v) <= 14: raise Oops('name', 'Use 2 to 14 letters.')
    if not all(ch in " _-'." or unicodedata.category(ch)[0] in 'LMN' for ch in v) or not any(ch.isalpha() for ch in v): raise Oops('name', 'Only letters, numbers and spaces, please.')
    if any(ch in UNSEEN or '\ufe00' <= ch <= '\ufe0f' or ch >= '\U000e0000' for ch in v): raise Oops('name', 'Only letters, numbers and spaces, please.')
    flat = re.sub(r'[\W_]', '', v.lower()).translate(str.maketrans('013457@$', 'oieastas'))
    if any(b in flat for b in BAD_NAMES): raise Oops('name', 'Please choose another name.')
    return v


def fits(u, pid, secret):
    """Does this secret code open this player? The first one always does, and so do the newest ones given out through Google."""
    if not u or not isinstance(secret, str) or not 0 < len(secret) <= 40: return False
    return hmac.compare_digest(u['hash'], digest(secret)) or digest(secret) in (db(['LRANGE', 'h:' + pid, 0, CODES - 1])[0] or [])


def signed(b, *more):
    """The signed in player, and the answers to any more questions for the database, asked in the same go."""
    pid, secret = b.get('id'), b.get('secret')
    if not is_id(pid): raise Oops('auth', 'This ID and code do not belong together.', 401)
    raw, *rest = db(['GET', 'u:' + pid], *[[c, k + pid] for c, k in more]); u = load(raw)
    if not fits(u, pid, secret): raise Oops('auth', 'This ID and code do not belong together.', 401)
    u['id'] = pid; return [u] + rest


def is_id(v): return isinstance(v, str) and bool(re.fullmatch('[%s]{6}' % ABC, v))


def who(b): u, save = signed(b, ('GET', 's:')); return u, load(save)


def level(save):
    """The player's level, worked out from the XP in the save."""
    x = (save or {}).get('x'); xp = x.get('xp') if isinstance(x, dict) else 0; xp = xp if isinstance(xp, (int, float)) and not isinstance(xp, bool) else 0; n = 1
    while n < XP_MAX and xp >= n * XP_BASE + XP_STEP * (n + 1) * n / 2: n += 1
    return n


def seen(pid, save): return ['SET', 'a:' + pid, dump([int(now()), level(save)])]


def old_names():
    """Once: players from before names were unique get theirs written down, the oldest player first."""
    if db(['GET', 'names:done'])[0]: return
    cur, L = '0', []
    while True:
        cur, ks = db(['SCAN', cur, 'MATCH', 'u:*', 'COUNT', 500])[0]
        if ks: L += [(u.get('at', 0), k[2:], u['name']) for k, u in zip(ks, map(load, db(['MGET', *ks])[0])) if u]
        if str(cur) == '0': break
    if L: db(*[['SET', name_key(n), p, 'NX'] for _, p, n in sorted(L)])
    db(['SET', 'names:done', 1])


def ideas(name):
    """Names like the one that is taken, which are still free."""
    L = [name[:12].strip() + str(n) for n in random.sample(range(10, 100), 6)]; return [n for n, p in zip(L, db(['MGET', *map(name_key, L)])[0]) if not p][:3]


def taken(name): return Oops('taken', 'Somebody already has this name.', 409, ideas=ideas(name))


def check_save(s):
    if s is None: return None
    if not isinstance(s, dict) or s.get('v') != 1 or not isinstance(s.get('rev'), int) or not 0 <= s['rev'] <= 10 ** 9 or len(dump(s)) > MAX_SAVE: raise Oops('save', 'This save looks broken.')
    return s


def op_ping(b, ip): db(['GET', 'ping']); return {'google': google_id()}


def op_name(b, ip):
    """Asked while typing: is this name still free?"""
    limit('look', ip, 600, 600); name = clean_name(b.get('name')); old_names(); p = db(['GET', name_key(name)])[0]
    if p and p != b.get('id'): raise taken(name)
    return {'name': name}


def op_create(b, ip):
    """The game thinks up the secret code itself and sends it. When the answer got lost and it asks again, it gets the same player instead of a taken name."""
    key = b.get('key'); key = key if isinstance(key, str) and re.fullmatch('[%s]{16}' % ABC, key) else None
    name, save = clean_name(b.get('name')), check_save(b.get('save')); limit('new', ip, 60, 3600); old_names()          # many phones share one address at a mobile network, so not too strict
    for _ in range(6):
        pid, secret = code(6), key or code(16)
        if db(['EXISTS', 'u:' + pid])[0]: continue
        if not db(['SET', name_key(name), pid, 'NX'])[0]:
            p = db(['GET', name_key(name)])[0]; u = load(db(['GET', 'u:' + p])[0]) if key and p else None
            if u and hmac.compare_digest(u['hash'], digest(key)): return {'id': p, 'secret': key, 'name': u['name']}
            raise taken(name)
        if db(['SET', 'u:' + pid, dump({'name': name, 'hash': digest(secret), 'at': int(now())}), 'NX'])[0]:
            if save: save['uid'] = pid
            db(seen(pid, save), *([['SET', 's:' + pid, dump(save)]] if save else [])); return {'id': pid, 'secret': secret, 'name': name}
        db(['DEL', name_key(name)])
    raise Oops('busy', 'Please try again.', 503)


def op_login(b, ip):
    limit('login', ip, 300, 600); old_names(); return hello(*who(b))


def hello(u, save):
    """Everything the game wants to know when a player comes in."""
    p = u['id']; google, wins, asks, _, _, owner = db(['EXISTS', 'j:' + p], ['GET', 'w:' + p], ['SCARD', 'i:' + p], seen(p, save), ['SET', name_key(u['name']), p, 'NX'], ['GET', name_key(u['name'])])
    return {'id': p, 'name': u['name'], 'wins': int(wins or 0), 'asks': asks, 'free': owner != p, 'google': bool(google), 'save': save}          # free: somebody else had this name first, so a new one costs nothing


def op_save(b, ip):
    new = check_save(b.get('save')); u, old = who(b)
    if not new: raise Oops('save', 'This save looks broken.')
    if old and old['rev'] > new['rev']: return {'kept': False, 'save': old}          # another device is further, it wins
    new['uid'] = u['id']; db(['SET', 's:' + u['id'], dump(new)], seen(u['id'], new)); return {'kept': True}


def op_rename(b, ip):
    """A new name costs Gems, taken from the stored save. The User ID stays the same."""
    name = clean_name(b.get('name')); u, save = who(b); pid = u.pop('id'); limit('name', pid, 10, 3600)
    if name == u['name']: raise Oops('name', 'This is already your name.')
    if not db(['SET', 'k:' + pid, 1, 'NX', 'EX', 10])[0]: raise Oops('busy', 'Please try again.', 503)          # one at a time, so nobody ends up with two names
    old, new = name_key(u['name']), name_key(name); mine = db(['GET', old])[0] == pid; price = NAME_GEMS if mine else 0; w = (save or {}).get('w'); have = w.get('gems') if isinstance(w, dict) else 0
    try:
        if price and not (isinstance(have, int) and have >= price): raise Oops('gems', 'A new name costs %d Gems.' % price)
        if not (new == old and mine) and not db(['SET', new, pid, 'NX'])[0]: raise taken(name)
        u['name'] = name; todo = [['SET', 'u:' + pid, dump(u)]]
        if price: w['gems'] = have - price; save['rev'] += 1; todo.append(['SET', 's:' + pid, dump(save)])
        if mine and new != old: todo.append(['DEL', old])
        db(*todo)
    finally: db(['DEL', 'k:' + pid])
    return {'name': name, 'price': price, 'rev': save['rev'] if save else 0}


def op_delete(b, ip):
    u, F, I, O = signed(b, ('SMEMBERS', 'f:'), ('SMEMBERS', 'i:'), ('SMEMBERS', 'o:')); p = u['id']; key = name_key(u['name']); owner, q, google = db(['GET', key], ['GET', 'q'], ['GET', 'j:' + p]); q = load(q)
    db(*([['SREM', 'f:' + x, p] for x in F] + [['SREM', 'o:' + x, p] for x in I] + [['SREM', 'i:' + x, p] for x in O]
        + [['DEL'] + [k + p for k in ('u:', 's:', 'w:', 'm:', 'g:', 'a:', 'f:', 'i:', 'o:', 'h:', 'j:')] + ([key] if owner == p else []) + (['y:' + google] if google else []), ['SREM', 'ids', p], ['LREM', 'new', 0, p]]))          # g:, ids and new are from the admin page, which is put away for now
    if q and q['id'] == p: db(['DEL', 'q'])
    return {}


# ---------- coming back with Google ----------
SHA256 = bytes.fromhex('3031300d060960864801650304020105000420')          # what stands before a SHA-256 hash in an RSA signature
_keys, _asked = {}, 0


def google_id(): return (os.environ.get('GOOGLE_CLIENT_ID') or '').strip()          # not a secret. Without it the game does not show the Google button


def google_key(kid):
    """Google's public keys. They change every few days, so an unknown one is looked up again, but at most once a minute."""
    global _keys, _asked
    if (kid not in _keys or now() - _asked > 3600) and now() - _asked > 60:
        with urllib.request.urlopen('https://www.googleapis.com/oauth2/v3/certs', timeout=8) as r: L = json.loads(r.read())['keys']
        _keys, _asked = {k['kid']: tuple(int.from_bytes(unpack(k[x]), 'big') for x in 'ne') for k in L if k.get('kty') == 'RSA'}, now()
    return _keys.get(kid)


def unpack(v): return base64.b64decode(v + '=' * (-len(v) % 4), altchars=b'-_', validate=True)


def google_who(token):
    """Checks that this note really was signed by Google, for this game and just now. Gives a hash of the account number, and nothing else is looked at."""
    if not google_id(): raise Oops('off', 'Google is not switched on yet.', 503)
    no = Oops('google', 'Google sign-in did not work. Please try again.', 401)
    if not isinstance(token, str) or not 0 < len(token) <= 4000 or token.count('.') != 2: raise no
    try:
        head, body, sig = token.split('.'); h, c, sig = json.loads(unpack(head)), json.loads(unpack(body)), unpack(sig)
        if not isinstance(h, dict) or not isinstance(c, dict) or h.get('alg') != 'RS256' or not isinstance(h.get('kid'), str): raise no
    except ValueError: raise no
    key = google_key(h['kid'])
    if not key: raise no
    n, e = key; size = (n.bit_length() + 7) // 8; end = SHA256 + hashlib.sha256((head + '.' + body).encode()).digest(); s = int.from_bytes(sig, 'big')
    if len(sig) != size or s >= n or not hmac.compare_digest(pow(s, e, n).to_bytes(size, 'big'), b'\0\1' + b'\xff' * (size - len(end) - 3) + b'\0' + end): raise no
    ends, sub = c.get('exp'), c.get('sub')
    if c.get('aud') != google_id() or c.get('iss') not in ('accounts.google.com', 'https://accounts.google.com') or not isinstance(ends, (int, float)) or ends < now() or not isinstance(sub, str) or not sub: raise no
    return digest('google:' + sub)


def op_link(b, ip):
    """Connects a Google account with the player. One account opens one game."""
    u, old = signed(b, ('GET', 'j:')); p = u['id']; limit('google', ip, 60, 600); g = google_who(b.get('token'))
    if not db(['SET', 'y:' + g, p, 'NX'])[0]:
        q = db(['GET', 'y:' + g])[0]; other = load(db(['GET', 'u:' + str(q)])[0])
        if q != p and other: raise Oops('linked', 'This Google account already opens the game of %s.' % other['name'], 409)
        db(['SET', 'y:' + g, p])
    db(['SET', 'j:' + p, g], *([['DEL', 'y:' + old]] if old and old != g else [])); return {'google': True}


def op_unlink(b, ip):
    u, g = signed(b, ('GET', 'j:')); db(['DEL', 'j:' + u['id']] + (['y:' + g] if g else [])); return {'google': False}


def op_google(b, ip):
    """Brings a game back without the code. The player gets a new secret code, and other phones stay logged in."""
    limit('google', ip, 60, 600); g = google_who(b.get('token')); p = db(['GET', 'y:' + g])[0]; raw, save = db(['GET', 'u:' + p], ['GET', 's:' + p]) if p else (None, None); u = load(raw)
    if not u: raise Oops('nobody', 'No game is connected to this Google account yet.', 404)
    secret = code(16); db(['LPUSH', 'h:' + p, digest(secret)], ['LTRIM', 'h:' + p, 0, CODES - 1]); u['id'] = p; return dict(hello(u, load(save)), secret=secret)


# ---------- friends ----------
def op_friends(b, ip):
    """Friends, the players who ask to be one, and the ones still to answer."""
    u, F, I, O = signed(b, ('SMEMBERS', 'f:'), ('SMEMBERS', 'i:'), ('SMEMBERS', 'o:')); me, ids = u['id'], sorted({*F, *I, *O}); L = {}
    if ids:
        names, was, wins = db(['MGET', *['u:' + p for p in ids]], ['MGET', *['a:' + p for p in ids]], ['MGET', *['w:' + p for p in ids]])
        for p, n, a, w in zip(ids, names, was, wins):
            if n: t, lv = load(a) or (0, 1); L[p] = {'id': p, 'name': load(n)['name'], 'lv': lv, 'wins': int(w or 0), 'ago': max(0, int(now() - t)) if t and p in F else None}          # only friends see when somebody last played
        lost = [p for p in ids if p not in L]
        if lost: db(*[['SREM', k + me, *lost] for k in ('f:', 'i:', 'o:')])
    pick = lambda ps: sorted((L[p] for p in ps if p in L), key=lambda x: (x['ago'] is None, x['ago'] or 0, x['name'].casefold())); return {'friends': pick(F), 'asks': pick(I), 'sent': pick(O), 'most': FRIENDS}


def other(b, me):
    p = b.get('friend'); p = p.upper().strip().lstrip('#') if isinstance(p, str) else ''
    if not is_id(p): raise Oops('friend', 'A User ID has 6 letters and numbers.')
    if p == me: raise Oops('friend', 'This is your own User ID. Send it to a friend.')
    return p


def join_up(me, p):
    n, m = db(['SCARD', 'f:' + me], ['SCARD', 'f:' + p])
    if n >= FRIENDS: raise Oops('friend', 'You have %d friends, that is the most.' % FRIENDS)
    if m >= FRIENDS: raise Oops('friend', 'This player has no room for more friends.')
    db(['SADD', 'f:' + me, p], ['SADD', 'f:' + p, me], ['SREM', 'i:' + me, p], ['SREM', 'o:' + p, me], ['SREM', 'i:' + p, me], ['SREM', 'o:' + me, p])


def op_befriend(b, ip):
    """Ask somebody by User ID. When they have asked already, both are friends at once."""
    u, = signed(b); me = u['id']; p = other(b, me); limit('ask', me, 40, 3600)
    raw, friend, asked, sent, no, waiting, mine = db(['GET', 'u:' + p], ['SISMEMBER', 'f:' + me, p], ['SISMEMBER', 'i:' + me, p], ['SISMEMBER', 'o:' + me, p], ['EXISTS', 'z:%s:%s' % (p, me)], ['SCARD', 'i:' + p], ['SCARD', 'o:' + me])
    if not raw: raise Oops('friend', 'Nobody has this User ID. Please check it.', 404)
    name = load(raw)['name']
    if friend: raise Oops('friend', name + ' is already your friend.')
    if asked: join_up(me, p); return dict(op_friends(b, ip), now=True, name=name)
    if sent: raise Oops('friend', 'You already asked ' + name + '.')
    if no or waiting >= ASKS: raise Oops('friend', name + ' takes no friend requests right now.')
    if mine >= ASKS: raise Oops('friend', 'You have many open requests. Take one back first.')
    db(['SADD', 'i:' + p, me], ['SADD', 'o:' + me, p]); return dict(op_friends(b, ip), now=False, name=name)


def op_accept(b, ip):
    u, = signed(b); me = u['id']; p = other(b, me); asked, there = db(['SISMEMBER', 'i:' + me, p], ['EXISTS', 'u:' + p])
    if asked and there: join_up(me, p)
    return op_friends(b, ip)


def op_unfriend(b, ip):
    """Ends a friendship, says no to a request, or takes one back."""
    u, = signed(b); me = u['id']; p = other(b, me); asked = db(['SREM', 'i:' + me, p], ['SREM', 'o:' + p, me], ['SREM', 'f:' + me, p], ['SREM', 'f:' + p, me], ['SREM', 'o:' + me, p], ['SREM', 'i:' + p, me])[0]
    if asked: db(['SET', 'z:%s:%s' % (me, p), 1, 'EX', ASK_AGAIN])
    return op_friends(b, ip)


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
    if not fits(u, str(pid), secret): raise Oops('auth', 'This ID and code do not belong together.', 401)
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
