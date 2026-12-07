#!/usr/bin/env python3
"""Reassemble Git LFS archive parts without overwriting an existing archive."""
import argparse
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for data in iter(lambda: f.read(1024 * 1024), b''):
            h.update(data)
    return h.hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    manifest = json.loads((ROOT / 'archive-parts.json').read_text(encoding='utf-8'))
    target = args.output or ROOT / manifest['archive']
    if target.exists():
        if target.is_file() and target.stat().st_size == manifest['size'] and digest(target) == manifest['sha256']:
            print(f'Existing archive verified; unchanged: {target}')
            return
        raise SystemExit(f'Refusing to overwrite existing path: {target}')
    for item in manifest['parts']:
        part = Path(item['path'])
        if part.is_absolute() or '..' in part.parts:
            raise SystemExit('Unsafe archive part path')
        p = ROOT / part
        if not p.is_file() or p.stat().st_size != item['size'] or digest(p) != item['sha256']:
            raise SystemExit(f'Archive part missing or invalid: {part}; run git lfs pull first.')
    h = hashlib.sha256()
    with target.open('xb') as dst:
        for item in manifest['parts']:
            with (ROOT / item['path']).open('rb') as src:
                for data in iter(lambda: src.read(1024 * 1024), b''):
                    dst.write(data)
                    h.update(data)
    if target.stat().st_size != manifest['size'] or h.hexdigest() != manifest['sha256']:
        raise SystemExit(f'Reassembled archive failed checksum; retained for inspection: {target}')
    print(f'Archive assembled and SHA-256 verified: {target}')

if __name__ == '__main__':
    main()
