"""見開きで撮った過去問集を文字にした結果（1見開き1つのJSON：[[左,上,右,下,文字,確かさ],…]）から、tools/book.py に渡す書き起こしを作る。
   使い方: python3 -I tools/ocr-book.py OCRのフォルダ 見開きの幅 科目 本の名前 出力.txt 過去問の資料.json
   本の決まり：右ページに問題（番号|科目|年度と問題）、左ページから解説（番号|科目|テーマ|正解）。肢ごとに「○×・根拠・解説・Point」。
   見開きの画像のフォルダも最後に渡すと、○×を絵の形でも読み、文字の読みと食いちがえば知らせる（Pillow が要る）。
   本の文字も、できた物も、リポジトリに入れない """
import json, re, sys, pathlib, unicodedata as U
src, W, subj, name, out, past, *imgs = sys.argv[1:]; W = int(W); k = W / 2000
past = {c['id']: c for c in json.load(open(past))['cards']}
KANA = 'ｲﾛﾊﾆﾎ'; bad = []
JA = r'[぀-ヿ一-鿿々〇○×（）「」、。・：→⇒①-⑳]'
def nk(t): return ''.join(c if '①' <= c <= '⑳' else U.normalize('NFKC', c) for c in t)      # 丸数字は、そのまま残す
HALF = lambda t: re.sub(r'[(（]([イロハニホ])[)）]', lambda m: '(' + dict(zip('イロハニホ', KANA))[m[1]] + ')', t)
KJ = str.maketrans('口八二本', 'ロハニホ')
def fixes(t):
    """よく出る読みちがい"""
    t = re.sub(r'(意匠|商標|発明|考案|標章|商品|役務|物品|著作物|著作者|営業|製品|出願)([口八二])(?=[、。はがをにのとでも（）「」・：→⇒①-⑳]|及び|又は|若しく|並びに|について|から|自体|$)', lambda m: m[1] + m[2].translate(KJ), t)
    t = re.sub(r'(?<![窓入出人開河火間糸])口(?![頭座述授語径部調腔])', 'ロ', t)
    return re.sub(r'I{4,}(?=部)', 'III', t.replace('ジュネープ', 'ジュネーブ').replace('ウェプ', 'ウェブ'))
def tidy(t):
    t = nk(t).replace('~', '～'); t = re.sub(r'(?<=\d)\. ?(?=\d)', '.', t)
    t = t.replace('·', '・').replace('(', '（').replace(')', '）').replace(':', '：').replace('?', '？').replace('⇨', '⇒').replace(';', '；')
    t = re.sub(rf'(?<={JA}) +| +(?={JA})', '', t); return fixes(t.strip())
shift = {}
def halves():
    """本の1ページずつ：[(見開き番号, 左右, 行)]。行は [左, 上, 右, 文字, 確かさ]。左は、そのページの本文の左端からの距離（2000px幅に直した物）"""
    for f in sorted(pathlib.Path(src).glob('*.json')):
        L = [[a / k, b / k, c / k, d / k, t, s] for a, b, c, d, t, s in json.load(open(f))]
        n = int(f.stem.split('-')[1]); one = 0
        if L and min(w[0] for w in L) > 600 and max(w[2] for w in L) < 1500: one = 497; L = [[w[0] + one, w[1], w[2] + one, *w[3:]] for w in L]     # 1ページだけの時は中央にある
        shift[n] = one
        for side in (0, 1):
            P = sorted((w for w in L if ((w[0] + w[2]) / 2 > 997) == bool(side)), key=lambda w: w[1]); rows = []
            for w in P:
                mid = (w[1] + w[3]) / 2
                r = next((r for r in rows[-3:] if abs(r[1] - mid) < 9), None)
                if r: r[0].append(w)
                else: rows.append([[w], mid])
            yield n, side, [(sorted(r), m) for r, m in rows]
