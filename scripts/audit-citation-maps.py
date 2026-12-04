"""Check citation evidence against the original local PDFs (requires PyMuPDF)."""
from pathlib import Path
import json,re,unicodedata,hashlib
import fitz

ROOT=Path(__file__).resolve().parents[1]
def norm(s):
    return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',s).lower())

def main():
    papers=json.loads((ROOT/'data/papers.json').read_text())
    rows=[]; errors=[]
    for paper in papers:
        pid=paper['id']; path=ROOT/f'data/citation-maps/{pid}.json'
        if not path.exists():
            errors.append(f'{pid}: missing map');continue
        raw=json.loads(path.read_text());cited=[n for n in raw['nodes'] if n.get('role')!='center']
        if pid=='p121':
            rows.append(dict(paperId=pid,citations=len(cited),evidence='existing manually curated map'))
            continue
        pdf=ROOT/f'data/local-documents/{pid}/pdf.pdf';doc=fitz.open(pdf);cache={}
        for node in cited:
            key=f"{pid}/{node['id']}";src=node.get('source',{});pages=src.get('pages',[])
            if not pages or any(not isinstance(p,int) or not 1<=p<=len(doc) for p in pages):
                errors.append(f'{key}: invalid source pages');continue
            for page in pages:
                if page not in cache:
                    p=doc[page-1]
                    # Some PDFs have interleaved blocks; also inspect the left/right column streams.
                    mid=p.rect.width/2
                    bottom=p.rect.height-30
                    for block in p.get_text('dict')['blocks']:
                        for line in block.get('lines',[]):
                            value=''.join(span['text'] for span in line['spans']).strip()
                            box=line['bbox']
                            if re.fullmatch(r'\d{1,3}',value) and box[1]>p.rect.height*.85 and abs((box[0]+box[2])/2-mid)<60:
                                bottom=min(bottom,box[1]-1)
                    bounds=fitz.Rect(0,40,p.rect.width,bottom)
                    columns=p.get_text(clip=fitz.Rect(0,bounds.y0,mid,bounds.y1))+p.get_text(clip=fitz.Rect(mid,bounds.y0,p.rect.width,bounds.y1))
                    variants=[norm(p.get_text(clip=bounds)),norm(columns)]
                    for margin in [45,65]:
                        area=fitz.Rect(0,40,p.rect.width,p.rect.height-margin)
                        variants.append(norm(p.get_text(clip=area)))
                        variants.append(norm(p.get_text(clip=fitz.Rect(0,40,mid,area.y1))+p.get_text(clip=fitz.Rect(mid,40,p.rect.width,area.y1))))
                    cache[page]=variants
            text='|'.join(''.join(cache[p][variant] for p in pages) for variant in range(len(cache[pages[0]])))
            title=norm(node['title'])
            if not title or title not in text:
                errors.append(f'{key}: title absent from source pages: {node["title"]}')
            if str(node['year']) not in text:
                errors.append(f'{key}: year absent from source pages')
            if not norm(src.get('reference','')) or title not in norm(src.get('reference','')):
                errors.append(f'{key}: title absent from source entry')
        rows.append(dict(paperId=pid,citations=len(cited),coverage=raw.get('coverage'),pdfSha256=hashlib.sha256(pdf.read_bytes()).hexdigest()))
    report=dict(papers=len(rows),citations=sum(x['citations'] for x in rows),errors=errors,results=rows)
    target=ROOT/'data/citation-map-audits/corpus.json';target.parent.mkdir(parents=True,exist_ok=True);target.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:report[k] for k in ['papers','citations','errors']},ensure_ascii=False,indent=2))
    return bool(errors)
if __name__=='__main__':raise SystemExit(main())
