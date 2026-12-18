"""Package only source, tests, static resources and public configuration. No local environment or build output."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from hashlib import sha256
import json, re

root=Path(__file__).resolve().parents[1]
files=set('README.md DEPLOYMENT.md .gitignore .env.example tsconfig.json next.config.ts eslint.config.mjs postcss.config.mjs drizzle.config.ts package.json package-lock.json vercel.json'.split())
for name in ['src','public','supabase','scripts','tests']:
    for item in (root/name).rglob('*'):
        if item.is_symlink(): raise SystemExit('Linked files are not permitted.')
        f=item.relative_to(root).as_posix()
        if not item.is_file() or f.startswith(('public/downloads/', 'public/emoji-art/', 'public/portrait-v1/', 'public/cutout-v1/')) or '/__pycache__/' in f: continue
        if item.suffix.lower() not in {'.mjs','.cjs','.js','.ts','.tsx','.json','.css','.sql','.md','.py','.txt','.png','.jpg','.svg','.webp','.mp3','.mp4','.woff2'}: raise SystemExit('Unrecognized file: '+f)
        if any(v.startswith('.') for v in item.relative_to(root).parts): raise SystemExit('Unexpected hidden file: '+f)
        files.add(f)
version=json.loads((root/'package.json').read_text())['version']
if not re.fullmatch(r'\d+\.\d+\.\d+',version): raise SystemExit('Invalid release version')
folder=f'bitchat-{version}/'
dest=root/'public/downloads'/f'bitchat-{version}.zip'
dest.parent.mkdir(exist_ok=True)
index='\n'.join(sorted(files))+'\n'
with ZipFile(dest,'w',compression=ZIP_DEFLATED,compresslevel=6) as z:
    for f in sorted(files):
        if not (root/f).is_file() or (root/f).is_symlink():raise SystemExit('Required file missing: '+f)
        z.write(root/f,folder+f)
with ZipFile(dest) as z:
    assert not z.testzip()
    assert all(not re.search(r'(^|/)(node_modules|\.env(?:\.local)?|\.next|\.qa|\.git)(/|$)',f) for f in z.namelist())
hash=sha256(dest.read_bytes()).hexdigest()
(dest.parent/(dest.name+'.sha256')).write_text(f'{hash}  {dest.name}\n')
print(f'Packaged {len(files)} files ({dest.stat().st_size/1048576:.1f} MiB). SHA-256: {hash}')
