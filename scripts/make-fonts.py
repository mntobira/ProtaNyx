# 日本語フォントの絞り込み用（任意）。使い方: /tmp/fnt で `npm i @fontsource/shippori-mincho-b1 @fontsource/zen-kaku-gothic-new @fontsource/cormorant-garamond` し、python3 + fonttools + brotli で実行。
# 画面に新しい漢字を足したときに作り直す。出力先は public/static/v/fonts/
import re,glob,os,sys
from fontTools import subset, ttLib
from fontTools.merge import Merger
home='/home/user/webapp/'
chars=set()
for f in glob.glob(home+'public/static/v/*.js')+glob.glob(home+'src/**/*.ts',recursive=True)+glob.glob(home+'src/**/*.tsx',recursive=True)+glob.glob(home+'src/pages/*')+[home+'scripts/seed.mjs']+glob.glob(home+'public/static/v/*.css'):
    try: chars|=set(open(f,encoding='utf-8').read())
    except: pass
# 常用ファイル = 画面で使う文字 + 記号・かな。追加ファイル = JIS第1水準漢字の残り（必要なときだけ読み込まれる）
for r in range(0xA1,0xA9):
    for c in range(0xA1,0xFF):
        try: chars.add(bytes([r,c]).decode('euc_jp'))
        except: pass
chars|={chr(i) for i in range(0x20,0x7f)}
chars={c for c in chars if c.isprintable()}
core=set(chars)
extra=set()
for r in range(0xB0,0xD0):
    for c in range(0xA1,0xFF):
        try: extra.add(bytes([r,c]).decode('euc_jp'))
        except: pass
extra={c for c in extra if c.isprintable()}-core
print('core',len(core),'extra',len(extra))
def ranges(cs):
    xs=sorted(ord(c) for c in cs); out=[]; a=b=None
    for x in xs:
        if a is None: a=b=x
        elif x==b+1: b=x
        else: out.append((a,b)); a=b=x
    if a is not None: out.append((a,b))
    return ','.join(f'U+{a:X}' if a==b else f'U+{a:X}-{b:X}' for a,b in out)
base='/tmp/fnt/node_modules/@fontsource/'
def parse(pkg,w,sub=None):
    css=open(f'{base}{pkg}/{w}.css',encoding='utf-8').read(); out=[]
    for m in re.finditer(r'/\* ([^*]+) \*/\s*@font-face \{(.*?)\n\}',css,re.S):
        body=m.group(2); ur=re.search(r'unicode-range:\s*([^;]+);',body); src=re.search(r'url\(\./files/([^)]+\.woff2)\)',body)
        if not ur or not src: continue
        rs=[]
        for r in ur.group(1).split(','):
            r=r.strip()[2:]
            if '-' in r: a,b=r.split('-'); rs.append((int(a,16),int(b,16)))
            else: rs.append((int(r,16),int(r,16)))
        out.append((m.group(1),base+pkg+'/files/'+src.group(1),rs))
    return out
def build(pkg,w,outname,chars):
    parts=[]
    for i,(name,path,rs) in enumerate(parse(pkg,w)):
        want=[c for c in chars if any(a<=ord(c)<=b for a,b in rs)]
        if not want: continue
        opt=subset.Options(); opt.layout_features=['palt','kern','liga','lnum','tnum','vert','vrt2','halt']; opt.flavor=None; opt.notdef_outline=True; opt.name_IDs=[1,2]; opt.drop_tables+=['DSIG']
        f=ttLib.TTFont(path); s=subset.Subsetter(opt); s.populate(text=''.join(want)); s.subset(f)
        tmp=f'/tmp/fnt/p{i}.ttf'; f.flavor=None; f.save(tmp); parts.append(tmp)
    m=Merger().merge(parts); m.flavor='woff2'; m.save(outname)
    for p in parts: os.remove(p)
    print(outname, round(os.path.getsize(outname)/1024),'KB', len(parts),'parts')
os.makedirs('/tmp/fnt/out',exist_ok=True)
FAM=[('Shippori Mincho B1','shippori-mincho-b1','shippori',(500,600,700)),('Zen Kaku Gothic New','zen-kaku-gothic-new','zenkaku',(400,500,700))]
css=['/* 自前配信の書体（Shippori Mincho B1 / Zen Kaku Gothic New / Cormorant Garamond。いずれも SIL OFL）。-x は追加の漢字で、その字が出たときだけ読み込まれる。scripts/make-fonts.py で作成 */']
rc,rx=ranges(core),ranges(extra)
for name,pkg,short,ws in FAM:
    for w in ws:
        build(pkg,w,f'/tmp/fnt/out/{short}-{w}.woff2',core)
        build(pkg,w,f'/tmp/fnt/out/{short}-x-{w}.woff2',extra)
        # 後に書いたほうが優先される。先に追加の漢字（漢字ぜんぶの範囲）、後に常用ファイル（使う文字の正確な範囲）
        css.append(f'@font-face {{ font-family: "{name}"; font-style: normal; font-weight: {w}; font-display: swap; src: url({short}-x-{w}.woff2) format("woff2"); unicode-range: U+4E00-9FFF; }}')
        css.append(f'@font-face {{ font-family: "{name}"; font-style: normal; font-weight: {w}; font-display: swap; src: url({short}-{w}.woff2) format("woff2"); unicode-range: {rc}; }}')
for w in (500,600,700):
    css.append(f'@font-face {{ font-family: "Cormorant Garamond"; font-style: normal; font-weight: {w}; font-display: swap; src: url(cormorant-{w}.woff2) format("woff2"); }}')
open('/tmp/fnt/out/fonts.css','w',encoding='utf-8').write('\n'.join(css)+'\n')
