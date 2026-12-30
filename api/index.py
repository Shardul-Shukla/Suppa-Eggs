"""SuppaEggs server: player IDs, friends, online saves and the referee for online duels.
One address, POST /api, with {"op": "..."} and JSON back. It only uses Python's own library.
Everything is kept in a Redis database (Upstash through Vercel). Without one it answers "off", and the game simply plays offline.
No emails or real names: a player logs in with a name nobody else has and a password, of which only a slow, salted hash is kept.
Inside, a player is a User ID that never changes. Players never see it. A logged in game holds a secret code of its own, and of that also only a hash is kept.
What is stored, always under the User ID: u: the player and the codes of the logged in devices, s: the save, w: wins, a: last seen and level, f: friends, i: friend requests received, o: friend requests sent, b: the password,
h: the codes of devices that logged in before version 39, they move into u: by themselves.
t: is playing right now (goes away by itself), v: news for the player, m<id> unread messages and d<id> an invitation to duel. x:<id>:<id> is the chat of two friends.
p: the devices that get notifications, j: there are some, l: what the last notification was about, n: a mark that changes with every news.
And n:<name> says which User ID has that name. names:find is the list the search looks through.
k: somebody is changing this player's game right now. N: the nicknames a player gave to friends, C: the voice call this player is starting, Y:<call> which phone picked it up, T:<a>:<b> b is typing to a right now, G:<gift> this gift was sent.
d: a duel, p: what was chosen in it, e: it is over. In p: there is also e once the win is counted, c<id> once this player has had the reward, and off when the duel was called off. R:<duel> the rematch, with 0 or 1 behind it whether that side would like one, and with f0 or f1 that it asked to be friends.
waiting: everybody who looks for a duel with anyone right now. c:<code> a room for a friend, y:<code> the friend said no, m: the duel this player was called to.
r: counts tries. A: is for the admin panel: A:ids everybody, A:p:<day> and A:d:<day> players and duels of a day, A:post gifts to everyone, A:log the history, A:who: whose the panel is, A:no: wrong codes, A:use commands for the database per day, A:new the IDs made lately, A:reps the open reports and A:rep:<about><from> each of them.
X:<device> this device has deleted its ID a few minutes ago. Nothing in it says whose that was.
"""
import base64, contextlib, difflib, hashlib, hmac, http.client, json, math, os, random, re, secrets, select, ssl, threading, time, unicodedata, urllib.error, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler

ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'          # no 0, 1, I or O, they look alike
MAX_BODY, MAX_SAVE, WAIT = 48000, 32000, 10       # letters in a request and in a save, and seconds for a request to arrive
STATS = ('atk', 'def', 'spd')
STARS, CAP = {'common': 1, 'uncommon': 2, 'rare': 3, 'epic': 4, 'legendary': 5, 'mythic': 6, 'special': 6}, 10
LEVEL_BONUS, LEVEL_MAX, PAL_BONUS = 0.01, 10, 0.1
TURN, TURN_AWAY, SHOW = 40, 15, 6                 # seconds to choose a card, the same once a player has been away, and the time the fight on screen takes
DUEL_LIFE, WISH = 1800, 30                        # how long a duel is kept, and how long the wish for a rematch stands when the phone does not repeat it
WAITING, FRESH, DUELS = 'waiting', 11, 300        # where everybody sits who looks for a duel with anyone, seconds one look counts there, a game looks every six, and how many duels this program remembers
NAME_GEMS = 5                                     # price of a new name, the same as nameGems in js/config.js
XP_BASE, XP_STEP, XP_MAX = 20, 10, 100            # the player's level, the same as player in js/config.js
CODES = 10                                        # how many devices stay logged in next to the first one, the oldest is logged out first
FRIENDS, ASKS, ASK_AGAIN = 50, 30, 7 * 86400      # most friends, most open requests, and how long a declined player has to wait
ONLINE, INVITE = 200, 300                          # seconds after its last sign a game counts as closed, an open one gives a sign every two minutes (HERE in js/friends.js), and how long an invitation to duel stands
NEW, UNUSED = ((40, 3600), (120, 86400)), 30 * 86400          # most new IDs from one address in an hour and in a day, a school class shares one, and when an ID that was never used goes away
PASS, EAR = 900, 86400                            # seconds the pass with somebody's friends holds, and the one for asking if there is anything new. Both up to as long again, see pals_pass() and ear()
HOLD = 40                                         # seconds a player stays locked while something of theirs is changed. More than a request may take (maxDuration in vercel.json), so a lock never opens too early
CHAT_MOST, CHAT_LIFE, CHAT_LEN, SHOWN = 50, 7 * 86400, 140, 600          # messages kept per chat, for how long after the last one, letters per message, and seconds a friend with the chat open can hear that I have read theirs
GIFT_GEMS, GIFT_KAUDI, GIFTS_DAY, GIFT_BOX, GIFT_KEEP, GIFT_LIFE = 2, (100, 10000), 10, 20, 3, 365 * 86400          # price of a gift to a friend, the same as giftGems in js/config.js, least and most Kaudi in one, gifts a day, most waiting for one player, characters everybody keeps, and seconds a gift waits to be opened
CALL_RING, CALL_SDP = 45, 12000                   # seconds a voice call rings, and the longest description of a connection
WHYS = ('rude', 'private', 'adult', 'name', 'cheat', 'other')          # what a player can be reported for, the same as in js/friends.js and admin/admin.js
REPORTS_DAY, REPORT_CHAT, REPORT_KEEP = 10, 30, 90 * 86400          # reports from one player a day, messages of the chat that go with one, and seconds it is kept at most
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
OURS = 'admin', 'supeggs', 'suppaeggs'          # nobody can be called like this, but it may stand in a chat
BAD_NAMES = ('fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'rape', 'porn', 'nazi', 'hitler', 'penis', 'vagina', 'chutiy', 'madarch', 'bhenchod', 'behench', 'bhosd', 'gaand', 'randi', *OURS)


class Oops(Exception):
    """Something to tell the player. code is for the game, text for people."""
    def __init__(self, code, text, status=400, **more):
        super().__init__(text); self.status, self.body = status, dict(more, ok=False, code=code, text=text)


# ---------- database ----------
class Upstash:
    """The way to the database. Opening a connection is most of the work of a request, so a few stay open and are used again."""
    KEEP, IDLE, SHUT = 16, 4, 30                  # most connections that stay open, seconds one may rest before it is used again, less than servers wait before they close it, and seconds nothing is asked once the month is used up
    READS, DEAD = {'GET', 'MGET', 'HGET', 'HGETALL', 'EXISTS', 'SCARD', 'SMEMBERS', 'SISMEMBER', 'LRANGE', 'PING'}, (ConnectionError, ssl.SSLEOFError, ssl.SSLZeroReturnError)          # commands that change nothing, and what it looks like when the other end has gone

    def __init__(self, url, token):
        x = urllib.parse.urlsplit(url.rstrip('/')); self.host, self.path, self.free, self.shut, self.tls = x.netloc, x.path, [], 0, None if x.scheme == 'http' else ssl.create_default_context()
        self.head = {'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json', 'User-Agent': 'Python-urllib/3.12'}
        if self.tls: self.tls.set_alpn_protocols(['http/1.1'])

    def line(self):
        """One that was used a moment ago and True, or a new one and False. When there is something to read on a resting one, the other end has closed it."""
        while self.free:
            try: c, t = self.free.pop()
            except IndexError: break          # another request was faster
            with contextlib.suppress(OSError, ValueError):
                if 0 <= time.time() - t < self.IDLE and not select.select([c.sock], [], [], 0)[0]: return c, True
            c.close()
        return http.client.HTTPSConnection(self.host, timeout=8, context=self.tls) if self.tls else http.client.HTTPConnection(self.host, timeout=8), False

    def send(self, raw, reads=False, way='/pipeline'):
        """When an answer does not come, nobody knows if the question arrived, and some commands must not be done twice. So only plain reading is asked again, and only when a connection that was resting turns out to be dead."""
        c, rested = self.line()
        try: c.request('POST', self.path + way, raw, self.head); r = c.getresponse(); out = r.read()
        except BaseException as e:
            c.close()
            if reads and rested and isinstance(e, self.DEAD): return self.send(raw, reads, way)
            raise
        if r.will_close or len(self.free) >= self.KEEP: c.close()
        else: self.free.append((c, time.time()))
        return r.status, out

    def __call__(self, *cmds, whole=False):
        if now() < self.shut: raise sold_out()
        status, raw = self.send(json.dumps([[str(x) for x in c] for c in cmds]).encode(), all(c[0] in self.READS for c in cmds), '/multi-exec' if whole else '/pipeline')
        out = json.loads(raw) if status == 200 else [{'error': 'HTTP %d %s' % (status, raw[:400].decode('utf-8', 'replace'))}]; out = out if isinstance(out, list) else [out]; bad = next((str(o['error']) for o in out if 'error' in o), None)
        if bad and 'limit exceeded' in bad: self.shut = now() + self.SHUT; raise sold_out()          # all commands of this month are used up
        if bad: raise RuntimeError(bad)
        return [o.get('result') for o in out]


def sold_out(): return Oops('full', 'Online play is taking a break. You can play on, your game is safe on this device.', 503)


_db, _call, _start = None, threading.local(), threading.Lock()          # _call: the request this thread is answering. op: what it wants, ip: where it comes from, who: the player, once that is sure, n: how many commands it has used, paid: the tries that were counted for it
USE, MONTH_MOST = 100, 500000                     # one command in so many is written down, and how many the plan of the database has in a month


def db(*cmds, whole=False):
    """Sends commands to the database, all in one go. whole: all of them or none, and nobody else comes in between, for what must never be half done. Otherwise only their order is sure. Each counts for the month, only PING does not. To know about how many there were, lots are drawn: one in a hundred is written down as a hundred, so counting costs next to nothing."""
    global _db
    if _db is None:
        env = os.environ.get; url, token = env('KV_REST_API_URL') or env('UPSTASH_REDIS_REST_URL'), env('KV_REST_API_TOKEN') or env('UPSTASH_REDIS_REST_TOKEN')
        if not url or not token: raise Oops('off', 'Online play is not switched on yet.', 503)
        with _start: _db = _db or Upstash(url, token)          # one for all, also when the first few requests come together
    n = sum(c[0] != 'PING' for c in cmds) + 2 * whole; _call.n = getattr(_call, 'n', 0) + n          # 2: the start and the end of a transaction may count too
    return _db(*cmds, *([['HINCRBY', 'A:use', today(), max(USE, n) + 1]] if lot(n) else []), **({'whole': True} if whole else {}))[:len(cmds)]


def lot(n): return secrets.randbelow(USE) < n
def load(raw): return json.loads(raw) if raw else None
def dump(v): return json.dumps(v, separators=(',', ':'), ensure_ascii=False)
def digest(secret): return hashlib.sha256(secret.encode('utf-8', 'replace')).hexdigest()
def code(n): return ''.join(secrets.choice(ABC) for _ in range(n))
def now(): return time.time()
def today(back=0, at=None): return time.strftime('%Y-%m-%d', time.gmtime((now() if at is None else at) + 19800 - back * 86400))          # days change at midnight in India, for counting only


def played(p, was=None):
    """Counts players per day without keeping who they were. was: their a: from before, so everybody is counted with the first sign of the day and never again."""
    k, t = 'A:p:' + today(), (load(was) or (0,))[0]; return [] if t and today(at=t) == today() else [['PFADD', k, p], ['EXPIRE', k, 40 * 86400]]


# ---------- the brake ----------
# It counts in the memory of this program, so saying no costs the database nothing. Vercel may run a few copies at once, each with a count of its own. That is good enough against floods. What has to be exact is counted in the database too, see limit().
ALL, MISS, FEW = (1500, 60), (60, 600), 10        # most from one address: requests, and requests with a wrong code. Each with its seconds. Many phones share one address at a school or a mobile network, so this is far more than one player needs. FEW: the most wrong codes there once strangers have used up their share
COST, OWN, HOUSE = ((8000, 3600), (20000, 86400)), ((4000, 3600), (15000, 86400)), ((40000, 3600), (60000, 86400))          # most commands for the database in an hour and in a day: for strangers at one address, for one player, and for all players at one address together
ONE = (150, 60)                                   # most requests from one device
RATE = {'login': (40, 600), 'play': (30, 60), 'save': (30, 60), 'got': (30, 60), 'tune': (30, 3600), 'friends': (60, 60), 'nick': (60, 3600), 'search': (90, 60), 'profile': (120, 600), 'report': (20, 600), 'gift': (20, 60), 'beat': (60, 60), 'say': (30, 60),
    'invite': (20, 600), 'room': (30, 600), 'find': (40, 60), 'admin': (60, 60), 'name': (600, 600)}          # and for these in particular
OPEN = ('ping', 'name', 'create', 'enter', 'tunekey')          # these need no ID, so they are counted per address
COUNTS, _count, _gate = 20000, {}, threading.Lock()          # most counts kept at once


def add_up(what, who, secs, n=1):
    """Counts n more, and says how many there are now. When the time is over it starts again."""
    k, t = (what, who), now()
    with _gate:
        if len(_count) >= COUNTS:
            for x in [x for x, v in _count.items() if v[0] <= t]: del _count[x]
            if len(_count) >= COUNTS: _count.clear()
        v = _count.get(k)
        if not v or v[0] <= t: v = _count[k] = [t - t % secs + secs, 0]
        v[1] += n; return v[1]


def so_many(what, who): v = _count.get((what, who)); return v[1] if v and v[0] > now() else 0
def slow(): return Oops('slow', 'Too many tries. Please wait a little.', 429)


def brake(what, who, most, secs):
    if add_up(what, who, secs) > most: raise slow()


def limit(what, who, most, secs, count=True):
    """At most this many tries in this many seconds, for all copies of this program together. Whoever is over it is remembered here, so going on asking costs nothing. count: False counts nothing and only refuses whoever is remembered. When the request ends with busy its tries are given back, see answer()."""
    k = 'r:%s:%s:%d' % (what, hashlib.sha256(who.encode()).hexdigest()[:16], now() // secs)
    if so_many('full', k): raise slow()
    if count:
        n = db(['INCR', k], ['EXPIRE', k, secs])[0]; _call.paid = [*getattr(_call, 'paid', ()), (k, secs)]
        if n > most: add_up('full', k, secs); raise slow()


def device(b, by=''): return digest('%s %s' % (b.get('id'), by or b.get('secret') or b.get('ear') or b.get('k')))[:24]          # the phone that asks. by: the pass it has shown instead of its code


def purses():
    """Who pays for this request? A player has a purse of their own, and a big one together with all the others at the same address. Strangers there have another one. So nobody can use up what the others need."""
    p, ip = _call.who, _call.ip; return [(k + str(secs), w, most, secs) for k, w, m in ((('own', p, OWN), ('house', ip, HOUSE)) if p else (('cost', ip, COST),)) for most, secs in m]


def empty(): return any(so_many(k, w) >= most for k, w, most, _ in purses())


def came_in(b, by=''):
    """This device has shown that it is one. Only from here on it is counted, so made up ones never fill the memory, and nobody can use up the requests of somebody else.
    by: the pass that showed it. Then nobody has looked at the code, and next to a good pass there could be a new made up one every time. So the pass is what counts."""
    d, new = device(b, by), not _call.who; _call.who = b['id']; n = add_up('one', d, ONE[1]); r = RATE.get(_call.op)
    if not by: add_up('in', d, 3600)
    if r: add_up(_call.op, d, r[1])
    if new and empty() or by and n > ONE[0]: raise slow()          # may_ask() could not know yet whose purse this is


def may_ask(what, b):
    """The first look at every request, before the database hears of it."""
    ip = _call.ip
    if what in OPEN or what == 'bell':
        if empty(): raise slow()
        if what in RATE: brake(what, ip, *RATE[what])
    else:
        d = device(b)
        if so_many('in', d): _call.who = b['id']          # let in a moment ago. The code is looked at every time all the same
        if _call.who and empty() or so_many('one', d) >= ONE[0] or what in RATE and so_many(what, d) >= RATE[what][0]: raise slow()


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


ALPHABETS = {**{w: w for w in 'LATIN GREEK CYRILLIC ARMENIAN GEORGIAN HEBREW ARABIC DEVANAGARI BENGALI GURMUKHI GUJARATI ORIYA TAMIL TELUGU KANNADA MALAYALAM SINHALA OL MEETEI THAANA THAI LAO TIBETAN MYANMAR KHMER ETHIOPIC'.split()}, **dict.fromkeys(('CJK', 'HIRAGANA', 'KATAKANA', 'KATAKANA-HIRAGANA', 'HANGUL'), 'CJK')}
SOUNDS = {'A': 'a', 'KA': 'k', 'KJE': 'k', 'TE': 't', 'U': '\1', 'GHE': 'r', 'GJE': 'r', 'ER': 'r', 'ALPHA': 'a', 'KAPPA': 'k', 'TAU': 't', 'UPSILON': '\1', 'RHO': 'r'}          # Russian and Greek letters that look or sound like the ones in Takku and Ary. \1 is u and y in one
TITLES = r'(?:the|real|its|im|iam|mr|sir|official|original|og|only|boss|owner|maker|dev|team|yt|game|games|gaming|\d)*'
TAKKU_LIKE, ARY_LIKE, ARY_WORD = re.compile('[t7]+[a4]+k{2,}[u\1]'), re.compile(TITLES + '[a4]r[y\1]+' + TITLES), re.compile('\\d*[a4]r[y\1]+\\d*')


def new_name(v):
    """A name somebody wants to have from now on. All letters come from one alphabet, so nobody can build a name out of two that looks like one that is already there."""
    name = clean_name(v); kinds = {ALPHABETS.get(unicodedata.name(ch, '?').split()[0]) for ch in name if ch.isalpha()}
    if None in kinds or any(len(shown(ch)) != 1 for ch in name if ch.isalpha()): raise Oops('name', 'Please use the usual letters.')
    if len(kinds) > 1: raise Oops('name', 'Please use letters of one alphabet.')
    return name


def shown(ch):
    """What a letter looks like without its accents. Letters for writing down sounds, small capitals and the like give more than one."""
    m = re.match(r'(LATIN|GREEK|CYRILLIC) (?:SMALL |CAPITAL )?LETTER (?:SHORT |STRAIGHT )?(\w+)', unicodedata.name(ch, ''))
    if not m: return ch
    if m[1] != 'LATIN': return SOUNDS.get(m[2], ch.casefold()[:1])
    return m[2].lower() if len(m[2]) == 1 or ch not in '\xc6\xe6\u0152\u0153\xdf\u1e9e\xde\xfe\xd0\xf0\u0131\u014a\u014b\u018f\u0259' else ch          # real letters of their own


def like_us(name):
    """Does this look like Takku or Ary? Takku anywhere in it, but Ary only as a word of its own, because Aryan, Arya and Mary are names too."""
    v = [(ch, shown(ch)) for ch in name if unicodedata.category(ch)[0] != 'M']; flat = ''.join(s for ch, s in v if ch.isalnum())
    words = [w for cut in (False, True) for w in ''.join((' ' if cut and ch.isupper() else '') + s if ch.isalnum() else ' ' for ch, s in v).split()]          # cut: a capital letter starts a new word too, as in AryOfficial
    return bool(TAKKU_LIKE.search(flat) or ARY_LIKE.fullmatch(flat) or any(ARY_WORD.fullmatch(w) for w in words))


def may_have(name, p=None, u=None):
    """Nobody else may look like Takku or Ary. Their own two names can be taken as long as the admin panel belongs to nobody, and after that only by themselves. p, u: the player who would like the name, when there is one already."""
    his = BOSSES.get(name_key(name))
    if his and not db(['GET', 'A:who:' + his])[0] or not his and not like_us(name): return
    me = whose(p, u) if u else None
    if not me or his and his != me: raise Oops('name', 'This looks too much like Takku or Ary, who made this game. Please choose another name.')


def fits(u, pid, secret):
    """Is this the code of a device that is logged in? hash: the first device, in: the others."""
    if not u or not isinstance(secret, str) or not 0 < len(secret) <= 40: return False
    d = digest(secret); return hmac.compare_digest(u['hash'], d) or d[:32] in u.get('in', ()) or d in (db(['LRANGE', 'h:' + pid, 0, CODES - 1])[0] or [])


def banned(u):
    """The ban of this player, when there is one that has not ended yet."""
    x = (u or {}).get('ban'); return x if x and x['until'] > now() else None


def no_ban(u):
    x = banned(u)
    if x:
        s = math.ceil(x['until'] - now()); n, unit = next((math.ceil(s / k), w) for k, w in ((86400, 'day'), (3600, 'hour'), (60, 'minute')) if s > k or k == 60)
        raise Oops('ban', 'This ID is banned for %d more %s%s.' % (n, unit, '' if n == 1 else 's') + (' Reason: ' + x['why'] if x['why'] else ''), 403, secs=s, why=x['why'])


NO = 'This ID and code do not belong together.'


def let_in(b, u):
    """Only a device that is logged in gets further, and nobody while they are banned, only logging out works even then. u: the player as stored."""
    if not fits(u, b['id'], b.get('secret')): forget(b); add_up('miss', _call.ip, MISS[1]); raise Oops('auth', NO, 401)
    came_in(b)
    if _call.op != 'out': no_ban(u)


def still(b, p):
    """Once more, now that nobody else can change this player: is this device still logged in? While it waited for its turn it can have been logged out or banned. Gives the player the way they are now."""
    u = load(db(['GET', 'u:' + p])[0])
    if not fits(u, p, b.get('secret')): forget(b); raise Oops('auth', NO, 401)
    no_ban(u); return u


def forget(b):
    _call.who = ''
    with _gate: _count.pop(('in', device(b)), None)


def known(b):
    """Was this very device let in here a moment ago? Then everything may be asked in one go. Its code is looked at every time all the same. A stranger may only try so often from one address, and hardly ever when the share of the strangers there is used up. Not never, because it can be a player this copy of the program has not seen yet."""
    if not is_id(b.get('id')): raise Oops('auth', NO, 401)
    if so_many('in', device(b)): return True
    if so_many('miss', _call.ip) >= (FEW if empty() else MISS[0]): raise slow()
    return False


def signed(b, *more, also=()):
    """The signed in player, and the answers to any more questions for the database. more: a command and the start of a key, or a whole command as a list. also: whole keys, their values come last. A stranger is looked at first, so a made up ID costs one command and not all of them."""
    inside, pid = known(b), b['id']; rest = [m if isinstance(m, list) else [m[0], m[1] + pid] for m in more if m[0] != 'GET']
    one, *got = db(['MGET', 'u:' + pid, *[m[1] + pid for m in more if m[0] == 'GET'], *also], *(rest if inside else [])); u = load(one[0]); let_in(b, u)          # all the GETs count as one command
    got = iter(got if inside or not rest else db(*rest)); one = iter(one[1:]); u['id'] = pid; return [u] + [next(one if m[0] == 'GET' else got) for m in more] + list(one)


def is_id(v): return isinstance(v, str) and bool(re.fullmatch('[%s]{6}' % ABC, v))


def who(b): u, save = signed(b, ('GET', 's:')); return u, load(save)


def level(save):
    """The player's level, worked out from the XP in the save."""
    x = (save or {}).get('x'); xp = x.get('xp') if isinstance(x, dict) else 0; xp = xp if isinstance(xp, (int, float)) and not isinstance(xp, bool) else 0; n = 1
    while n < XP_MAX and xp >= n * XP_BASE + XP_STEP * (n + 1) * n / 2: n += 1
    return n


def seen(pid, save): return ['SET', 'a:' + pid, dump([int(now()), level(save)])]


@contextlib.contextmanager
def alone(p, tries=1):
    """Nobody else changes this player in the meantime. Whoever comes second is told to try again."""
    for i in range(tries):
        if i: time.sleep(0.4)
        if db(['SET', 'k:' + p, 1, 'NX', 'EX', HOLD])[0]: break
    else: raise busy()
    try: yield
    finally: db(['DEL', 'k:' + p])


def busy(): return Oops('busy', 'Please try again.', 503)


_tidy = [None, set()]          # which database, and which of the jobs that are done once are known to be done there


def tidied(key):
    """Asked only once, because these jobs never have to be done again."""
    if _tidy[0] is not _db: _tidy[:] = [_db, set()]
    if key not in _tidy[1] and db(['GET', key])[0]: _tidy[1].add(key)
    return key in _tidy[1]


def old_names():
    """Once: players from before names were unique get theirs written down, the oldest player first."""
    if tidied('names:done'): return
    cur, L = '0', []
    while True:
        cur, ks = db(['SCAN', cur, 'MATCH', 'u:*', 'COUNT', 500])[0]
        if ks: L += [(u.get('at', 0), k[2:], u['name']) for k, u in zip(ks, map(load, db(['MGET', *ks])[0])) if u]
        if str(cur) == '0': break
    if L: db(*[['SET', name_key(n), p, 'NX'] for _, p, n in sorted(L)])
    db(['SET', 'names:done', 1])


FIND = 'names:find'


def find_keys(name, p):
    """Where a name can be found in the search: from its start, and from every word in it."""
    L = [w for w in re.split(r"[ _'.-]+", name) if w]; return sorted({k + '|' + p for k in (name_key(' '.join(L[i:]))[2:] for i in range(len(L))) if k})


def listed(name, p): return ['ZADD', FIND, *[x for k in find_keys(name, p) for x in (0, k)]]
def unlisted(name, p): return ['ZREM', FIND, *find_keys(name, p)]


def ideas(name):
    """Names like the one that is taken, which are still free."""
    if like_us(name): return []
    L = [name[:12].strip() + str(n) for n in random.sample(range(10, 100), 6)]; return [n for n, p in zip(L, db(['MGET', *map(name_key, L)])[0]) if not p][:3]


def taken(name): return Oops('taken', 'Somebody already has this name.', 409, ideas=ideas(name))


def check_save(s):
    if s is None: return None
    if not isinstance(s, dict) or s.get('v') != 1 or not isinstance(s.get('rev'), int) or not 0 <= s['rev'] <= 10 ** 9 or len(dump(s)) > MAX_SAVE: raise Oops('save', 'This save looks broken.')
    return s


# ---------- the rules of the game ----------
# The server keeps every player's game. The phone plays on at once by the same rules (js/rules.js) and tells the server what was done. The server then does it again here, with its own clock and its own luck,
# so changing the game on a phone changes nothing that counts. q holds luck that is already decided: the next nest eggs, who is in the next eggs of each rarity, the next chests, and the next tickets for the daily wheel. The phone gets it too, so no egg has to wait for the internet.
# Whoever changes a rule or a number here changes it in js/rules.js or js/config.js too. tools/check_server.py compares the numbers, tools/check_rules.py lets both sides play the same games.
GAME = {
    'nestSize': 3, 'nestHours': 2, 'eggsPerDay': 15, 'nestGuarantee': 25, 'nestOdds': {'common': 50000, 'uncommon': 28000, 'rare': 15000, 'epic': 5500, 'legendary': 1400, 'mythic': 99, 'special': 1},
    'play': {'kaudi': 50, 'chest': 0.15, 'winsPerDay': 9, 'warmMinutes': 20, 'most': 60}, 'duel': {'winsPerDay': 3, 'kaudi': 100, 'most': 30},
    'eggPrice': {'common': 500, 'uncommon': 1000, 'rare': 2500, 'epic': 6000, 'legendary': 15000, 'mythic': 40000}, 'specialHearts': 90,
    'player': {'kaudi': 50, 'unlock': {'duels': 3, 'wheel': 4, 'online': 5, 'guest': 8, 'shop': 10, 'clothes': 25},
        'xp': {'egg': {'common': 10, 'uncommon': 15, 'rare': 20, 'epic': 30, 'legendary': 50, 'mythic': 100, 'special': 200}, 'fresh': 10, 'game': 10, 'duel': 20, 'online': 10, 'tried': 5, 'fun': 2, 'mission': 15, 'gift': 10, 'guest': 40}},
    'wage': {'common': 2, 'uncommon': 3, 'rare': 5, 'epic': 8, 'legendary': 12, 'mythic': 20, 'special': 30}, 'friendBonus': 0.2, 'tillHours': 8, 'weekDays': 5, 'weekGems': 2, 'weekHearts': 2, 'pageGems': 5,
    'crumbs': {'common': 1, 'uncommon': 2, 'rare': 5, 'epic': 15, 'legendary': 40, 'mythic': 100, 'special': 500}, 'makeCost': {'common': 5, 'uncommon': 10, 'rare': 25, 'epic': 75, 'legendary': 200, 'mythic': 500},
    'level': {'max': 10, 'step': {'common': 1, 'uncommon': 2, 'rare': 3, 'epic': 4, 'legendary': 6, 'mythic': 9, 'special': 10}}, 'guestCrumbs': 15,
    'gifts': [{'kaudi': 150}, {'egg': 'common'}, {'kaudi': 250}, {'egg': 'uncommon'}, {'gems': 1, 'hearts': 1}, {'egg': 'rare'}, {'egg': 'epic'}],
    'wheel': {'hours': 24, 'prizes': [{'w': 25000, 'kaudi': 100}, {'w': 8000, 'egg': 'rare'}, {'w': 17000, 'crumbs': 5}, {'w': 8000, 'kaudi': 500}, {'w': 20000, 'kaudi': 200}, {'w': 5000, 'gems': 1, 'hearts': 1}, {'w': 14000, 'egg': 'uncommon'},
        {'w': 1900, 'egg': 'epic', 'gold': True}, {'w': 1000, 'egg': 'legendary', 'gold': True}, {'w': 99, 'egg': 'mythic', 'gold': True}, {'w': 1, 'egg': 'special', 'gold': True}]},
    'missions': [{'id': 'open3', 'what': 'opens', 'goal': 3, 'kaudi': 150}, {'id': 'win5', 'what': 'wins', 'goal': 5, 'kaudi': 200}, {'id': 'kinds2', 'what': 'kinds', 'goal': 2, 'kaudi': 250}], 'missionBonusCrumbs': 5,
    'chest': {'kind': {'kaudi': 70, 'egg': 30}, 'kaudi': [100, 300], 'egg': {'common': 55, 'uncommon': 30, 'rare': 15}}}
GAMES = ('beat', 'order', 'quiz', 'pairs', 'pattern')
PIECES = {'shellcap': ('hat', 300, 'head', True), 'friedegg': ('hat', 600, 'head', False), 'chick': ('hat', 1500, 'head', False), 'yolk': ('face', 300, '', False), 'heart': ('face', 600, '', False), 'star': ('face', 1500, '', False),
    'cape': ('back', 1000, 'green', False), 'pack': ('back', 2500, '', False), 'wings': ('back', 6000, 'wings', False), 'shellsuit': ('suit', 1200, '', False), 'foilsuit': ('suit', 4000, '', False), 'goldsuit': ('suit', 12000, '', False)}          # place, price, tag, free with three characters
GUESTS = {          # what they leave behind, how many to bring, the tag on clothes that helps, are best friends wanted, and who fits
    'g_fedora': ('hats', 2, 'head', False, ('dotty', 'baku', 'kiri', 'jory', 'marlo', 'orla', 'vesper', 'kaelen')), 'g_salt': ('fish', 2, '', False, ('mossle', 'kiri', 'marlo', 'koralu', 'tidarion')),
    'g_fluff': ('rug', 2, '', False, ('nibbin', 'tuffle', 'fennix', 'koralu', 'prismew', 'leovar', 'draqo', 'unara', 'nyxarion', 'kitsuro', 'aurelia')), 'g_fern': ('plant', 2, 'green', False, ('mossle', 'pebblo', 'zinnia', 'sena', 'kiri', 'ary')),
    'g_postie': ('photo', 2, '', True, ()), 'g_tinker': ('clock', 2, '', False, ('baku', 'jory', 'marlo', 'sena', 'orla', 'vesper', 'bron', 'solara', 'seraphine', 'kaelen')),
    'g_luma': ('lights', 2, '', False, ('jory', 'fennix', 'glimmoth', 'orla', 'solara', 'kitsuro', 'aurelia', 'draqo')), 'g_breeze': ('butterflies', 2, 'wings', False, ('glimmoth', 'draqo', 'unara', 'aurelia', 'nyxarion', 'seraphine'))}
HOUR, DAY, PLACES, QUICK, QUICK_DUEL, NETS = 3600000, 86400000, 5, 2000, 1500, 20          # in thousandths of a second: QUICK is the least time between two won games, NETS how many online duels a save remembers so none counts twice. Of the older ones the referee knows it, see how_it_ended()
AHEAD, NESTS, CHESTS, SPINS, TICKETS = {'common': 12, 'uncommon': 8, 'rare': 8, 'epic': 4, 'legendary': 3, 'mythic': 3, 'special': 2}, 9, 12, 3, 100000          # how much luck is decided in advance, and how many tickets there are for the daily wheel
SLACK, ACTS_MOST, LOGS = 10000, 200, (12, 144)    # how far a phone's clock may be ahead, most things told at once, and how many lists are remembered: of one phone, and of all. Every window has a list of its own, and the first three letters of its name are for the phone. So one that is opened often never makes me forget another one, and nothing is ever done twice
OLD_UNTIL = 1799971200                            # 15 January 2027. Until then a phone that has not been opened since version 36 may still bring its own last save once
XPS, WARM, TILL = GAME['player']['xp'], GAME['nestHours'] * HOUR, GAME['tillHours'] * HOUR


def ms(): return int(now() * 1000)
def day_no(d, t): return (t + d['p']['z'] * 60000) // DAY
def day_text(n): return time.strftime('%Y-%m-%d', time.gmtime(n * 86400))
def day_key(d, t): return day_text(day_no(d, t))          # days change at midnight where the player lives
def week_key(d, t): n = day_no(d, t); return day_text(n - (n + 3) % 7)          # the Monday of that week
def opened(d, t): return d['p']['opened'] if d['p']['day'] >= day_key(d, t) else 0
def so_far(d, t, what): return d['x'][what] if d['x']['mDay'] >= day_key(d, t) else 0
def is_open(d, part): return part in d['x']['open'] or level(d) >= GAME['player']['unlock'][part]
def word(a, k): return a[k] if isinstance(a.get(k), str) else ''
def pal_of(i): return next((q for p in PALS.values() if i in p for q in p if q != i), None)
def add_xp(d, n): was = level(d); d['x']['xp'] += n; d['w']['kaudi'] += (level(d) - was) * GAME['player']['kaudi']


def weighted(w):
    n = secrets.randbelow(sum(w.values()))
    for k, v in w.items():
        if n < v: return k
        n -= v


def nest_egg(p):
    """pity: how many in a row were below Epic. It counts along with the eggs that are decided in advance."""
    r = weighted(GAME['nestOdds']); p['pity'] += 1; good = STARS[r] >= STARS['epic']
    if p['pity'] >= GAME['nestGuarantee'] and not good: r, good = 'epic', True
    if good: p['pity'] = 0
    return r


def chest():
    """0 for no chest, 100 and more for so much Kaudi, 1 to 3 for an egg."""
    c = GAME['chest']
    if secrets.randbelow(10000) >= GAME['play']['chest'] * 10000: return 0
    if weighted(c['kind']) == 'kaudi': return c['kaudi'][0] + secrets.randbelow(c['kaudi'][1] - c['kaudi'][0] + 1)
    return 1 + list(c['egg']).index(weighted(c['egg']))


def hearts(d): d['w'].setdefault('hearts', d['w']['gems'])          # games from before version 39 have no Hearts yet. Once they get as many as they have Gems, and the Gems stay. Hearts only come from playing: nothing that can be bought or given away may ever turn into them


def fill(d):
    hearts(d); q = d['q']
    while len(q['n']) < NESTS: q['n'].append(nest_egg(d['p']))
    for r, n in AHEAD.items(): L = q['in'].setdefault(r, []); L += [secrets.randbelow(60) for _ in range(n - len(L))]          # 60 can be shared fairly by 1 to 6 characters
    while len(q['h']) < CHESTS: q['h'].append(chest())
    W = q.setdefault('w', []); W += [secrets.randbelow(TICKETS) for _ in range(SPINS - len(W))]          # games from before version 39 have none yet


def prize(n):
    """What a ticket for the daily wheel wins. The number, from 0 to 99999, is also the place where the wheel stops."""
    for g in GAME['wheel']['prizes']:
        if n < g['w']: return g
        n -= g['w']


def arrive(d, t):
    """Lets every nest egg arrive that is due by now."""
    p, q = d['p'], d['q']['n']
    if len(p['nest']) < GAME['nestSize']:
        if not p['nextAt'] or p['nextAt'] > t + WARM: p['nextAt'] = t + WARM
        while len(p['nest']) < GAME['nestSize'] and t >= p['nextAt'] and q: p['nest'].append(q.pop(0)); p['nextAt'] += WARM
    if len(p['nest']) >= GAME['nestSize']: p['nextAt'] = 0


def pay(jobs): return sum(GAME['wage'][CARDS[i][0]] * (100 + (round(GAME['friendBonus'] * 100) if pal_of(i) in jobs else 0)) for i in jobs if i)          # what the team earns in an hour, in hundredths of a Kaudi


def settle(d, t):
    """Counts what the café earned since last time, so call it before anyone changes jobs."""
    c = d['c']; w, dt = pay(c['jobs']), max(0, min(t - c['at'], TILL - c['ms'])); c['at'] = t
    if w: c['sum'] += w * dt // 100; c['ms'] += dt


def hire(d, i, t):
    jobs = d['c']['jobs']
    if None in jobs and i not in jobs: settle(d, t); jobs[jobs.index(None)] = i


def pages(d):
    for r in STARS:
        if r != 'special' and r not in d['x']['pages'] and all(d['found'].get(i) for i in CARDS if CARDS[i][0] == r): d['x']['pages'].append(r); d['w']['gems'] += GAME['pageGems']


def tally(d, what, t, game=''):
    """Counts an opened egg or a won game, with everything that hangs on it: XP, the days of the week and the missions."""
    x, w, day, wk = d['x'], d['w'], day_key(d, t), week_key(d, t)
    if day > x['mDay']: x.update(mDay=day, opens=0, wins=0, duels=0, kinds=[], done=[])
    if day > x['wLast']:
        if x['week'] != wk: x['week'], x['wDays'] = wk, 0
        x['wLast'] = day; x['wDays'] += 1
        if x['wDays'] == GAME['weekDays']: w['gems'] += GAME['weekGems']; w['hearts'] += GAME['weekHearts']
    x[what] += 1
    if what != 'opens': c = GAME['play' if what == 'wins' else 'duel']; add_xp(d, 0 if x[what] > c['most'] else XPS['fun'] if x[what] > c['winsPerDay'] else XPS['game' if what == 'wins' else 'duel'])
    if game and game not in x['kinds']: x['kinds'].append(game)
    for m in GAME['missions']:
        if m['id'] not in x['done'] and (len(x['kinds']) if m['what'] == 'kinds' else x[m['what']]) >= m['goal']: x['done'].append(m['id']); w['kaudi'] += m['kaudi']; add_xp(d, XPS['mission'])
    if 'all' not in x['done'] and all(m['id'] in x['done'] for m in GAME['missions']): x['done'].append('all'); x['crumbs'] += GAME['missionBonusCrumbs']


def inside(d, r, luck, nest, tour):
    """Who is in this egg. The story of the first three eggs chooses the first and the third, and nobody comes twice in it."""
    all_ = [i for i in CARDS if CARDS[i][0] == r]; miss = [i for i in all_ if not d['found'].get(i)]; g = d['x']['g']; L = []
    if tour and nest and g == 0: L = [i for i in miss if i in PALS['biscuits']]
    elif tour and nest and g == 4: L = [i for i in miss if d['found'].get(pal_of(i))]
    L = L or ((r == 'special' or tour) and miss) or all_; return L[luck % len(L)]


# Everything a player can do. Each one gives True, or False when it is not allowed, and then nothing has changed. d: the save, a: what the phone says, t: when
def do_open(d, a, t):
    p, x, inv, nest = d['p'], d['x'], d['inv'], bool(a.get('n')); r = (p['nest'] or [''])[0] if nest else word(a, 'r')
    if r not in STARS or not nest and inv.get(r, 0) < 1 or opened(d, t) >= GAME['eggsPerDay'] or not d['q']['in'].get(r): return False
    tour = x['g'] < 9 and x['g'] % 2 == 0; i = inside(d, r, d['q']['in'][r].pop(0), nest, tour); had = d['found'].get(i, 0)
    if had: x['crumbs'] += GAME['crumbs'][r]
    add_xp(d, XPS['egg'][r] + (0 if had else XPS['fresh'])); p['opened'] = opened(d, t) + 1; p['day'] = max(p['day'], day_key(d, t))
    if nest: p['nest'].pop(0); arrive(d, t)
    else: inv[r] -= 1
    d['found'][i] = had + 1
    if not had: hire(d, i, t)
    tally(d, 'opens', t); pages(d)
    if tour: x['g'] += 1
    return True


def do_win(d, a, t):
    x, p, w, g = d['x'], d['p'], d['w'], word(a, 'g')
    if g not in GAMES or t < x['wAt'] + QUICK: return False
    x['wAt'] = t
    if so_far(d, t, 'wins') < GAME['play']['winsPerDay']:
        w['kaudi'] += GAME['play']['kaudi']
        if p['nextAt']: p['nextAt'] -= GAME['play']['warmMinutes'] * 60000; arrive(d, t)
        h = d['q']['h'].pop(0) if d['q']['h'] else 0
        if h >= 100: w['kaudi'] += h
        elif h: r = list(GAME['chest']['egg'])[h - 1]; d['inv'][r] = d['inv'].get(r, 0) + 1
    tally(d, 'wins', t, g); return True


def duel_won(d, t):
    if so_far(d, t, 'duels') < GAME['duel']['winsPerDay']: d['w']['kaudi'] += GAME['duel']['kaudi']
    tally(d, 'duels', t)


def do_vis(d, a, t):
    if not is_open(d, 'duels') or len(d['found']) < 3 or t < d['x']['dAt'] + QUICK_DUEL: return False
    d['x']['dAt'] = t; duel_won(d, t); return True


def do_net(d, a, t):
    """A duel against a real player. end is what the referee says, never what the phone says."""
    x, k, end = d['x'], word(a, 'd'), a.get('end')
    if not k or k in x['nets'] or end not in ('won', 'lost', 'left'): return False
    x['nets'] = (x['nets'] + [k])[-NETS:]
    if end == 'won':
        if so_far(d, t, 'duels') < GAME['duel']['most']: add_xp(d, XPS['online'])
        duel_won(d, t)
    elif end == 'lost': add_xp(d, XPS['tried'])
    return True


def do_coll(d, a, t):
    c = d['c']; settle(d, t); n = c['sum'] // HOUR
    if n < 1: return False
    d['w']['kaudi'] += n; c['sum'] -= n * HOUR; c['ms'] = 0; return True


def do_jobs(d, a, t):
    L = a.get('l')
    if not isinstance(L, list) or len(L) != PLACES or any(i is not None and not (isinstance(i, str) and d['found'].get(i)) for i in L) or len(set(filter(None, L))) != len(list(filter(None, L))): return False
    settle(d, t); d['c']['jobs'] = L[:]; return True


def do_pals(d, a, t):
    k = word(a, 'id')
    if k not in PALS or k in d['x']['friends'] or not all(i in d['c']['jobs'] for i in PALS[k]): return False
    d['x']['friends'].append(k); return True


def do_gift(d, a, t):
    x, day = d['x'], day_key(d, t)
    if day <= x['giftDay']: return False
    g = GAME['gifts'][x['gift'] % len(GAME['gifts'])]; x['gift'] += 1; x['giftDay'] = day; add_xp(d, XPS['gift'])
    if 'egg' in g: d['inv'][g['egg']] = d['inv'].get(g['egg'], 0) + 1
    else:
        for k in g: d['w'][k] += g[k]
    return True


def do_spin(d, a, t):
    """The daily wheel. The ticket was drawn here before, so nobody can choose."""
    x, L, last = d['x'], d['q'].get('w'), d['x'].get('spin')
    if not is_open(d, 'wheel') or not L or last and t < last + GAME['wheel']['hours'] * HOUR: return False
    g = prize(L.pop(0)); x['spin'] = t
    if 'egg' in g: d['inv'][g['egg']] = d['inv'].get(g['egg'], 0) + 1
    elif 'crumbs' in g: x['crumbs'] += g['crumbs']
    else:
        for k in ('kaudi', 'gems', 'hearts'): d['w'][k] += g.get(k, 0)
    return True


def do_buy(d, a, t):
    r, w = word(a, 'r'), d['w']; k, n = ('hearts', GAME['specialHearts']) if r == 'special' else ('kaudi', GAME['eggPrice'].get(r))
    if not n or w[k] < n or not is_open(d, 'shop'): return False
    w[k] -= n; d['inv'][r] = d['inv'].get(r, 0) + 1; return True


def do_piece(d, a, t):
    i = word(a, 'id')
    if i not in PIECES or i in d['x']['own'] or not is_open(d, 'clothes'): return False
    n = 0 if PIECES[i][3] and len(d['found']) >= 3 else PIECES[i][1]
    if d['w']['kaudi'] < n: return False
    d['w']['kaudi'] -= n; d['x']['own'].append(i); return True


def do_wear(d, a, t):
    i, slot, k, x = word(a, 'id'), word(a, 's'), word(a, 'p'), d['x']
    if not d['found'].get(i) or slot not in ('hat', 'face', 'back', 'suit') or k and (k not in x['own'] or PIECES[k][0] != slot): return False
    w = {s: v for s, v in x['wear'].get(i, {}).items() if s != slot}
    if k: w[slot] = k
    x['wear'].pop(i, None)
    if w: x['wear'][i] = w
    return True


def do_up(d, a, t):
    i, x = word(a, 'id'), d['x']; n = x['lv'].get(i, 1)
    if not d['found'].get(i) or n >= GAME['level']['max']: return False
    cost = n * GAME['level']['step'][CARDS[i][0]]
    if x['crumbs'] < cost: return False
    x['crumbs'] -= cost; x['lv'][i] = n + 1; return True


def do_make(d, a, t):
    i = word(a, 'id'); cost = GAME['makeCost'].get(CARDS[i][0]) if i in CARDS else None
    if not cost or d['found'].get(i) or d['x']['crumbs'] < cost: return False
    d['x']['crumbs'] -= cost; d['found'][i] = 1; hire(d, i, t); pages(d); return True


def do_host(d, a, t):
    """This week's guest is at the door. The phone picks one the player can nearly answer, but never one who already left something, unless all have."""
    x, v, wk = d['x'], word(a, 'v'), week_key(d, t)
    if v not in GUESTS or x['g'] < 9 or not is_open(d, 'guest') or len(d['found']) < 3 or x['vId'] and wk <= x['vSeen'] or GUESTS[v][0] in x['deco'] and any(g[0] not in x['deco'] for g in GUESTS.values()): return False
    x['vId'], x['vSeen'] = v, wk; return True


def do_guest(d, a, t):
    x, L, wk = d['x'], a.get('l'), week_key(d, t)
    if not isinstance(L, list) or not all(isinstance(i, str) and d['found'].get(i) for i in L) or not x['vId'] or x['vSeen'] < wk or x['vDone'] >= wk: return False
    deco, need, tag, pals, ok = GUESTS[x['vId']]
    if len(L) != need or len(set(L)) != need or not (any(all(i in L for i in p) for p in PALS.values()) if pals else all(i in ok or tag and any(PIECES[k][2] == tag for k in x['wear'].get(i, {}).values()) for i in L)): return False
    x['vDone'] = wk; add_xp(d, XPS['guest'])
    if deco in x['deco']: x['crumbs'] += GAME['guestCrumbs']
    else: x['deco'].append(deco)
    return True


def do_step(d, a, t):
    """The tutorial only ever goes forward."""
    g = a.get('g')
    if type(g) is not int or not d['x']['g'] < g <= 9: return False
    d['x']['g'] = g; return True


def do_back(d, a, t):
    """Unless somebody left it too early: then it goes on where it stopped (g: the step, if the phone still knows it, otherwise the scene before the next egg). Only while its three eggs are still there, so nobody gets more out of it than the others."""
    n = sum(d['found'].values())
    if d['x']['g'] != 9 or n > 2 or len(d['p']['nest']) + sum(d['inv'].values()) < 3 - n or n and not any(d['c']['jobs']): return False
    d['x']['g'] = 2 * n if a.get('g') == 2 * n else max(0, 2 * n - 1); return True


def do_team(d, a, t):
    L = a.get('l')
    if not isinstance(L, list) or len(L) != 3 or not all(isinstance(i, str) and d['found'].get(i) for i in L) or len(set(L)) != 3: return False
    d['x']['team'] = L[:]; return True


def do_seen(d, a, t):
    n = a.get('n')
    if type(n) is not int or not d['x']['seen'] < n <= level(d): return False
    d['x']['seen'] = n; return True


def do_tz(d, a, t):
    """Where the player lives, in minutes. A day that was already used never comes back, so travelling gives nothing."""
    z = a.get('z')
    if type(z) is not int or not -720 <= z <= 840 or z == d['p']['z']: return False
    d['p']['z'] = z; return True


DO = {k[3:]: f for k, f in list(globals().items()) if k.startswith('do_')}


def run(d, a, t):
    p = d['p']; t = max(t, p['t']); arrive(d, t); f = DO.get(word(a, 'a')); ok = bool(f and f(d, a, t))
    if ok: p['t'] = t
    return ok


def receive(d, g, t, keep=()):
    """A present from Ary and Takku or from a friend moves into the save. keep: the presents that are still open for everybody. The save never forgets those, or somebody could open one twice after many others."""
    d['w']['kaudi'] += num(g.get('kaudi')); d['w']['gems'] += num(g.get('gems')); i, k = g.get('char'), g.get('piece')
    for r, n in (g.get('eggs') or {}).items():
        if r in STARS: d['inv'][r] = d['inv'].get(r, 0) + num(n)
    if i in CARDS:
        had = d['found'].get(i, 0); d['found'][i] = had + 1
        if had: d['x']['crumbs'] += GAME['crumbs'][CARDS[i][0]]
        else: hire(d, i, t)
    if k in PIECES:
        if k in d['x']['own']: d['w']['kaudi'] += PIECES[k][1]
        else: d['x']['own'].append(k)
    L = d['x']['got'] + [g['id']]; d['x']['got'] = [i for n, i in enumerate(L) if n >= len(L) - 60 or i in keep]; pages(d)


def moves_out(d, i='', k=''):
    """A character or a piece of clothing was given away, so nobody works, plays or dresses with it any more. Settle the café first."""
    x = d['x']
    if i: d['c']['jobs'] = [None if j == i else j for j in d['c']['jobs']]; x['team'] = [j for j in x['team'] if j != i]; x['lv'].pop(i, None); x['wear'].pop(i, None)
    if k: x['wear'] = {j: w for j, w in ((j, {s: v for s, v in w.items() if v != k}) for j, w in x['wear'].items()) if w}


def blank(p, t):
    return {'v': 1, 'rev': 1, 'uid': p, 'inv': {'common': 0, 'uncommon': 0, 'rare': 0}, 'w': {'kaudi': 0, 'gems': 0, 'hearts': 0},
        'x': {'crumbs': 0, 'gift': 0, 'giftDay': '', 'mDay': '', 'opens': 0, 'wins': 0, 'kinds': [], 'done': [], 'week': '', 'wLast': '', 'wDays': 0, 'pages': [], 'duels': 0, 'team': [], 'friends': [], 'lv': {}, 'own': [], 'wear': {}, 'deco': [],
            'vId': '', 'vSeen': '', 'vDone': '', 'xp': 0, 'seen': 1, 'open': [], 'got': [], 'g': 0, 'wAt': 0, 'dAt': 0, 'nets': [], 'spin': 0},
        'c': {'jobs': [None] * PLACES, 'at': t, 'ms': 0, 'sum': 0}, 'found': {}, 'p': {'day': '', 'opened': 0, 'nest': [], 'nextAt': 0, 'pity': 0, 'z': 330, 't': t}, 'q': {'n': [], 'in': {}, 'h': [], 'w': []}, 'logs': {}}          # z: minutes ahead of London, 330 is India. t: when something last happened. logs: how much of each phone's list is done


def new_game(p, t):
    """The first egg is a friendly Common, the second is never Common so its foil changes colour, and the third holds the best friend of the first."""
    d = blank(p, t); _, b, _ = (nest_egg(d['p']) for _ in range(3)); d['p']['nest'] = ['common', 'uncommon' if b == 'common' else b, 'common']; fill(d); return d


def take_over(s, p, t):
    """Once for every player from before version 37, when the phones kept the books. Their game goes on as it was, only nonsense is left out."""
    d = blank(p, t); part = lambda k: s[k] if isinstance(s.get(k), dict) else {}; pick = lambda v, ok: [i for i in dict.fromkeys(i for i in v if isinstance(i, str)) if i in ok] if isinstance(v, list) else []; last = day_key(d, t)
    day = lambda v: min(v, last) if isinstance(v, str) and re.fullmatch(r'\d{4}-\d\d-\d\d', v) else ''; inv, w, x, c, q, f = (part(k) for k in ('inv', 'w', 'x', 'c', 'p', 'found')); X, C, P = d['x'], d['c'], d['p']
    d['rev'] = s['rev']; g = num(w.get('gems'), 0, 10 ** 6); d['w'] = {'kaudi': num(w.get('kaudi')), 'gems': g, 'hearts': g}; d['inv'].update({r: num(inv[r], 0, 999) for r in STARS if r in inv}); d['found'] = F = {i: num(f.get(i), 0, 9999) for i in CARDS if num(f.get(i), 0, 9999)}
    X.update({k: num(x.get(k), 0, 10 ** 7) for k in ('crumbs', 'gift', 'opens', 'wins', 'duels')}, **{k: day(x.get(k)) for k in ('giftDay', 'mDay', 'week', 'wLast', 'vSeen', 'vDone')}); X['wDays'] = num(x.get('wDays'), 0, 7)
    X['kinds'], X['done'], X['pages'], X['friends'], X['own'], X['deco'] = pick(x.get('kinds'), GAMES), pick(x.get('done'), [m['id'] for m in GAME['missions']] + ['all']), pick(x.get('pages'), STARS), pick(x.get('friends'), PALS), pick(x.get('own'), PIECES), pick(x.get('deco'), [g[0] for g in GUESTS.values()])
    X['team'] = pick(x.get('team'), F)[:3]; X['open'] = pick(x.get('open'), GAME['player']['unlock']); X['vId'] = x['vId'] if isinstance(x.get('vId'), str) and x['vId'] in GUESTS else ''; X['got'] = [i for i in x['got'] if isinstance(i, str) and re.fullmatch('[%s]{8}' % ABC, i)][-60:] if isinstance(x.get('got'), list) else []
    lv, wear = (x[k] if isinstance(x.get(k), dict) else {} for k in ('lv', 'wear')); X['lv'] = {i: num(lv.get(i), 1, GAME['level']['max']) for i in F if num(lv.get(i), 1, GAME['level']['max']) > 1}
    X['wear'] = {i: k for i, k in ((i, {s_: v for s_, v in wear[i].items() if isinstance(v, str) and v in X['own'] and PIECES[v][0] == s_}) for i in F if isinstance(wear.get(i), dict)) if k}
    if isinstance(x.get('xp'), (int, float)): X['xp'] = num(x['xp'], 0, 10 ** 7)
    else: X['xp'] = sum(n * XPS['egg'][CARDS[i][0]] + XPS['fresh'] for i, n in F.items()); X['open'] = ['duels', 'guest', 'shop'] + (['clothes'] if X['own'] else []) if F else []
    if not x: X['crumbs'] = sum((n - 1) * GAME['crumbs'][CARDS[i][0]] for i, n in F.items())
    X['seen'] = max(1, min(num(x.get('seen'), 1, XP_MAX) if 'seen' in x else XP_MAX, level(d))); X['g'] = num(x['g'], 0, 9) if isinstance(x.get('g'), (int, float)) else 9 if F else 0
    jobs = c['jobs'] if isinstance(c.get('jobs'), list) else list(F)[::-1]; used = set(); C['jobs'] = [i if isinstance(i, str) and i in F and not (i in used or used.add(i)) else None for i in (jobs + [None] * PLACES)[:PLACES]]
    if c: C['at'] = num(c.get('at'), 0, t); C['ms'] = num(c.get('ms'), 0, TILL); C['sum'] = min(num(c.get('sum'), 0, 10 ** 13), C['ms'] * 144)
    P.update(day=day(q.get('day')), opened=num(q.get('opened'), 0, 99), nest=[r for r in q['nest'] if isinstance(r, str) and r in STARS][:GAME['nestSize']] if isinstance(q.get('nest'), list) else ['common', 'uncommon', 'common'], nextAt=num(q.get('nextAt'), 0, 4 * 10 ** 12), pity=num(q.get('pity'), 0, GAME['nestGuarantee']), t=C['at'])
    fill(d); return d


def books(p, save, old):
    """The first game the server keeps itself. old: the last save on the phone, when that is newer. After OLD_UNTIL only what is already here counts."""
    try: old = check_save(old) if now() < OLD_UNTIL else None
    except Oops: old = None
    best = old if old and (not save or old['rev'] > save['rev']) else save; t = ms(); d = take_over(best, p, t) if best else new_game(p, t); arrive(d, t); return d


def change(p, fn=None, b=None, check=False):
    """Changes the game of a player, one change at a time. fn gets the save, and may give more commands for the database. check: b comes from a known device and is only looked at here, together with the lock. That saves a command, but strangers must never get this far, or they could keep the game busy."""
    took, (raw, u, was) = db(['SET', 'k:' + p, 1, 'NX', 'EX', HOLD], ['MGET', 's:' + p, 'u:' + p, 'a:' + p])
    if not took: raise busy()
    try:
        if check: let_in(b, load(u))
        if not u: raise Oops('auth', NO, 401)
        d = load(raw); d = d if d and 'q' in d else books(p, d, (b or {}).get('old')); fill(d); more = fn(d) if fn else None; d['rev'] += 1
        db(['MSET', 's:' + p, dump(d), *seen(p, d)[1:]], *played(p, was), *(more or []), ['DEL', 'k:' + p]); return d
    except BaseException: db(['DEL', 'k:' + p]); raise


def kept(p, save, b):
    """The save a game gets when it comes in. A game from before version 37 still brings its own, and one from before version 39 gets its first tickets for the daily wheel and its Hearts."""
    return save if save and 'w' in (save.get('q') or {}) and 'hearts' in save['w'] or b.get('kit') != 3 and now() < OLD_UNTIL else change(p, None, b)


def op_play(b, ip):
    """What the player did since last time, in order. at: how many things on this phone's list came before these. When an answer got lost the phone tells the same again, and what is already done is left out."""
    inside, p, log, at, acts = known(b), b['id'], b.get('log'), b.get('at'), b.get('acts')
    if not inside: signed(b)
    if not isinstance(log, str) or not re.fullmatch('[%s]{6}' % ABC, log) or type(at) is not int or not 0 <= at <= 10 ** 9 or not isinstance(acts, list) or len(acts) > ACTS_MOST or not all(isinstance(a, dict) and type(a.get('t')) is int for a in acts): raise Oops('bad', 'Could not read that.')
    ends = {k: how_it_ended(k, p) for k in list(dict.fromkeys(word(a, 'd') for a in acts if a.get('a') == 'net'))[:4]}          # a phone tells every duel at once, so more than one or two at a time are made up

    def again(d):
        had = d['x']['nets'][:]; late = max([a['t'] for a in acts] + [0]) - ms() - SLACK; late = max(0, late); L = d['logs']; done = L.pop(log, 0); L[log] = max(done, at + len(acts)); old = [k for k in L if k[:3] == log[:3]][:-LOGS[0]]; d['logs'] = dict([x for x in L.items() if x[0] not in old][-LOGS[1]:])          # late: the clock of this phone runs ahead, so everything moves back by the same time
        for a in acts[max(0, done - at):]:
            was = dump(d)
            try: run(d, dict(a, end=ends.get(word(a, 'd'))), a['t'] - late)
            except Exception as e: print('error in', word(a, 'a')[:10], type(e).__name__, e); d.clear(); d.update(load(was))
        fill(d); return [['HSET', 'p:' + k, 'c' + p, 1] for k, e in ends.items() if e and k in d['x']['nets'] and k not in had] + ([poke(p, 'T')] if b.get('hand') else [])          # c: this player has had the reward for this duel. hand: another phone waits for this
    return {'save': change(p, again, b, inside), 'now': ms()}


def how_it_ended(d, p):
    """What the referee says about a duel, for this player. Nothing once they have had the reward for it, however long ago, because a save only remembers the last few. And nothing in the last minute before the duel is forgotten, so there is always a place to write that down."""
    if not re.fullmatch('[%s]{12}' % ABC, d): return ''
    raw, flat = db(['GET', 'd:' + d], ['HGETALL', 'p:' + d]); m, picks = load(raw), chosen(flat); fine = m and now() - m['t'] < DUEL_LIFE - 60 and 'c' + p not in picks
    me = next((s for s in (0, 1) if m['p'][s]['id'] == p), None) if fine else None; st = play_out(m, picks, now()) if me is not None else None
    return '' if not st or not st['over'] else 'won' if st['wins'][me] == 2 else 'left' if st['gone'] == me else 'lost'


def op_ping(b, ip): db(['PING']); return {}


def op_name(b, ip):
    """Asked while typing: is this name still free?"""
    name, me = new_name(b.get('name')), b.get('id'); old_names(); p, raw = db(['MGET', name_key(name), 'u:%s' % (me if is_id(me) else '-')])[0]
    if p and p != me: raise taken(name)
    may_have(name, me, load(raw)); return {'name': name}


def op_create(b, ip):
    """A new player with a new game. What the phone played before that does not count, nobody could check it. The game thinks up the secret code itself and sends it. When the answer got lost and it asks again, it gets the same player instead of a taken name. rules: the player is old enough and has said yes to our rules, see op_agree."""
    key = b.get('key'); key = key if isinstance(key, str) and re.fullmatch('[%s]{16}' % ABC, key) else None
    name = new_name(b.get('name')); has = 'password' in b; v = clean_pass(b['password'], name) if has else None; old_names(); may_have(name); most = ('new', ip, *NEW[0]), ('newday', ip, *NEW[1])
    if has:
        with in_line(*most): v = scramble(v)
    else: [limit(*x) for x in most]
    mark, yes = name_key(name), b.get('rules') is True
    for _ in range(6):
        pid, secret, t = code(6), key or code(16), int(now()); new, save = '%s %d' % (pid, t), new_game(pid, ms())
        if db(['RPUSH', 'A:new', new], ['MSETNX', mark, pid, 'u:' + pid, dump({'name': name, 'hash': digest(secret), 'at': t, **({'rules': 1} if yes else {})}), 's:' + pid, dump(save), *seen(pid, save)[1:], *(['b:' + pid, v] if has else [])])[1]:          # the name, the player and the game are written together or not at all, so no name ever belongs to nobody
            db(*enrolled(name, pid)); tidy_up(); return {'id': pid, 'secret': secret, 'name': name, 'pass': has, 'rules': yes, 'save': save, 'now': ms()}
        p = db(['GET', mark], ['LREM', 'A:new', -1, new])[0]
        if not p: continue          # the name is free, but somebody has this User ID
        u = load(db(['GET', 'u:' + p])[0]) if key else None
        if not u or not hmac.compare_digest(u['hash'], digest(key)): raise taken(name)
        db(*enrolled(u['name'], p), *([['SET', 'b:' + p, v]] if has else [])); return {'id': p, 'secret': key, 'name': u['name'], 'pass': has, 'rules': bool(u.get('rules')), 'save': load(db(['GET', 's:' + p])[0]), 'now': ms()}
    raise busy()


def enrolled(name, p): return [listed(name, p), ['SADD', 'A:ids', p], *played(p)]          # on the lists for the search, the panel and counting. Doing it twice changes nothing


def op_agree(b, ip):
    """This player is old enough and has said yes to our rules. Before that nobody can chat, send gifts or call. The age itself stays on the phone."""
    p = signed(b)[0]['id']
    with alone(p, 4):
        u = still(b, p)
        if not u.get('rules'): u['rules'] = 1; db(['SET', 'u:' + p, dump(u)])
    return {}


def agreed(u):
    if not u.get('rules'): raise Oops('rules', 'There are rules for friends and chat now. Please close the game, open it again and tap Friends to read them.', 403)


def tidy_up():
    """An ID that was made and never used goes away after a month, so its name is free for somebody who wants to play. The oldest few are looked at whenever a new one is made. Whoever has played at all is only taken off this list."""
    try:
        for x in db(['LRANGE', 'A:new', 0, 2])[0] or []:
            p, t = x.split()
            if now() - int(t) < UNUSED: break
            with alone(p):
                raw, save, a = db(['LREM', 'A:new', 1, x], ['MGET', 'u:' + p, 's:' + p, 'a:' + p])[1]; u, s, a = load(raw), load(save) or {}, load(a)
                if u and a and now() - a[0] >= UNUSED and 'q' in s and not s['found'] and not s['x']['xp'] and not any(s['w'].values()) and not u.get('ban') and not is_boss(p, u) and not db(['SCARD', 'f:' + p])[0]: wipe(p, u)
    except Exception as e: print('tidy up', type(e).__name__, e)          # never in the way of the new player


HELLO = ('b:', 'w:', 'a:')                        # what hello() needs to know, asked together with the player and the save
NEWS = (('HGETALL', 'v:'), ('SCARD', 'i:'), ('SMEMBERS', 'f:'))          # and what pulse() needs


def op_login(b, ip):
    """The game opens. name: the name the phone thinks it has, so whose that is can be asked in the same go. beat: it also wants to hear what op_beat tells."""
    old_names(); key, all_in = name_key(b['name'][:40]) if isinstance(b.get('name'), str) else '-', b.get('beat') is True
    u, save, has, wins, was, n, box, *L, gifts, owner = signed(b, ('GET', 's:'), *[('GET', k) for k in HELLO], ('GET', 'n:'), ('HGETALL', 'g:'), *(NEWS if all_in else []), also=['A:post', key]); p, d = u['id'], digest(b['secret'])
    if d != u['hash'] and d[:32] not in u.get('in', ()):          # this device logged in before version 39. It moves into u:, where looking it up costs nothing. When that has to wait, or while there is no room, it stays where it is
        with contextlib.suppress(Oops), alone(p):
            v = still(b, p)
            if len(v.get('in', ())) < CODES: v['in'] = [*(x for x in v.get('in', []) if x != d[:32]), d[:32]]; db(['SET', 'u:' + p, dump(v)], ['LREM', 'h:' + p, 0, d])
    r = hello(u, kept(p, load(save), b), b, has, wins, was, gifts, box=box, **({'owner': owner} if key == name_key(u['name']) else {}), **({'asks': L[1]} if all_in else {}))
    return dict(r, beat=all_news(p, *L, n)) if all_in else r


def hello(u, save, b, has, wins, was, all_, **got):
    """Everything the game wants to know when a player comes in. kit: this game knows gifts from friends, an older one would lose what is in them. got: asks, owner and box, when they are known already."""
    p, key, kit = u['id'], name_key(u['name']), b.get('kit') in (2, 3); ask = {k: c for k, c in (('asks', ['SCARD', 'i:' + p]), ('owner', ['GET', key]), ('box', ['HGETALL', 'g:' + p])) if k not in got}
    got.update(zip(ask, db(*ask.values(), seen(p, save), *played(p, was)))); asks, owner, box = got['asks'], got['owner'], got['box']
    if not owner and db(['SET', key, p, 'NX'])[0]: owner = p
    got = (save or {}).get('x'); got = got.get('got') if isinstance(got, dict) else None; got = got if isinstance(got, list) else []; box = {k: load(x) for k, x in pairs(box).items()}; late = [k for k, x in box.items() if x['until'] <= now()]; gifts = [x for k, x in box.items() if k not in late] + [x for x in open_gifts(all_) if u.get('at', 0) <= x['at']]
    if late: db(['HDEL', 'g:' + p, *late])          # nobody opened these in time
    boss_ = bool(u.get('boss') or owner == p and key in BOSSES)
    return {'id': p, 'name': u['name'], 'wins': int(wins or 0), 'asks': asks, 'free': owner != p or bool(u.get('lost')), 'lost': bool(u.get('lost')), 'pass': bool(has), 'rules': bool(u.get('rules')), 'save': save, 'gifts': [x for x in gifts if x['id'] not in got and (kit or 'from' not in x)], 'boss': boss_, **({'reports': db(['SCARD', 'A:reps'])[0]} if boss_ else {}), 'now': ms()}          # free: somebody else had this name first, or Ary or Takku took it away, so a new one costs nothing. lost: only the second of these


def open_gifts(raw): return [x for x in load(raw) or [] if x['until'] > now()]          # the ones for everybody
def overdue(box): return [k for k, x in pairs(box).items() if load(x)['until'] <= now()]          # nobody opened these in time


def op_got(b, ip):
    """These gifts move from the player's box into the save. Asking twice changes nothing. got: the ones that are in it now."""
    u, save = signed(b, ('GET', 's:')); p, ids = u['id'], b.get('ids')
    if not isinstance(ids, list) or not 0 < len(ids) <= 60 or not all(isinstance(i, str) and re.fullmatch('[%s]{8}' % ABC, i) for i in ids): return {}
    if b.get('kit') != 3 and 'q' not in (load(save) or {}): db(['HDEL', 'g:' + p, *ids]); return {}          # a game from before version 37 has done it itself

    def put(d):
        box, all_ = db(['HGETALL', 'g:' + p], ['GET', 'A:post']); all_ = open_gifts(all_); L = {x['id']: x for x in [*map(load, pairs(box).values()), *(x for x in all_ if u.get('at', 0) <= x['at'])] if x['until'] > now()}; t = d['p']['t'] = max(ms(), d['p']['t']); arrive(d, t)
        for i in dict.fromkeys(ids):
            if i in L and i not in d['x']['got']: receive(d, L[i], t, [x['id'] for x in all_])
        return [['HDEL', 'g:' + p, *ids]]
    d = change(p, put, b); return {'save': d, 'got': [i for i in ids if i in d['x']['got']], 'now': ms()}


def op_save(b, ip):
    """Only for games from before version 37 that are still open somewhere. Once the server keeps the books of this player, or after OLD_UNTIL, it gives the real game back instead."""
    new = check_save(b.get('save')); u, = signed(b); p = u['id']
    if not new: raise Oops('save', 'This save looks broken.')
    took, raw = db(['SET', 'k:' + p, 1, 'NX', 'EX', HOLD], ['GET', 's:' + p]); old = load(raw)
    if not took: raise busy()
    try:
        if not (old and 'q' in old) and now() < OLD_UNTIL:
            if old and old['rev'] > new['rev']: return {'kept': False, 'save': old}          # another device is further, it wins
            new['uid'] = p; new.pop('q', None); db(['SET', 's:' + p, dump(new)], seen(p, new), *([poke(p, 'T')] if b.get('hand') else [])); return {'kept': True}          # hand: another phone waits for this save. q is only ever written by the server
    finally: db(['DEL', 'k:' + p])
    old = kept(p, old, {'kit': 3}); return {'kept': False, 'save': dict(old, rev=max(old['rev'], new['rev'] + 1))}


def op_rename(b, ip):
    """A new name costs Gems, taken from the stored save. The User ID stays the same."""
    name = new_name(b.get('name')); u, = signed(b); pid, same = u.pop('id'), Oops('same', 'This is already your name.'); limit('name', pid, 10, 3600)          # same: the game then looks, because it may have asked twice
    if name == u['name']: raise same
    may_have(name, pid, u)
    with alone(pid):          # one at a time, so nobody ends up with two names
        u = still(b, pid); old, new = name_key(u['name']), name_key(name); save, had, has = db(['MGET', 's:' + pid, old, new])[0]; save, mine = load(save), had == pid
        if name == u['name']: raise same
        if old in BOSSES and mine and new != old and not u.get('boss'): raise Oops('safe', 'Open the admin panel once first. After that nobody else can take this name.', 403)
        price = NAME_GEMS if mine and not u.get('lost') else 0; w = (save or {}).get('w'); have = w.get('gems') if isinstance(w, dict) else 0
        if price and not (isinstance(have, int) and have >= price): raise Oops('gems', 'A new name costs %d Gems.' % price)
        if has != pid and not db(['SET', new, pid, 'NX'])[0]: raise taken(name)          # has: it can be mine already, when the step below did not work the last time
        todo = [unlisted(u['name'], pid), listed(name, pid), *let_go(u)]; u['name'] = name; todo.append(['SET', 'u:' + pid, dump(u)])
        if price: hearts(save); w['gems'] = have - price; save['rev'] += 1; todo.append(['SET', 's:' + pid, dump(save)])
        if mine and new != old: todo.append(['DEL', old])
        db(*todo, whole=True)
    return {'name': name, 'price': price, 'rev': save['rev'] if save else 0, 'save': save if save and 'q' in save else None}


def let_go(u):
    """The name Ary or Takku took away from this player stays closed for everybody, but from now on it says nothing about who had it. See adm_rename."""
    k = u.pop('lost', ''); return [['SET', k, '-']] if k.startswith('n:') else []


def op_delete(b, ip):
    """Deletes this player for good. Where there is a password it has to be typed again, so a phone somebody left on the table is not enough. Ary and Takku cannot be deleted at all. When the answer got lost and the phone asks again, it hears that it has worked."""
    done = 'X:' + device(b)
    try:
        u, pw = signed(b, ('GET', 'b:')); p = u.pop('id')
        if is_boss(p, u): raise Oops('safe', 'Ary and Takku cannot be deleted.', 403)
        if pw and 'password' not in b: raise Oops('needpass', 'Please open the game again, then delete your ID with your password.', 409)          # a game from before version 39 does not ask for it
        if pw:
            with in_line(): check_pass(p, pw, b['password'])
        with alone(p, 4):
            u = still(b, p)          # with the name they have now
            if db(['GET', 'b:' + p])[0] != pw: raise Oops('wrong', 'The password was changed a moment ago. Please try again.', 401)
            if is_boss(p, u): raise Oops('safe', 'Ary and Takku cannot be deleted.', 403)
            wipe(p, u, ['SET', done, 1, 'EX', 600])
    except Oops as e:
        if e.body['code'] != 'auth' or not is_id(b.get('id')) or not db(['EXISTS', done])[0]: raise          # done: it was this very login that deleted the ID a few minutes ago
    return {}


def op_out(b, ip):
    """Logs out for real: the code of this device stops working, and nothing rings here any more. Without a password nobody could ever come back, so then it is refused."""
    u, D, pw = signed(b, ('HGETALL', 'p:'), ('GET', 'b:')); p, d = u['id'], digest(b['secret'])
    if not pw: raise Oops('nopass', 'Choose a password first. Without one you could not come back.', 409)
    with alone(p, 4):
        u = load(db(['GET', 'u:' + p])[0])
        if not u: return {}
        if u['hash'] == d: u['hash'] = digest(code(16))          # nobody has this one
        u['in'] = [x for x in u.get('in', []) if x != d[:32]]; db(['SET', 'u:' + p, dump(u)], ['LREM', 'h:' + p, 0, d], ['HDEL', 'p:' + p, d[:12]], ['DEL', 't:' + p, *([] if {*pairs(D)} - {d[:12]} else ['j:' + p])])
    forget(b); return {}


def wipe(p, u, *more):
    """Removes a player and every trace of them, all or nothing. The name is free again. more: commands that go with it."""
    key = name_key(u['name']); F, I, O, owner = db(['SMEMBERS', 'f:' + p], ['SMEMBERS', 'i:' + p], ['SMEMBERS', 'o:' + p], ['GET', key])
    db(*([c for x in F for c in unchat(p, x)] + [['SREM', 'f:' + x, p] for x in F] + [['SREM', 'o:' + x, p] for x in I] + [['SREM', 'i:' + x, p] for x in O]
        + [['DEL'] + [k + p for k in ('u:', 's:', 'w:', 'm:', 'g:', 'a:', 'f:', 'i:', 'o:', 'h:', 'b:', 't:', 'v:', 'n:', 'p:', 'j:', 'l:', 'N:', 'C:')] + ([key] if owner == p else []), *let_go(u), unlisted(u['name'], p), ['HDEL', WAITING, p], ['SREM', 'A:ids', p], ['DEL', 'A:no:' + p], ['SREM', 'ids', p], ['LREM', 'new', 0, p], ['LREM', 'A:new', 0, '%s %d' % (p, u.get('at', 0))], *more]), whole=True)          # ids and new are from the first admin page


# ---------- passwords ----------
WEAK = ('password', 'passw0rd', 'iloveyou', 'qwertyui', 'qwerty', 'asdfghjk', '12345678', '87654321', 'abcdefgh', 'abcd1234', '11223344', 'supeggs', 'suppaeggs')


def clean_pass(v, name):
    """Long enough, and not one of the first things somebody else would try."""
    v = unicodedata.normalize('NFKC', v) if isinstance(v, str) else ''
    if len(v) < 8: raise Oops('pass', 'Use at least 8 characters.')
    if len(v) > 64: raise Oops('pass', 'Use at most 64 characters.')
    low = v.casefold(); bare = low.rstrip('0123456789!.@#')
    if len(set(low)) < 4 or low.startswith(WEAK) and len(low) < 12 or name_key(bare or low) == name_key(name): raise Oops('pass', 'This is too easy to guess. Try three words together.')
    return v


_mill = threading.BoundedSemaphore(2)             # so many passwords are scrambled at once


@contextlib.contextmanager
def in_line(*most):
    """A password takes 16 MB and all the computer has for a quarter of a second, so when a crowd comes in it waits in line here. most: the limits, each the way limit() wants it. A try is counted once it is its turn, so whoever hears busy has not used one up. Whoever is known to be over a limit does not even get in line."""
    for x in most: limit(*x, count=False)
    if not _mill.acquire(timeout=8): raise busy()
    try:
        for x in most: limit(*x)
        yield
    finally: _mill.release()


def scramble(v, salt=None):
    """Slow on purpose, so a stolen database does not give the passwords away. Only ever inside in_line()."""
    salt = salt or secrets.token_bytes(16); return salt.hex() + '$' + hashlib.scrypt(v.encode('utf-8', 'replace'), salt=salt, n=2 ** 14, r=8, p=5, dklen=32).hex()


def right(pw, v):
    """Is v the password that was scrambled into pw?"""
    return isinstance(v, str) and 0 < len(v) <= 200 and hmac.compare_digest(pw, scramble(unicodedata.normalize('NFKC', v), bytes.fromhex(pw.split('$')[0])))


def check_pass(p, pw, v):
    """The password once more, before something that matters."""
    limit('again', p, 10, 900)
    if not right(pw, v): raise Oops('wrong', 'This password is not right.', 401)


def op_enter(b, ip):
    """Log in with name and password. The game gets a code of its own to stay logged in with, the password itself is never kept."""
    name, v = b.get('name'), b.get('password')
    if not isinstance(name, str) or not isinstance(v, str) or not 0 < len(name) <= 40 or not 0 < len(v) <= 200: raise Oops('wrong', 'Type your ID name and your password.', 401)
    old_names(); key = name_key(name); no = Oops('wrong', 'This name and password do not belong together.', 401)
    with in_line(('enter', ip, 60, 600), ('pass', key + ' ' + ip, 10, 900), ('passes', key, 100, 900)):          # few tries from one place, more from all places together, so nobody can easily keep somebody else out by typing wrong passwords
        p = (db(['GET', key])[0] or '').lstrip('-')          # -: this name was taken away from the player, see adm_rename
        if not p: raise no
        raw, save, *more = db(['MGET', 'u:' + p, 's:' + p, *[k + p for k in HELLO], 'A:post'])[0]; u, pw = load(raw), more[0]
        if not u: raise no
        if not pw: raise Oops('nopass', 'This ID has no password yet. Choose one on the device where you are logged in.', 409)
        if not right(pw, v): raise no
    no_ban(u); secret, save = code(16), kept(p, load(save), b)          # kept: before anything is written about this login. When it is busy, the phone asks again by itself
    with alone(p, 8):          # the game on another phone may be saving right now
        raw, pw2 = db(['MGET', 'u:' + p, 'b:' + p])[0]; u = load(raw)
        if not u or pw2 != pw: raise no          # deleted, or got a new password, in this very moment
        u['in'] = [digest(secret)[:32], *u.get('in', [])][:CODES]; db(['SET', 'u:' + p, dump(u)], poke(p, 'S'), listed(u['name'], p), ['SADD', 'A:ids', p])          # the lists: only in case the line broke while this ID was made, see op_create
    u['id'] = p; return dict(hello(u, save, b, *more), secret=secret)


def op_password(b, ip):
    """A new password. This device stays logged in, all the others have to log in again. Whoever has forgotten the old one can choose a new one here. Only Ary and Takku have to know the old one, or the admin code."""
    u, pw = signed(b, ('GET', 'b:')); p = u['id']; v = clean_pass(b.get('password'), u['name'])
    with in_line(('newpass', p, 10, 3600)):
        if pw and is_boss(p, u) and not is_code(b.get('old')): check_pass(p, pw, b.get('old'))
        v = scramble(v)
    with alone(p, 4):
        u = still(b, p); u['hash'] = digest(b['secret']); u.pop('in', None); D = pairs(db(['MSET', 'u:' + p, dump(u), 'b:' + p, v], ['DEL', 'h:' + p], poke(p), ['HGETALL', 'p:' + p])[3]); away = [f for f in D if f != u['hash'][:12]]
        if away: db(['HDEL', 'p:' + p, *away], *([['DEL', 'j:' + p]] if len(away) == len(D) else []))          # nothing rings any more on the others. One that turns it on right now looks once more itself, see op_tune
    return {'pass': True}


# ---------- notifications ----------
# A push is an empty knock on the door of a phone. The game on the phone then asks op_bell what it is about, so the push services never see a name or a message.
# Every push is signed with VAPID_PRIVATE_KEY from the settings on Vercel (ES256, RFC 8292). Without that key there are no notifications and everything else works.
EC_P, EC_N = 2 ** 256 - 2 ** 224 + 2 ** 192 + 2 ** 96 - 1, 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
EC_G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296, 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5)
PUSH_TO = re.compile(r'https://(?:fcm\.googleapis\.com|jmt17\.google\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)/[!-~]{1,900}')          # the only places this server ever knocks at
SITE, DEVICES, KNOCKS = 'https://suppaeggs.vercel.app', 5, 20          # devices per player, and most notifications an hour while the game is closed
KINDS = {'say': (1800, 86400), 'ask': (86400, 86400), 'duel': (60, INVITE), 'gift': (60, 86400), 'call': (20, CALL_RING), 'report': (600, 86400)}          # seconds between two about the same friend, and how long the push service keeps trying
_signed = {}


def b64(v): return base64.urlsafe_b64encode(v).rstrip(b'=').decode()


def ec_add(a, b):
    if not a or not b: return a or b
    if a[0] == b[0] and (a[1] + b[1]) % EC_P == 0: return None
    m = (3 * a[0] * a[0] - 3) * pow(2 * a[1], -1, EC_P) if a == b else (b[1] - a[1]) * pow(b[0] - a[0], -1, EC_P); x = (m * m - a[0] - b[0]) % EC_P; return x, (m * (a[0] - x) - a[1]) % EC_P


def ec_mul(k, a):
    out = None
    while k:
        if k & 1: out = ec_add(out, a)
        a = ec_add(a, a); k >>= 1
    return out


def ec_sign(d, msg):
    """ES256. The one-time number is worked out from the key and the message (RFC 6979), so it can never repeat by bad luck."""
    h = hashlib.sha256(msg).digest(); z = int.from_bytes(h, 'big'); seed = d.to_bytes(32, 'big') + (z % EC_N).to_bytes(32, 'big'); v, k = b'\1' * 32, b'\0' * 32; mac = lambda k, m: hmac.new(k, m, 'sha256').digest()
    for i in (b'\0', b'\1'): k = mac(k, v + i + seed); v = mac(k, v)
    while True:
        v = mac(k, v); n = int.from_bytes(v, 'big')
        if 0 < n < EC_N:
            r = ec_mul(n, EC_G)[0] % EC_N; s = pow(n, -1, EC_N) * (z + r * d) % EC_N
            if r and s: return r.to_bytes(32, 'big') + s.to_bytes(32, 'big')
        k = mac(k, v + b'\0'); v = mac(k, v)


def push_key():
    """(private number, public key as text), or None when the key is missing or damaged."""
    raw = (os.environ.get('VAPID_PRIVATE_KEY') or '').strip()
    if raw not in _signed:
        try: d = int.from_bytes(base64.urlsafe_b64decode(raw + '=' * (-len(raw) % 4)), 'big') if len(raw) == 43 else 0
        except ValueError: d = 0
        pub = ec_mul(d, EC_G) if 0 < d < EC_N else None; _signed[raw] = (d, b64(b'\4' + pub[0].to_bytes(32, 'big') + pub[1].to_bytes(32, 'big'))) if pub else None
        if raw and not pub: print('VAPID_PRIVATE_KEY is there but cannot be used')
    return _signed[raw]


def push_pass(place):
    """Shows the push service who is knocking. Good for 12 hours, and used again for 6."""
    d, pub = push_key(); at, v = _signed.get((pub, place), (0, ''))
    if now() - at > 21600:
        t = '.'.join(b64(dump(x).encode()) for x in ({'typ': 'JWT', 'alg': 'ES256'}, {'aud': place, 'exp': int(now()) + 43200, 'sub': SITE})); v = 'vapid t=%s.%s, k=%s' % (t, b64(ec_sign(d, t.encode())), pub); _signed[(pub, place)] = (now(), v)
    return v


_door = []


class Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a): return None          # never follow to somewhere else


