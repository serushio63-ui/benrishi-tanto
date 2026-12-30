"""手持ちの過去問解説の本を、端末に読み込む資料にする。本の文字も、できた資料も、リポジトリに入れない。
   使い方: python3 -I tools/book.py 書き起こし.txt 出力.json 資料のid 資料の名前 [過去問の資料.json]
   書き起こしの形（問題ごと）:
     @past.2025.tokujitsu.1 | 本の場所 | テーマ | 正解の番号
     ?問題文   -選択肢      （アプリにもうある問題は、書かなくてよい）
     1 ×　9条、133条2項1号   （肢と○×、根拠。(ｲ) でもよい。別の法律の条だけが書いてある時は、行末に =utility:14_2）
     解説の文章（何行でもよい） """
import json, re, sys, pathlib
src, out, pid, name, *have = sys.argv[1:]
root = pathlib.Path(__file__).resolve().parent.parent
LAW = {'実': 'utility', '実用新案法': 'utility', '意匠法': 'design', '商標法': 'trademark'}
known = {}
for f in (root / 'data/laws').glob('*.json'):
    l = json.loads(f.read_text()); known[l['key']] = {a['n'] for a in l['articles']}
past = {c['id']: c for c in json.loads(open(have[0]).read())['cards']} if have else {}
HEAD = re.compile(r'^\(?([ｲﾛﾊﾆﾎ]|[1-5])\)? ([○×])　(.*?)(?: =(\S+))?$')
def refs(t):
    if t.startswith('民'): return []
    r = []
    for l, n, s in re.findall(r'(実用新案法|意匠法|商標法|民事訴訟法|実)?(\d+)条((?:の\d+)*)', t):
        if l != '民事訴訟法': r.append(f"{LAW.get(l, 'patent')}:{n}{s.replace('の', '_')}")
    return r
cards, books = [], []
for b in re.split(r'\n(?=@)', open(src).read().strip()):
    head, *ls = b.split('\n'); cid, at, topic, ans = [x.strip() for x in head[1:].split('|')]
    q, ch, why, rf, mk = [], [], [], [], []
    for l in filter(None, ls):
        m = HEAD.match(l)
        if m:
            k = ('ｲﾛﾊﾆﾎ' + '12345').index(m[1]) % 5; assert k == len(mk), (cid, l)
            mk.append(m[2]); rf += [m[4]] if m[4] else refs(m[3]); why.append(l.split(' =')[0])
        elif not mk and l[0] == '?': q.append(l[1:])
        elif not mk and l[0] == '-': ch.append(l[1:])
        else: assert mk, (cid, l); why.append(l)
    rf = list(dict.fromkeys(rf)); assert len(mk) == 5, cid
    for r in rf: k, n = r.split(':'); assert n in known[k], (cid, r)
    _, y, s, no = cid.split('.'); a = int(ans) - 1; c = past.get(cid)
    stem, opts = (c['q'], c['choices']) if c else ('\n'.join(q), ch)
    assert stem and len(opts) == 5, cid + ' 問題文がない'
    if c: assert a == c['answer'], (cid, '公式の正答と違う')
    if 'いくつ' in stem: want = mk.count('○' if '誤って' not in stem else '×'); assert ('１２３４５'[want - 1] + 'つ' if want else 'なし') == opts[a], (cid, '○×の数と正解が合わない')
    else: assert [i for i, x in enumerate(mk) if x == ('×' if '誤って' in stem else '○')] == [a], (cid, '○×と正解が合わない')
    if not c: cards.append(dict(id=cid, kind='past', subject=s, topic=topic, year=int(y), no=int(no), q=stem, choices=opts, answer=a, refs=rf, why=''))
    books.append(dict(of=cid, title=at, why='\n'.join(why), refs=rf))
json.dump(dict(format='benrishi-pack', id=pid, name=name, source='手持ちの教材（自分用。人に渡さない）', cards=cards, docs=[], books=books), open(out, 'w'), ensure_ascii=False)
print(f'本の解説{len(books)}問ぶん、新しい問題{len(cards)}問')
