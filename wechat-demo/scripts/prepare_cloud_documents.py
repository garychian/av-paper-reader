"""Verify PDFs and prepare upload metadata; never uploads or handles credentials."""
import argparse
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parent


def prepare(all_papers=False):
    papers = json.loads((ROOT / 'miniprogram/data/papers.json').read_text())
    selected = papers if all_papers else [p for p in papers if p['id'] == 'p53']
    result = []
    for paper in selected:
        for kind in ('pdf', 'translation'):
            source = REPO / 'recovery/local-documents' / paper['id'] / (kind + '.pdf')
            digest = hashlib.sha256(source.read_bytes()).hexdigest()
            if digest != paper[kind + '_sha256']:
                raise ValueError(f'文件校验失败：{source}')
            result.append(dict(paperId=paper['id'], kind=kind, sha256=digest,
                               bytes=source.stat().st_size, localPath=str(source),
                               cloudPath=f'papers/{paper["id"]}/{kind}-{digest[:12]}.pdf'))
    return result


def import_receipts(env, receipts, manifest, existing=None):
    if not env or any(c not in 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_' for c in env):
        raise ValueError('环境ID格式无效')
    expected = {(r['paperId'], r['kind']): r for r in manifest}
    output = {}
    for r in receipts:
        key = (r['paperId'], r['kind'])
        if key not in expected or r['kind'] in output.get(r['paperId'], {}):
            raise ValueError('未知论文、文档类型或重复记录')
        target = expected[key]
        file_id = r['fileID']
        if not isinstance(file_id, str) or not re.fullmatch(r'cloud://' + re.escape(env) + r'\.[A-Za-z0-9_-]+/.+', file_id) or file_id.split('/', 3)[-1] != target['cloudPath']:
            raise ValueError('文件环境或云端路径不匹配')
        if r.get('sha256') != target['sha256']:
            raise ValueError('上传回执缺少正确的SHA256')
        output.setdefault(r['paperId'], {})[r['kind']] = file_id
    if not output or any(set(pair) != {'pdf', 'translation'} for pair in output.values()):
        raise ValueError('每篇论文必须同时提供原文和译文')
    if existing and not set(existing).issubset(output):
        raise ValueError('回执遗漏已有论文，请合并之前的全部回执再导入；现有映射未修改')
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--all', action='store_true', help='Prepare all 184 PDFs (default: UniOcc pair)')
    parser.add_argument('--output', type=Path, default=ROOT / 'cloud-upload-manifest.json')
    parser.add_argument('--receipts', type=Path, help='JSON array of paperId,kind,fileID,sha256 after upload')
    parser.add_argument('--env', help='Cloud environment ID, required for importing receipts')
    args = parser.parse_args()
    manifest = prepare(args.all)
    if args.receipts:
        current = (ROOT / 'miniprogram/data/cloud-files.js').read_text()
        existing = json.loads(current.split('module.exports =', 1)[1].strip().rstrip(';'))
        mapping = import_receipts(args.env, json.loads(args.receipts.read_text()), manifest, existing)
        (ROOT / 'miniprogram/data/cloud-files.js').write_text(
            '// Verified cloud upload mapping.\nmodule.exports = ' + json.dumps(mapping, ensure_ascii=False, indent=2) + ';\n')
        print(f'Imported {len(mapping)} complete paper pairs; set cloudEnvId and documentMode in config.js explicitly.')
    else:
        args.output.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
        print(f'{len(manifest)} verified PDFs, {sum(r["bytes"] for r in manifest)/1024**2:.1f} MiB → {args.output}')


if __name__ == '__main__':
    main()
