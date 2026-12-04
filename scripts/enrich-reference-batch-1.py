#!/usr/bin/env python3
"""Resolve batch 1 citations against arXiv/Crossref and validate downloaded PDFs."""
import concurrent.futures, hashlib, json, re, time, threading, xml.etree.ElementTree as ET
from pathlib import Path
from difflib import SequenceMatcher
import requests, fitz
import html
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'data/reference-import/enriched-1.json'
LOCK=threading.Lock(); API_LOCK=threading.Lock()
S=requests.Session(); S.headers['User-Agent']='AVPaperReader/1.0 (academic local library)'
NS={'a':'http://www.w3.org/2005/Atom'}
KNOWN_IDS={'r88a26f0869eb':'2310.02601','r4a1bf0dd7cf7':'2312.03031','r10cdd5a9a169':'2310.07771','r5371aa5cf0a2':'2306.07957','r13b7098c0abd':'2503.14182','r1a42d02a3180': '1512.03385', 'r02d360508948': '2308.04079', 'r0a583b8690b2': '2203.10638', 'rf2ecb6abaa6f': '2005.04259', 'r42dee9d83ad8': '2212.09748', 'r4d462e025eec': '2008.05711', 'reefde5e8b15f': '2203.02155', 'r3aee2a9bf1fe': '2309.16534', 'r676a4dfbe140': '2006.11275', 'r5fc0c4a6d400': '2006.11275', 'r3d2649bfc023': '2309.16292', 'red15b1872fd2': '1801.01290', 'r3e4f2390c923': '2406.03877', 'r685e838c6d01': '2303.15343', 'r22a73a25c992': '2306.03083', 'rd7349c46f558': '2312.00438', 'r619596eb7167': '1805.04687', 'rd226dee9705f': '2104.09224', 'r7f12084679ab': '2308.01898', 'r9dc9840b8287': '2209.13508', 'r5092bd6d249d': '2402.06559', 'r48a88aaf8917': '2103.13413', 'rf3159c1b8b8c': '1912.12294', 'r3e36ecef51ca': '2105.05233', 'r62721f713034': '2312.14238'}
def norm(s): return re.sub('[^a-z0-9]','',str(s).lower())
def match(a,b): return SequenceMatcher(None,norm(a),norm(b)).ratio()
def get(url,**kw):
 r=S.get(url,timeout=50,**kw); r.raise_for_status(); return r

def arxiv_meta(aid):
 url='https://arxiv.org/abs/'+aid
 page=get(url).text
 def meta(n):
  t=re.search(r'<meta\s+name=[\"\']'+re.escape(n)+r'[\"\']\s+content=[\"\'](.*?)[\"\']',page,re.S); return html.unescape(t.group(1)) if t else ''
 title=meta('citation_title')
 if not title: raise ValueError('No arXiv citation_title')
 abstract=re.search(r'<blockquote class="abstract[^"]*"[^>]*>(.*?)</blockquote>',page,re.S)
 return {'verifiedTitle':title,'verifiedAuthors':[html.unescape(a) for a in re.findall(r'<meta name="citation_author" content="(.*?)"',page)],'published':meta('citation_date'),'verifiedYear':int(meta('citation_date')[:4]) if meta('citation_date')[:4].isdigit() else None,'arxivId':aid,'absUrl':url,'pdfUrl':meta('citation_pdf_url') or 'https://arxiv.org/pdf/'+aid,'doi':meta('citation_doi') or None,'abstract':html.unescape(re.sub('<[^>]+>',' ',abstract.group(1))).strip().removeprefix('Abstract:').strip() if abstract else '', 'metadataSource':url}

def arxiv_search(title):
 with API_LOCK:
  time.sleep(1.1)
  r=get('https://export.arxiv.org/api/query',params={'search_query':'ti:"'+title+'"','max_results':3})
 feed=ET.fromstring(r.text)
 arr=[]
 for e in feed.findall('a:entry',NS):
  t=' '.join(e.findtext('a:title','',NS).split()); aid=e.findtext('a:id','',NS).split('/abs/')[-1]
  if match(t,title)>=.88: arr.append((match(t,title),aid))
 if not arr:
  terms=[w for w in re.findall('[A-Za-z0-9]+',title) if len(w)>3][:6]
  with API_LOCK:
   time.sleep(1.1)
   rr=get('https://export.arxiv.org/api/query',params={'search_query':' AND '.join('ti:'+w for w in terms),'max_results':5})
  for e in ET.fromstring(rr.text).findall('a:entry',NS):
   t=' '.join(e.findtext('a:title','',NS).split()); aid=e.findtext('a:id','',NS).split('/abs/')[-1]
   if match(t,title)>=.84: arr.append((match(t,title),aid))
 return [i[1] for i in sorted(arr,reverse=True)]

