"""短答式の問題集と正答のPDFから、過去問を取り出す。できた物はリポジトリに入れない。
 pdftotext -layout 問題.pdf ; pdftotext -layout 正答.pdf  の結果を入れたフォルダを渡す
 python3 -I tools/past.py テキストのフォルダ 出力.json"""
import json, re, sys, pathlib, unicodedata
SRC, OUT = map(pathlib.Path, sys.argv[1:3])
SUB = [('特許・実用新案', 'tokujitsu', 20), ('意匠', 'isho', 10), ('商標', 'shohyo', 10), ('条約', 'joyaku', 10), ('著作権法・不正競争防止法', 'chofu', 10)]
Z = str.maketrans('１２３４５６７８９０', '1234567890')
year = lambda t: 2018 + int(re.search(r'令和\s*([0-9０-９]+)\s*年度', t)[1].translate(Z))
ans, qs = {}, {}
for f in sorted(SRC.glob('*.txt')):
    t = f.read_text(); y = year(t)
    if '解答' in t[:80]:
        L, Rr = [], []
        for l in t.split('\n'):
            m = re.match(r'^\D*(\d+)\s+(※\s*[\d,]+|\d)\s+\D*(\d+)\s+(※\s*[\d,]+|\d)\s*$', l)
            if m: L.append((int(m[1]), m[2])); Rr.append((int(m[3]), m[4]))
        assert [n for n, _ in L] == [*range(1, 21), *range(1, 11)] and [n for n, _ in Rr] == [*range(1, 11)] * 3, f
        v = [[int(x) for x in re.findall(r'\d', a)] for _, a in L + Rr]
        ans[y] = {(k, i + 1): v[o + i] for (_, k, n), o in zip(SUB, (0, 20, 30, 40, 50)) for i in range(n)}
    else: qs[y] = t
def para(block):
    """折り返しをつなぐ。空行で段落を分ける"""
    out = []
    for b in re.split(r'\n\s*\n', block):
        ls = [l.strip() for l in b.split('\n') if l.strip()]
        cur = ''
        for l in ls:
            if cur and (re.match(r'[(（][ｲﾛﾊﾆﾎ][)）]|[１-５]\s{2,}|ただし、|なお、', l) and re.search(r'[。）)」]$|か。$', cur)): out.append(cur); cur = l
            else: cur += (' ' if cur and re.search('[A-Za-z0-9]$', cur) and re.match('[A-Za-z0-9]', l) else '') + l
        if cur: out.append(cur)
    return [re.sub(r'(?<=[^\x21-\x7e]) (?=\S)|(?<=\S) (?=[^\x21-\x7e])', '', x) for x in out]
cards = []
for y, t in sorted(qs.items()):
    t = re.sub(r'\n\s*[-－―‐]?\s*\d+\s*[-－―‐]?\s*(?=\f|$)', '\n', t).replace('\f', '\n')
    parts = re.split(r'【([^】]+)】\s*([0-9０-９]+)\s*\n', t); got = {}
    for name, no, body in zip(parts[1::3], parts[2::3], parts[3::3]):
        key = next(k for n, k, _ in SUB if re.sub(r'\s', '', name)[:2] == n[:2]); no = int(no.translate(Z)); assert (key, no) not in got, (y, key, no); got[key, no] = body
    assert set(got) == set(ans[y]), (y, set(ans[y]) ^ set(got))
    for (key, no), body in got.items():
        # 選択肢は、行頭の「１」から「５」が順に並ぶ最後の組
        pos = [(m.start(), m[1].translate(Z)) for m in re.finditer(r'^\s*[(（]?([１-５1-5])[)）]?(?=[\s　]+\S)', body, re.M)]
        end = len(pos); pick = []
        for want in '54321':
            while end and pos[end - 1][1] != want: end -= 1
            assert end, (y, key, no, '選択肢'); end -= 1; pick.insert(0, pos[end][0])
        stem = para(body[:pick[0]]); ch = []
        for a, b in zip(pick, pick[1:] + [len(body)]): ch.append(''.join(para(re.sub(r'^\s*[(（]?[１-５1-5][)）]?[\s　]+', '', body[a:b]))))
        cards.append(dict(id=f'past.{y}.{key}.{no}', kind='past', subject=key, year=y, no=no, q='\n'.join(stem), choices=ch, answer=ans[y][key, no][0] - 1, **({'also': [x - 1 for x in ans[y][key, no][1:]]} if len(ans[y][key, no]) > 1 else {})))
OUT.write_text(json.dumps(cards, ensure_ascii=False, indent=0))
print(len(cards), {y: sum(c['year'] == y for c in cards) for y in qs}, '2つ正解', [c['id'] for c in cards if 'also' in c])
