"""Package the actual Vite entry, an offline edition and curated sources.

Usage from the repository root
    npm ci
    npm run build
    python tools/package_game.py --out packages/first
No network access, Git credentials or Blender needed to package a checkout.
"""
from __future__ import annotations
from argparse import ArgumentParser
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile,ZIP_DEFLATED,ZipInfo
import re,base64,html

ROOT=Path(__file__).resolve().parents[1]
FILES=('.gitignore','.gitattributes','package.json','package-lock.json','tsconfig.json',
       'vite.config.ts','index.html','README.md','CREDITS.md','VERIFICATION.md')
TYPES={'src':{'.ts','.css','.glb','.jpg','.png'},
       'models':{'.py','.blend','.json'},
       'public':{'.woff2','.svg','.txt'},
       'tests':{'.py','.mjs','.html','.json'},
       'tools':{'.py'},
       'docs':{'.jpg','.png','.md'}}
def sources(blends=None):
    """An allowlist excludes credentials, scratch files and obsolete bundles."""
    found={name:ROOT/name for name in FILES}
    for folder,allowed in TYPES.items():
        for f in sorted((ROOT/folder).rglob('*')):
            if f.suffix not in allowed or not f.is_file():continue
            path=f.relative_to(ROOT)
            if len(path.parts)>4 or any(part.startswith('.') or part in
                     {'__pycache__','patches'} for part in path.parts):continue
            if f.is_symlink() or ROOT not in f.resolve().parents:
                raise ValueError(f'Unexpected path {path}')
            if blends and f.suffix=='.blend': f=blends/f.name
            found[path.as_posix()]=f
    for name,path in found.items():
        if not path.is_file() or path.is_symlink():raise FileNotFoundError(name)
    return found

def bundled(site):
    """Follow the HTML manifest, even in a preview with multiple releases."""
    page=(site/'index.html').read_text(encoding='utf8')
    patterns=[
        r'<script type="module" crossorigin src="/(assets/index-[\w-]+\.js)"></script>',
        r'<link rel="stylesheet" crossorigin href="/(assets/index-[\w-]+\.css)">'
    ]
    tags=[]
    for pattern in patterns:
        matches=list(re.finditer(pattern,page))
        if len(matches)!=1:raise ValueError('Expected one bundled entry for '+pattern)
        tags.append(matches[0])
    (script,style)=tags
    items={m[1]:(site/m[1]).read_bytes() for m in tags}
    for src in sorted((ROOT/'public').rglob('*')):
        if not src.is_file():continue
        key=src.relative_to(ROOT/'public').as_posix()
        if src.suffix not in TYPES['public'] or src.is_symlink():raise ValueError(key)
        items[key]=(site/key).read_bytes()
        if items[key]!=src.read_bytes():raise ValueError('Rebuild to refresh '+key)
    items['index.html']=page.encode()
    def uri(key,mime):
        return 'data:'+mime+';base64,'+base64.b64encode(items[key]).decode('ascii')
    css=items[style[1]].decode('utf8')
    for name in items:
        if name.endswith('.woff2'):css=css.replace('/'+name,uri(name,'font/woff2'))
    if '/fonts/' in css:raise ValueError('Unresolved fonts')
    js=items[script[1]].decode('utf8')
    if 'import.meta.url' in js:raise ValueError('Inspect unbundled module URLs')
    page=page.replace('/favicon.svg',uri('favicon.svg','image/svg+xml'))
    page=page.replace(style[0],'<style>'+css+'</style>')
    page=page.replace(script[0],'<script type="module">'+js.replace('</script','<\\/script')+'</script>')
    notices='\n\n'.join(data.decode('utf8') for key,data in items.items() if key.startswith('licenses/'))
    if not notices:raise ValueError('Missing third-party notices')
    page=page.replace('</body>','<template id="licenses"><pre>'+html.escape(notices)+'</pre></template></body>')
    return items,page.encode('utf8')

def archive(dest,items):
    with ZipFile(dest,'x',compression=ZIP_DEFLATED,compresslevel=6) as bundle:
        for name,content in sorted(items.items()):
            info=ZipInfo(name,date_time=(2026,12,27,0,0,0))
            info.compress_type=ZIP_DEFLATED
            info.create_system=3
            info.external_attr=0o100644<<16
            bundle.writestr(info,content)
    with ZipFile(dest) as check:
        if set(check.namelist())!=set(items) or check.testzip() is not None:
            raise ValueError('Verification failed for '+dest.name)
        for key,data in items.items():
            if check.read(key)!=data:raise ValueError('Archive mismatch '+key)

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--site',type=Path,default=ROOT/'dist')
    parser.add_argument('--out',type=Path,default=ROOT/'packages')
    parser.add_argument('--portable-blends',action='store_true',
                        help='Use copies prepared by tools/portable_blends.py')
    parser.add_argument('--play-only',action='store_true')
    args=parser.parse_args()
    files,offline=bundled(args.site)
    outputs=['Lang-Zen.html','Lang-Zen-Site.zip']
    source={}
    if not args.play_only:
        outputs.append('Lang-Zen-Source.zip')
        directory=ROOT/'.scratch'/'portable-blends' if args.portable_blends else None
        source={'lang-zen/'+name:p.read_bytes() for name,p in sources(directory).items()}
    args.out.mkdir(exist_ok=True,parents=True)
    manifest=args.out/'SHA256SUMS.txt'
    if manifest.exists() or any((args.out/name).exists() for name in outputs):
        parser.error('Choose a fresh output directory to keep earlier builds intact.')
    with (args.out/outputs[0]).open('xb') as f:f.write(offline)
    archive(args.out/outputs[1],files)
    if source:archive(args.out/outputs[2],source)
    with manifest.open('x',encoding='utf8',newline='\n') as report:
        for name in outputs:
            data=(args.out/name).read_bytes()
            report.write(sha256(data).hexdigest()+'  '+name+'\n')
            print(name,len(data))
    print('Verified',len(files),'site files and',len(source),'source files')

if __name__=='__main__':
    main()
