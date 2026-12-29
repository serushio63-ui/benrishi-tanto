"""e-Gov法令検索のデータから、条文(data/laws/*.json)と条文問題(data/cards.json)を作る。
使い方: python3 -I tools/laws.py [取得済みのJSONの置き場所]   （無ければe-Govから取る）
問題は条文の文字だけから機械的に作る。人やAIの記憶で書いた文は混ぜない。"""
import json, re, sys, pathlib, hashlib, urllib.request
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
# key, 法令名, 法令ID, 科目（Noneは読むだけ）
LAWS = [
 ('patent','特許法','334AC0000000121','tokujitsu'), ('utility','実用新案法','334AC0000000123','tokujitsu'),
 ('design','意匠法','334AC0000000125','isho'), ('trademark','商標法','334AC0000000127','shohyo'),
 ('pct','特許協力条約に基づく国際出願等に関する法律','353AC0000000030','joyaku'),
 ('copyright','著作権法','345AC0000000048','chofu'), ('ucpa','不正競争防止法','405AC0000000047','chofu'),
 ('patent-order','特許法施行令','335CO0000000016',None), ('patent-rule','特許法施行規則','335M50000400010',None),
 ('attorney','弁理士法','412AC0000000049',None)]

def kids(o, *tags): return [c for c in o['children'] if isinstance(c, dict) and (not tags or c['tag'] in tags)]
def text(o):
    if isinstance(o, str): return o
    if o['tag'] == 'Rt': return ''
    return ''.join(text(c) for c in o['children'])
def body(o):
    """条・項・号の本文。表や図は「別に見る」印にする"""
    out = []
    for c in kids(o):
        if c['tag'].endswith('Sentence'):
            cols = kids(c, 'Column')
            out += [text(x) for x in (cols or kids(c, 'Sentence'))] if not cols else ['　'.join(text(x) for x in cols)]
            if kids(c, 'Table'): out.append('［表は e-Gov で見る］')
        elif c['tag'] in ('TableStruct','FigStruct','StyleStruct'): out.append('［表・図は e-Gov で見る］')
    return out
def items(o, depth=1):
    out = []
    for c in kids(o):
        if re.fullmatch(r'Item|Subitem\d+', c['tag']):
            t = ''.join(text(x) for x in kids(c) if x['tag'].endswith('Title'))
            out.append([depth, t, ''.join(body(c))]); out += items(c, depth + 1)
    return out
def articles(o, path=()):
    for c in kids(o):
        if c['tag'] in ('Part','Chapter','Section','Subsection','Division'):
            yield from articles(c, path + tuple(text(x).replace('\u3000',' ') for x in kids(c) if x['tag'].endswith('Title')))
        elif c['tag'] == 'Article':
            yield path, c

NUM = '一二三四五六七八九十百千'
YEARS = ['一年','二年','三年','四年','五年','七年','十年','十五年','二十年','二十五年','五十年','七十年']
MONTHS = ['一月','二月','三月','四月','六月','一年','一年二月','一年六月','二年六月']
DAYS = ['七日','十日','十四日','二十日','三十日','六十日','九十日']
YEN = ['十万円','三十万円','五十万円','百万円','二百万円','三百万円','五百万円','千万円','二千万円','三千万円','五千万円','一億円','三億円','五億円','十億円']
WHO = ['特許庁長官','審査官','審判長','審判官','経済産業大臣']
MODAL = ['することができる','しなければならない','することができない','してはならない']
RE_TERM = re.compile(rf'(?<![第{NUM}和成治])([{NUM}]+年(?:[{NUM}]+月)?|[{NUM}]+月|[{NUM}]+日)(?=以内|以上|以下|を経過|前|間|の期間|をもつて|に満たない|を限り|を超え)')
RE_YEN = re.compile(rf'([{NUM}]+(?:万|億)?円)(?=以下)')

