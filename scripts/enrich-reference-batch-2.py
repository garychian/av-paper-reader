#!/usr/bin/env python3
"""Resolve batch 2 against official arXiv metadata, validate and cache PDFs."""
import json,re,time,unicodedata,requests,fitz,xml.etree.ElementTree as ET
from pathlib import Path
from html.parser import HTMLParser
from html import unescape
import threading
API_LOCK=threading.Lock()
LAST_API=0
class MetaParser(HTMLParser):
 def __init__(self):super().__init__();self.meta={}
 def handle_starttag(self,t,a):
  d=dict(a)
  if t=="meta" and d.get("name"): self.meta.setdefault(d["name"],[]).append(d.get("content",""))
def absmeta(aid):
 html=get("https://arxiv.org/abs/"+aid).text;p=MetaParser();p.feed(html);m=p.meta
 match=re.search(r'<blockquote[^>]*class="abstract[^"\n]*"[^>]*>(.*?)</blockquote>',html,re.S)
 abstract=unescape(re.sub("<[^>]+>"," ",match.group(1))).strip() if match else ""
 abstract=re.sub(r"^Abstract:\s*","",abstract).strip();abstract=" ".join(abstract.split())
 if not m.get("citation_title"):raise ValueError("No citation_title in official abstract page")
 return {"title":m["citation_title"][0],"id":aid,"abstract":abstract,"verifiedAuthors":", ".join(m.get("citation_author",[])),"published":m.get("citation_date",["0000"])[0]}
from concurrent.futures import ThreadPoolExecutor,as_completed
from difflib import SequenceMatcher
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'data/reference-import/enriched-2.json'
HINTS={'r4a18bb71822c':'2109.13333','r06201dfba811':'2310.14414','r9ee32dec4ee5':'2306.17770','r30e7b1c41ec9':'2212.08914','rf6388c202abc':'2503.22020','r466401c5e56b':'2309.10228','r7057a05ed82a':'1904.08980','ra3697365f885':'2407.07462','r1880a07b71f7':'2401.00988','r577e97604648':'2301.06262','r140eaec72ce1':'2403.04133','r575a612598ad':'2409.18341','r063714d82d73':'2305.05938','rd79010618685':'2202.02215','r0849c89a600b':'2402.16720','r25eb24a729d2':'2306.12241','rfd8153c08ba0':'2110.06922','re65075125e8b':'2112.10752','r120200b15c45':'2209.12836','ra211559b7098':'1710.02410','rb495b86ea951':'2311.16816','r4817194d7eec':'1706.08500','rf70f9c793f08':'2310.03744','r069dabf38d3f':'1801.03924','rbdbfb0e08955':'2106.09685','r489c5362f20d':'2010.11929','rd2ffe037ce25':'2204.05575','rd5933635bac4':'2304.14365','ra61663d6b4bd':'2303.05760','r7fd3df40ef2e':'1807.00412','r444e96354786':'2206.09682','r6d8336adbfcc':'2401.12168','rb1454e190a47':'1909.06459','r1f1f54505b2e':'1907.03961','rdc0da0bd3bbb':'2306.10508','r781f794b21b7':'2312.14132','r09d71ac03298':'1812.01717','r1e0c02d6db08':'2101.06806','rce978840f4fc':'2104.10490','r6c934860af15':'2205.02833','r18a980f0419e':'1911.02620','r822fc884fcca':'1911.10868','r8aa7767d31a5':'2206.10092','re81908c3e48a':'2105.00636','rf648ba4f5206':'2406.08691','r4a351afe1214':'2207.14024','rfe420e6c44d8':'2306.07962','r7d65760be9a5':'2309.06597','r1b70c8fcfaf4':'2401.01454','rd717af4e7c53':'1905.05265','r00d0431c2f07':'2209.10767'}
NS={'a':'http://www.w3.org/2005/Atom'}
cs=json.loads((ROOT/'data/reference-import/candidates.json').read_text())
results=json.loads(OUT.read_text()) if OUT.exists() else {}
def norm(s):
 s=unicodedata.normalize('NFKD',s).lower().replace('’','').replace("'",'')
 return re.sub('[^a-z0-9]','',s)
def score(a,b):return SequenceMatcher(None,norm(a),norm(b)).ratio()
def get(u):
 for attempt in range(3):
  try:
   
   if 'export.arxiv.org/api/' in u:
    global LAST_API
    with API_LOCK:
     time.sleep(max(0,4-(time.time()-LAST_API)));r=requests.get(u,timeout=65);LAST_API=time.time()
   else:r=requests.get(u,timeout=65)
   r.raise_for_status();return r
  except Exception as ex:
   if "429" in str(ex) or attempt==2:raise
   time.sleep(2+attempt*3)
