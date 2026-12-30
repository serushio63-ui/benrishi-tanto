"""見開きで撮った講義の本（本文＋巻末の練習問題）を文字にした結果から、端末に読み込む資料を作る。本の文字も、できた物も、リポジトリに入れない。
   使い方: python3 -I tools/ocr-text.py OCRのフォルダ 見開きの幅 科目 出力.json 資料のid 資料の名前 見開きの画像のフォルダ 過去問の資料.json…
   本文は章と見出しごとの文書（題は「講義 …」）、練習問題は1肢だけの過去問（limbs）になる。図は文字にならないので「図は本の〇ページ」と書く """
import json, re, sys, pathlib, unicodedata as U, collections
from difflib import SequenceMatcher as SM
from PIL import Image
src, W, subj, out, pid, name, imgs, *have = sys.argv[1:]; k = int(W) / 1600
root = pathlib.Path(__file__).resolve().parent.parent
KANA = 'ｲﾛﾊﾆﾎ'; LAWS = {'特': 'patent', '特許法': 'patent', '実': 'utility', '実用新案法': 'utility', '意': 'design', '意匠法': 'design', '商': 'trademark', '商標': 'trademark', '商標法': 'trademark', '著': 'copyright', '不競': 'ucpa', '不競法': 'ucpa', '国願法': 'pct', '国際出願法': 'pct'}
DEF = {'tokujitsu': 'patent', 'isho': 'design', 'shohyo': 'trademark'}[subj]
known = {}
for f in (root / 'data/laws').glob('*.json'): l = json.loads(f.read_text()); known[l['key']] = {a['n'] for a in l['articles']}
cards = {c['id']: c for h in have for c in json.load(open(h)).get('cards', [])}
nk = lambda t: ''.join(c if '①' <= c <= '⑳' or c in 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ' else U.normalize('NFKC', c) for c in t)
JA = r'[぀-ヿ一-鿿々〇○×（）「」、。・：→⇒①-⑳]'
KJ = str.maketrans('口八二本', 'ロハニホ')
def fixes(t):
    """よく出る読みちがい"""
    t = re.sub(r'(意匠|商標|発明|考案|標章|商品|役務|物品|著作物|著作者|営業|製品|出願)([口八二])(?=[、。はがをにのとでも（）「」・：→⇒①-⑳]|及び|又は|若しく|並びに|について|から|自体|$)', lambda m: m[1] + m[2].translate(KJ), t)
    t = re.sub(r'(?<![窓入出人開河火間糸])口(?![頭座述授語径部調腔])', 'ロ', t)
    return re.sub(r'I{4,}(?=部)', 'III', t.replace('ジュネープ', 'ジュネーブ').replace('ウェプ', 'ウェブ').replace('製品もを', '製品bを'))
def tidy(t):
    t = nk(t).replace('·', '・').replace('(', '（').replace(')', '）').replace(':', '：').replace('?', '？').replace('⇨', '⇒').replace(';', '；').replace('~', '～').replace('*', '＊')
    return fixes(re.sub(rf'(?<={JA}) +| +(?={JA})', '', re.sub(r'(?<=\d)\. ?(?=\d)', '.', t)).strip())
# 見出しや文のうしろに小さく付く「どの年に出たか」の印。読みちがいが多く、アプリでは過去問の側から分かるので外す
EXAM = re.compile(r'\s*(?:[^\sぁ-んァ-ヶ一-龥（）()「」、。0-9]{1,2}|[1-9Q]|[論短])?\s*(?:司\s*)?[HR]\s?[\dolIe]{1,2}(?:\s*[ⅠⅡI1-9lA\-―日]|、|\s*$)(?!年).*$')
EXAM2 = re.compile(r'\s*[@©◎●®].{0,24}$')
TAILREF = re.compile(r'^[\s、,.\-ＡA-Za-z0-9イロハニホｲﾛﾊﾆﾎ/木二ⅠⅡⅣ=]*$')
ROMAN = {'I': 'Ⅰ', 'II': 'Ⅱ', 'III': 'Ⅲ', 'IV': 'Ⅳ', 'V': 'Ⅴ', 'VI': 'Ⅵ', 'VII': 'Ⅶ'}
def clean(t): return re.sub(r'(?<=[\d同・]) ?(I{1,3}|IV|VI{0,2})(?![A-Za-z])', lambda m: ROMAN[m[1]], re.sub(r'(?<=[Ⅰ-Ⅻ]) ?(I{1,3}|IV|VI{0,2})(?![A-Za-z])', lambda m: ROMAN[m[1]], EXAM2.sub('', EXAM.sub('', t))))
def rows(W_, tol):
    r = []
    for w in sorted(W_, key=lambda w: w[1] + w[3]):
        m = (w[1] + w[3]) / 2; c = next((x for x in r[-4:] if abs(x[1] - m) < tol), None)
        if c: c[0].append(w)
        else: r.append([[w], m])
    return [(sorted(a), m) for a, m in r]
pages = []
for f in sorted(pathlib.Path(src).glob('*.json')):
    L = [[a / k, b / k, c / k, d / k, t, s] for a, b, c, d, t, s in json.load(open(f))]; n = int(f.stem.split('-')[1])
    one = 0 if not L or min(w[0] for w in L) < 380 or max(w[2] for w in L) > 1220 else 400
    for side in (0, 1): pages.append((n, side, one, [[w[0] + one - 800 * side, w[1], w[2] + one - 800 * side, w[3], nk(w[4]), w[5]] for w in L if ((w[0] + w[2]) / 2 + one > 800) == bool(side)]))
cache = {}
def mark(n, side, one, w, no):
    """「解答N」の右の印を、絵で読む"""
    if n not in cache: cache.clear(); cache[n] = Image.open(next(pathlib.Path(imgs).glob(f'*-{n:03d}.jpg'))).convert('L')
    x = w[0] + 800 * side - one; y = (w[1] + min(w[3], w[1] + 20)) / 2
    d = cache[n].crop([int(v * k) for v in (x + (57, 69, 78)[len(str(no)) - 1], y - 11, x + (79, 91, 101)[len(str(no)) - 1], y + 11)]).point(lambda v: 255 * (v < 150)); b = d.getbbox()
    if not b: return '?'
    c = d.crop(b); a, h = c.size; m = c.crop((int(a * .38), int(h * .38), int(a * .62) + 1, int(h * .62) + 1)); return '×' if sum(m.histogram()[128:]) > .3 * m.size[0] * m.size[1] else '○'
CH = re.compile(r'^第\s*(\d+)\s*[章掌]\s*(.+)$'); SEC = re.compile(r'^第\s*(\d+)\s*(?![章条項号類\d年部節回])(\D.*)$')
drill = [i for i, p in enumerate(pages) if any('習問題' in w[4] and w[1] < 60 for w in p[3])]; first = drill[0] if drill else len(pages)
Q, A, warn = {}, {}, []
def drills():
    for kind in ('問題', '解答'):
        ch = sec = law = ''; cur = None; last = 0
        for i in drill:
            n, side, one, L = pages[i]; head = re.sub('.習問題', '練習問題', ' '.join(w[4] for w in L if w[1] < 50)); no = next((int(w[4]) for w in L if w[1] > 1040 and w[4].strip().isdigit()), None)
            if ('問題/' in head or '問題／' in head) and kind not in re.sub('練習問題', '', head): continue
            law = re.split('練習', head)[0].strip(); body = [w for w in L if 50 < w[1] < 1040 and w[4].strip() not in ('_', '-', '|', '—', '―', 'ー')]; x0 = 57 if side == 0 else 76
            for ws, m in rows(body, 7):
                t = ' '.join(w[4] for w in ws).strip(); c, s = CH.match(t), SEC.match(t); g = re.match(rf'^{kind}\s*(\d+)\s*(.*)$', t)
                if c and ws[0][0] < x0 + 14: ch, sec, cur = tidy(c[2]), '', None; continue
                if s and ws[0][0] < x0 + 14: sec, cur = tidy(s[2]), None; continue
                if g:
                    num, tail = g[1], g[2]
                    if last and num == f'{last + 1}0': num, tail = str(last + 1), '○ ' + tail      # 「解答3 ○」を30と読んだ時
                    cur = last = int(num); D = Q if kind == '問題' else A
                    if cur in D: warn.append(f'{kind}{cur} が2回')
                    D[cur] = dict(ch=ch, sec=sec, law=law, page=no, n=n, side=side, src='', t=[], mark=mark(n, side, one, ws[0], cur) if kind == '解答' else ''); rest = [w for w in ws if w[0] > 165]
                    if kind == '解答':
                        z = re.match(r'^\s*([○〇Oo0×Xx])', tail); z = z and ('×' if z[1] in '×Xx' else '○')
                        if z == '×': D[cur]['mark'] = z      # 文字で×と読めた時は、そちらが確か
                        if z and z != D[cur]['mark']: warn.append(f'解答{cur} の印：文字{z} 絵{D[cur]["mark"]}')
                        r = re.sub(r'^\s*[○〇Oo0×Xx]\s*', '', tail) if len(tail) > 6 else ''
                        if r and not rest: D[cur]['t'].append(tidy(r))
                    if rest: D[cur]['t'].append(tidy(' '.join(w[4] for w in rest)))
                    continue
                if not cur: continue
                D = (Q if kind == '問題' else A)[cur]
                for w in ws:
                    y = re.match(r'^\s*([RHS])\s*(\d+)\s*-\s*(\d+)\s*(?:-\s*(.))?', w[4])
                    if kind == '問題' and w[0] < 170: D['src'] = D['src'] or (w[4] if len(w[4].strip()) > 1 else ''); continue
                    D['t'].append(tidy(w[4]))
drills()
def order(D):       # 問題の番号より上に、本文の1行目がずれて読まれる事がある（行の高さの違い）。段の頭は rows がまとめる
    return {n: {**d, 't': ''.join(d['t'])} for n, d in D.items()}
Q, A = order(Q), order(A)
if set(Q) != set(A): warn.append(f'問題と解答の番号がそろわない: 問題だけ{sorted(set(Q) - set(A))} 解答だけ{sorted(set(A) - set(Q))}')
top = max(Q, default=0); gap = [i for i in range(1, top + 1) if i not in Q]
if gap: warn.append(f'番号の抜け {gap}')
PRE = r'(国願法|国際出願法|特許法|実用新案法|意匠法|商標法|不競法|商標|不競|PCT|特|実|意|商|著|民|憲|施規|施令|規|令|準|読)?'
ART = re.compile(rf'^(?:準|同)?{PRE}(\d+)((?:の\d+)*)(?:条(?!の)|(?=[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫI①-⑳柱本但た各]|$))')
def refs(t, base):
    r, law = [], base; t = re.sub(r'(?m)^（\d{1,2}）', '', t)
    for g in re.findall(r'（([^（）]*)）', t):
        for p in re.split('[、・,]', g):
            m = ART.match(p.strip())
            if m and (law := LAWS.get(m[1]) if m[1] else base) and (a := m[2] + m[3].replace('の', '_')) in known[law]: r.append(f'{law}:{a}')
    for l, a, s in re.findall(r'([^\W\d_条項号の、。・（）「」]*)(\d+)条((?:の\d+)*)', t):
        l = re.sub('^.*(?:準用|する|おいて|による|及び|又は|並びに|柱書|本文|かつ|参照|から|により|同|は|が|を|に|で|と|も)', '', l); law = LAWS.get(l) if l else base; a += s.replace('の', '_')
        if law and a in known[law]: r.append(f'{law}:{a}')
    return r
baseof = lambda law: 'utility' if '実用' in law else LAWS.get(law.strip(), DEF)
# ---- 練習問題 → limbs
lim, own, seen, off = [], [], collections.Counter(), []
flat = lambda t: re.sub(r'[\s、，,。.・（）()「」]', '', U.normalize('NFKC', t))
def parts(c):
    p = re.split(r'\n?\(([ｲﾛﾊﾆﾎ])\)', c['q']); return dict(zip(p[1::2], p[2::2])) if len(p) > 3 else {str(i + 1): x for i, x in enumerate(c['choices'])}
off_all = [(cid, a, flat(b)) for cid, c in cards.items() for a, b in parts(c).items() if len(b) > 12]
for n in sorted(set(Q) & set(A)):
    q, a = Q[n], A[n]; m = re.match(r'^\s*([RHS])\s*(\d+)\s*[-‐−–ー]\s*(\d+)\s*(?:[-‐−–ー]\s*(\S))?', q['src']); why = f"{name} 解答{n}（{a['page'] or '?'}ページ）\n{a['t']}"
    if a['mark'] in '○×' and q['t'] and a['t'] and not q['src']:      # 過去問でない、本だけの練習問題
        own.append(dict(id=f'{pid}.{n}', subject=subj, kind='drill', tf=True, topic=q['ch'], q=q['t'], choices=['○', '×'], answer=0 if a['mark'] == '○' else 1, why=why, refs=list(dict.fromkeys(refs(a['t'], baseof(q['law'])))))); continue
    if a['mark'] not in '○×' or not q['t'] or not a['t'] or not m or not m[4]: off.append((n, q['src'], a['mark'], q['t'][:20])); continue
    y = int(m[2]) + (2018 if m[1] == 'R' else 1988); no = int(m[3]); l = m[4].translate(str.maketrans('イロハニホ口木本二八ﾎ=<1lInA一', 'ｲﾛﾊﾆﾎﾛﾎﾎﾆﾊﾎﾆｲ111ﾊﾊｲ')); cid = f'past.{y}.{subj}.{no}'
    if l not in KANA + '12345': off.append((n, q['src'], '肢の字')); continue
    if m[4] in '本':  warn.append(f'問題{n} の肢の字「{m[4]}」→{l}')
    f = flat(q['t']); best = max(((SM(None, f, x[2], autojunk=False).quick_ratio(), x) for x in off_all), key=lambda z: z[0], default=(0, None)) if cards and y >= 2017 else (0, None); real = best[0] > .8 and SM(None, f, best[1][2], autojunk=False).ratio()
    if real and real > .8:
        if (best[1][0], best[1][1]) != (cid, l): warn.append(f"問題{n} {q['src']} → 公式の文は {best[1][0]}#{best[1][1]}（{real:.2f}）"); cid, l = best[1][:2]; y, no = int(cid.split('.')[1]), int(cid.split('.')[3])
    elif cid in cards: warn.append(f"問題{n} {q['src']} が、もとの問題の肢と合わない（{best[0]:.2f}）: {q['t'][:40]} ／ {parts(cards[cid]).get(l, '無し')[:40]}")
    i = f'{cid}#{l}'; seen[i] += 1
    if seen[i] > 1: off.append((n, i, '同じ肢が2回')); continue
    lim.append(dict(id=i, subject=subj, topic=q['ch'], year=y, no=no, q=q['t'], answer=0 if a['mark'] == '○' else 1, why=why, refs=list(dict.fromkeys(refs(a['t'], baseof(q['law']))))))
same = collections.defaultdict(collections.Counter)
for x in lim:
    c = cards.get(x['id'].split('#')[0])
    if c: same[x['topic']][c['topic']] += 1
for x in lim:
    c = cards.get(x['id'].split('#')[0]); x['topic'] = c['topic'] if c else same[x['topic']].most_common(1)[0][0] if same[x['topic']] else x['topic']
# ---- 本文 → docs
LABEL = {'問題の所在': '問題の所在', '判旨': '判旨', 'Memo': 'メモ', '結論': '結論', '事案': '事案', '判例': '判例', '理由': '理由', '事案の概要': '事案の概要'}
docs, D = [], None; ch = sec = law = ''
def new(t, page, base): 
    global D
    D = dict(ch=ch, sec=sec, t=t, page=page, base=base, rows=[], heads=[t]); docs.append(D)
def sect(t): m = re.match(r'^(第\s*\d+\s*[章掌]?)\s*(.*)$', clean(t)); return re.sub(r'\s', '', nk(m[1])).replace('掌', '章') + ' ' + tidy(m[2])
prev = None
for n, side, one, L in pages[:first]:
    X0, X1, NOTE = (205, 716, lambda w: w[2] < 206) if side == 0 else (80, 595, lambda w: w[0] > 600)
    no = next((int(w[4]) for w in L if w[1] > 1040 and w[4].strip().isdigit()), None); h = next((w[4] for w in L if w[1] < 50 and w[0] < 200 and not side), '')
    if h and len(h) < 12: law = h
    body = [w for w in L if 47 < w[1] < 1045]; notes = [w for w in body if NOTE(w)]; body = [w for w in body if not NOTE(w)]
    labs = [(LABEL[z], (w[1] + w[3]) / 2) for w in body if (z := re.sub(r'\s', '', w[4])) in LABEL and w[2] - w[0] < 90]
    body = [w for w in body if not (re.sub(r'\s', '', w[4]) in LABEL and w[2] - w[0] < 90) and not (w[4].strip() in ('A', 'B', 'C') and w[0] - X0 > 400)]
    for w in body: w[4] = '〔青本〕' if w[4].strip() == '青' else '∵' if re.fullmatch(r'[.‥…:：∵]{1,6}', w[4].strip()) else re.sub(r'^(∵|[:：*＊]) *青 ', r'\1〔青本〕', w[4])
    N = rows(notes, 5); blocks = []
    for ws, m in N:
        if blocks and m - blocks[-1][1] < 24: blocks[-1][0].append(ws); blocks[-1][1] = m
        else: blocks.append([[ws], m, m])
    R = rows(body, 7); at = lambda y: min(range(len(R)), key=lambda i: abs(R[i][1] - y)) if R else 0
    put, lput = collections.defaultdict(list), collections.defaultdict(list)
    for z, y in labs: lput[next((i for i, r in enumerate(R) if r[1] >= y - 12), len(R) - 1)].append(z)
    small = [all(w[3] - w[1] <= 15.5 for w in r[0]) for r in R]; fig = set(); a = 0
    while a < len(R):      # 小さい字の行が続く所は図
        b = a
        while b < len(R) and (small[b] or b + 1 < len(R) and b > a and small[b + 1] and max(w[3] - w[1] for w in R[b][0]) < 18): b += 1
        if b - a >= 6: fig |= set(range(a, b))
        a = b + 1
    for b in blocks: put[at(b[2])].append('〔注〕' + clean(''.join(tidy(' '.join(w[4] for w in ws)) for ws in b[0])))
    for i, (ws, m) in enumerate(R):
        if D is not None: D['rows'] += [[f'【{z}】', 0, 1, 0, 1] for z in lput.get(i, [])]
        if i in fig:
            if D is not None and (i - 1) not in fig: D['rows'].append([f'（ここの図は、本の{no}ページ）', 0, 0, 0, 1])
            continue
        x = ws[0][0] - X0 + 5; raw = ' '.join(w[4] for w in ws); t = clean(raw).strip()
        if CH.match(raw) and ws[0][3] - ws[0][1] > 21: ch, sec = sect(raw), ''; new('', no, baseof(law)); D['new'] = 1; continue
        if SEC.match(raw) and ws[0][3] - ws[0][1] > 21 and x < 40: sec = sect(raw); new('', no, baseof(law)); continue
        h = re.match(r'^(\d{1,2})\s*(\S.*)$', t)
        if h and x < 17 and len(h[2]) < 45 and not re.match('[条項号年月日]', h[2]): new(h[1] + ' ' + re.sub('〔?青(本〕)?$', '', tidy(h[2])), no, baseof(law)); prev = None
        elif t and not (TAILREF.match(t) and x < 80) and D is not None:
            ws2 = ws
            if ws2:
                gap = any(b[0] - a[2] > 28 and a[2] - a[0] > 26 for a, b in zip(ws2, ws2[1:])); s = clean(('｜' if gap else ' ').join(w[4] for w in ws2)).strip()
                if s: D['rows'].append([tidy(s), ws2[0][0] - X0, ws2[-1][2] >= X1 - 24, no, len(ws2) > 2])
        if D is not None: D['rows'] += [[z, 0, 1, 0, 1] for z in put.get(i, []) if len(z) > 8]
START = re.compile(r'^(?:[・→⇒＊※∵∴【〔]|(?:（[0-9０-９ア-ンa-z]{1,2}）)|[ア-ン](?![ァ-ヶーぁ-ん])|[a-z](?![A-Za-z.]) ?|[①-⑳]|ex\.|cf\.|[×○])')
def flow(R):
    out, open_, wait = [], False, []
    for t, x, full, _, fixed in R:
        t = re.sub(r'^：+', '∵', t); t = re.sub(r'^‥+', '∵', t)
        if t.startswith('〔注〕'): wait.append(t); continue
        if wait and (not open_ or START.match(t) or t[0] in '【〔（'): out += wait; wait = []
        if fixed == 1 and t[0] in '【〔（': out.append(t); open_ = False; continue
        if open_ and out and not START.match(t) and out[-1][0] not in '【〔': out[-1] += t
        else:
            m = re.match(r'^(（(?:.|1\d)）|[ア-ン](?![ァ-ヶーぁ-ん])|[a-z](?![A-Za-z.])) ?(.*)$', t); out.append(f'{m[1]} {m[2]}' if m and m[2] else t)
        open_ = bool(full)
    return out + wait
import statistics
# 四角で囲んだ「青」（青本の印）は、ほかの字に読まれやすい。法令と過去問に無い字の並びの時だけ直す
corpus = ''.join(f.read_text() for f in (root / 'data/laws').glob('*.json')) + json.dumps(list(cards.values()), ensure_ascii=False) + '書面主義書類提出骨子背景○会社○使用者○最終○試作○材料'
BLUE = re.compile(r'(^|[∵→＊∴）・〕])\s*(1日|[1○]青|[1○]費|[歳豆費胃貫骨背善運言書問商時日意○青])(?=([一-龥「①]))', re.M)
def blue(t):
    def f(m):
        x = m[2]
        if x == '○' or re.match('商慣|時処|時限|書士', x + t[m.end():m.end() + 1]): return m[0]
        if x in '時日商意言書問' and m[3] == '「': return m[0]
        return m[0] if len(x) == 1 and x != '青' and (x + m[3]) in corpus else m[1] + '〔青本〕'
    t = re.sub(r'(?<=[ァ-ヶa-z）] )(1日|[歳豆費胃貫骨背善運問商時日意])(?=趣旨|意義|概要|要件|効果)', '〔青本〕', t)
    return re.sub(r'(?<!〔)青(?=本による)|(?<!〔)胃本(?=による)', '〔青本〕', BLUE.sub(f, t)).replace('〔青本〕〔青本〕', '〔青本〕')
SLIP = {'運延': '遅延', '運滞': '遅滞', '延ぼ': '延ば', '出額': '出願', '衝平': '衡平', '醸渡': '譲渡', '担絶': '拒絶', '特許額': '特許願', '拒絶由': '拒絶理由', '取擬制': '取下擬制', '下擬と': '下擬制と'}
CUT = {'害関係': '利害関係', '標権': '商標権', '標法条約': '商標法条約', '許請求': '特許請求', '願人': '出願人', '施権者': '実施権者', '事者': '当事者', '効審判': '無効審判', '許権者': '特許権者', '許の': '特許の', '判請求': '審判請求', '査段階': '審査段階', '終的': '最終的', '旨': '趣旨', '意新登録': '更新登録', '歳発明': '発明', '計許納納付': '特許料納付', '面の': '書面の', '常の': '通常の', '然の': '当然の'}
def slip(t, base):
    """よくある読みちがいと、条の番号にくっついて数字に読まれた項の番号（178Ⅲ→178111）"""
    for a, b in SLIP.items(): t = t.replace(a, b)
    for a, b in CUT.items(): t = t.replace('〔青本〕' + a, '〔青本〕' + b)
    def f(m):
        g = re.fullmatch(r'(\d+)(1)', m[1])
        if g and g[1] not in known[base]: g = re.fullmatch(r'(\d+)(11)', m[1])
        return m[0] if m[1] in known[base] or not g or g[1] not in known[base] else '（' + g[1] + 'ⅠⅡⅢ'[len(g[2]) - 1]
    return re.sub(r'（(\d{3,6})(?=[）、・ⅠⅡⅢⅣ柱本])', f, t)
P = []
for d in docs:
    r = d['rows']; body = flow(r); base = d['base']
    if not body: continue
    fig = len(r) >= 8 and statistics.median(len(x[0]) for x in r) < 9
    if fig: body = [f"（図は、本の{d['page']}ページ）"]
    body = [slip(blue(b), base) for b in body]; d['t'] = slip(re.sub(r'^(\d+ )(?:歳|豆|費|問|商|日|意|胃|1日|青)(?=(?:趣旨|意義|概要|要件|効果|定義))', r'\1', d['t']), base)
    heads = [d['t'], *(b for b in body if START.match(b) and len(b) < 30)]
    rf = list(dict.fromkeys(refs('\n'.join(heads), base))) or [a for a, _ in collections.Counter(refs('\n'.join(body), base)).most_common(2)]
    P.append(dict(refs=rf[:8], title=f"講義 {'実用新案法 ' if base == 'utility' and DEF == 'patent' else ''}{d['ch']} {d['sec']} {d['t']}（{d['page']}ページ）".replace('  ', ' ').replace(' （', '（'), text='\n'.join(body), note='講義の本を機械で読み取った文です。細かい字に読みちがいが残っていることがあります。'))
json.dump(dict(format='benrishi-pack', id=pid, name=name, source='手持ちの教材（自分用。人に渡さない）', cards=own, docs=P, limbs=lim), open(out, 'w'), ensure_ascii=False)
print(f'練習問題 {len(lim)}/{top}、本だけの問題 {len(own)}、文書 {len(P)}、図だけ {sum("（図は、" in d["text"][:4] for d in P)}、条文につながった文書 {sum(bool(d["refs"]) for d in P)}'); print(*warn, sep='\n'); print('入れなかった問題:', off)
