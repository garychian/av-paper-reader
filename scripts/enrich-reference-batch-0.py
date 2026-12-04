#!/usr/bin/env python3
"""Resolve batch zero against arXiv/OpenAlex and verify downloaded PDF titles."""
import concurrent.futures,json,re,time,threading,unicodedata,xml.etree.ElementTree as ET
from pathlib import Path
from difflib import SequenceMatcher
import requests,fitz,subprocess,tempfile
from html import unescape
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'data/reference-import/enriched-0.json'
LOCK=threading.Lock()
records=json.loads(OUT.read_text()) if OUT.exists() else {}
def norm(s): return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s).lower())
def score(a,b):
 a,b=norm(a),norm(b)
 return max(SequenceMatcher(None,a,b).ratio(),1.0 if a in b or b in a else 0)
def get(u,**kw):
 params=kw.pop('params',None)
 if params: u=requests.Request('GET',u,params=params).prepare().url
 result=subprocess.run(['/usr/bin/curl','--compressed','--fail','--location','--silent','--show-error','--max-time','60',u],capture_output=True,timeout=70)
 if result.returncode: raise ValueError(result.stderr.decode(errors='replace').strip())
 r=requests.Response(); r.status_code=200; r._content=result.stdout; r.encoding='utf-8'; return r