def h(s): return int(hashlib.sha1(s.encode()).hexdigest()[:8], 16)
def near(pool, ans, n=3):
    """答えに近い値を誤りの選択肢にする"""
    if ans not in pool: return None
    i = pool.index(ans); o = sorted((x for x in pool if x != ans), key=lambda x: (abs(pool.index(x) - i), h(x + ans)))
    return o[:n]
cards, meta = [], []
def add(law, sub, art, pos, kind, q, choices, ans, src, lead='', more=()):
    key = f'{law}.{art["n"]}.{pos}.{kind}'
    fixed = {'modal': MODAL, 'who': WHO, 'deem': ['みなす','推定する']}.get(kind)
    ch = [c for c in fixed if c in choices] if fixed else (
        sorted(choices, key=lambda c: next((p.index(c) for p in (YEARS, MONTHS, DAYS, YEN) if c in p and ans in p), 0)) if kind in ('term','yen') else sorted(choices, key=lambda c: h(key + c)))
    c = dict(id=key, kind=kind, subject=sub, topic=art['ch'][0] if art['ch'] else '', ref=f'{law}:{art["n"]}', q=q)
    # 数・主体・語尾の問題は、3つに1つを○×にする
    if kind in ('term','yen','who','modal') and h(key) % 3 == 0:
        ok = h(key + 'x') % 2 == 0
        put = ans if ok else sorted((x for x in choices if x != ans), key=lambda x: h(key + x))[0]
        c.update(tf=True, q=q.replace('［　　］', put), choices=['○','×'], answer=0 if ok else 1, fix='' if ok else f'「{put}」ではなく「{ans}」')
    else: c.update(choices=ch, answer=ch.index(ans))
    c['src'] = src
    if lead: c['lead'] = lead          # 号の問題には、柱書を添える
    if more: c['more'] = list(more)    # 「次の各号」の問題には、各号を添える
    cards.append(c)

