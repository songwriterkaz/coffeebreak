#!/usr/bin/env python3
"""Shrink the tree GitHub Pages publishes.

Large pictures, audio and PDFs stay in git history and stay reachable at
raw.githubusercontent.com for the commit recorded below. Identical extra
copies stay in git history too; one copy remains and pages point at it.

Nothing here draws a new image. PayID text is not a media path, so it is left
alone.
"""
import hashlib
import os
import re
import subprocess
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHA = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT).decode().strip()
RAW = 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/' + SHA + '/'
MEDIA_EXT = {'.jpg', '.jpeg', '.png', '.webp', '.gif', '.mp3', '.mp4', '.pdf', '.wav', '.ogg', '.zip'}
TEXT_EXT = {'.html', '.js', '.mjs', '.cjs', '.css', '.md', '.svg', '.txt', '.json'}
TOKEN = re.compile(r'(?i)(?:https?://[^\s\'"<>)]+|[\w./%+\-]{1,220})\.(?:jpg|jpeg|png|webp|gif|mp3|mp4|pdf|wav|ogg|zip|js|mjs|css)\b')
DYN = re.compile(r'''['"]((?:hires|sprites|tryon|suno)(?:/[A-Za-z0-9_-]*)?/?)['"]\s*\+''')

def git_files():
    raw = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT)
    return [p.decode() for p in raw.split(b'\0') if p]

def sha256(path):
    h = hashlib.sha256()
    with open(os.path.join(ROOT, path), 'rb') as f:
        while True:
            b = f.read(1 << 20)
            if not b:
                break
            h.update(b)
    return h.hexdigest()

def resolve(textfile, token):
    t = token.split('?')[0].split('#')[0].replace('\\', '/')
    for host in (
        'https://songwriterkaz.github.io/coffeebreak/',
        'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/main/',
        'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/' + SHA + '/',
    ):
        if t.startswith(host):
            t = t[len(host):]
            return os.path.normpath(t)
    if t.startswith('http://') or t.startswith('https://') or t.startswith('//'):
        return None
    if t.startswith('/coffeebreak/'):
        return os.path.normpath(t[len('/coffeebreak/'):])
    if t.startswith('/'):
        return None
    return os.path.normpath(os.path.join(os.path.dirname(textfile), t))

def protected_dirs(files):
    dirs = set()
    for p in files:
        if os.path.splitext(p)[1].lower() not in {'.js', '.mjs', '.cjs', '.html'}:
            continue
        if os.path.getsize(os.path.join(ROOT, p)) > 2_000_000:
            continue
        data = open(os.path.join(ROOT, p), 'r', errors='ignore').read()
        if 'suno/' in data and '.json' in data:
            dirs.add(os.path.normpath(os.path.join(os.path.dirname(p), 'suno')))
        for m in DYN.findall(data):
            folder = m.split('/')[0]
            dirs.add(os.path.normpath(os.path.join(os.path.dirname(p), folder)))
    return dirs

def is_protected(path, dirs):
    if '/suno/' in ('/' + path):
        return True
    for d in dirs:
        if path == d or path.startswith(d + '/'):
            return True
    return False

def rel_url(from_file, target):
    rel = os.path.relpath(target, os.path.dirname(from_file) or '.')
    return rel.replace(os.sep, '/')

def main():
    apply = '--apply' in sys.argv
    files = git_files()
    print('hashing', len(files), 'files at', SHA[:12])
    groups = defaultdict(list)
    for i, p in enumerate(files):
        groups[sha256(p)].append(p)
        if i and i % 4000 == 0:
            print('  hashed', i)
    dirs = protected_dirs(files)
    print('protected dirs', len(dirs))

    # canonical for duplicate groups: shortest path, then name
    canonical = {}
    remove = set()
    external = {}  # path -> raw url (all copies of a large media blob)
    for paths in groups.values():
        paths = sorted(paths, key=lambda p: (len(p.split('/')), len(p), p))
        size = os.path.getsize(os.path.join(ROOT, paths[0]))
        ext = os.path.splitext(paths[0])[1].lower()
        if ext in MEDIA_EXT and size >= 1_000_000:
            url = RAW + '/'.join(paths[0].split('/'))
            for p in paths:
                external[p] = url
                remove.add(p)
            continue
        keep = paths[0]
        for p in paths[1:]:
            if is_protected(p, dirs) or is_protected(keep, dirs):
                continue
            canonical[p] = keep
            remove.add(p)

    # One Suno lyric library. The player already streams audio from Suno; the JSON is lyrics.
    suno_base = 'https://songwriterkaz.github.io/coffeebreak/apps/cb-radio/suno/'
    suno_old = "var me=document.currentScript,base=(me&&me.src||'').replace(/[^\\/]*$/,'')+'suno/';"
    suno_new = "var me=document.currentScript,base='" + suno_base + "';"
    for p in files:
        if '/suno/' in ('/' + p) and not p.startswith('apps/cb-radio/suno/'):
            remove.add(p)
            canonical.pop(p, None)
    print(f'external media files {len(external)} ({sum(os.path.getsize(os.path.join(ROOT, p)) for p in external)/1048576:.1f} MB)')
    print(f'duplicate extras {len(canonical)} ({sum(os.path.getsize(os.path.join(ROOT, p)) for p in canonical)/1048576:.1f} MB)')
    print(f'removed paths including suno copies {len(remove)}')

    # rewrite
    changed = 0
    replaced = 0
    text_files = [p for p in files if os.path.splitext(p)[1].lower() in TEXT_EXT and p not in remove]
    for p in text_files:
        full = os.path.join(ROOT, p)
        if os.path.getsize(full) > 8_000_000:
            continue
        original = open(full, 'r', errors='ignore').read()
        data = original.replace(suno_old, suno_new) if suno_old in original else original
        matches = list(TOKEN.finditer(data))
        out = data
        n = 0
        for m in reversed(matches):
            tok = m.group(0)
            # trim a leading scheme-relative junk if the match swallowed too much of a url
            resolved = resolve(p, tok)
            if resolved in external:
                repl = external[resolved]
            elif resolved in canonical:
                repl = rel_url(p, canonical[resolved])
            else:
                continue
            if repl == tok:
                continue
            out = out[:m.start()] + repl + out[m.end():]
            n += 1
        if out != original:
            replaced += n + (0 if data == original else 1)
            changed += 1
            if apply:
                open(full, 'w', encoding='utf-8', newline='\n').write(out)
    print(f'rewrote {replaced} references in {changed} files')

    if apply:
        for p in sorted(remove):
            fp = os.path.join(ROOT, p)
            if os.path.exists(fp):
                os.remove(fp)
        print('removed', len(remove), 'files from the work tree')
    else:
        print('dry run only; pass --apply to write')

    # manifest
    man = os.path.join(ROOT, 'scripts/pages-media-manifest.txt')
    lines = [f'# pinned at {SHA}', '# large media -> raw.githubusercontent.com (file remains in that commit)', '']
    for p, url in sorted(external.items()):
        lines.append(p + ' -> ' + url)
    lines.append('')
    lines.append('# duplicate extras -> kept copy')
    for p, keep in sorted(canonical.items()):
        lines.append(p + ' -> ' + keep)
    if apply:
        open(man, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
        print('wrote', man)

if __name__ == '__main__':
    main()
