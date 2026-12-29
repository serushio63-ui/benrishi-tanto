"""手元の青本（第22版）と特許・実用新案審査基準のPDFから、端末に読み込む資料を作る。できた物はリポジトリに入れない。
 python3 -I tools/aohon-lines.py 青本.pdf lines.json ; pdftotext -layout 審査基準.pdf kijun.txt   （poppler-data が要る）
 python3 -I tools/docs.py lines.json kijun.txt 出力フォルダ"""
import json, re, sys, pathlib, difflib, unicodedata
ROOT = pathlib.Path(__file__).resolve().parent.parent
LINES, KIJUN, OUT = map(pathlib.Path, sys.argv[1:4])
KAN = {c: i for i, c in enumerate('〇一二三四五六七八九')}
def kan(s):
    if not re.search('[十百]', s): return int(''.join(str(KAN[c]) for c in s))
    n = cur = 0
    for c in s:
        if c in '十百': n += (cur or 1) * (10 if c == '十' else 100); cur = 0
        else: cur = KAN[c]
    return n + cur
K = '一二三四五六七八九〇十百'
HEAD = re.compile(rf'第([{K}]+)条((?:の[{K}]+(?=の|第|　|[^{K}]))*)')
def no(m): return '_'.join(str(kan(x)) for x in [m[1], *[y for y in m[2].split('の') if y]])

# ---- 青本 ----
o = json.loads(LINES.read_text()); NAMES = {'特許法': 'patent', '実用新案法': 'utility', '意匠法': 'design', '商標法': 'trademark', '国際出願法': 'pct'}
law = cur = mode = None; skip = True; arts = {}; first = {}
def page(h): m = re.search(r'\d+', h); return m[0] if m else ''
for p, x, y, t, bold, size, box in o['lines']:
    h = re.sub(r'[0-9「〔（）\sa-z]', '', o['heads'][p - 1])
    if h and h not in NAMES: law = None; continue
    if h and NAMES[h] != law: law = NAMES[h]; skip = False; cur = None
    if law is None: continue
    if re.fullmatch('附　*則', t) or (t.startswith('附則（') and not box): skip = True
    if skip: continue
    m = HEAD.match(t) if bold and 73 <= y < 80 else None
    if m:
        k = f'{law}:{no(m)}'; mode = 'law'
        cur = arts.setdefault(k, dict(law='', com=[], page=page(o['heads'][p - 1]), pdf=p)); cur['law'] += t[m.end():]
        continue
    if bold and t[0] == '（' and y >= 78: mode = 'cap'; continue       # 次の条の見出し
    if cur is None or size > 9.5: continue
    if re.match('〔(旧法との関係|趣旨|字句の解釈|参考)', t): mode = 'com'
    if mode == 'law': cur['law'] += t
    if mode != 'com': continue
    c = cur['com']
    if t.startswith('〔') or bold: c.append(t)
    elif not c: c.append(t)
    else:
        ji = next((z for z in reversed(c) if z.startswith('〔')), '').startswith('〔字句')
        new = c[-1].startswith('〔') and len(c[-1]) < 24 or (y >= 83 or re.match(r'[0-9０-９]*〈', t) if ji else 73 <= y < 80)
        if new: c.append(t)
        else: c[-1] += t
laws = {k: json.loads((ROOT / f'data/laws/{k}.json').read_text()) for k in NAMES.values()}
def norm(s):
    s = re.sub(r'〔[^〔〕]*〕', '', s); s = re.sub(r'（(?:本[条項号]?|[一二三四五六七八九〇、]+項|柱書|見出し)?(?:改正|追加|全改|削除|繰[上下])[^（）]*）', '', s)
    return re.sub(r'[\s0-9a-zA-Z、。,.()「」・/]', '', unicodedata.normalize('NFKC', s)).translate(str.maketrans('ッャュョ', 'ツヤユヨ'))
