"""Restore missing public PDF originals. Run from the project root with Python 3 and Poppler."""
import concurrent.futures, json, os, re, subprocess, hashlib, urllib.parse
from pathlib import Path

root = Path('data/local-documents')
papers = json.loads(Path('data/reference-papers.json').read_text())
hosts = set('arxiv.org openaccess.thecvf.com proceedings.mlr.press ojs.aaai.org www.cvlibs.net ora.ox.ac.uk proceedings.neurips.cc aclanthology.org mdpi-res.com www.nature.com openreview.net'.split())

def restore(p):
    paper_id = p['id']
    assert re.fullmatch(r'r[a-f0-9]+', paper_id)
    dest = root / paper_id / 'pdf.pdf'
    if dest.exists():
        return 'existing'
    url = p['pdf_url']
    bundled = Path('open-papers') / (paper_id+'.pdf')
    if bundled.is_file():
        import shutil
        dest.parent.mkdir(parents=True, exist_ok=True)
        with bundled.open('rb') as src:
            if src.read(5) == b'%PDF-':
                src.seek(0)
                with dest.open('xb') as out:
                    shutil.copyfileobj(src, out)
                return 'bundled'
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != 'https' or parsed.hostname not in hosts:
        return 'missing link'
    dest.parent.mkdir(parents=True, exist_ok=True)
    cache = Path('tmp/restore')
    cache.mkdir(exist_ok=True, parents=True)
    partial = cache / (paper_id + '-' + hashlib.sha256(url.encode()).hexdigest()[:12] + '.part')
    partial.touch(mode=0o600, exist_ok=True)
    with partial.open('rb') as f:
        result = subprocess.run(['curl','-fsSL','--proto','=https','--max-redirs','5','--connect-timeout','12','--max-time','1200','--speed-limit','400','--speed-time','40','-C','-','--max-filesize','104857600','-o',f.name,url],capture_output=True)
        if result.returncode == 33:
            partial.unlink()
            return 'restart required'
        if result.returncode:
            return result.stderr.decode(errors='replace')[:125].strip()
        if f.read(5)!=b'%PDF-' or os.stat(f.name).st_size > 104857600:
            return 'invalid PDF'
        page = subprocess.run(['pdftotext','-f','1','-l','1',f.name,'-'],capture_output=True,timeout=15)
        normalize = lambda s: re.sub('[^a-z0-9]','',s.lower())
        header = normalize(page.stdout.decode(errors='replace'))
        title = normalize(p['title'])
        if page.returncode or not title or title not in header[:1400]:
            return 'check title'
        os.link(f.name,dest)
        partial.unlink()
        return 'saved'

if __name__=='__main__':
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        jobs={pool.submit(restore,p):p['id'] for p in papers}
        for job in concurrent.futures.as_completed(jobs):
            try: outcome=job.result()
            except Exception as exc: outcome=str(exc)
            print(jobs[job],outcome,flush=True)