def run():
    pages = []
    for n, side, rows in halves():
        head, body, no = [], [], None
        T = sorted((w for ws, m in rows if 88 < m < 150 for w in ws), key=lambda w: w[0])      # 解説の頭。テーマが2行の時は、行がずれるので、まとめて拾う
        if len(T) >= 4 and re.fullmatch(r'\d{1,2}', T[0][4].strip()) and re.fullmatch(r'[1-5]([、,][1-5])?', T[-1][4].strip()) and T[-1][0] - T[0][0] > 600 and T[1][0] - T[0][0] < 200 and not any('年度' in w[4] for w in T):
            head = [T[0][4], T[1][4], ''.join(w[4] for w in sorted(T[2:-1], key=lambda w: w[1])), T[-1][4]]; rows = [(ws, m) for ws, m in rows if not 88 < m < 150]
        for ws, m in rows:
            t = ' '.join(w[4] for w in ws)
            if m > 1290:
                if re.fullmatch(r'\d{1,3}', t.strip()): no = int(t)
                continue
            if m < 80 and len(t) < 20: continue                                    # 柱（科目の名前）
            if 100 < m < 165 and len(ws) >= 3 and ws[-1][0] - ws[0][0] > 300 and re.fullmatch(r'[\dI|l]{1,3}', ws[0][4].strip()): head = [w[4] for w in ws]; continue
            body.append((ws, m))
        pages.append((n, side, no, head, body))
    return pages

BASE = (92, 1177)
def rel(row, side): return row[0][0][0] - BASE[side]
def text(row): return ' '.join(w[4] for w in row[0])
LIMB = re.compile(r'^\s*[(（]\s*([イロハニホ木二口八1一lい])\s*[)）]\s*(.*)$|^\s*([1-5])(?!\d)\s*(.*)$')
MARK = {'○': '○', '〇': '○', 'O': '○', 'o': '○', '0': '○', '×': '×', 'X': '×', 'x': '×', '✕': '×'}
def shape(n, side, y):
    """肢の番号の右にある印を、絵で読む。まん中に線があれば×、空いていれば○"""
    if not imgs: return '?'
    from PIL import Image
    if n not in cache:
        cache.clear(); cache[n] = Image.open(next(pathlib.Path(imgs[0]).glob(f'*-{n:0{3}d}.jpg'), None) or next(pathlib.Path(imgs[0]).glob(f'*-{n:02d}.jpg'))).convert('L')
    x = BASE[side] - shift[n]; im = cache[n].crop([int(v * k) for v in (x + 34, y - 15, x + 78, y + 15)]); dark = im.point(lambda v: 255 * (v < 140)); b = dark.getbbox()
    if not b: return '?'
    b = dark.crop(b); w, h = b.size
    if not (10 * k < w < 32 * k and .75 < w / h < 1.33): return '?'
    c = b.crop((int(w * .36), int(h * .36), int(w * .64) + 1, int(h * .64) + 1)); return '×' if sum(c.histogram()[128:]) > .25 * c.size[0] * c.size[1] else '○'
cache = {}
def explain(rows):
    """解説 → [[肢, ○×, 根拠, [段落]]]。肢の字は読みちがえやすい（ハ→1、ホ→木）ので、出てきた順で決める"""
    out, mode, note = [], None, []
    for r, side, n in rows:
        x, t = rel(r, side), U.normalize('NFKC', text(r)).strip()
        if x < 25 and re.fullmatch(r'[(（]\s*[ロ口]\s*[)）]\s*[(（]?[ロ口][)）]?', t): t = '(ロ) ' + shape(n, side, r[1])      # 印が肢の字に重なって読まれた時
        if x < 25 and (g := re.fullmatch(r'([1-5]) ([0Oo○〇×]) \d{1,3}', t)): t = g[1] + ' ' + MARK[g[2]]
        if x < 25 and (g := re.fullmatch(r'([(（]\s*\S\s*[)）]|[1-5]) (?:\d )?[●◯◎]', t)): t = g[1] + ' ' + {'×': '×'}.get(shape(n, side, r[1]), '○')
        if g := re.fullmatch(r'([(（]\s*\S{1,2}\s*[)）]|[1-5])(?:\W*(?:\d{1,3} )?\W*?| [\d\W]{1,6} )([○〇×])[^\w○×]*', t): t = g[1] + ' ' + g[2]      # 印のそばに、ごみの数字が出る事がある
        m = re.match(r'^(?:[(（]\s*(\S{1,2})\s*[)）]|([1-5lI]))\s*([○〇Oo0×XxΧ✕]?)$', t) or re.match(r'^[(（]\s*(\S{1,2})\s*[)）]()\s*([○〇×])\s*\S.{1,30}$', t) or re.match(r'^()([1-5])\s*([○〇×])\s*\S.{1,30}$', t) or (re.match(r'^()()([○〇×])$', t) if x < 62 else None)
        if m and x < (62 if m.re.groups == 3 and not (m[1] or m[2]) else 25) and len(out) < 5:
            a, b = MARK.get(m[3], '?'), shape(n, side, r[1])
            if '?' not in (a, b) and a != b: bad.append(('○×が絵とちがう', n, side, t, b))
            out.append([m[1] or m[2] or '', b if a == '?' else a, '', [], bool(m[1])]); mode = 'cite'; continue
        if not out:
            t = tidy(text(r)); note.append(t) if t[0] == '※' or not note else note.__setitem__(-1, note[-1] + t); continue
        o = out[-1]; t = tidy(text(r))
        if (g := re.match(r'^Poin\S{0,2}(?=[\d・青])', t)) and x < 75: o[3].append('【Point】'); o[3].append(t[g.end():]); mode = 'point'; continue
        if re.match(r'^[PRF][a-zA-Z]{2,5}$', t) and x < 75: o[3].append('【Point】'); mode = 'point0'; continue
        if mode == 'cite':
            mode = 'para0'
            if '。' not in t and (r[0][-1][2] - BASE[side] < 690 or not re.search('は、|が、', t)): o[2] = t; mode = 'cite2'; continue
        if mode == 'cite2':
            if x < 35 and '。' not in t and re.search('条|頁|号|基準|便覧|事件', t): o[2] += t; continue
            mode = 'para0'
        if mode == 'para0' or (mode == 'para' and x >= 35 and o[3][-1][-1] in '。）」】'): o[3].append(t); mode = 'para'
        elif mode == 'para': o[3][-1] += t
        elif x < 58 and mode != 'point0' and o[3][-1][-1] != '：' and x >= 35: o[3].append(t); mode = 'para'
        elif mode == 'point0' or t[0] in '・→' or t.startswith('（参考）') or re.match(r'^[^：。、]{1,22}(条|項|号|書|決|準|則|表|定|旨|義)[^：。、]{0,12}：', t) and x < 110: o[3].append(t); mode = 'point'
        else: o[3][-1] += t
    return out, note