def changes(old, new):
    """条文の違い。準用の印（実意商）や、1文字だけの表記の差は数えない"""
    out = []
    for tag, a, b, c, d in difflib.SequenceMatcher(None, old, new, autojunk=False).get_opcodes():
        x, y = old[a:b], new[c:d]
        if tag == 'equal' or re.fullmatch('[実意商]*', x + y) or (len(x) <= 1 and len(y) <= 1 and not (x + y)[:1] in K): continue
        out.append((x[:30], y[:30]))
    return out
docs, miss, diff = [], [], []
for key, l in laws.items():
    for a in l['articles']:
        ref = f'{key}:{a["n"]}'; g = arts.get(ref)
        now = ''.join((''.join(s) + ''.join(t + x for _, t, x in it)) for _, s, it in a['p'])
        if not g or not g['com']:
            if '削除' not in now[:4]: miss.append(ref)
            continue
        table = '［表' in now; ch = [] if table else changes(norm(g['law']), norm(now)); changed = bool(ch)
        if changed: diff.append((ref, ch[:3]))
        docs.append(dict(ref=ref, title=f'青本 第22版（令和4年） {g["page"]}頁' if g['page'] else f'青本 第22版（令和4年） PDF {g["pdf"]}頁',
            text=re.sub('(?<=。)(?=[①-⑳⑴-⒇])', '\n', '\n'.join(g['com'])), **({'note': 'この本の後に条文が改正されています。解説が今も当てはまるか、上の条文と見比べてください。' if changed else '表のある条なので、今の条文と違いがないかを確かめていません。'} if changed or table else {})))
extra = [k for k in arts if k.split(':')[1] not in {a['n'] for a in laws[k.split(':')[0]]['articles']}]
OUT.mkdir(parents=True, exist_ok=True)
def write(f, o): (OUT / f).write_text(json.dumps(o, ensure_ascii=False, separators=(',', ':')))
write('aohon22.json', dict(format='benrishi-pack', id='aohon22', name='青本 第22版', source='特許庁編『工業所有権法（産業財産権法）逐条解説』第22版', cards=[], docs=docs))
print('青本', len(docs), '条', sum(len(d['text']) for d in docs), '文字。今の条文と違う', len(diff), '条。解説なし', miss, '。今の法令に無い条', extra)
if '-v' in sys.argv:
    for d in diff: print(*d)

# ---- 審査基準 ----
P = KIJUN.read_text().split('\f'); part = ''; secs = []; chap = chapt = ''
sp = lambda s: re.sub(r'(?<=[^\x21-\x7e])\s+|\s+(?=[^\x21-\x7e])', '', s.strip())
def para(ls):
    out = []; prev = ''
    for l in ls:
        if not l.strip(): prev = ''; continue
        ind = len(l) - len(l.lstrip()); t = sp(l)
        wide = sum(1 if ord(c) < 128 else 2 for c in l.rstrip())
        if not out or not prev or re.match(r'(\([0-9a-zivx]+\)|（[^）]{1,4}）|[・①-⑳●○＜<]|\d+(\.\d+)+ ?[^\d]|\d+\.\s*\D|例\d*|\(注)', t) or (ind == 1 and not prev.startswith(' ' * 2)) or sum(1 if ord(c) < 128 else 2 for c in prev.rstrip()) < 58: out.append(t)
        else: out[-1] += t
        prev = l
    return out
