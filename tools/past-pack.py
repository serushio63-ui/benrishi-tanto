"""過去問（tools/past.py の結果）に、内容別の分類と解説を付けて、端末に読み込む資料にする。できた物はリポジトリに入れない。
 python3 -I tools/past-pack.py 過去問.json 解説のフォルダ 出力.json
 解説は「年度-科目.txt」。「# 番号 条文… [check] [stale]」の次から、肢ごとに「記号 ○か× 理由」。
 肢の○×から公式の正答が出てこない解説があれば、作らずに止まる"""
import json, re, sys, pathlib, unicodedata, collections
SRC, WHY, OUT = map(pathlib.Path, sys.argv[1:4]); ROOT = pathlib.Path(__file__).parent.parent / 'data/laws'
KANA = dict(zip('イロハニホ', 'ｲﾛﾊﾆﾎ'))
RULE = {
 'tokujitsu': [('実用新案登録出願及び実用新案登録|実用新案登録無効審判に関し', '実用新案'), ('拒絶査定不服審判又は', '拒絶査定不服審判と前置審査'), ('特許法に規定する補正|補正に関し|手続の補正', '補正'),
  ('29条の２', '29条の2と先願'), ('分割|変更', '分割・変更'), ('優先権', '優先権'), ('再審に関し', '再審'), ('異議', '特許異議の申立て'), ('^訂正審判に', '訂正審判'), ('総則', '総則'),
  ('審決等に対する訴え|規定する訴訟', '審決取消訴訟など'), ('侵害|特許権に関連する訴訟|^以下の事例', '侵害と訴訟'), ('罰則|特許料', '特許料と罰則'), ('無効審判', '無効審判と訂正の請求'), ('審判', '審判の手続'),
  ('特許を受ける権利|実施権', '特許を受ける権利と実施権'), ('特許権', '特許権'), ('出願公開', '審査と出願公開'), ('特許要件|特許出願', '特許要件と出願')],
 'isho': [('秘密', '秘密意匠'), ('ジュネーブ', 'ジュネーブ改正協定の特例'), ('補正', '補正と補正の却下'), ('間接侵害|意匠権侵害|実施品', '侵害と訴訟'), ('審判|再審', '審判と再審'), ('判定', '判定と鑑定'), ('先使用|実施権|通常実施', '実施権'),
  ('組物', '組物・内装・画像'), ('画像の意匠', '組物・内装・画像'), ('第３条の２の規定', '登録要件'), ('関連意匠|本意匠|類似する意匠ロ', '関連意匠'), ('第３条|第４条', '登録要件'), ('分割|変更', '先願・分割・変更'), ('意匠権', '意匠権'), ('', '意匠登録出願')],
 'shohyo': [('マドリッド協定の議定書に基づく特例(等)?に関し', 'マドリッド協定の特例'), ('異議', '登録異議の申立て'), ('審判', '審判'), ('防護標章に', '防護標章'), ('地域団体', '地域団体商標'), ('使用権|使用をする権利', '使用権'), ('侵害|訴訟', '侵害と訴訟'),
  ('更新|移転|分割|譲渡|設定登録', '商標権の発生・移転・更新'), ('効力', '商標権の効力'), ('使用に関', '商標と使用'), ('保護対象|目的|第２条|語句', '商標と使用'), ('手続|手続き', '出願の手続'), ('', '登録要件')],
 'joyaku': [('特許法に規定する国際特許出願', '国際特許出願（国内の特例）'), ('ジュネーブ|議定書', 'ハーグ協定・マドリッド議定書'), ('貿易', 'TRIPS協定'), ('パリ条約', 'パリ条約'), ('特許協力', 'PCT')],
 'chofu': [('著作権法', '著作権法'), ('', '不正競争防止法')]}
nk = lambda s: unicodedata.normalize('NFKC', s)
def topic(c):
    q = re.split(r'ただし、|なお、|\n\([ｲイ]\)', c['q'])[0]
    q = q.replace('（いわゆる前置審査）', '')
    if c['subject'] == 'shohyo' : q = q.replace('マドリッド協定の議定書に基づく特例は考慮', '')
    return next((t for r, t in RULE[c['subject']] if re.search(nk(r), nk(q))), 'その他')
laws = {f.stem: {a['n'] for a in json.loads(f.read_text())['articles']} for f in ROOT.glob('*.json')}
why = {}
for f in sorted(WHY.glob('*.txt')):
    y, sub = f.stem.split('-')
    for b in re.split(r'^# ', f.read_text(), flags=re.M)[1:]:
        h, *ls = b.strip().split('\n'); no, *w = h.split(); why[f'past.{y}.{sub}.{no}'] = w, ls
cards = json.loads(SRC.read_text()); used = set()
for c in cards:
    c['topic'] = topic(c); era = c['year'] - 2018
    if c['id'] not in why:
        c['refs'] = []; c['why'] = f'解説はまだありません。\n正答は令和{era}年度の公式発表のもので、試験当時の法律によります。その後の改正で変わっていないかは、まだ確かめていません。'; continue
    w, ls = why[c['id']]; used.add(c['id']); c['refs'] = [r for r in w if ':' in r]
    for r in c['refs']: k, n = r.split(':'); assert n in laws[k], (c['id'], r)
    for k in ('check', 'stale'):
        if k in w: c[k] = True
    m = [re.match(r'([1-5イロハニホ〇]) ?([○×]?) ?(.+)$', l) for l in ls]; assert all(m), (c['id'], ls)
    if m[0][1] != '〇':
        mark = {x[1]: x[2] for x in m}; assert len(m) == len(mark) == 5, c['id']
        want = '×' if re.search('誤って|不適切', re.split(r'\n\(ｲ\)', c['q'])[0]) else '○'
        hit = [k for k in mark if mark[k] == want]; right = nk(c['choices'][c['answer']])
        if 'イ' not in mark: ok = hit == [str(c['answer'] + 1)]
        elif '(' in right: ok = hit == re.findall('[イロハニホ]', right)
        else: ok = len(hit) == (0 if right == 'なし' else int(right[0]))
        assert ok, (c['id'], '公式の正答と合わない', right, mark, want)
    c['why'] = '\n'.join((f'({KANA[x[1]]})' if x[1] in KANA else '' if x[1] == '〇' else x[1]) + (f' {x[2]}　' if x[2] else '') + re.sub('^誤り。', '', x[3]) for x in m)
    if c.get('check'): c['why'] += '\n※ 手元に条文か基準が無く、根拠の番号までは照らし合わせていません。正答は公式発表のとおりです。'
assert used == set(why), set(why) - used
ys = sorted({c['year'] for c in cards})
OUT.write_text(json.dumps(dict(format='benrishi-pack', id='tanto-past', name=f'短答式 過去問（令和{ys[0]-2018}〜{ys[-1]-2018}年度）', source='特許庁 弁理士試験短答式筆記試験の問題と正答。解説は特許庁のものではありません', cards=cards), ensure_ascii=False))
t = collections.Counter((c['subject'], c['topic']) for c in cards)
print(len(cards), '問　解説つき', len(used)); [print(' ', *k, v) for k, v in sorted(t.items())]