def freely(rows):
    """肢に分かれていない解説（空欄を埋める問題など）"""
    out = []
    for r, side, _ in rows:
        t = tidy(text(r)); pt = '【Point】' in out
        if re.match(r'^[PRF][a-zA-Z]{2,5}$', t): out.append('【Point】'); continue
        if not out or out[-1] == '【Point】' or (t[0] == '・' if pt else rel(r, side) >= 35 and out[-1][-1] in '。）'): out.append(t)
        else: out[-1] += t
    return out
def question(rows):
    """問題 → (問題文, 選択肢, 肢の文)"""
    stem, limbs, ch = [], [], []
    for r, side, _ in rows:
        x, t = rel(r, side), text(r)
        c = re.findall(r'(?<!\d)([1-5])\s*(?:([1-5])\s*[つっ]|(なし)|([(（].[)）]\s*と?\s*[(（].[)）]))', U.normalize('NFKC', t))
        if limbs and c and x < 60 and len(re.sub(r'\s', '', t)) <= 9 * len(c) + 2:
            ch += [(int(a), f"{'１２３４５'[int(b) - 1]}つ" if b else n or p) for a, b, n, p in c]; continue
        m = LIMB.match(nk(t)) if x < 14 else None
        if m and re.match(r'\s*(のうち|に|の中)', m[2] or m[4] or ''): m = None      # 問題文の「(イ)～(ホ)のうち」が、行の頭に来た時
        if m and (m[1] and len(limbs) < 5 or m[3] and int(m[3]) == len(limbs) + 1): limbs.append(tidy(m[2] if m[1] else m[4])); kind = bool(m[1]); continue
        if limbs: limbs[-1] += tidy(t)
        elif not stem or x >= 14: stem.append(tidy(t))
        else: stem[-1] += tidy(t)
    if limbs and not kind: return stem, limbs, []
    return stem, [c for _, c in sorted(ch)], limbs
def year(t):
    m = re.search(r'(令和|平成)\s*(元|\d+)\s*年度\s*問題\s*(\d+)', U.normalize('NFKC', t)); n = 1 if m[2] == '元' else int(m[2])
    return n + (2018 if m[1] == '令和' else 1988), int(m[3]), '改' in t