def work(c):
 cid=c['candidateId']; title=c['title']; prev=records.get(cid,{})
 if prev.get('status')=='downloaded' and (ROOT/prev['pdfPath']).exists(): return
 row={'verifiedTitle':None,'arxivId':None,'absUrl':None,'pdfUrl':None,'doi':None,'abstract':None,'metadataSource':None,'pdfPath':None,'status':'unresolved','errors':[]}
 options=[]
 try:
  hints={'r7554d3ac7204':'2003.08934','ra955571cc4d2':'1411.5726','r40b7c473503a':'2309.09777','rc5f617547b8e':'1910.10683','r4afa8e71e64a':'2111.00643','rf32cd03d11df':'2312.03031'}
  for aid in c.get('arxivCandidates',[]) or ([hints[cid]] if cid in hints else []): options.append(('2503.10434v1' if cid=='rdbf0c935c15d' else aid,None))
  if not options:
   query=' AND '.join('ti:'+w for w in re.findall(r'[a-zA-Z0-9]+',title)[:12])
   try:
    feed=ET.fromstring(get('https://export.arxiv.org/api/query',params={'search_query':query,'max_results':3}).text)
    ns={'a':'http://www.w3.org/2005/Atom'}
    for e in feed.findall('a:entry',ns):
     t=e.findtext('a:title','',ns).strip()
     if score(title,t)>=.88: options.append((e.findtext('a:id','',ns).split('/abs/')[-1],t))
   except Exception as e: row['errors'].append('arxiv search: '+str(e)[:180])
  for aid,_ in options:
   try:
    u='https://arxiv.org/abs/'+aid; html=get(u).text; meta=re.search(r'<meta\s+name="citation_title"\s+content="([^"]*)"',html)
    actual=unescape(meta.group(1)) if meta else ''
    if score(title,actual)<.88: row['errors'].append('Rejected arxiv '+aid+': title '+actual); continue
    row['verifiedAuthors']=[unescape(v) for v in re.findall(r'<meta\s+name="citation_author"\s+content="([^"]*)"',html)]; pub=re.search(r'<meta\s+name="citation_date"\s+content="([^"]*)"',html); row['published']=pub.group(1) if pub else None; row['verifiedYear']=int(row['published'][:4]) if row['published'] else None
    row.update(verifiedTitle=actual,arxivId=aid,absUrl=u,pdfUrl='https://arxiv.org/pdf/'+aid,metadataSource=u)
    abstract=re.search(r'<blockquote[^>]*class="abstract[^"]*"[^>]*>(.*?)</blockquote>',html,re.S); row['abstract']=unescape(re.sub('<[^>]+>',' ',abstract.group(1))).strip() if abstract else None
    doi=re.search(r'<meta\s+name="citation_doi"\s+content="([^"]*)"',html); row['doi']=doi.group(1) if doi else None
    break
   except Exception as e: row['errors'].append('arxiv metadata '+aid+': '+str(e)[:180])
  if not row['verifiedTitle']:
   try:
    works=get('https://api.openalex.org/works',params={'search':title,'per-page':3}).json().get('results',[])
    for w in works:
     if score(title,w['title'])<.88: continue
     row['verifiedAuthors']=[a['author']['display_name'] for a in w.get('authorships',[])]; row['verifiedYear']=w.get('publication_year'); row['published']=w.get('publication_date')
     row.update(verifiedTitle=w['title'],doi=w.get('doi'),metadataSource=w['id'],absUrl=w.get('primary_location',{}).get('landing_page_url'))
     inv=w.get('abstract_inverted_index') or {}; words={i:word for word,inds in inv.items() for i in inds}; row['abstract']=' '.join(words[i] for i in sorted(words)) or None
     locs=[w.get('best_oa_location')]+w.get('locations',[])
     for loc in locs:
      if loc and loc.get('pdf_url'): row['pdfUrl']=loc['pdf_url'];break
     if not row['pdfUrl']:
      row['errors'].append('Matched OpenAlex work has no public PDF URL')
     break
   except Exception as e: row['errors'].append('OpenAlex: '+str(e)[:180])
  overrides=ROOT/'data/reference-import/source-overrides-0.json'
  if overrides.exists() and cid in json.loads(overrides.read_text()): row.update(json.loads(overrides.read_text())[cid])
  if row.get('resourceType')=='software': row['recordType']='resource'
  if not row['arxivId']:
   found=re.search(r'arxiv.org/(?:pdf|abs)/(\d{4}\.\d{4,5}(?:v\d+)?)',row.get('pdfUrl') or '')
   if found: row['arxivId']=found.group(1)
  if row['verifiedTitle']: row['status']='metadata_verified'
  if row['pdfUrl']:
   try:
    pdf_url=row['pdfUrl']
    if cid=='rfbe03a252518': pdf_url='https://www.nature.com/articles/s41467-024-49194-0.pdf';row['pdfUrl']=pdf_url
    if 'www.mdpi.com/2218-6581/12/5/127/pdf' in pdf_url: pdf_url='https://mdpi-res.com/d_attachment/robotics/robotics-12-00127/article_deploy/robotics-12-00127.pdf';row['pdfUrl']=pdf_url
    with tempfile.NamedTemporaryFile(suffix='.pdf') as tmp:
     r=subprocess.run(['/usr/bin/curl','--compressed','--fail','--location','--silent','--show-error','--max-time','150','--output',tmp.name,pdf_url],capture_output=True,text=True,timeout=160)
     if r.returncode: raise ValueError(r.stderr.strip())
     blob=Path(tmp.name).read_bytes()
    if not blob.startswith(b'%PDF'): raise ValueError('Response is not PDF')
    doc=fitz.open(stream=blob,filetype='pdf'); text=' '.join(doc[i].get_text() for i in range(min(2,len(doc)))); flat=norm(text); target=norm(row['verifiedTitle'])
    tokens=re.findall(r'[a-z0-9]{3,}',row['verifiedTitle'].lower()); proportion=sum(norm(t) in flat for t in tokens)/max(1,len(tokens))
    if target not in flat and proportion<.85: raise ValueError('PDF opening pages do not match verified title (token coverage %.2f)'%proportion)
    p=ROOT/'data/local-documents'/cid/'pdf.pdf';p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(blob)
    row.update(pdfPath=str(p.relative_to(ROOT)),status='downloaded',pageCount=len(doc),pdfTitleTokenCoverage=round(proportion,3));doc.close()
   except Exception as e: row['errors'].append('PDF: '+str(e)[:240])
 except Exception as e: row['errors'].append(str(e)[:240])
 with LOCK:
  records[cid]=row; temp=OUT.with_suffix('.tmp');temp.write_text(json.dumps(records,ensure_ascii=False,indent=2)+'\n');temp.replace(OUT)
  print(cid,row['status'],title,flush=True)
if __name__=='__main__':
 candidates=json.loads((ROOT/'data/reference-import/candidates.json').read_text())
 with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:list(pool.map(work,[c for i,c in enumerate(candidates) if i%3==0]))
 print('RESULT', {s:sum(v['status']==s for v in records.values()) for s in set(v['status'] for v in records.values())})
