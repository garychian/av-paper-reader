#!/usr/bin/env python3
"""Verify recovery files; optionally create a fresh, separate document store."""
import argparse
import datetime
import hashlib
import json
from pathlib import Path
import shutil
import sqlite3

ROOT = Path(__file__).resolve().parent

def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--destination', type=Path, help='Create a NEW document directory; existing targets are refused.')
    args = parser.parse_args()
    manifest = json.loads((ROOT / 'manifest.json').read_text(encoding='utf-8'))
    documents = []
    for item in manifest['files']:
        relative = Path(item['path'])
        if relative.is_absolute() or '..' in relative.parts:
            raise SystemExit('Unsafe manifest path')
        source = ROOT / relative
        if not source.is_file() or source.stat().st_size != item['size'] or digest(source) != item['sha256']:
            raise SystemExit(f'File missing or hash differs: {relative}. Run git lfs pull first.')
        if relative.parts[0] == 'local-documents':
            documents.append((source, relative, item))
    if len(documents) != 184:
        raise SystemExit('Expected 92 original PDFs and 92 Chinese PDFs')
    print(f'All {len(manifest["files"])} manifest files verified; 92 originals + 92 Chinese full-text PDFs.')
    if args.destination is None:
        return
    destination = args.destination.expanduser().absolute()
    # Refuse an existing directory altogether: no overwrites or database merging.
    destination.mkdir(parents=True, exist_ok=False)
    try:
        for source, relative, item in documents:
            target = destination.joinpath(*relative.parts[1:])
            target.parent.mkdir(exist_ok=True)
            with source.open('rb') as src, target.open('xb') as dst:
                shutil.copyfileobj(src, dst)
            if digest(target) != item['sha256']:
                raise RuntimeError(f'Copied file hash mismatch: {target}')
        # Generate ONLY document registration metadata, never import a saved database.
        with sqlite3.connect(destination / 'documents.sqlite') as db:
            db.execute('CREATE TABLE documents (paper_id TEXT NOT NULL, kind TEXT NOT NULL, type TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (paper_id, kind))')
            now = datetime.datetime.now(datetime.timezone.utc).isoformat()
            for _, relative, item in documents:
                kind = 'translation' if relative.name == 'translation.pdf' else 'pdf'
                db.execute('INSERT INTO documents VALUES (?, ?, ?, ?)', (item['paper_id'], kind, 'pdf', now))
            assert db.execute('SELECT COUNT(*) FROM documents').fetchone()[0] == 184
            assert db.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
        print(f'Fresh document store created: {destination}')
    except Exception:
        print(f'Restore stopped. Partial NEW directory retained for inspection: {destination}')
        raise

if __name__ == '__main__':
    main()
