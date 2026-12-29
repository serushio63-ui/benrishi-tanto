"""青本を、縦の列ごとの行にして lines.json に書く: [page, x, y0, 文字, 太字か, 大きさ, 枠内か]"""
import pymupdf,sys,json,collections
d=pymupdf.open(sys.argv[1]); out=[]; heads=[]; fonts=collections.Counter()
for i,p in enumerate(d):
    ch=[]
    for b in p.get_text('rawdict')['blocks']:
        for l in b.get('lines',[]):
            for s in l['spans']:
                for c in s['chars']:
                    if c['c'].strip(): x0,y0,x1,y1=c['bbox']; ch.append(((x0+x1)/2,y0,y1,c['c'],s['font'],s['size'])); fonts[(s['font'].split('+')[-1],round(s['size']))]+=1
    box=[g['rect'] for g in p.get_drawings() if g['type']=='s' and g['rect'].height>300 and 0<g['rect'].x0<g['rect'].x1<420 or (g['type']=='s' and g['rect'].width<1 and 300<g['rect'].height<500 and 0<g['rect'].x0<420)]
    heads.append(''.join(c[3] for c in sorted((c for c in ch if c[1]<66 and 0<c[0]<420),key=lambda c:c[0])))
    ch=[c for c in ch if 66<=c[1]<540 and 0<c[0]<420]
    cols=[]
    for c in sorted((c for c in ch if c[5]>=7.5),key=lambda c:-c[0]):
        if cols and abs(cols[-1][0]-c[0])<4: cols[-1][1].append(c)
        else: cols.append([c[0],[c]])
    for x,cs in cols:
        cs.sort(key=lambda c:c[1]); t='';last=None
        for c in cs:
            if last and c[1]-last>9: t+='　'
            t+=c[3]; last=c[2]
        out.append([i+1,round(x),round(cs[0][1]),t,sum('Goth' in c[4] or 'GBB' in c[4] or 'Midashi' in c[4] or 'Futo' in c[4] for c in cs[:3])>=2,round(max(c[5] for c in cs),1),any(r.x0-6<x<r.x1+6 for r in box)])
json.dump(dict(lines=out,heads=heads),open(sys.argv[2],'w'),ensure_ascii=False)
print(fonts.most_common(25)); print(collections.Counter(heads).most_common(20))
