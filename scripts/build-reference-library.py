"""Build supplemental library from audited citation candidates and verified metadata.

Original seed JSON is immutable. PDF bytes are managed separately by import-reference-pdfs.ts.
"""
import collections
import hashlib
import json
import re
import shutil
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
def read(path):
    return json.loads(path.read_text())
def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
def norm(title):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', title).lower())
def arxiv(value):
    return re.sub(r'v\d+$', '', str(value or '').split('/abs/')[-1].strip())
def doi(value):
    return str(value or '').lower().removeprefix('https://doi.org/').strip()
def metadata_arxiv(meta):
    return arxiv(meta.get('arxivId') or doi(meta.get('doi')).removeprefix('10.48550/arxiv.')) if meta.get('arxivId') or doi(meta.get('doi')).startswith('10.48550/arxiv.') else ''
def venue_label(text):
    lower = text.lower()
    if 'arxiv' in lower or lower == 'corr': return 'arXiv'
    patterns = {
        'CVPR': r'\bcvpr\b|computer vision and pattern recognition|comput\. vis\. pattern recog',
        'ICCV': r'\biccv\b|international conf(?:erence|\.) on computer vision|int\. conf\. comput\. vis',
        'ECCV': r'\beccv\b|european conference on computer vision|eur\. conf\. comput\. vis',
        'ICLR': r'\biclr\b|international conference on learning representations|int\. conf\. learn\. represent',
        'ICML': r'\bicml\b|international conference on machine learning|int\. conf\. mach\. learn',
        'NeurIPS': r'\bneurips\b|advances in neural information processing systems|adv\. neural inform\. process',
        'CoRL': r'\bcorl\b|conference on robot learning',
        'ICRA': r'\bicra\b|international conference on robotics and automation',
        'TPAMI': r'\btpami\b|transactions on pattern analysis and machine intelligence',
    }
    for label, pattern in patterns.items():
        if re.search(pattern, lower): return label
    return '未注明' if lower.strip(' :(') in ('in', 'mar', 'oct', '原参考文献未注明', '') else text

seeds = read(DATA / 'papers.json')
candidates = read(DATA / 'reference-import/candidates.json')
enriched = {}
for file in sorted((DATA / 'reference-import').glob('enriched-*.json')):
    enriched.update(read(file))
# Reuse a verified identity for exact full-title typography/year variants.
# Conflicting official identifiers remain separate for review.
verified_by_title = collections.defaultdict(dict)
for candidate in candidates:
    meta = enriched.get(candidate['candidateId'], {})
    identity = metadata_arxiv(meta) or doi(meta.get('doi'))
    if meta.get('verifiedTitle') and identity:
        verified_by_title[norm(candidate['title'])][identity] = meta
canonical_arxiv = {}
canonical_doi = {}
for title_key, known in verified_by_title.items():
    ids = {metadata_arxiv(meta) for meta in known.values() if metadata_arxiv(meta)}
    if len(ids) == 1: canonical_arxiv[title_key] = next(iter(ids))
    dois = {doi(meta.get('doi')) for meta in known.values() if doi(meta.get('doi'))}
    if len(dois) == 1: canonical_doi[title_key] = next(iter(dois))
by_arxiv = {arxiv(p['arxiv_id']): p for p in seeds if p['arxiv_id']}
by_doi = {doi(p['doi']): p for p in seeds if p['doi']}
by_title = {norm(p['title']): p for p in seeds}
groups = {}
seed_aliases = collections.defaultdict(list)
seed_matches = []
excluded_resources = []
for candidate in candidates:
    meta = enriched.get(candidate['candidateId'], {})
    if meta.get('recordType') == 'resource':
        excluded_resources.append({'candidateId': candidate['candidateId'], 'title': candidate['title'], 'source': meta.get('absUrl'), 'reason': meta.get('errors', [])})
        continue
    known = verified_by_title[norm(candidate['title'])]
    if not meta.get('verifiedTitle') and (len(known) == 1 or norm(candidate['title']) in canonical_arxiv):
        meta = next((m for m in known.values() if m.get('pdfPath')), next(iter(known.values())))
    verified = bool(meta.get('verifiedTitle'))
    ax = (metadata_arxiv(meta) or canonical_arxiv.get(norm(candidate['title']), '')) if verified else ''
    dx = (doi(meta.get('doi')) or canonical_doi.get(norm(candidate['title']), '')) if verified else ''
    title = meta.get('verifiedTitle') or candidate['title']
    existing = by_arxiv.get(ax) or by_doi.get(dx)
    title_match = by_title.get(norm(title)) or by_title.get(norm(candidate['title']))
    if not existing and title_match and not (ax and title_match['arxiv_id'] and ax != arxiv(title_match['arxiv_id'])):
        existing = title_match
    aliases = candidate.get('citationAliases') or [{'title': candidate['title'], 'year': candidate['year']}]
    # Unverified candidates keep only the precise original title/year boundary.
    if not verified:
        aliases = [a for a in aliases if norm(a['title']) == norm(candidate['title']) and a['year'] == candidate['year']]
    if existing:
        for alias in aliases:
            if alias not in seed_aliases[existing['id']]: seed_aliases[existing['id']].append(alias)
        seed_matches.append({'candidateId': candidate['candidateId'], 'paperId': existing['id']})
        continue
    identity = ('arxiv:' + ax) if ax else ('doi:' + dx) if dx else ('title:' + norm(title) + ('' if verified else ':' + str(candidate['year'])))
    group = groups.setdefault(identity, {'candidates': [], 'metadata': [], 'aliases': []})
    group['candidates'].append(candidate); group['metadata'].append(meta)
    for alias in aliases:
        if alias not in group['aliases']: group['aliases'].append(alias)