def pdf_download(meta,c):
 url=meta['pdfUrl']; path=ROOT/'data/local-documents'/c['candidateId']/'pdf.pdf'
 path.parent.mkdir(parents=True,exist_ok=True)
 if not path.exists():
  r=get(url); content=r.content
  if not content.startswith(b'%PDF'): raise ValueError('Source did not return PDF')
  if len(content)>150_000_000: raise ValueError('PDF over 150 MB')
  tmp=path.with_suffix('.tmp'); tmp.write_bytes(content); tmp.replace(path)
 try:
  doc=fitz.open(path); first=' '.join(doc[i].get_text() for i in range(min(2,len(doc))))
  title=meta['verifiedTitle']; words=set(re.findall('[a-z0-9]+',title.lower())); words={w for w in words if len(w)>2}
  body=set(re.findall('[a-z0-9]+',first.lower())); ratio=len(words&body)/max(1,len(words))
  if ratio<.7: raise ValueError('PDF first-page title token overlap '+str(round(ratio,2)))
  pages=len(doc); doc.close()
 except Exception:
  path.unlink(missing_ok=True); raise
 meta.update(pdfPath=str(path.relative_to(ROOT)),pdfPages=pages,pdfSha256=hashlib.sha256(path.read_bytes()).hexdigest(),titleTokenOverlap=round(ratio,3),status='downloaded')