def items():
    cur, res = None, []
    for n, side, no, head, body in run():
        if len(head) > 3 and re.search('年度', ''.join(head)) and re.fullmatch(r'\d{2,3}', head[-1]): cur = None; continue      # 出題年度の索引
        if len(head) >= 3 and re.search('年度', head[-1] if len(head) == 3 else ''.join(head[2:])):
            cur = dict(law=tidy(head[1]), no=int(head[0]), yr=year(''.join(head[2:])), page=no, spread=n, q=[(b, side, n) for b in body], w=[], topic='', ans=None); res.append(cur); mode = 'q'; continue
        if len(head) >= 4:
            if cur and not cur['w'] and cur['no'] != int(head[0]): bad.append(('番号が問題とちがう', cur['no'], head, n)); head[0] = str(cur['no'])
            if not cur or cur['no'] != int(head[0]): bad.append(('問題のページが無い', head, n)); cur = dict(no=int(head[0]), yr=None, page=no, spread=n, q=[], w=[]); res.append(cur)
            cur['topic'], a = tidy(''.join(head[2:-1])), re.findall('[1-5]', U.normalize('NFKC', head[-1])); cur['ans'] = [int(x) for x in a]; mode = 'w'; cur['w'] += [(b, side, n) for b in body]; cur['end'] = no; continue
        if cur and body: cur['q' if mode == 'q' else 'w'] += [(b, side, n) for b in body]; cur['end'] = no or cur.get('end')
    return res
if __name__ == '__main__':
    from difflib import SequenceMatcher as SM
    doc = []; tot = err = 0; conf = {}
    for it in items():
        y = it['yr']; w, note = explain(it['w']); q = question(it['q']); cid = y and f'past.{y[0]}.{subj}.{y[1]}'
        p = past.get(cid); mk = ''.join(x[1] for x in w); flags = []
        free = not w and len(note) > 0
        if free: flags.append('文章の解説')
        elif len(w) != 5: flags.append(f'肢{len(w)}')
        if '?' in mk: flags.append('○×?')
        if p:
            if it['ans'] and it['ans'][0] - 1 != p['answer']: flags.append(f"正解 本{it['ans']} 公式{p['answer'] + 1}")
            a = U.normalize('NFKC', p['q'] + ''.join(p['choices'] if len(p['choices'][0]) > 9 else '')); b = U.normalize('NFKC', ''.join(q[0]) + ''.join(('(' + 'イロハニホ'[i] + ')' if q[1] and len(q[1][0]) < 9 else '') + l for i, l in enumerate(q[2] or q[1])))
            a, b = (re.sub(r'\s', '', z) for z in (a, b)); tot += len(a)
            for op, i, j, u, v in SM(None, a, b, autojunk=False).get_opcodes():
                if op != 'equal': err += max(j - i, v - u); conf[(a[i:j][:12], b[u:v][:12])] = conf.get((a[i:j][:12], b[u:v][:12]), 0) + 1
        if len(q[1]) != 5: flags.append(f'選択肢{len(q[1])}')
        if q[2] and len(q[2]) != 5: flags.append(f'問題の肢{len(q[2])}')
        if any(not x[2] for x in w): flags.append('根拠なし' + ''.join(str(i + 1) for i, x in enumerate(w) if not x[2]))
        if y and (len(w) == 5 or free or len(w) == 4 and w[0][4]):
            lab = [f'({x})' for x in KANA] if w and w[0][4] else list('12345')
            if free: note = freely(it['w'])
            half = lambda c: re.sub(r'(?<=.)([①-⑳])', r'　\1', c) if '①' <= c[0] <= '⑳' else re.sub(r'[(（](.)[)）]', lambda m: '(' + dict(zip('イロハニホ木二口八=', 'ｲﾛﾊﾆﾎﾎﾆﾛﾊﾆ')).get(m[1], m[1]) + ')', c)
            new = [] if p and not y[2] else ['?' + x for x in [HALF(x) for x in q[0]] + [f'({a}){b}' for a, b in zip(KANA, q[2])]] + ['-' + half(c) for c in q[1]]
            doc.append('\n'.join([f"@{cid} | {name} {it['page']}〜{it.get('end') or it['page']}ページ | {it['topic']} | {','.join(map(str, it['ans'] or []))}{' | 改' if y[2] else ''}{' | 文' if free else ''}{' | ucpa' if '不正' in it.get('law', '') else ''}", *new,
              *(l for a, x in zip(lab, w) for l in [f'{a} {x[1]}　{x[2]}', *x[3]]), *note]))
        print(it['no'], cid, '改' if y and y[2] else '', it['topic'], it['ans'], mk, *flags)
    if doc: open(out, 'w').write('\n\n'.join(doc) + '\n')
    print('字', tot, '違い', err, sorted(conf.items(), key=lambda x: -x[1])[:60]); print(bad[:20])