def entries(r):
 root=ET.fromstring(r.text)
 return [{'title':' '.join(e.findtext('a:title','',NS).split()),'id':e.findtext('a:id','',NS).split('/abs/')[-1], 'abstract':' '.join(e.findtext('a:summary','',NS).split()),'verifiedAuthors':', '.join(a.findtext('a:name','',NS) for a in e.findall('a:author',NS)), 'published':e.findtext('a:published','',NS)} for e in root.findall('a:entry',NS)]
def work(c):
 cid=c['candidateId'];old=results.get(cid,{})
 if old.get('status')=='downloaded' and (ROOT/old['pdfPath']).exists():return cid,old
 rec={'verifiedTitle':None,'arxivId':None,'absUrl':None,'pdfUrl':None,'doi':None,'abstract':None,'metadataSource':None,'pdfPath':None,'status':'unresolved','errors':[]}
 try:
  cand=[]
  for aid in list(dict.fromkeys(c.get('arxivCandidates',[])+([HINTS[cid]] if cid in HINTS else []))):
   try:
    meta=absmeta(aid);cand.append(meta)
    if score(c['title'],meta['title'])<.84 and not re.search(r'v[0-9]+$',aid):cand.append(absmeta(aid+'v1'))
   except Exception as ex:rec['errors'].append('arxiv id metadata: '+str(ex))
  best=max(cand,key=lambda e:score(c['title'],e['title']),default=None)
  if not best or score(c['title'],best['title'])<.84:
   q='ti:"'+c['title'].replace('"','')+'"'
   try:cand+=entries(get('https://export.arxiv.org/api/query?'+requests.compat.urlencode({'search_query':q,'max_results':5})))
   except Exception as ex:rec['errors'].append('arxiv title search: '+str(ex))
   best=max(cand,key=lambda e:score(c['title'],e['title']),default=None)
  if not best or score(c['title'],best['title'])<.84:
   # Distinctive terms tolerate subtitle punctuation and extraction errors.
   terms=[w for w in re.findall(r'[A-Za-z0-9]+',c['title']) if len(w)>3][:6]
   q=' AND '.join('ti:'+w for w in terms)
   try:cand+=entries(get('https://export.arxiv.org/api/query?'+requests.compat.urlencode({'search_query':q,'max_results':8})))
   except Exception as ex:rec['errors'].append('arxiv keyword search: '+str(ex))
   best=max(cand,key=lambda e:score(c['title'],e['title']),default=None)
  if not best or score(c['title'],best['title'])<.84:
   rec['errors'].append('No sufficiently matching official arXiv title'+(' (best: '+best['title']+')' if best else ''));return cid,rec
  aid=best['id'];rec.update(verifiedTitle=best['title'],arxivId=aid,absUrl='https://arxiv.org/abs/'+aid,pdfUrl='https://arxiv.org/pdf/'+aid,abstract=best['abstract'],verifiedAuthors=best['verifiedAuthors'],published=best['published'],verifiedYear=int(best['published'][:4]),metadataSource='arxiv.org official abstract page / Atom metadata',status='metadata_verified')
  path=ROOT/'data/local-documents'/cid/'pdf.pdf';path.parent.mkdir(parents=True,exist_ok=True)
  if not path.exists():path.write_bytes(get(rec['pdfUrl']).content)
  try:
   doc=fitz.open(path);txt=doc[0].get_text();pages=len(doc);doc.close()
   titlewords=set(re.findall('[a-z0-9]+',best['title'].lower()));pagewords=set(re.findall('[a-z0-9]+',txt.lower()))
   ratio=len(titlewords&pagewords)/max(1,len(titlewords))
   if ratio<.68:raise ValueError('First-page title token match %.2f'%ratio)
   rec.update(status='downloaded',pdfPath=str(path.relative_to(ROOT)),pdfPages=pages,titleTokenMatch=ratio)
  except Exception:
   path.unlink(missing_ok=True);raise
 except Exception as ex:rec['errors'].append(type(ex).__name__+': '+str(ex))
 return cid,rec
if __name__=='__main__':
 selected=[c for i,c in enumerate(cs) if i%3==2]
 with ThreadPoolExecutor(max_workers=3) as pool:
  for f in as_completed([pool.submit(work,c) for c in selected]):
   cid,rec=f.result();results[cid]=rec;OUT.write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n');print(cid,rec['status'],rec.get('verifiedTitle'),flush=True)
 print('TOTAL',len(results),'DOWNLOADED',sum(r['status']=='downloaded' for r in results.values()))