def knock(end, secs):
    """Sends one push. Gives back the number the push service answers with."""
    req = urllib.request.Request(end, b'', {'Authorization': push_pass('/'.join(end.split('/')[:3])), 'TTL': str(secs), 'Urgency': 'high'}, method='POST')
    try:
        if not _door: _door.append(urllib.request.build_opener(Stay))          # made once, because that takes longer than the knock
        with _door[0].open(req, timeout=4) as r: return r.status
    except urllib.error.HTTPError as e: return e.code
    except OSError: return 0


def ring(p, me, name, kind, first=False, got=None):
    """Tells player p about me. An open game only gets a wink, a closed one a notification, but not too many. first: nothing else from me is waiting unread. got: t:, j: and u: of this player, when they were read a moment ago. Says if it reached a device."""
    try:
        if not push_key(): return False
        on, some, raw = got or db(['MGET', 't:' + p, 'j:' + p, 'u:' + p])[0]
        if not some or banned(load(raw)): return False
        gap, secs = KINDS[kind]
        if not on:
            h = 'r:ring:%s:%d' % (p, now() // 3600); fresh, n, _ = db(['SET', 'r:ring:%s:%s:%s' % (p, me, kind), 1, *([] if first else ['NX']), 'EX', gap], ['INCR', h], ['EXPIRE', h, 3600])
            if not fresh or n > KNOCKS: return False
        D = {f: load(v) for f, v in pairs(db(['SET', 'l:' + p, dump({'kind': kind, 'name': name, 'from': me}), 'EX', 86400], ['HGETALL', 'p:' + p])[1]).items()}
        go = [(f, d['e']) for f, d in D.items() if not (on and '.push.apple.com/' in d['e'])]          # an iPhone wants every push to be shown, so an open game there is left alone
        if not go: return False
        with ThreadPoolExecutor(len(go)) as pool: got = list(pool.map(lambda x: knock(x[1], secs), go))
        dead = [f for (f, _), s in zip(go, got) if s in (404, 410)]
        if dead: db(['HDEL', 'p:' + p, *dead], *([['DEL', 'j:' + p]] if len(dead) == len(D) else []))
        odd = [s for s in got if not 200 <= s < 300 and s not in (404, 410)]
        if odd: print('push refused', odd)
        return len(dead) + len(odd) < len(go)
    except Exception as e: print('push', type(e).__name__); return False          # a message counts as sent, with or without a notification


def op_tunekey(b, ip): return {'key': (push_key() or (0, ''))[1]}


def op_tune(b, ip):
    """Turns notifications on or off for this device. end: its address at the push service. k: its pass for op_bell."""
    u, D = signed(b, ('HGETALL', 'p:')); me, D, f, k, end = u['id'], pairs(D), digest(b['secret'])[:12], b.get('k'), b.get('end')
    if b.get('off'): db(['HDEL', 'p:' + me, f], *([['DEL', 'j:' + me]] if not set(D) - {f} else [])); return {}
    if not push_key(): raise Oops('off', 'Notifications are not switched on yet.', 503)
    if not isinstance(end, str) or not PUSH_TO.fullmatch(end) or not isinstance(k, str) or not re.fullmatch('[0-9a-f]{32}', k): raise Oops('tune', 'This browser cannot get notifications.')
    D = {x: load(v) for x, v in D.items() if x != f}; old = [x for x, d in D.items() if d['e'] == end]; left = sorted(set(D) - set(old), key=lambda x: D[x]['t']); old += left[:max(0, len(left) - DEVICES + 1)]
    raw = db(*([['HDEL', 'p:' + me, *old]] if old else []), ['HSET', 'p:' + me, f, dump({'e': end, 'k': digest(k), 't': int(now())})], ['SET', 'j:' + me, 1], ['GET', 'u:' + me])[-1]
    if not fits(load(raw), me, b['secret']): db(['HDEL', 'p:' + me, f], *([['DEL', 'j:' + me]] if not set(D) - set(old) else [])); forget(b); raise Oops('auth', NO, 401)          # logged out in this very moment
    return {'f': f}


def op_bell(b, ip):
    """A phone was knocked at and asks why. Never says what is in a message."""
    p, f, k = b.get('id'), b.get('f'), b.get('k')
    if not is_id(p) or not isinstance(f, str) or not re.fullmatch('[0-9a-f]{12}', f) or not isinstance(k, str): raise Oops('auth', 'This device gets no notifications.', 401)
    if so_many('miss', ip) >= MISS[0]: raise slow()
    d = load(db(['HGET', 'p:' + p, f])[0])
    if not d or not hmac.compare_digest(d['k'], digest(k)): add_up('miss', ip, MISS[1]); raise Oops('auth', 'This device gets no notifications.', 401)
    return load(db(['GET', 'l:' + p])[0]) or {}


# ---------- friends ----------
def op_friends(b, ip):
    """Friends, the players who ask to be one, and the ones still to answer."""
    u, F, I, O, V, N = signed(b, ('SMEMBERS', 'f:'), ('SMEMBERS', 'i:'), ('SMEMBERS', 'o:'), ('HGETALL', 'v:'), ('HGETALL', 'N:')); V, N = pairs(V), pairs(N); me, ids = u['id'], sorted({*F, *I, *O}); L = {}
    if ids:
        got = db(['MGET', *[k + p for k in ('u:', 'a:', 'w:', 't:', 'j:') for p in ids]])[0]; m = len(ids)
        for p, n, a, w, o, j in zip(ids, *[got[i * m:i * m + m] for i in range(5)]):
            if n: t, lv = load(a) or (0, 1); L[p] = {'id': p, 'name': load(n)['name'], 'lv': lv, 'wins': int(w or 0), 'ago': max(0, int(now() - t)) if t and p in F else None, 'on': bool(o) and p in F, 'bell': bool(j) and p in F and bool(push_key()) and not banned(load(n)), 'new': max(0, int(V.get('m' + p, 0))), 'nick': N.get(p, '')}          # only friends see if somebody plays now, or when they last did. bell: a notification can reach them
        lost = [p for p in ids if p not in L]
        if lost: db(*[['SREM', k + me, *lost] for k in ('f:', 'i:', 'o:')])
    pick = lambda ps: sorted((L[p] for p in ps if p in L), key=lambda x: (not x['new'], not x['on'], x['ago'] is None, x['ago'] or 0, x['name'].casefold())); return {'friends': pick(F), 'asks': pick(I), 'sent': pick(O), 'most': FRIENDS}


def other(b, me):
    p = b.get('friend'); p = p.upper().strip().lstrip('#') if isinstance(p, str) else ''
    if not is_id(p): raise Oops('friend', 'A User ID has 6 letters and numbers.')
    if p == me: raise Oops('friend', 'This is your own User ID. Send it to a friend.')
    return p


def join_up(me, p):
    """Both are friends from now on. That is written down first, and then it is looked at if it was allowed. A block does it the other way round, see cut(), so it always wins, also in the very same moment."""
    _, _, n, m, z = db(['SADD', 'f:' + me, p], ['SADD', 'f:' + p, me], ['SCARD', 'f:' + me], ['SCARD', 'f:' + p], ['MGET', 'z:%s:%s' % (me, p), 'z:%s:%s' % (p, me)]); asks = [['SREM', 'i:' + me, p], ['SREM', 'o:' + p, me], ['SREM', 'i:' + p, me], ['SREM', 'o:' + me, p]]
    no ='This player takes no friend requests right now.' if '2' in z else 'You have %d friends, that is the most.' % FRIENDS if n > FRIENDS else 'This player has no room for more friends.' if m > FRIENDS else ''
    if no: db(['SREM', 'f:' + me, p], ['SREM', 'f:' + p, me], *(asks if '2' in z else [])); raise Oops('friend', no)
    db(*asks, poke(p, 'F'))


def op_befriend(b, ip):
    """Ask somebody by name. When they have asked already, both are friends at once. Older games still send a User ID."""
    u, = signed(b); me = u['id']; limit('ask', me, 40, 3600); n = b.get('name')
    if isinstance(n, str):
        p = db(['GET', name_key(n[:40])])[0]
        if not p or p[0] == '-': raise Oops('friend', 'Nobody has this name. Please check it.', 404)
        if p == me: raise Oops('friend', 'This is your own name. Ask a friend for theirs.')
    else: p = other(b, me)
    raw, friend, asked, sent, no, waiting, mine = db(['GET', 'u:' + p], ['SISMEMBER', 'f:' + me, p], ['SISMEMBER', 'i:' + me, p], ['SISMEMBER', 'o:' + me, p], ['EXISTS', 'z:%s:%s' % (p, me)], ['SCARD', 'i:' + p], ['SCARD', 'o:' + me])
    if not raw: raise Oops('friend', 'Nobody has this User ID. Please check it.', 404)
    name = load(raw)['name']
    if friend: raise Oops('friend', name + ' is already your friend.')
    if asked: join_up(me, p); return dict(op_friends(b, ip), now=True, name=name)
    if sent: raise Oops('friend', 'You already asked ' + name + '.')
    if no or waiting >= ASKS: raise Oops('friend', name + ' takes no friend requests right now.')
    if mine >= ASKS: raise Oops('friend', 'You have many open requests. Take one back first.')
    if db(['SADD', 'i:' + p, me], ['SADD', 'o:' + me, p], ['DEL', 'z:%s:%s' % (me, p)], ['EXISTS', 'z:%s:%s' % (p, me)], poke(p, 'F'))[3]: db(['SREM', 'i:' + p, me], ['SREM', 'o:' + me, p]); raise Oops('friend', name + ' takes no friend requests right now.')          # DEL: whoever asks somebody they have blocked wants them back. EXISTS: they said no to me in this very moment
    ring(p, me, u['name'], 'ask'); return dict(op_friends(b, ip), now=False, name=name)


def op_accept(b, ip):
    u, = signed(b); me = u['id']; p = other(b, me); asked, there = db(['SISMEMBER', 'i:' + me, p], ['EXISTS', 'u:' + p])
    if asked and there: join_up(me, p)
    return op_friends(b, ip)


def cut(me, p, block=False):
    """Ends whatever there is between two players, the chat too. block: p cannot ask again and does not find me any more. That comes before everything else, see join_up()."""
    z = 'z:%s:%s' % (me, p); *_, asked = db(*([['SET', z, 2, 'EX', 365 * 86400]] if block else []), ['SREM', 'o:' + p, me], ['SREM', 'f:' + me, p], ['SREM', 'f:' + p, me], ['SREM', 'o:' + me, p], ['SREM', 'i:' + p, me], ['SREM', 'i:' + me, p])
    db(*unchat(me, p), poke(p, 'F'), *([['SET', z, 1, 'EX', ASK_AGAIN]] if asked and not block else []))


def op_unfriend(b, ip):
    """Ends a friendship, says no to a request, or takes one back. With block, this player cannot ask again."""
    me = signed(b)[0]['id']; cut(me, other(b, me), b.get('block') is True); return op_friends(b, ip)


def op_report(b, ip):
    """Tells Ary and Takku about a player, who never hears of it. chat: the last messages between the two go along. They are read here, so nobody can make them up. There is one open report for each two players, and telling more adds to it. block: also ends everything between them."""
    u, = signed(b); me, p, why = u['id'], b.get('friend'), word(b, 'why'); no = Oops('nobody', 'This player cannot be found.', 404)
    if not is_id(p) or p == me: raise no
    if why not in WHYS: raise Oops('bad', 'Choose what is wrong first.')
    limit('report', me, REPORTS_DAY, 86400); k = p + me; (raw, was, *us), L = db(['MGET', 'u:' + p, 'A:rep:' + k, *['A:who:' + n for n in BOSSES.values()]], ['LRANGE', chat_key(me, p), 0, REPORT_CHAT - 1]); x, was = load(raw), load(was) or {}
    if not x: raise no
    said = [[m[0] == p, m[1], m[2]] for m in map(load, reversed(L or []))] if b.get('chat') is True else []; text = words(b.get('text'), 200)
    r = {'id': k, 'pid': p, 'name': x['name'], 'by': me, 'from': u['name'], 'why': [*dict.fromkeys([*was.get('why', []), why])], 'text': [t for t in [*was.get('text', []), text] if t][-5:], 'chat': said or was.get('chat', []), 't': int(now())}
    db(['SET', 'A:rep:' + k, dump(r), 'EX', REPORT_KEEP], ['SADD', 'A:reps', k])
    if b.get('block') is True: cut(me, p, True)
    for a in us:
        if a and a not in (me, p) and not was: db(poke(a, 'T')); ring(a, me, x['name'], 'report')          # T: an open game looks at the server, and shows the red dot
    return {}


def friend(b, F):
    p = b.get('friend')
    if not is_id(p) or p not in (F or []): raise Oops('friend', 'You are not friends any more.')
    return p


def op_nick(b, ip):
    """A name of my own for a friend. Only I see it. Empty takes it away."""
    u, F = signed(b, ('SMEMBERS', 'f:')); me, p, v = u['id'], friend(b, F), b.get('nick')
    v = '' if isinstance(v, str) and not v.strip() else clean_name(v); db(['HSET', 'N:' + me, p, v] if v else ['HDEL', 'N:' + me, p]); return {'nick': v}


# ---------- finding players, and their pages ----------
def list_all():
    """Once: players from before there was a search are put on its list."""
    cur = '0'
    while True:
        cur, ks = db(['SCAN', cur, 'MATCH', 'u:*', 'COUNT', 500])[0]; L = [(u['name'], k[2:]) for k, u in zip(ks, map(load, db(['MGET', *ks])[0])) if u] if ks else []
        if L: db(*[c for c in (listed(*x) for x in L) if len(c) > 2])
        if str(cur) == '0': break
    db(['SET', 'names:found', 1])


def op_search(b, ip):
    """Asked while typing. The start of a name or of a word in it is enough, and small typing mistakes are forgiven."""
    u, F, I, O, N = signed(b, ('SMEMBERS', 'f:'), ('SMEMBERS', 'i:'), ('SMEMBERS', 'o:'), ('HGETALL', 'N:')); me, N, v = u['id'], pairs(N), b.get('q'); q = name_key(v[:40])[2:] if isinstance(v, str) else ''
    if not q: return {'list': []}
    look = lambda s, n: ['ZRANGEBYLEX', FIND, '[' + s, '(' + s + '\U0010ffff', 'LIMIT', 0, n]
    if not tidied('names:found'): list_all()
    near = {k.rsplit('|', 1)[1]: 2 for k in db(look(q, 40))[0] or []}
    if len(near) < 3 and len(q) > 2:
        for k in db(look(q[:2], 80))[0] or []:
            w, p = k.rsplit('|', 1); r = max(difflib.SequenceMatcher(None, q, w[:n]).ratio() for n in (len(q), len(w)))
            if p not in near and r >= 0.7: near[p] = 4 - r
    for p in F or []:
        if q in name_key(N.get(p, ''))[2:]: near[p] = 0          # my own name for a friend works too
    near.pop(me, None); ps = sorted(near, key=near.get)[:40]
    if not ps: return {'list': []}
    m = len(ps); G = db(['MGET', *[k + p for k in ('u:', 'a:', 'w:') for p in ps], *['z:%s:%s' % (p, me) for p in ps]])[0]; L = []
    for p, x, a, w, z in zip(ps, *[G[i * m:i * m + m] for i in range(4)]):
        x = load(x)
        if not x or banned(x) or z == '2': continue          # who blocked me stays hidden
        k = name_key(x['name'])[2:]; L.append((0 if k == q else 1 + near[p] - 0.5 * k.startswith(q) - 0.7 * (p in (F or [])), dict(card(p, x, a, w), rel=rel(p, F, I, O), nick=N.get(p, ''))))
    return {'list': [x for _, x in sorted(L, key=lambda t: (t[0], -t[1]['lv'], t[1]['name'].casefold()))[:15]]}


def rel(p, F, I, O): return 'friend' if p in (F or []) else 'asked' if p in (I or []) else 'sent' if p in (O or []) else ''
def card(p, u, a, w): return {'id': p, 'name': u['name'], 'lv': (load(a) or (0, 1))[1], 'wins': int(w or 0), 'maker': bool(u.get('boss')) or name_key(u['name']) in BOSSES}


def op_profile(b, ip):
    """The page of a player, for everybody with an ID. When somebody plays is only told to friends, and who the friends are to nobody."""
    u, F, I, O = signed(b, ('SMEMBERS', 'f:'), ('SMEMBERS', 'i:'), ('SMEMBERS', 'o:')); me, p = u['id'], b.get('pid'); no = Oops('nobody', 'This player cannot be found.', 404)
    if not is_id(p): raise no
    (x, a, w, on, bell, save, z), theirs, nick = db(['MGET', *[k + p for k in ('u:', 'a:', 'w:', 't:', 'j:', 's:')], 'z:%s:%s' % (p, me)], ['SMEMBERS', 'f:' + p], ['HGET', 'N:' + me, p]); x, both = load(x), {*(F or [])} & {*(theirs or [])}
    if not x or z == '2' or banned(x) and p != me: raise no
    s = load(save) or {}; part = lambda s, k: s[k] if isinstance(s.get(k), dict) else {}; f = {i: num(part(s, 'found').get(i), 0, 9999) for i in CARDS}; f = {i: v for i, v in f.items() if v}; team = part(s, 'x').get('team'); team = [i for i in team if isinstance(i, str) and i in f][:3] if isinstance(team, list) else []          # a save from before version 37 comes from the player's phone, so nothing in it is trusted
    top = team if len(team) == 3 else sorted(f, key=lambda i: -STARS[CARDS[i][0]] - 0.5 * (CARDS[i][0] == 'special'))[:3]; pal = p in (F or [])
    return dict(card(p, x, a, w), rel='me' if p == me else rel(p, F, I, O), nick=nick or '', friends=len(theirs or []), both=0 if p == me else len(both), at=x.get('at', 0), found=len(f), of=len(CARDS), opened=sum(f.values()), top=top,
        on=bool(on) and pal, ago=max(0, int(now() - (load(a) or (0,))[0])) if pal and a else None, bell=bool(bell) and pal and bool(push_key()))


# ---------- gifts between friends ----------
def op_gift(b, ip):
    """Something of mine for a friend, for a price in Gems. Both are taken from my stored save, so it can never be in two places. The game makes the gift's id: asking again after a lost answer sends nothing twice."""
    u, F = signed(b, ('SMEMBERS', 'f:')); agreed(u); me, p, gid = u['id'], friend(b, F), b.get('gid'); what, it, n = b.get('what'), b.get('it'), b.get('n'); bad = Oops('bad', 'Choose something to give first.')
    if not isinstance(gid, str) or not re.fullmatch('[%s]{8}' % ABC, gid) or not isinstance(it, str) and what != 'kaudi': raise bad
    text = b.get('note'); text = clean_text(text) if isinstance(text, str) and text.strip() else ''
    with alone(me):
        day = 'r:give:%s:%s' % (me, today()); (mine, theirs, sent, count, raw), box = db(['MGET', 's:' + me, 's:' + p, 'G:' + gid, day, 'u:' + p], ['HGETALL', 'g:' + p]); late = overdue(box); save, theirs, box = load(mine), load(theirs) or {}, [load(v) for k, v in pairs(box).items() if k not in late]
        if sent:
            if sent != me + p: raise bad
            return {'save': save}
        if not raw: raise Oops('friend', 'This player is not there any more.', 404)
        name = load(raw)['name']
        if banned(load(raw)): raise Oops('away', name + ' cannot get gifts right now.')
        if int(count or 0) >= GIFTS_DAY: raise Oops('many', 'You can send %d gifts a day. Try again tomorrow.' % GIFTS_DAY)
        if len(box) >= GIFT_BOX: raise Oops('many', name + ' has many gifts waiting. Try again when some are open.')
        part = lambda s, k: s[k] if isinstance((s or {}).get(k), dict) else {}; whole = lambda v: v if type(v) is int and v > 0 else 0; w, inv, x, f = (part(save, k) for k in ('w', 'inv', 'x', 'found')); own = x.get('own') if isinstance(x.get('own'), list) else []; g = {'kaudi': 0, 'gems': 0, 'eggs': {}}
        ours = 'q' in (save or {})          # False: a phone from before version 37 tidies up itself
        if ours: hearts(save); t = save['p']['t'] = max(ms(), save['p']['t']); arrive(save, t); settle(save, t)
        if whole(w.get('gems')) < GIFT_GEMS: raise Oops('gems', 'Sending a gift costs %d Gems.' % GIFT_GEMS)
        if what == 'egg':
            if it not in STARS or it == 'special': raise Oops('rare', 'Special eggs cannot be given away.')
            if not 1 <= whole(n) <= 10 or whole(inv.get(it)) < n: raise Oops('less', 'You do not have that many.')
            inv[it] -= n; g['eggs'] = {it: n}
        elif what == 'kaudi':
            if not GIFT_KAUDI[0] <= whole(n) <= GIFT_KAUDI[1]: raise Oops('less', 'Give %d to %d Kaudi.' % GIFT_KAUDI)
            if whole(w.get('kaudi')) < n: raise Oops('less', 'You do not have that many.')
            w['kaudi'] -= n; g['kaudi'] = n
        elif what == 'piece':
            if it not in own or not re.fullmatch('[a-z0-9]{2,20}', it): raise Oops('less', 'This is not yours any more.')
            has = part(theirs, 'x').get('own')
            if isinstance(has, list) and it in has or any(y.get('piece') == it for y in box): raise Oops('has', name + ' already has this.')
            x['own'] = [y for y in own if y != it]; g['piece'] = it
        elif what == 'char':
            if it not in CARDS or CARDS[it][0] == 'special': raise Oops('rare', 'Takku and Ary cannot be given away.')
            if not whole(f.get(it)): raise Oops('less', 'This is not yours any more.')
            if sum(1 for i in CARDS if whole(f.get(i))) <= GIFT_KEEP: raise Oops('less', 'Keep at least %d characters for yourself.' % GIFT_KEEP)
            if part(theirs, 'found').get(it) or any(y.get('char') == it for y in box): raise Oops('has', name + ' already has this character.')
            del f[it]; g['char'] = it
        else: raise bad
        if ours: moves_out(save, g.get('char', ''), g.get('piece', ''))
        w['gems'] -= GIFT_GEMS; save['rev'] += 5; t = int(now()); g.update(id=gid, note=text, by=u['name'], at=t, until=t + GIFT_LIFE); g['from'] = me          # 5: ahead of anything the phone changes in the same moment
        db(['SET', 'G:' + gid, me + p, 'EX', 7 * 86400], ['SET', 's:' + me, dump(save)], *([['HDEL', 'g:' + p, *late]] if late else []), ['HSET', 'g:' + p, gid, dump(g)], ['EXPIRE', 'g:' + p, GIFT_LIFE], ['INCR', day], ['EXPIRE', day, 86400], poke(p, 'T'), whole=True)          # it leaves one game and is on its way to the other, or nothing happens at all
    ring(p, me, u['name'], 'gift'); return {'save': save}


# ---------- voice calls ----------
# The voices never come here. Both phones talk to each other directly (WebRTC), the server only hands over the two notes they need to find each other, and forgets them after a minute.
def voice(v):
    if not isinstance(v, str) or len(v) > CALL_SDP or not v.isascii() or not v.startswith('v=0') or 'm=audio' not in v or 'm=video' in v: raise Oops('bad', 'This call could not be started.')
    return v


def op_call(b, ip):
    """ring: calls a friend. look: has the friend answered? offer, answer, no: the friend's side. end: the caller stops."""
    u, F, mine = signed(b, ('SMEMBERS', 'f:'), ('GET', 'C:')); me, p, do, n = u['id'], friend(b, F), b.get('do'), b.get('n'); over = Oops('over', 'This call is over.', 404)
    if do == 'ring':
        agreed(u); sdp = voice(b.get('sdp')); brake('ring', me, 15, 600); raw, on, bell, other = db(['MGET', 'u:' + p, 't:' + p, 'j:' + p, 'C:' + p])[0]; who_, other = load(raw), load(other); name = (who_ or {}).get('name', 'Your friend')
        if other and other['to'] == me and not other.get('sdp2') and not other.get('no') and now() - other['t'] < CALL_RING: raise Oops('both', name + ' is calling you right now.', 409)
        if not who_ or banned(who_) or not on and not (bell and push_key()): raise Oops('away', name + ' is not online right now.')
        if not who_.get('rules'): raise Oops('away', name + ' has to open Friends once before calls work.')          # an ID from before there were rules
        n = code(8); db(['SET', 'C:' + me, dump({'to': p, 'n': n, 'sdp': sdp, 't': int(now())}), 'EX', CALL_RING + 15], ['HSET', 'v:' + p, 'c' + me, dump({'n': n, 'name': u['name'], 't': int(now())})], ['EXPIRE', 'v:' + p, CHAT_LIFE], poke(p)); rang = ring(p, me, u['name'], 'call')
        if not on and not rang: db(['DEL', 'C:' + me], ['HDEL', 'v:' + p, 'c' + me]); raise Oops('away', name + ' cannot be reached right now. Try again in a minute.')
        return {'n': n}
    if do in ('look', 'end'):
        c = load(mine); c = c if c and c['n'] == n and c['to'] == p else None
        if do == 'end':
            if c: db(['DEL', 'C:' + me], ['HDEL', 'v:' + p, 'c' + me], poke(p))
            return {}
        if not c: raise over
        return {'sdp': c.get('sdp2'), 'no': c.get('no', '')}
    c = load(db(['GET', 'C:' + p])[0]); c = c if c and c['n'] == n and c['to'] == me and not c.get('no') else None
    if c and c.get('sdp2'):
        if do == 'answer' and c['sdp2'] == b.get('sdp'): return {}          # asked twice, because the answer got lost: this phone has picked up already
        c = None
    if do == 'no':
        if c: db(['SET', 'C:' + p, dump(dict(c, no='busy' if b.get('busy') else 'no')), 'XX', 'EX', 30])
        db(['HDEL', 'v:' + me, 'c' + p]); return {}
    if not c: raise over
    if do == 'offer': return {'sdp': c['sdp']}
    if do != 'answer': raise Oops('bad', 'Could not read that.')
    sdp, mark = voice(b.get('sdp')), digest(b['secret'])[:12]
    if db(['SET', 'Y:' + n, mark, 'NX', 'EX', 120], ['GET', 'Y:' + n])[1] != mark: raise over          # only one phone can pick up. The same one may try again when the step below did not work
    if not db(['SET', 'C:' + p, dump(dict(c, sdp2=sdp)), 'XX', 'EX', 60], ['HDEL', 'v:' + me, 'c' + p])[0]: raise over
    return {}


# ---------- who is online, chat, and invitations to duel ----------
CHAT_BAD = tuple(w for w in BAD_NAMES if w not in OURS)
CHAT_NO = re.compile(r'https?:|www\.|\b[\w-]+\.(?:com|net|org|io|gg|xyz|app|ly)\b|\b[\w-]+\.(?:in|me|co|be)/|\S+@\S+\.\w|(?:\d[\s().+-]*){8,}', re.I)


def pairs(flat): return {flat[i]: flat[i + 1] for i in range(0, len(flat or []), 2)}
def chat_key(a, z): return 'x:%s:%s' % tuple(sorted((a, z)))
def unchat(a, z): return [['DEL', chat_key(a, z), *[k % p for k in ('T:%s:%s', 'R:%s:%s') for p in ((a, z), (z, a))]], ['HDEL', 'v:' + a, 'm' + z, 'd' + z, 'c' + z], ['HDEL', 'v:' + z, 'm' + a, 'd' + a, 'c' + a], ['HDEL', 'N:' + a, z], ['HDEL', 'N:' + z, a]]


def clean_text(v):
    """Friends only, but children may play: no links, addresses or phone numbers, and rude words turn into stars."""
    v = unicodedata.normalize('NFKC', v) if isinstance(v, str) and len(v) <= 1000 else ''
    v = ' '.join(''.join(ch if unicodedata.category(ch)[0] != 'C' or ch == '\u200d' else ' ' for ch in v).split())
    if not v: raise Oops('text', 'Write something first.')
    if len(v) > CHAT_LEN: raise Oops('text', 'Use at most %d letters.' % CHAT_LEN)
    if CHAT_NO.search(v): raise Oops('text', 'To keep everybody safe, links, email addresses and phone numbers cannot be sent.')
    return re.sub(r'[\w@$]+', lambda m: '***' if m[0].lower().translate(str.maketrans('013457@$', 'oieastas')).startswith(CHAT_BAD) else m[0], v)


def poke(p, mark=''): return ['SET', 'n:' + p, mark + secrets.token_hex(4), 'EX', CHAT_LIFE]          # tells the open game of this player that there is something new. S: a new phone logged in, please save. T: a newer save is there. F: somebody is a friend now, or is none any more, or wants to be one


def seal(v):
    """A mark under something this server has said itself. It is worked out, not looked up, so checking it costs the database nothing."""
    env = os.environ.get; key = env('KV_REST_API_TOKEN') or env('UPSTASH_REDIS_REST_TOKEN') or 'only on this computer'          # without the first two there is no database either
    return hmac.new(key.encode(), v.encode('utf-8', 'replace'), 'sha256').hexdigest()[:24]


def ear(pid, back=0): return seal('ear:%s:%d' % (pid, now() // EAR - back))          # a pass for op_peek and op_typing only


def pals_pass(pid, F, back=0):
    """The friends of this player, under our mark. A game that shows it hears from op_peek who of them plays right now, and the database need not say again who they are. It holds for a quarter of an hour or a little longer, so it ends soon after a friendship does."""
    L = ''.join(sorted(F)); return L + seal('pals:%s:%s:%d' % (pid, L, now() // PASS - back))


def pals_in(v, pid):
    """The friends in such a pass, or None when it is not a good one or too old."""
    if not isinstance(v, str) or not 24 <= len(v) <= 1000: return None
    L = [v[i:i + 6] for i in range(0, len(v) - 24, 6)]; return L if any(hmac.compare_digest(v.encode('utf-8', 'replace'), pals_pass(pid, L, k).encode('utf-8', 'replace')) for k in (0, 1)) else None


def op_peek(b, ip):
    """Is there anything new? One single command, so games can ask often. n: a mark that changes with everything new. on: the friends who play right now. For the chat on the screen, ty: the friend is typing, read: the newest of my messages they had on theirs.
    here: this game is still open. That only makes the sign from op_beat last longer. When it is gone the answer is False and the game asks for everything, so somebody who is banned never gets back in like this. off: it was just closed."""
    p, f, F = heard(b), b.get('chat'), pals_in(b.get('pals'), b.get('id')); f = f if is_id(f) else None
    if b.get('off') is True: db(['DEL', 't:' + p]); return {}
    if F is None and b.get('pals'): raise too_old()
    (n, ty, read, *signs), *here = db(['MGET', 'n:' + p, *[k % (p, f or '-') for k in ('T:%s:%s', 'R:%s:%s')], *['t:' + x for x in F or []]], *([['EXPIRE', 't:' + p, ONLINE]] if b.get('here') is True else []))
    return dict({'n': n}, **({'ty': ty or '', 'read': read or ''} if f else {}), **({'on': [x for x, s in zip(F, signs) if s]} if F is not None else {}), **({'here': bool(here[0])} if here else {}))


def too_old(): return Oops('ear', 'Please ask for everything.', 401)


def heard(b):
    p, e = b.get('id'), b.get('ear')
    if not is_id(p) or not isinstance(e, str) or not any(hmac.compare_digest(e.encode('utf-8', 'replace'), ear(p, k).encode()) for k in (0, 1)): raise too_old()
    came_in(b, e); return p


def op_typing(b, ip):
    """Sent every few seconds while somebody writes, so it has to be cheap: one command. Only friends ever look for it. key: the mark this message will have, so the sign is known to be over once the message is there."""
    p, f, key = heard(b), b.get('friend'), b.get('key')
    if not is_id(f): raise Oops('friend', 'You are not friends any more.')
    k = 'T:%s:%s' % (f, p); db(['DEL', k] if b.get('off') else ['SET', k, key if is_key(key) else 1, 'EX', 7]); return {}


def is_key(v): return isinstance(v, str) and bool(re.fullmatch(r'\w{4,16}', v))


def talk(me, p, on, L, n, ticks=True):
    """The chat with p, the way the phone shows it. L: the messages, newest first. n: how many of mine are not opened yet, so these are my newest ones. ticks: False when nobody asked for that."""
    L = [load(m) for m in L or []]; wait = {m[3] for m in [m for m in L if m[0] == me][:int(n or 0)]}
    return {'id': p, 'on': on, 'list': [{'me': m[0] == me, 't': m[1], 'text': m[2], 'key': m[3], **({'seen': m[3] not in wait} if ticks and m[0] == me else {})} for m in reversed(L)]}


def pulse(me, V, asks, F, chat, here=True, got=None):
    """Says that this player is here, and what is new. chat: the friend whose chat is on the screen, so everything in it counts as read now. here: False when the game has said so a moment ago. got: what was read before, t: the signs of the friends, x: the messages, c: how many of mine are not opened yet, ticks: False when nobody asked for that."""
    v, F, got = pairs(V), F or [], got or {}; chat = chat if chat in F else None; new = [k[1:] for k, n in v.items() if k[0] == 'm' and int(n) > 0 and k[1:] in F and k[1:] != chat]
    calls = {k[1:]: load(d) for k, d in v.items() if k[0] == 'd' and k[1:] in F}; rings = {k[1:]: load(d) for k, d in v.items() if k[0] == 'c' and k[1:] in F}; old = ['d' + p for p, d in calls.items() if now() - d['t'] > INVITE] + ['c' + p for p, d in rings.items() if now() - d['t'] > CALL_RING] + (['m' + chat] if chat and 'm' + chat in v else [])
    T, U, last = [] if 't' in got else ['t:' + p for p in F], ['u:' + p for p in new], next((m[3] for m in map(load, got.get('x') or []) if m[0] != me), '') if chat else ''; ask = {'here': ['SET', 't:' + me, 1, 'EX', ONLINE] if F and here else 0, 'k': ['MGET', *T, *U] if T or U else 0,          # without friends nobody needs to know who is here
        'v': ['HDEL', 'v:' + me, *old] if old else 0, 'r': ['SET', 'R:%s:%s' % (chat, me), last, 'EX', SHOWN] if last else 0}; ask = {k: c for k, c in ask.items() if c}          # only what is needed, every command counts. r: the friend hears from op_peek how far I have read
    out = dict(zip(ask, db(*ask.values()) if ask else [])); L = out.get('k') or []; signs, names = got.get('t', L[:len(T)]), L[len(T):]; on = [p for p, o in zip(F, signs) if o]
    return {'friends': len(F), 'on': on, 'asks': asks, 'new': [{'id': p, 'name': load(n)['name'], 'n': int(v['m' + p])} for p, n in zip(new, names) if n],
        'duels': [{'id': p, 'name': d['name'], 'room': d['room']} for p, d in calls.items() if 'd' + p not in old],
        'rings': [{'id': p, 'name': d['name'], 'n': d['n']} for p, d in rings.items() if 'c' + p not in old],
        'chat': talk(me, chat, chat in on, got.get('x'), got.get('c'), got.get('ticks', True)) if chat else None}


def op_beat(b, ip):
    """Every open game sends this at its start, when op_peek says that something is new, and now and then. chat: the friend whose chat is on the screen, ticks: False when the game knows already which of its messages were read.
    pals: the pass with its friends, then the database need not say again who they are. off: it was just closed, from a game before version 39."""
    if b.get('off'): u, = signed(b); db(['DEL', 't:' + u['id']]); return {}
    me, f, F, ticks = str(b.get('id')), b.get('chat'), pals_in(b.get('pals'), b.get('id')), b.get('ticks') is not False; f, known_, got = f if is_id(f) else None, F is not None, {'ticks': ticks}
    u, V, asks, n, *L = signed(b, ('HGETALL', 'v:'), ('SCARD', 'i:'), ('GET', 'n:'), *([] if known_ else [('SMEMBERS', 'f:')]), *([['LRANGE', chat_key(me, f), 0, CHAT_MOST - 1]] if f else []), *([['HGET', 'v:' + f, 'm' + me]] if f and ticks else []), also=['t:' + x for x in F or []])
    if not known_: F = L.pop(0) or []
    elif any(k[1:] not in F for k in pairs(V)): F, known_ = db(['SMEMBERS', 'f:' + me])[0] or [], False          # somebody who is not in the pass has written, so it is too old
    else: got['t'] = L[len(L) - len(F):]
    if f: got.update(x=L[0], c=L[1] if ticks else 0)
    return all_news(me, V, asks, F, n, f, b.get('here') is not False, got, b['pals'] if known_ else None)          # an old pass is never made longer, so it ends by itself


def all_news(p, V, asks, F, n, chat=None, here=True, got=None, pals=None): return dict(pulse(p, V, asks, F, chat, here, got), n=n, ear=ear(p), pals=pals or pals_pass(p, F or []))          # with the passes for asking less until something is new


def op_say(b, ip):
    """A message to a friend. key: the game's own mark, so sending again after a lost answer never doubles it. lite: only the chat comes back. Games from before version 39 want to hear everything, and say with ty if the friend was told about typing."""
    me, p, key, lite = str(b.get('id')), b.get('friend'), b.get('key'), b.get('lite') is True; f = p if is_id(p) else '-'; k = chat_key(me, f)
    u, F, L, *R, on, bell, raw = signed(b, ('SMEMBERS', 'f:'), ['LRANGE', k, 0, CHAT_MOST + 9], *([] if lite else [('HGETALL', 'v:'), ('SCARD', 'i:')]), also=[x + f for x in ('t:', 'j:', 'u:')]); F, L = F or [], L or []
    if p not in F: raise Oops('friend', 'You are not friends any more.')
    agreed(u); tell = lambda L, n, ticks: {'chat': talk(me, p, bool(on), L[:CHAT_MOST], n, ticks)} if lite else pulse(me, *R, F, p, False, {'x': L[:CHAT_MOST], 'c': n, 'ticks': ticks})
    text = clean_text(b.get('text')); key = key if is_key(key) else code(8); last = [load(m) for m in L[:10]]
    if any(m[0] == me and m[3] == key for m in last): return tell(L, 0, False)
    m, fresh = dump([me, int(now()), text, key, code(4)]), not last or now() // 3600 != last[0][1] // 3600; n, size, *_ = db(['HINCRBY', 'v:' + p, 'm' + me, 1], ['LPUSH', k, m], poke(p), *([['EXPIRE', 'v:' + p, CHAT_LIFE]] if fresh or not on else []),          # who is playing reads it soon, and then it is gone from there
        *([['EXPIRE', k, CHAT_LIFE]] if fresh else []), *([['LTRIM', k, 0, CHAT_MOST - 1]] if len(L) >= CHAT_MOST + 9 else []), *([['DEL', 'T:%s:%s' % (p, me)]] if b.get('ty') is not False else []))
    if size == len(L) + 1: L = [m, *L]
    else:          # somebody else was writing in this very moment. It can be this same message: when an answer takes long the phone sends it again, and the first one is still on its way. Then only the one that was there first stays
        L = db(['LRANGE', k, 0, CHAT_MOST + 9], ['EXPIRE', k, CHAT_LIFE])[0] or [m]; at = L.index(m) if m in L else 0
        if any(x[0] == me and x[3] == key for x in map(load, L[at + 1:])):
            left = db(['LREM', k, 1, m], ['HINCRBY', 'v:' + p, 'm' + me, -1])[1]; L.remove(m)
            if left < n - 1 + sum(load(x)[0] == me for x in L[:at]): left = db(['HINCRBY', 'v:' + p, 'm' + me, 1], ['EXPIRE', 'v:' + p, CHAT_LIFE], poke(p))[0]          # too few: the friend has opened the chat since then. What is counted there now came later, and this one was never among it
            return tell(L, max(0, left), True)
    ring(p, me, u['name'], 'say', n == 1, (on, bell, raw)); return tell(L, n, True)


def op_invite(b, ip):
    """Asks a friend who is online to duel. It is a room only this friend can enter. When both ask each other, the duel starts."""
    u, save, d, V, F = signed(b, ('GET', 's:'), ('GET', 'm:'), ('HGETALL', 'v:'), ('SMEMBERS', 'f:')); p = b.get('friend')
    if p not in (F or []): raise Oops('friend', 'You are not friends any more.')
    if d and any(x['id'] == p for x in (load(db(['GET', 'd:' + d])[0]) or {}).get('p', [])): return {'duel': d}          # the two are called to a duel already. Asked twice, because the answer got lost, or the other one was faster
    me = ticket(b, u, load(save)); raw, on, theirs, bell = db(['MGET', 'u:' + p, 't:' + p, 's:' + p, 'j:' + p])[0]; name = load(raw)['name']; bell = bell and not banned(load(raw)); got = load(pairs(V).get('d' + p))
    if got and now() - got['t'] <= INVITE:
        host = load(db(['GETDEL', 'c:' + got['room']])[0]); db(['HDEL', 'v:' + u['id'], 'd' + p])
        if host:
            db(['DEL', 'm:' + u['id']]); d = start_duel(me, host, got['room'])
            if d: return {'duel': d}
    if not on and not (bell and push_key()): raise Oops('away', name + ' is not online any more.')
    if sum(i in CARDS for i in (load(theirs) or {}).get('found') or {}) < 3: raise Oops('team', name + ' needs 3 characters before you can duel.')
    c = make_room(dict(me, to=p)); db(['HSET', 'v:' + p, 'd' + u['id'], dump({'room': c, 'name': u['name'], 't': int(now())})], ['EXPIRE', 'v:' + p, CHAT_LIFE], poke(p)); rang = ring(p, u['id'], u['name'], 'duel')
    if not on and not rang: db(['DEL', 'c:' + c], ['HDEL', 'v:' + p, 'd' + u['id']]); raise Oops('away', name + ' cannot be reached right now. Try again in a minute.')
    return {'room': c, 'duel': None, 'on': bool(on)}


def op_decline(b, ip):
    u, V = signed(b, ('HGETALL', 'v:')); p = b.get('friend'); d = load(pairs(V).get('d%s' % p))
    if d: db(['SET', 'y:' + d['room'], 1, 'EX', 600], ['DEL', 'c:' + d['room']], ['HDEL', 'v:' + u['id'], 'd' + p])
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


def start_duel(a, z, room=''):
    """a and z: {id, name, lv, team}. room: the code that brought them together, nothing when both looked for anyone, see op_leave. Returns the new duel's name, or None when z was taken by somebody else a moment ago."""
    d = code(12); order = list(STATS); random.SystemRandom().shuffle(order)
    if not db(['SET', 'd:' + d, dump({'p': [a, z], 'order': order, 'coin': [secrets.randbelow(2) for _ in STATS], 't': now(), 'room': room}), 'EX', DUEL_LIFE], ['SET', 'm:' + a['id'], d, 'NX', 'EX', 60])[1]: db(['DEL', 'd:' + d]); return None          # first the duel, then the call, so nobody is called to a duel that is not there yet
    if not db(['SET', 'm:' + z['id'], d, 'NX', 'EX', 60])[0]: take_back(d, a); return None
    return d


def take_back(d, *who): db(['HSET', 'p:' + d, 'e', 1], ['HSET', 'p:' + d, 'off', 1], ['EXPIRE', 'p:' + d, DUEL_LIFE], ['DEL', 'd:' + d, *['m:' + p['id'] for p in who]])          # off: somebody may have seen the duel already, and then it is remembered in _duels. op_duel reads p: every time. e: it is over, and it comes before the calls go


def hang_up(d, *who):
    """Takes the calls to a duel away that is over. Whoever was called to a newer one in this very moment keeps that call."""
    for p, x in zip(who, db(*[['GETDEL', 'm:' + p] for p in who])):
        if x and x not in (d, '-' + d): db(['SET', 'm:' + p, x, 'NX', 'EX', 60])


def ticket(b, u, save):
    return {'id': u['id'], 'name': u['name'], 'lv': level(save), 'team': make_team(b.get('team'), save), 't': now()}


def called(d): return d if d and d[0] != '-' and db(['EXISTS', 'd:' + d])[0] else None          # d: what m: says. -: they have looked at that duel already, see op_duel


def op_find(b, ip):
    """Asked again and again while waiting. Everybody who waits sits in one room. Whoever looks sits down there too and takes two out in one go, themself and somebody else. Only when both were still there the duel begins, so however many look at the same time, nobody is taken twice.
    look: False when the game only asks if it was called in the meantime. That is one command, and every second time is enough."""
    quick = b.get('look') is False; u, d, *save = signed(b, ('GET', 'm:'), *([] if quick else [('GET', 's:')])); p, me = u['id'], None if quick else ticket(b, u, load(save[0])); d = called(d)
    if d or quick: return {'duel': d}
    for i in range(5):
        if i: d = called(db(['GET', 'm:' + p])[0])          # somebody took me while I was choosing
        if d: return {'duel': d}
        L = [load(x) for x in pairs(db(['HSET', WAITING, p, dump(me)], ['HGETALL', WAITING])[1]).values()]; old = [x['id'] for x in L if now() - x['t'] >= 3 * FRESH]; L = [x for x in L if x['id'] != p and now() - x['t'] < FRESH]
        if old: db(['HDEL', WAITING, *old])          # they closed the game without saying so. Long ago, so it is nobody who sits down again right now
        if not L: return {'duel': None}          # I sit there now, and whoever comes next finds me
        z = random.choice(L); raw, n = db(['HGET', WAITING, z['id']], ['HDEL', WAITING, p, z['id']], whole=True)
        if n == 2: d = start_duel(me, load(raw) or z)          # raw: they may have come back with other cards since I looked
        if d: return {'duel': d}
    db(['HSET', WAITING, p, dump(me)]); return {'duel': None}


def op_leave(b, ip):
    """Stop looking for anyone, or with room: stop waiting for a friend there. duel: somebody has called this player to just that in the meantime. The game gives it up, so the other one does not sit there alone. A duel that began in another way is not touched."""
    u, = signed(b); p, c = u['id'], b.get('room'); c = c if isinstance(c, str) and re.fullmatch('[%s]{4}' % ABC, c) else ''
    there, d = db(['GET', 'c:' + c] if c else ['HDEL', WAITING, p], ['GET', 'm:' + p]); r = load(there) if c else None
    if r and r['id'] == p: there = db(['DEL', 'c:' + c], *([['HDEL', 'v:' + r['to'], 'd' + p], poke(r['to'])] if r.get('to') else []))[0]
    if not there and not d: time.sleep(0.4); d, = db(['GET', 'm:' + p])          # not there any more: when somebody takes them out in this very moment, the call comes right after it
    m = load(db(['GET', 'd:' + d])[0]) if d and d[0] != '-' else None; return {'duel': d if m and m.get('room', c) == c else None}


def op_room(b, ip):
    """A room for a friend: a code of four letters that works for ten minutes."""
    u, save = who(b); return {'room': make_room(ticket(b, u, save))}


def make_room(me):
    db(['DEL', 'm:' + me['id']])
    for _ in range(8):
        c = code(4)
        if db(['SET', 'c:' + c, dump(me), 'NX', 'EX', 600])[0]: return c
    raise busy()


def op_wait(b, ip):
    """no: the friend who was invited does not want to play now."""
    c = b.get('room'); c = c if isinstance(c, str) and re.fullmatch('[%s]{4}' % ABC, c) else '-'; u, d, no = signed(b, ('GET', 'm:'), also=['y:' + c]); return {'duel': called(d), 'no': bool(no)}


def op_join(b, ip):
    u, save = who(b); limit('join', u['id'], 30, 600); me = ticket(b, u, save); c = str(b.get('room') or '').upper().strip()
    host = load(db(['GET', 'c:' + c])[0]) if re.fullmatch('[%s]{4}' % ABC, c) else None
    if host and host.get('to') not in (None, u['id']): host = None          # an invitation is only for that friend
    if host and host['id'] == u['id']: raise Oops('room', 'This is your own code. Send it to a friend.')
    if not host or not db(['GETDEL', 'c:' + c])[0]:
        d = called(db(['GET', 'm:' + u['id']])[0])
        if d: return {'duel': d}          # asked twice, because the answer got lost: we are in this duel already
        raise Oops('room', 'Somebody else was faster.' if host else 'No duel with this code. Codes work for 10 minutes.', 404)
    db(['DEL', 'm:' + u['id']], ['HDEL', 'v:' + u['id'], 'd' + host['id']]); d = start_duel(me, host, c)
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


def chosen(flat): return {k: load(v) for k, v in pairs(flat).items()}          # what both sides have played so far


_duels = {}          # the last duels this program has read. What is in d: never changes


def duel_pass(d, pid): return seal('duel:%s:%s' % (d, pid))          # shows that this player was let in and is one of the two


def op_duel(b, ip):
    """Look at the duel, and with round and card also play. Each side only ever sees a choice once both are in. pass: from the answer before. With it a look is one command, and a duel is looked at all the time. It is good for looking only. Whoever plays a card or gives up has to be logged in and not banned, like everywhere else."""
    d, pid, mark, call = b.get('duel'), b.get('id'), b.get('pass'), None
    if not isinstance(d, str) or not re.fullmatch('[%s]{12}' % ABC, d): raise Oops('gone', 'This duel is over.', 404)
    m, ask = _duels.get(d), ['HGETALL', 'p:' + d]
    if m and 'card' not in b and not b.get('quit') and now() - m['t'] < DUEL_LIFE and is_id(pid) and isinstance(mark, str) and hmac.compare_digest(mark.encode('utf-8', 'replace'), duel_pass(d, pid).encode()): came_in(b, mark); flat = db(ask)[0]
    else:
        u, flat, call, raw = signed(b, ask, ('GET', 'm:'), also=['d:' + d]); pid, m = u['id'], load(raw)          # the save is not needed here
        if not m: raise Oops('gone', 'This duel is over.', 404)
        with _gate:
            _duels[d] = m
            while len(_duels) > DUELS: del _duels[next(iter(_duels))]
    picks, me = chosen(flat), next((s for s in (0, 1) if m['p'][s]['id'] == pid), None)
    if me is None: raise Oops('gone', 'This is not your duel.', 403)
    if picks.get('off'): raise Oops('gone', 'This duel is over.', 404)          # see take_back()
    t = now(); st = play_out(m, picks, t); put = []
    if not st['over']:
        if call == d:          # -: the call has reached this player. Until the duel is over nobody else can take them, see start_duel()
            was, _, over = db(['GET', 'm:' + pid], ['SET', 'm:' + pid, '-' + d, 'EX', 60], ['HGET', 'p:' + d, 'e'], whole=True)
            if was not in (d, '-' + d): db(['SET', 'm:' + pid, was, 'EX', 60] if was else ['DEL', 'm:' + pid])          # this answer took so long that the duel is over and a newer one has called them
            elif over: hang_up(d, pid)
        put = [(k, {'c': c, 'h': False, 't': t, 'auto': 1}) for k, c in st['late']]
        if b.get('quit'): put.append(('x%d' % me, 1))
        elif 'card' in b and b.get('round') == st['n'] and not st['got'][me] and not any(k == '%d%d' % (st['n'], me) for k, _ in put):
            if type(b['card']) is not int or b['card'] not in st['left'][me]: raise Oops('card', 'You cannot play this card now.')
            put.append(('%d%d' % (st['n'], me), {'c': b['card'], 'h': bool(b.get('cheer')) and st['cheer'][me], 't': t}))
    if put:
        picks = chosen(db(*[['HSETNX', 'p:' + d, k, dump(v)] for k, v in put], *([] if picks else [['EXPIRE', 'p:' + d, DUEL_LIFE]]), ['HGETALL', 'p:' + d])[-1])
        if picks.get('off'): raise Oops('gone', 'This duel is over.', 404)          # called off in this very moment
        st = play_out(m, picks, now())
    foe = 1 - me; out = {'me': m['p'][me]['team'], 'foe': m['p'][foe]['team'], 'name': m['p'][foe]['name'], 'pid': m['p'][foe]['id'], 'lv': m['p'][foe]['lv'], 'order': m['order'], 'over': st['over'], 'pass': duel_pass(d, pid),
        'rounds': [{'mine': r['c'][me], 'foe': r['c'][foe], 'myCheer': r['h'][me], 'foeCheer': r['h'][foe], 'win': r['w'] == me, 'coin': r['coin']} for r in st['rounds']]}
    if st['over']:
        win, k, R = m['p'][0 if st['wins'][0] == 2 else 1]['id'], 'A:d:' + today(), [['SISMEMBER', x + pid, out['pid']] for x in ('f:', 'i:', 'o:')]
        first, *R = [0, *db(*R)] if picks.get('e') else db(['HSETNX', 'p:' + d, 'e', 1], *R, ['SET', 'e:' + d, 1, 'EX', DUEL_LIFE], ['INCR', 'w:' + win], ['INCR', k], ['EXPIRE', k, 40 * 86400])          # the mark and the counting go together, so a win is never forgotten
        out.update(won=st['wins'][me] == 2, left='foe' if st['gone'] == foe else 'me' if st['gone'] == me else '', rel=next((w for w, y in zip(('friend', 'asked', 'sent'), R) if y), ''))
        if first or call == d:          # both can be found again. But whoever has not looked at this duel yet keeps the call, and hears of it also when the other one has left already
            ids = [p['id'] for p in m['p']]; old = [p for p, v in zip(ids, db(['MGET', *['m:' + p for p in ids]])[0]) if v == '-' + d or v == d and p == pid]
            if old: hang_up(d, *old)
        if not first and not picks.get('e'): db(['DECR', 'w:' + win], ['DECR', k])          # the other side was faster by a moment, so it was counted already
    else: out.update(chosen=bool(st['got'][me]), ready=bool(st['got'][foe]), secs=max(0, math.ceil(st['ends'][me] - now())))
    return out


def op_again(b, ip):
    """The result of a duel is on the screen: once more against the same player? team: I would like to, off: I went away, pal: I asked to be friends.
    Asked again and again, so a look is one command. When both would like to, whoever comes second starts the new duel, and the other one finds it with the next look."""
    d = b.get('duel'); d = d if isinstance(d, str) and re.fullmatch('[%s]{12}' % ABC, d) else '-'; k = 'R:' + d
    u, raw, over, new, *marks = signed(b, also=['d:' + d, 'e:' + d, k] + [k + x for x in ('0', '1', 'f0', 'f1')]); m = load(raw) if over else None
    me = next((s for s in (0, 1) if m['p'][s]['id'] == u['id']), None) if m else None
    if me is None: raise Oops('gone', 'A rematch is not possible any more.', 404)
    foe = 1 - me; mine, theirs, my, their = marks[me], marks[foe], k + str(me), k + str(foe)
    if b.get('off'): new = db(['SET', my, 0, 'EX', DUEL_LIFE], ['GET', k])[1]; return {'duel': new if new != '-' else None}          # a duel that began a moment ago is given up by the phone
    if b.get('pal') and not marks[2 + me]: db(['SET', k + 'f%d' % me, 1, 'EX', DUEL_LIFE])
    if not new and 'team' in b and theirs != '0':
        brake('again', u['id'], 90, 600); mine = dump(ticket(b, u, load(db(['GET', 's:' + u['id']])[0]))); theirs = db(['SET', my, mine, 'EX', WISH], ['GET', their])[1]          # first my wish, then a look at the other one, so of two at the same moment at least one sees both
    if not new and all(w not in (None, '0') for w in (mine, theirs)) and db(['SET', k, '-', 'NX', 'EX', 10])[0]:
        db(['DEL', 'm:' + u['id']]); new = start_duel(load(mine), load(theirs), '-')
        if not new: theirs = '0'; db(['DEL', k], ['SET', their, 0, 'EX', DUEL_LIFE])          # already in a duel with somebody else
        elif db(['SET', k, new, 'EX', DUEL_LIFE], ['GET', their])[1] == '0': db(['DEL', k]); take_back(new, *m['p']); new, theirs = None, '0'          # went away in this very moment
    return {'duel': new if new != '-' else None, 'want': theirs not in (None, '0'), 'gone': theirs == '0', 'pal': bool(marks[2 + foe])}


# ---------- the admin panel, see admin/index.html ----------
# Two things open it: being logged in as Ary or Takku, and the admin code. The code is a setting on Vercel and is never written down here.
BOSSES, CODE_MIN, TRIES, LOCKED = {'n:ary': 'Ary', 'n:takku': 'Takku'}, 16, 8, 900
GIFT_MAX = {'kaudi': 100000, 'gems': 500}; EGGS_MAX, GIFT_DAYS, OPEN_GIFTS = 10, 14, 5


def note(me, what, name=''): db(['LPUSH', 'A:log', dump({'t': int(now()), 'who': me, 'what': what, 'name': name})], ['LTRIM', 'A:log', 0, 299])


def admin_code(): v = (os.environ.get('ADMIN_CODE_ARY') or '').strip(); return v if len(v) >= CODE_MIN else ''          # one code for both, the setting kept its first name
def is_code(v): return bool(admin_code()) and isinstance(v, str) and len(v) <= 200 and hmac.compare_digest(digest(v.strip()), digest(admin_code()))


def boss(b):
    """Who is asking? The first right code ties the panel to that player for good, so later nobody gets in by taking the name."""
    u, = signed(b); pid = u.pop('id'); me = u.get('boss') or BOSSES.get(name_key(u['name']))
    if not me: raise Oops('admin', 'Only Ary and Takku can open this.', 403)
    if not admin_code(): raise Oops('nocode', 'No admin code is set yet.', 503)
    k = 'A:no:' + pid; n = db(['INCR', k], ['EXPIRE', k, LOCKED])[0]          # counted before looking, so many tries at once do not help
    if n > TRIES: raise Oops('slow', 'Too many wrong codes. Please wait 15 minutes.', 429)
    if not is_code(b.get('code')): note(me, 'typed a wrong admin code'); raise Oops('code', 'That code is not right.', 401)
    db(['DEL', k])
    if not u.get('boss'):
        w = 'A:who:' + me; _, had, owner = db(['SET', w, pid, 'NX'], ['GET', w], ['GET', name_key(u['name'])])
        if owner != pid or had != pid and db(['EXISTS', 'u:' + had])[0]: raise Oops('admin', 'The panel belongs to another ID.', 403)
        with alone(pid, 4): u = still(b, pid); u['boss'] = me; db(['SET', w, pid], ['SET', 'u:' + pid, dump(u), 'XX'])
    return me


def num(v, lo=0, hi=10 ** 9): return max(lo, min(hi, int(v))) if isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and abs(v) < 1e15 else lo
def words(v, most): return ''.join(ch for ch in ' '.join(v.split()) if unicodedata.category(ch)[0] != 'C' or ch == '\u200d')[:most] if isinstance(v, str) else ''


def everybody():
    """All players as (id, name, made, last seen, level, plays now). Only the panel asks for this."""
    if not tidied('A:ids:done'):          # once: players from before the panel are put on the list too
        cur = '0'
        while True:
            cur, ks = db(['SCAN', cur, 'MATCH', 'u:*', 'COUNT', 500])[0]
            if ks: db(['SADD', 'A:ids', *[k[2:] for k in ks]])
            if str(cur) == '0': break
        db(['SET', 'A:ids:done', 1])
    ids, out = db(['SMEMBERS', 'A:ids'])[0] or [], []
    for i in range(0, len(ids), 200):
        ps = ids[i:i + 200]; got = db(['MGET', *[k + p for k in ('u:', 'a:', 't:') for p in ps]])[0]; m = len(ps)
        for p, u, a, on in zip(ps, got[:m], got[m:2 * m], got[2 * m:]):
            if u: u = load(u); t, lv = load(a) or (0, 1); out.append({'id': p, 'name': u['name'], 'at': u.get('at', 0), 'seen': t, 'lv': lv, 'on': (bool(on) or now() - t < 300) and not banned(u), 'boss': bool(u.get('boss')) or name_key(u['name']) in BOSSES, 'ban': (banned(u) or {}).get('until', 0)})
    return out


def target(b):
    p = b.get('pid'); raw = db(['GET', 'u:' + p])[0] if is_id(p) else None
    if not raw: raise Oops('nobody', 'This player is not there any more.', 404)
    return p, load(raw)


def whose(p, u): k = name_key(u['name']); return u.get('boss') or (BOSSES[k] if k in BOSSES and db(['GET', k])[0] == p else None)          # Ary or Takku, when this player is one of them, also before they opened the panel for the first time
def is_boss(p, u): return bool(whose(p, u))


def sure(b):
    if b.get('sure') is not True: raise Oops('sure', 'Please confirm this first.')


def reports():
    """The open reports, the newest first. A report goes away by itself after REPORT_KEEP, and then it is taken off the list here."""
    ids = db(['SMEMBERS', 'A:reps'])[0] or []
    if not ids: return []
    L = [load(r) for r in db(['MGET', *['A:rep:' + i for i in ids]])[0]]; gone = [i for i, r in zip(ids, L) if not r]
    if gone: db(['SREM', 'A:reps', *gone])
    return sorted((r for r in L if r), key=lambda r: -r['t'])


def adm_home(b, me):
    if b.get('hello') is True: note(me, 'opened the panel')
    t0 = time.time(); L = everybody(); days = [today(d) for d in range(7)]; r = db(*[c for d in days for c in (['PFCOUNT', 'A:p:' + d], ['GET', 'A:d:' + d])], ['HGETALL', 'A:use'], ['GET', 'A:post']); use = {d: int(n) for d, n in pairs(r[-2]).items()}; ms = int((time.time() - t0) * 1000); new = [today(at=p['at']) for p in L]; R, names = reports(), {p['id']: p['name'] for p in L}
    return {'reports': len(R), 'told': [{'id': r['id'], 'name': names.get(r['pid'], r['name']), 'from': names.get(r['by'], r['from']), 'why': r['why'], 't': r['t'], 'gone': r['pid'] not in names} for r in R[:50]], 'players': len(L), 'online': sum(p['on'] for p in L), 'days': [{'day': d, 'new': new.count(d), 'played': int(r[i * 2] or 0), 'duels': int(r[i * 2 + 1] or 0), 'used': use.get(d, 0)} for i, d in enumerate(days)],
        'newest': sorted(L, key=lambda p: -p['at'])[:8], 'gifts': open_gifts(r[-1]), 'ms': ms, 'bell': bool(push_key()), 'used': sum(n for d, n in use.items() if d[:7] == days[0][:7]), 'most': MONTH_MOST}


def adm_players(b, me):
    """Part of a name is enough. Without one: whoever played last."""
    q = b.get('q'); q = name_key(q[:40])[2:] if isinstance(q, str) else ''; L = [p for p in everybody() if q in name_key(p['name'])[2:]]
    return {'found': len(L), 'list': sorted(L, key=lambda p: (name_key(p['name'])[2:] != q, not p['on'], -p['seen']))[:40]}


def adm_player(b, me):
    p, u = target(b); safe = is_boss(p, u); raw, w, box, a, on, has, F, bell = db(['GET', 's:' + p], ['GET', 'w:' + p], ['HGETALL', 'g:' + p], ['GET', 'a:' + p], ['EXISTS', 't:' + p], ['EXISTS', 'b:' + p], ['SCARD', 'f:' + p], ['EXISTS', 'j:' + p]); s = load(raw) or {}; part = lambda k: s[k] if isinstance(s.get(k), dict) else {}          # a save from before version 37 comes from the player's phone, so nothing in it is trusted
    t, lv = load(a) or (0, 1); f, x = part('found'), part('x')
    return {'id': p, 'name': u['name'], 'at': u.get('at', 0), 'boss': safe, 'lost': bool(u.get('lost')), 'ban': banned(u), 'seen': t, 'lv': lv, 'on': (bool(on) or now() - t < 300) and not banned(u), 'pass': bool(has), 'bell': bool(bell), 'friends': F, 'wins': int(w or 0), 'kaudi': num(part('w').get('kaudi')), 'gems': num(part('w').get('gems')), 'hearts': num(part('w').get('hearts', part('w').get('gems'))), 'xp': num(x.get('xp')),
        'found': {i: num(f.get(i)) for i in CARDS if num(f.get(i))}, 'eggs': {r: num(part('inv').get(r)) for r in STARS if num(part('inv').get(r))}, 'gifts': [g for g in map(load, pairs(box).values()) if g['until'] > now() and 'from' not in g]}          # gifts between friends are their own business


def adm_gift(b, me):
    """To one player, or with pid 'all' to everybody who has an ID now. The page makes the gift's id, so pressing twice still sends it once."""
    gid, eggs = b.get('gid'), b.get('eggs') if isinstance(b.get('eggs'), dict) else {}; g = {k: num(b.get(k), 0, m) for k, m in GIFT_MAX.items()}; g['eggs'] = {r: num(eggs.get(r), 0, EGGS_MAX) for r in STARS if num(eggs.get(r), 0, EGGS_MAX)}
    if not isinstance(gid, str) or not re.fullmatch('[%s]{8}' % ABC, gid): raise Oops('bad', 'Could not read that.')
    if not g['kaudi'] and not g['gems'] and not g['eggs']: raise Oops('empty', 'Put something in the gift first.')
    sure(b); t = int(now()); g.update(id=gid, note=words(b.get('note'), 120), by=me, at=t, until=t + GIFT_DAYS * 86400)
    what = ', '.join(['%d %s' % (g[k], n) for k, n in (('kaudi', 'Kaudi'), ('gems', 'Gem' if g['gems'] == 1 else 'Gems')) if g[k]] + ['%d %s egg%s' % (n, r, '' if n == 1 else 's') for r, n in g['eggs'].items()])
    if b.get('pid') == 'all':
        L = open_gifts(db(['GET', 'A:post'])[0])
        if any(x['id'] == gid for x in L): return {}
        if len(L) >= OPEN_GIFTS: raise Oops('many', 'Five gifts to everyone are still open. Take one back first.')
        db(['SET', 'A:post', dump(L + [g])]); note(me, 'sent a gift to everyone: ' + what); return {}
    p, u = target(b); late = overdue(db(['HGETALL', 'g:' + p])[0])
    if db(['HSETNX', 'g:' + p, gid, dump(g)], ['EXPIRE', 'g:' + p, GIFT_LIFE], poke(p, 'T'), *([['HDEL', 'g:' + p, *late]] if late else []))[0]: note(me, 'sent a gift: ' + what, u['name'])          # T: an open game looks at the server and finds it
    return {}


def adm_takeback(b, me):
    """Stops a gift. Whoever has opened it already keeps it."""
    gid = b.get('gid')
    if not isinstance(gid, str): raise Oops('bad', 'Could not read that.')
    if b.get('pid') == 'all':
        L = open_gifts(db(['GET', 'A:post'])[0]); left = [g for g in L if g['id'] != gid]
        if len(left) < len(L): db(['SET', 'A:post', dump(left)]); note(me, 'took back a gift to everyone')
        return {}
    p, u = target(b); gone = db(['HDEL', 'g:' + p, gid])[0]
    if gone: note(me, 'took back a gift', u['name'])
    return {'gone': bool(gone)}


def the_report(b):
    k = word(b, 'rid'); r = load(db(['GET', 'A:rep:' + k])[0]) if re.fullmatch('[%s]{12}' % ABC, k) else None
    if not r: raise Oops('nobody', 'This report is closed already.', 404)
    return r


def adm_report(b, me):
    """One report with everything in it, and how the player it is about stands now."""
    r = the_report(b)
    try: p = adm_player({'pid': r['pid']}, me)
    except Oops: p = None          # deleted in the meantime
    return {'report': r, 'player': p}


def adm_done(b, me):
    """Closes a report. It is deleted, only a line in the history stays."""
    r = the_report(b); db(['DEL', 'A:rep:' + r['id']], ['SREM', 'A:reps', r['id']]); note(me, 'closed a report', r['name']); return {}


def adm_rename(b, me):
    """Takes a bad name away, never from the two admins. The player gets a plain one at once, and the next one they choose is free. Nobody can have the old one again, but it still works for logging in, so nobody is locked out."""
    p, u = target(b)
    if is_boss(p, u): raise Oops('safe', 'Ary and Takku keep their names.', 403)
    sure(b)
    with alone(p, 4):
        u = load(db(['GET', 'u:' + p])[0]); was = u['name'] if u else ''
        if not u: raise Oops('nobody', 'This player is not there any more.', 404)
        if u.get('lost'): raise Oops('plain', 'This name was taken away already. The player has not chosen a new one yet.')
        name = next((n for n in ('Player %d' % (1000 + secrets.randbelow(9000)) for _ in range(9)) if db(['SET', name_key(n), p, 'NX'])[0]), None)
        if not name: raise busy()
        mine = db(['GET', name_key(was)])[0] == p; u.update(name=name, lost=name_key(was) if mine else '-'); db(unlisted(was, p), listed(name, p), ['SET', 'u:' + p, dump(u)], *([['SET', name_key(was), '-' + p]] if mine else []), poke(p, 'T'))
    note(me, 'took a name away, now ' + name, was); return {'name': name}


def adm_remove(b, me):
    """Deletes a player for good, never one of the two admins. The name has to be typed too, so a wrong tap removes nobody."""
    p, typed = target(b)[0], b.get('name')
    with alone(p, 4):
        u = load(db(['GET', 'u:' + p])[0])          # with the name they have now
        if not u: raise Oops('nobody', 'This player is not there any more.', 404)
        if is_boss(p, u): raise Oops('safe', 'Ary and Takku cannot be removed.', 403)
        sure(b)
        if not isinstance(typed, str) or len(typed) > 40 or name_key(typed) != name_key(u['name']): raise Oops('typed', 'That is not the name of this player. Nobody was removed.')
        wipe(p, u)
    note(me, 'removed a player', u['name']); return {}


BANS = {1: '1 hour', 24: '1 day', 72: '3 days', 168: '7 days', 720: '30 days'}


def adm_ban(b, me):
    """No online play for some time, never for the two admins. It ends by itself. hours 0 ends it now."""
    p, u = target(b); hours = b.get('hours')
    if is_boss(p, u): raise Oops('safe', 'Ary and Takku cannot be banned.', 403)
    if type(hours) is not int or hours and hours not in BANS: raise Oops('bad', 'Choose how long the ban is.')
    sure(b)
    with alone(p, 4):
        u = load(db(['GET', 'u:' + p])[0]); had = banned(u) if u else None
        if not u: raise Oops('nobody', 'This player is not there any more.', 404)
        u.pop('ban', None)
        if hours: u['ban'] = {'until': int(now()) + hours * 3600, 'why': words(b.get('why'), 120), 'by': me}
        db(['SET', 'u:' + p, dump(u), 'XX'], poke(p), *([['DEL', 't:' + p], ['HDEL', WAITING, p]] if hours else []))          # the poke tells an open game
    if hours: note(me, 'banned a player for ' + BANS[hours] + (': ' + u['ban']['why'] if u['ban']['why'] else ''), u['name'])
    elif had: note(me, 'ended a ban', u['name'])
    return {}


def adm_log(b, me): return {'log': [load(v) for v in db(['LRANGE', 'A:log', 0, 99])[0] or []]}


JOBS = {k[4:]: f for k, f in list(globals().items()) if k.startswith('adm_')}


def op_admin(b, ip):
    me = boss(b); job = JOBS.get(b.get('do')) if isinstance(b.get('do'), str) else None
    if not job: raise Oops('bad', 'Could not read that.')
    return dict(job(b, me), me=me)


OPS = {k[3:]: f for k, f in list(globals().items()) if k.startswith('op_')}


def answer(raw, ip):
    """bytes in, (status, dict) out"""
    _call.ip, _call.op, _call.who, _call.n, _call.paid = ip, '', '', 0, []
    try:
        brake('all', ip, *ALL)
        try: b = json.loads(raw)
        except (ValueError, RecursionError): raise Oops('bad', 'Could not read that.')
        what = b.get('op') if isinstance(b, dict) else None; op = OPS.get(what) if isinstance(what, str) else None
        if not op: raise Oops('bad', 'Could not read that.')
        _call.op = what; may_ask(what, b); return 200, dict(op(b, ip), ok=True)
    except Oops as e:
        if e.body['code'] == 'busy' and _call.paid:          # nothing was done, so these tries were none
            with contextlib.suppress(Exception): db(*[c for k, secs in _call.paid for c in (['DECR', k], ['EXPIRE', k, secs])])
        return e.status, e.body
    except Exception as e:
        print('error', type(e).__name__, e); return 500, {'ok': False, 'code': 'broken', 'text': 'Something went wrong. Please try again.'}
    finally:
        for k, w, _, secs in purses() if _call.n else (): add_up(k, w, secs, _call.n)


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try: n = int(self.headers.get('Content-Length') or 0)
        except ValueError: n = -1
        if not 0 < n <= MAX_BODY: return self.reply(413, {'ok': False, 'code': 'big', 'text': 'Too much at once.'})
        odd = {'ok': False, 'code': 'bad', 'text': 'Could not read that.'}
        if (self.headers.get('Content-Type') or '').split(';')[0].strip().lower() != 'application/json': return self.reply(415, odd)          # a page of somebody else cannot make a visitor's browser send this kind
        raw = self.body(n); ip = (self.headers.get('x-real-ip') or self.headers.get('x-forwarded-for') or self.client_address[0]).split(',')[0].strip()
        self.reply(*answer(raw, ip) if raw else (408, odd))

    def body(self, n):
        """What was sent, or None when it does not arrive in time. Nobody may keep the server waiting."""
        raw, end = b'', time.monotonic() + WAIT
        try:
            while len(raw) < n:
                self.connection.settimeout(max(0.1, end - time.monotonic())); part = self.rfile.read1(n - len(raw))
                if not part or time.monotonic() > end: return None
                raw += part
            return raw
        except OSError: return None
        finally: self.connection.settimeout(None)

    def do_GET(self): self.reply(200, {'ok': True, 'name': 'SuppaEggs'})

    def reply(self, status, body):
        out = dump(body).encode('utf-8', 'replace'); self.send_response(status)
        for k, v in (('Content-Type', 'application/json; charset=utf-8'), ('Cache-Control', 'no-store'), ('Content-Length', len(out))): self.send_header(k, str(v))
        with contextlib.suppress(OSError): self.end_headers(); self.wfile.write(out)          # nobody may be listening any more

    def log_message(self, *a): pass