for key, name, lid, sub in LAWS:
    raw = (SRC / f'law_{name}.json').read_bytes() if SRC else urllib.request.urlopen(f'https://laws.e-gov.go.jp/api/2/law_data/{lid}?law_full_text_format=json', timeout=60).read()
    d = json.loads(raw); assert d['revision_info']['law_title'] == name
    main = next(c for c in kids(next(c for c in kids(d['law_full_text'], 'LawBody'))) if c['tag'] == 'MainProvision')
    arts = []
    for path, a in articles(main):
        ps = [[text(next(iter(kids(p, 'ParagraphNum')), '')), body(p), items(p)] for p in kids(a, 'Paragraph')]
        arts.append(dict(n=a['attr']['Num'], t=''.join(text(x) for x in kids(a, 'ArticleTitle')),
                         c=''.join(text(x) for x in kids(a, 'ArticleCaption')).strip('（）'), ch=list(path), p=ps))
    rev = d['revision_info']
    info = dict(key=key, name=name, id=lid, subject=sub, asof=rev['amendment_enforcement_date'], count=len(arts))
    meta.append(info)
    (ROOT / f'data/laws/{key}.json').write_text(json.dumps(dict(**info, articles=arts), ensure_ascii=False, separators=(',', ':')))
    if not sub: continue
    caps = [a['c'] for a in arts]
    uniq = [a for a in arts if a['c'] and caps.count(a['c']) == 1 and '同前' not in a['c'] and '準用' not in a['c']]
    defs = {}
    for a in arts:
        for pi, (_, ss, its) in enumerate(a['p']):
            for s in ss + [x[2] for x in its]:
                m = re.search(r'「([^「」]{2,20})」とは、', s)
                if m: defs[m[1]] = 1
    for a in arts:
        if '削除' in ''.join(a['p'][0][1]) and len(''.join(a['p'][0][1])) < 8: continue
        for pi, (_, ss, its) in enumerate(a['p']):
            lines = [(f'{pi+1}.{si}', s) for si, s in enumerate(ss)] + [(f'{pi+1}.i{ii}', x[2]) for ii, x in enumerate(its) if x[2]]
            for pos, s in lines:
                if not 18 <= len(s) <= 260: continue
                ex = dict(lead=''.join(ss) if '.i' in pos else '')
                if '.i' not in pos and its and re.search('次の|次に|各号', s):
                    ex['more'] = [f'{x[1]}　{x[2]}'[:120] for x in its if x[0] == 1][:10]
                seen = set()
                for m in RE_TERM.finditer(s):
                    v = m[1]
                    if v in seen: continue
                    seen.add(v)
                    pool = MONTHS if ('月' in v or (v == '一年')) else DAYS if v.endswith('日') else YEARS
                    o = near(pool, v)
                    if o: add(key, sub, a, f'{pos}.{len(seen)}', 'term', RE_TERM.sub(lambda k: '［　　］' if k[1] == v else k[0], s), o + [v], v, s, **ex)
                y = list(dict.fromkeys(RE_YEN.findall(s)))
                for i, v in enumerate(y):
                    o = near(YEN, v)
                    if o: add(key, sub, a, f'{pos}.{i}', 'yen', RE_YEN.sub(lambda k: '［　　］' if k[1] == v else k[0], s), o + [v], v, s, **ex)
                m = re.search(r'(みなす|推定する)。$', s)
                if m: add(key, sub, a, pos, 'deem', s[:m.start()] + '［　　］。', ['みなす','推定する'], m[1], s, **ex)
                m = re.search('(' + '|'.join(MODAL) + ')。$', s)
                if m: add(key, sub, a, pos, 'modal', s[:m.start()] + '［　　］。', MODAL, m[1], s, **ex)
                m = re.match('(' + '|'.join(WHO) + ')は、', s)
                if m and s.count(m[1]) == 1: add(key, sub, a, pos, 'who', '［　　］' + s[m.end(1):], sorted(WHO, key=lambda w: (w != m[1], h(s + w)))[:4], m[1], s, **ex)
                m = re.search(r'「([^「」]{2,20})」とは、', s)
                if m and s.count(m[1]) == 1:
                    o = sorted((x for x in defs if x != m[1] and x not in s and m[1] not in x and x not in m[1]), key=lambda x: h(x + s))[:3]
                    if len(o) == 3: add(key, sub, a, pos, 'def', s.replace(m[1], '［　　］'), o + [m[1]], m[1], s, **ex)
        if a in uniq:
            i = uniq.index(a); o = sorted((x for x in uniq if x is not a), key=lambda x: abs(uniq.index(x) - i))[:8]
            o = sorted(o, key=lambda x: h(a['n'] + x['n']))[:3]
            if len(o) == 3: add(key, sub, a, '0', 'cap', f'{name} {a["t"]}は、何についての条文か。', [x['c'] for x in o] + [a['c']], a['c'], a['c'])
# 答えが片寄る種類は間引く：みなすは推定するの2倍まで、「できる」「しなければならない」は4つに1つ
est = sum(c['kind'] == 'deem' and '推定する。' in c['src'] for c in cards)
keep = {c['id'] for c in sorted((c for c in cards if c['kind'] == 'deem' and 'みなす。' in c['src']), key=lambda c: h(c['id']))[:est * 2]}
def ok(c):
    if c['kind'] == 'deem': return '推定する。' in c['src'] or c['id'] in keep
    if c['kind'] == 'modal': return bool(re.search('(することができない|してはならない)。$', c['src'])) or h(c['id']) % 4 == 0
    return True
cards = [c for c in cards if ok(c)]
assert len({c['id'] for c in cards}) == len(cards), '番号が重なっている'
(ROOT / 'data/cards.json').write_text('[\n' + ',\n'.join(json.dumps(c, ensure_ascii=False, separators=(',', ':')) for c in cards) + '\n]\n')
(ROOT / 'data/laws.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n')
from collections import Counter
print(len(cards), Counter(c['kind'] for c in cards), Counter(c['subject'] for c in cards)); print([(m['name'], m['asof'], m['count']) for m in meta])