# Exact title queries resolve omitted arXiv IDs; all returned titles are independently checked.
def work(c):
 cid=c['candidateId']; old=json.loads(OUT.read_text()).get(cid,{}) if OUT.exists() else {}
 if old.get('status')=='downloaded':
  if not old.get('arxivId') and str(old.get('doi','')).lower().startswith('10.48550/arxiv.'):
   old['arxivId']=old['doi'].split('.',2)[-1];old['absUrl']='https://arxiv.org/abs/'+old['arxivId']
  if old.get('arxivId') and not old.get('verifiedAuthors'):
   try: old.update(arxiv_meta(old['arxivId']))
   except Exception as ex: old.setdefault('errors',[]).append('metadata refresh: '+str(ex))
  if not old.get('verifiedAuthors') and old.get('doi'):
   try:
    item=get('https://api.crossref.org/works/'+old['doi']).json()['message']
    old['verifiedAuthors']=', '.join(' '.join([a.get('given',''),a.get('family','')]).strip() for a in item.get('author',[]))
    old['verifiedYear']=item.get('published',{}).get('date-parts',[[None]])[0][0]
   except Exception as ex: old.setdefault('errors',[]).append('Crossref metadata refresh: '+str(ex))
  return old
 result={'candidateId':cid,'verifiedTitle':None,'arxivId':None,'absUrl':None,'pdfUrl':None,'doi':None,'abstract':'','metadataSource':None,'pdfPath':None,'status':'unresolved','errors':[]}
 if cid=='r73ad3e2cdbc8':
  result.update(verifiedTitle='LLaVA-NeXT: Improved reasoning, OCR, and world knowledge',verifiedAuthors='LLaVA Team',verifiedYear=2024,absUrl='https://llava-vl.github.io/blog/2024-01-30-llava-next/',metadataSource='https://llava-vl.github.io/blog/2024-01-30-llava-next/',status='metadata_only',errors=['Official publication is a blog post; no standalone paper PDF is provided.'])
  return result
 if cid=='r4e61583f417f':
  result.update(verifiedTitle='OpenScene: The Largest Up-to-Date 3D Occupancy Prediction Benchmark in Autonomous Driving',verifiedAuthors='OpenScene Contributors',verifiedYear=2023,absUrl='https://github.com/OpenDriveLab/OpenScene',metadataSource='https://github.com/OpenDriveLab/OpenScene',status='metadata_only',errors=['Official citation is a dataset/code repository; no standalone paper PDF is provided.'])
  return result
 ids=list(c.get('arxivCandidates',[]))
 if cid in KNOWN_IDS: ids.append(KNOWN_IDS[cid])
 for aid in ids:
  try:
   m=arxiv_meta(aid)
   if match(m['verifiedTitle'],c['title'])<.85: raise ValueError('arXiv title mismatch: '+m['verifiedTitle'])
   result.update(m); pdf_download(result,c); return result
  except Exception as e: result['errors'].append(str(e))
 try:
  for aid in arxiv_search(c['title']):
   if aid in ids: continue
   try:
    m=arxiv_meta(aid)
    if match(m['verifiedTitle'],c['title'])<.85: continue
    result.update(m); pdf_download(result,c); return result
   except Exception as e: result['errors'].append(str(e))
 except Exception as e: result['errors'].append('arxiv search: '+str(e))
 official={'r896fdfa95ba7':'https://www.cvlibs.net/publications/Geiger2013IJRR.pdf','ra97182811213':'https://aclanthology.org/P02-1040.pdf'}
 if cid in official:
  try:
   result.update(verifiedTitle=c['title'],absUrl=official[cid],pdfUrl=official[cid],metadataSource=official[cid],verifiedAuthors=c.get('authors'),verifiedYear=c.get('year'))
   pdf_download(result,c); return result
  except Exception as e: result['errors'].append('Official PDF: '+str(e))
 try:
  cross=get('https://api.crossref.org/works',params={'query.title':c['title'],'rows':3}).json()['message']['items']
  for item in cross:
   title=(item.get('title') or [''])[0]
   if match(title,c['title'])<.88: continue
   doi=item['DOI']; result.update(verifiedTitle=title,doi=doi,verifiedAuthors=', '.join(' '.join([a.get('given',''),a.get('family','')]).strip() for a in item.get('author',[])),verifiedYear=item.get('published',{}).get('date-parts',[[None]])[0][0],absUrl=item.get('URL'),metadataSource='https://api.crossref.org/works/'+doi)
   if doi.lower().startswith('10.48550/arxiv.'):
    result['arxivId']=doi.split('.',2)[-1]
   for link in item.get('link',[]):
    if link.get('content-type')=='application/pdf' or '.pdf' in link.get('URL',''):
     try:
      result['pdfUrl']=link['URL']; pdf_download(result,c); return result
     except Exception as e: result['errors'].append('Crossref PDF: '+str(e))
   # DOI source can link an openly available arXiv preprint through OpenAlex.
   try:
    oa=get('https://api.openalex.org/works/https://doi.org/'+doi).json()
    for loc in oa.get('locations',[]):
     pu=loc.get('pdf_url')
     if pu:
      try:
       result['pdfUrl']=pu; pdf_download(result,c); return result
      except Exception as e: result['errors'].append('OpenAlex PDF: '+str(e))
   except Exception as e: result['errors'].append('OpenAlex: '+str(e))
   break
 except Exception as e: result['errors'].append('Crossref: '+str(e))
 if result['verifiedTitle']: result['status']='metadata_only'
 return result

def main():
 candidates=json.loads((ROOT/'data/reference-import/candidates.json').read_text())
 existing=json.loads(OUT.read_text()) if OUT.exists() else {}
 todo=[c for i,c in enumerate(candidates) if i%3==1 and (existing.get(c['candidateId'],{}).get('status')!='downloaded' or not existing.get(c['candidateId'],{}).get('verifiedAuthors'))]
 with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
  futs={pool.submit(work,c):c for c in todo}
  for fut in concurrent.futures.as_completed(futs):
   c=futs[fut]
   try: result=fut.result()
   except Exception as e: result={'candidateId':c['candidateId'],'status':'unresolved','errors':[str(e)]}
   existing[c['candidateId']]=result
   tmp=OUT.with_suffix('.tmp'); tmp.write_text(json.dumps(existing,ensure_ascii=False,indent=2)+'\n'); tmp.replace(OUT)
   print(c['candidateId'],result['status'],c['title'],flush=True)
 print('COMPLETE',len(existing),'downloaded',sum(v['status']=='downloaded' for v in existing.values()),flush=True)
if __name__=='__main__': main()
