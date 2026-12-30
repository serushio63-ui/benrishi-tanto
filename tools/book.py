"""手持ちの過去問解説の本を、端末に読み込む資料にする。本の文字も、できた資料も、リポジトリに入れない。
   使い方: python3 -I tools/book.py 書き起こし.txt 出力.json 資料のid 資料の名前 [過去問の資料.json]
   書き起こしの形（問題ごと）:
     @past.2025.tokujitsu.1 | 本の場所 | テーマ | 正解の番号
     ?問題文   -選択肢      （アプリにもうある問題は、書かなくてよい）
     正解が2つある時は 2,3。行末に | 改 と書くと、本が法改正に合わせて直した問題として、公式の問題文と入れ替える（印がつく）
     1 ×　9条、133条2項1号   （肢と○×、根拠。(ｲ) でもよい。別の法律の条だけが書いてある時は、行末に =utility:14_2）
     解説の文章（何行でもよい） """
import json, re, sys, pathlib
src, out, pid, name, *have = sys.argv[1:]
root = pathlib.Path(__file__).resolve().parent.parent
LAW = {'特': 'patent', '特許法': 'patent', '実': 'utility', '実用新案法': 'utility', '意': 'design', '意匠法': 'design', '商': 'trademark', '商標法': 'trademark', '著': 'copyright', '著作権法': 'copyright',
       '不': 'ucpa', '不競': 'ucpa', '不競法': 'ucpa', '不正競争防止法': 'ucpa', '特施規': 'patent-rule', '特許法施行規則': 'patent-rule', '特施令': 'patent-order', '国願法': 'pct', '国際出願法': 'pct', '特許協力条約に基づく国際出願等に関する法律': 'pct',      # 'pct' は日本の法律。条約（PCT）の条とは別物なので、PCT はつながない
       '弁理士法': 'attorney', '弁': 'attorney'}
DEF = {'tokujitsu': 'patent', 'isho': 'design', 'shohyo': 'trademark', 'chofu': 'copyright'}
known = {}
for f in (root / 'data/laws').glob('*.json'):
    l = json.loads(f.read_text()); known[l['key']] = {a['n'] for a in l['articles']}
past = {c['id']: c for c in json.loads(open(have[0]).read())['cards']} if have else {}
HEAD = re.compile(r'^\(?([ｲﾛﾊﾆﾎ]|[1-5])\)? ([○×])　(.*?)(?: =(\S+))?$')
def refs(t, base):
    """根拠の行 → 条文へのつながり。前に付いた名前で法律を決め、知らない名前（民法、施行規則など）や無い条は、つながない"""
    r = []
    for l, n, s in re.findall(r'([^\W\d_条項号の、。・（）「」]*)(\d+)条((?:の\d+)*)', t.replace('青本', '')):
        l = re.sub('^(?:.*(?:準用|する|おいて|による|及び|又は|並びに|柱書|本文|但書|かつ|参照|不準用|から|により|同))+', '', l); k = LAW.get(l) if l else base; n += s.replace('の', '_')
        if k and n in known.get(k, ()): r.append(f'{k}:{n}')
        elif k: miss.append((k, n, t))
    return r
miss = []
cards, books, off, themes, KN = [], [], [], [], 'ｲﾛﾊﾆﾎ'
for b in re.split(r'\n(?=@)', open(src).read().strip()):
    head, *ls = b.split('\n'); cid, at, topic, ans, *opt = [x.strip() for x in head[1:].split('|')]; _, y, sb, no = cid.split('.'); base = 'ucpa' if 'ucpa' in opt else DEF.get(sb); rev = '改' in opt
    q, ch, why, rf, mk = [], [], [], [], []
    for l in filter(None, ls):
        m = HEAD.match(l)
        if m:
            k = ('ｲﾛﾊﾆﾎ' + '12345').index(m[1]) % 5; assert k == len(mk), (cid, l)
            mk.append(m[2]); rf += [m[4]] if m[4] else refs(m[3], base); why.append(l.split(' =')[0])
        elif not mk and l[0] == '?': q.append(l[1:])
        elif not mk and l[0] == '-': ch.append(l[1:])
        else: assert mk or '文' in opt, (cid, l); why.append(l)
    free = '文' in opt; rf = list(dict.fromkeys(rf)); assert free or len(mk) == 5 or len(mk) == 4 and why[0][0] == '(', cid
    for r in rf: k, n = r.split(':'); assert n in known[k], (cid, r)
    a, *also = [int(x) - 1 for x in ans.split(',')]; c = past.get(cid)
    stem, opts = (c['q'], c['choices']) if c and not rev else ('\n'.join(q), ch)
    assert stem and len(opts) == 5, cid + ' 問題文がない'
    if c and not rev: assert a == c['answer'], (cid, '公式の正答と違う')
    lead = re.split(r'\n\(ｲ\)', stem)[0]; want = '×' if re.search('誤って|不適切|(該当し|理由が)ない(もの|主張)は、?(どれ|いくつ)', lead) else '○'; hit = [i for i, x in enumerate(mk) if x == want]; right = opts[a]
    if 'いくつ' in lead: ok = right == ('１２３４５'[len(hit) - 1] + 'つ' if hit else 'なし')
    elif '(' in right and len(right) < 12: ok = [KN[i] for i in hit] == re.findall('[ｲﾛﾊﾆﾎ]', right)
    else: ok = hit == [a]
    if not ok and not also and not free: off.append((cid, right, ''.join(mk), want)); continue
    if c: themes.append((topic, c['topic']))
    if not c: cards.append(dict(id=cid, kind='past', subject=sb, topic=topic, year=int(y), no=int(no), q=stem, choices=opts, answer=a, refs=rf, why='', **(dict(also=also) if also else {}), **(dict(rev=True) if rev else {})))
    books.append(dict(of=cid, title=at, why='\n'.join(why), refs=rf, **(dict(q=stem, choices=opts, answer=a) if rev and c else {})))
# 新しい問題のテーマは、本のテーマが同じ問題のうち、もうある過去問で一番多い分け方にそろえる
import collections
same = collections.defaultdict(collections.Counter)
for t, c in themes: same[t][c] += 1
for c in cards: c['topic'] = same[c['topic']].most_common(1)[0][0] if same[c['topic']] else c['topic']
json.dump(dict(format='benrishi-pack', id=pid, name=name, source='手持ちの教材（自分用。人に渡さない）', cards=cards, docs=[], books=books), open(out, 'w'), ensure_ascii=False)
print(f'本の解説{len(books)}問ぶん、新しい問題{len(cards)}問')
if off: print('○×の数と正解が合わず、入れなかった問題:', *off, sep='\n  ')
if miss: print('つながらなかった根拠:', *miss[:40], sep='\n  ')