for i, p in enumerate(P[16:], 17):
    ls = [l for l in p.split('\n') if not re.fullmatch(r'\s*-\s*[0-9]+\s*-\s*(\(20[\d.]+\))?\s*', l)]
    body = [l for l in ls if l.strip()]
    if not body: continue
    if any('····' in l for l in body[:14]) or re.match('目次', sp(body[0])) or any(re.match('目次', sp(l)) for l in body[:4]): continue
    m = re.match(r'第([IVX]+)部(.*)', sp(body[0]))
    if m and len(body[0].strip()) < 60:
        part = f'第{m[1]}部'; ls = ls[ls.index(body[0]) + 1:]; body = body[1:]
    if not body: continue
    if any('関連規定' in l for l in body[:3]): secs.append(None); continue
    st = None
    for j, l in enumerate(body[:4]):
        t = sp(l); m = re.match(r'第(\d+)(章|節)(?!第)(.+)', t)
        if m and len(t) < 60 and not re.search('[。、」]|参照', t):
            if m[2] == '章': chap = f'第{m[1]}章'; chapt = t + ''.join(sp(x) for x in body[j+1:j+2] if re.match(r'\s*\(.*条', x))
            st = (t, l)
    if re.match(r'第VIII部国際特許出願', sp(body[0])) : st = (sp(body[0]), body[0]); chap = ''
    if st:
        t, l = st; k = ls.index(l) + 1
        if k < len(ls) and re.match(r'\(.*条.*\)$', sp(ls[k]) or ''): t += sp(ls[k]); k += 1
        secs.append(dict(part=part, chapt='' if '章' in t[:4] else chapt, chap='' if '章' in t[:4] else chap, title=t, pdf=i, body=[])); ls = ls[k:]
    if secs and secs[-1]: secs[-1]['body'] += [(i, l) for l in ls] + [(i, '')] if False else [(i, l) for l in ls if l.strip()]
REFS = {'新規性・進歩性の審査': ['29'], '第2節進歩性': ['29'], '特定の表現': ['29'], 'パリ条約': ['43'], '国内優先権': ['41'], '新規性喪失': ['30'], '第50条の2': ['50_2'], '拒絶理由通知': ['50'], '意見書・補正書': ['50'], '査定': ['49','51'], '補正の却下': ['53'], '前置審査': ['162'], '優先権': ['41','43'], '外国語書面出願': ['36_2'], '国際特許出願': ['184_3'], '特別な技術的特徴': ['17_2'], '委任省令要件': ['36']}
kd = []; n = 0
for s in filter(None, secs):
    law = 'utility' if s['part'] == '第X部' else 'patent'
    find = lambda t: list(dict.fromkeys('_'.join(re.findall(r'\d+', x)) for x in re.findall(r'第\d+条(?:の\d+)*', t)))
    r = find(s['title'])
    if not r: r = next((v for k, v in REFS.items() if k in s['title']), []) or find(s['chapt'])
    if s['part'] == '第IX部': r = r or ['67']
    if s['part'] == '第X部': r = r or (['12'] if '評価' in s['title'] else ['6_2'])
    valid = {a['n'] for a in laws[law]['articles']}; r = [x for x in r if x in valid]
    chunks = [[s['pdf'], '', []]]
    for i, l in s['body']:
        t = sp(l); m = re.match(r'(\d+)\.(?!\d)\s*(\D.{0,50})$', t)
        if m and len(l) - len(l.lstrip()) < 4 and int(m[1]) == (int(re.match(r'\d+', chunks[-1][1])[0]) if chunks[-1][1] else 0) + 1: chunks.append([i, t, []])
        else: chunks[-1][2].append(l)
    for i, h, ls in chunks:
        if not ls: continue
        head = f'審査基準 {s["part"]}{s["chap"]}{s["title"]}' + (f'　{h}' if h else ''); n += 1
        kd.append(dict(id=f'k{n}', refs=[f'{law}:{x}' for x in r], title=f'{head}（PDF {i}頁）', text='\n'.join(para(ls))))
write('kijun.json', dict(format='benrishi-pack', id='kijun', name='特許・実用新案 審査基準', source='特許庁『特許・実用新案審査基準』', cards=[], docs=kd))
print('審査基準', len(kd), '文字', sum(len(d['text']) for d in kd)); 
if '-v' in sys.argv:
    for d in kd: print(d['refs'], d['title'][:90], len(d['text']))