papers = []; audit = []
for identity, group in groups.items():
    source_refs = collections.defaultdict(list)
    topics = collections.Counter()
    for candidate in group['candidates']:
        for source in candidate['evidence']:
            if source not in source_refs[source['paperId']]: source_refs[source['paperId']].append(source)
    # Metadata-less candidates from different years aren't assumed to be the same work.
    # Candidates already qualified from >=3 distinct originals; source ids remove duplicates.
    refs = [{'paperId': pid, 'pages': sorted({page for r in rows for page in r['pages']}),
             'reference': '\n'.join(dict.fromkeys(r['reference'] for r in rows if r['reference']))}
            for pid, rows in sorted(source_refs.items())]
    if len(refs) < 3: continue
    metas = sorted(group['metadata'], key=lambda m: (bool(m.get('pdfPath') and (ROOT / m['pdfPath']).is_file()), bool(m.get('verifiedTitle')), bool(m.get('abstract'))), reverse=True)
    meta = metas[0]; candidate = group['candidates'][0]
    for source in refs:
        topic = next(p['topic'] for p in seeds if p['id'] == source['paperId']); topics[topic] += 1
    pid = candidate['candidateId']
    title = meta.get('verifiedTitle') or candidate['title']
    author = meta.get('verifiedAuthors') or candidate['authors']
    if isinstance(author, list): author = ', '.join(author)
    # Keep the bibliography's publication year; preprint submission can be earlier.
    year = candidate['year']
    # Reject obvious extraction artifacts (e.g. arXiv:2005.x was read as year 2005).
    if meta.get('verifiedYear') and abs(int(meta['verifiedYear']) - int(year)) > 3:
        year = int(meta['verifiedYear'])
    published = str(meta.get('published') or '').replace('/', '-')[:10]
    date = published if re.fullmatch(r'\d{4}-\d{2}-\d{2}', published) and published.startswith(str(year)) else str(year)
    ax = metadata_arxiv(meta) or next((metadata_arxiv(m) for m in metas if metadata_arxiv(m)), '')
    pdf_source = next((ROOT / m['pdfPath'] for m in metas if m.get('pdfPath') and (ROOT / m['pdfPath']).is_file()), None)
    target = DATA / 'local-documents' / pid / 'pdf.pdf'
    if pdf_source:
        target.parent.mkdir(parents=True, exist_ok=True)
        if pdf_source.resolve() != target.resolve(): shutil.copyfile(pdf_source, target)
    status = 'downloaded' if pdf_source else 'pending'
    errors = [str(err) for m in metas for err in m.get('errors', [])]
    pdf_note = '' if pdf_source else ('来源网站暂时拒绝下载原 PDF；可导入已有文件。' if any('403' in err for err in errors) else '来源页面没有公开全文附件，出版商下载不可用；可导入已有文件。')
    papers.append({
        'id': pid, 'title': title, 'title_zh': title, 'authors': author, 'year': int(year), 'date': date,
        'venue': venue_label(candidate['venue']), 'arxiv_id': ax,
        'abs_url': meta.get('absUrl') or '', 'pdf_url': meta.get('pdfUrl') or '', 'official_pdf_url': '',
        'code_url': '', 'project_url': '', 'topic': topics.most_common(1)[0][0], 'topic_secondary': '',
        'abstract': meta.get('abstract') or '', 'abstract_zh': '', 'summary_zh': '',
        'key_idea_zh': f'被原始文库 {len(refs)} 篇不同论文引用。' + ('原文 PDF 已保存；中文译文尚未制作。' if pdf_source else '原文 PDF 尚未取得；可导入已有文件。'),
        'doi': next((doi(m.get('doi')) for m in metas if m.get('doi')), ''), 'source': meta.get('absUrl') or '本地论文参考文献',
        'citationAliases': group['aliases'],
        'referenceImport': {'citationCount': len(refs), 'citedBy': refs, 'pdfStatus': status, 'pdfNote': pdf_note},
    })
    audit.append({'paperId': pid, 'candidateIds': [c['candidateId'] for c in group['candidates']],
        'identity': identity, 'metadataVerified': bool(meta.get('verifiedTitle')), 'citationCount': len(refs),
        'citationYear': candidate['year'], 'libraryYear': year,
        'pdfStatus': status, 'pdfSha256': hashlib.sha256(target.read_bytes()).hexdigest() if pdf_source else None,
        'errors': [err for m in metas for err in m.get('errors', [])]})
papers.sort(key=lambda p: (-p['referenceImport']['citationCount'], p['title']))
write(DATA / 'reference-papers.json', papers)
write(DATA / 'reference-aliases.json', seed_aliases)
write(DATA / 'reference-import/library-audit.json', {'threshold': '>2 distinct seed citing papers', 'candidates': len(candidates), 'excludedResources': excluded_resources,
    'added': len(papers), 'matchedExisting': seed_matches, 'downloaded': sum(p['referenceImport']['pdfStatus'] == 'downloaded' for p in papers), 'records': audit})
print(f"Added {len(papers)} papers; {sum(p['referenceImport']['pdfStatus'] == 'downloaded' for p in papers)} PDF files; {len(seed_matches)} candidate records already in seed library")
