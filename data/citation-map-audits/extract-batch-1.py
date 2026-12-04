import fitz,json,re,unicodedata
from pathlib import Path
R=Path('/home/gary/Downloads/av-paper-reader');P=json.loads((R/'data/papers.json').read_text());pd={p['id']:p for p in P};ids=json.loads(Path('/tmp/citation-batch-1.json').read_text());out=R/'data/citation-maps';out.mkdir(exist_ok=True)
def norm(s):return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s).lower())
def clean(s):return re.sub(r'\s+',' ',re.sub(r'(\w)-\s*\n\s*(\w)',r'\1\2',s)).strip()
def parse(s):
 q=re.search(r'“(.+?)”',s)
 if q:
  ys=re.findall(r'\b((?:18|19|20)\d{2})[a-z]?\b',s[q.end():])
  if ys and s[:q.start()].strip(' ,.'):return s[:q.start()].strip(' ,.'),q[1].rstrip(' ,.'),int(ys[-1]),s[q.end():].strip(' ,.') or '原参考文献未注明'
 # Bibliography author sentence, excluding initials.
 dots=[m for m in re.finditer(r'\.\s+',s) if re.search(r'(\S+)$',s[:m.start()]) and len(re.search(r'(\S+)$',s[:m.start()])[1])>1]
 if not dots:return None
 pos=dots[1] if s.startswith('et al. ') and len(dots)>1 else dots[0];authors=s[:pos.start()].strip();rest=s[pos.end():]
 # Title sentence before bibliography publication information.
 e=re.search(r'[.?]\s+(?=(?:In\s|arXiv|ArXiv|arxiv|Proceedings|Advances|IEEE|International|Journal|Transactions|Nature|Science|ACM|CoRR|[12][09]\d\d\b))',rest)
 if not e:e=re.search(r'\.\s+',rest)
 if e:title=rest[:e.start()];venue=rest[e.end():]
 else:
  e=re.search(r',\s*((?:18|19|20)\d{2})\b',rest)
  if not e:return None
  title=rest[:e.start()];venue=''
 ys=re.findall(r'\b((?:18|19|20)\d{2})[a-z]?\b',s)
 if not ys or len(title)<9 or len(authors)<5:return None
 year=int(ys[-1]);title=title.strip(' ,.')
 # Remove trailing year from title for references with no title-ending period.
 title=re.sub(r',?\s*(?:18|19|20)\d{2}[.]?$','',title).strip()
 if len(title)<5 or not authors:return None
 return authors,title,year,venue.strip() or '原参考文献未注明'
def group(t):
 t=t.lower()
 if any(w in t for w in ['dataset','benchmark','nuscenes','carla','waymo open']):return 'data'
 if any(w in t for w in ['adam','pytorch','attention is all','optimizer','optimization','transformer','lora:','low-rank adaptation','flashattention']):return 'tools'
 if any(w in t for w in ['llama','qwen','gpt-','language model','foundation model','internvl','clip:','siglip','visual instruction']):return 'foundation'
 return 'methods'
groups=[{'id':'methods','label':'相关研究与方法','colorHint':'teal'},{'id':'foundation','label':'语言与视觉基础模型','colorHint':'indigo'},{'id':'data','label':'数据与评测基准','colorHint':'rose'},{'id':'tools','label':'通用模型与训练工具','colorHint':'gray'}];report=[]
for pid in ids:
 d=fitz.open(R/f'data/local-documents/{pid}/pdf.pdf');started=False;entries=[];cur=None;refpages=[]
 for i,p in enumerate(d):
  txt=p.get_text()
  if not started:
   m=re.search(r'(?m)^\s*(?:References|REFERENCES|Bibliography)\s*$',txt)
   if not m:continue
   started=True;txt=txt[m.end():]
  # Stop when a new supplement/appendix begins.
  stop=re.search(r'(?m)^\s*(?:Supplementary Material|Supplementary Materials|Appendix|Appendices)',txt)
  if stop:txt=txt[:stop.start()]
  lines=txt.splitlines()
  for line in lines:
   m=re.match(r'^\s*\[(\d+)\]\s*(.*)',line)
   if m:
    if cur:entries.append(cur)
    cur={'num':int(m[1]),'pages':[i+1],'lines':[m[2]]}
   elif cur and line.strip() and not re.match(r'^\s*\d+\s*$',line):
    cur['lines'].append(line);cur['pages'].append(i+1)
  if stop:break
 if cur:entries.append(cur)
 if not entries:
  started=False;en=None;base=None;finished=False
  for i,pdfpage in enumerate(d):
   for block in pdfpage.get_text('dict')['blocks']:
    for line in block.get('lines',[]):
     text=''.join(sp['text'] for sp in line['spans']).strip();x,y,_,_=line['bbox']
     if not started:
      if text in ['References','REFERENCES','Bibliography']:started=True
      continue
     if re.match(r'^(?:Appendix(?:\s+[A-Z])?|Supplementary Material)$',text):finished=True;break
     if not text or y>pdfpage.rect.height-45 or y<35:continue
     if base is None:base=x
     if abs(x-base)<2:
      if en:entries.append(en)
      en={'num':len(entries)+1,'pages':[],'lines':[]}
     if en:en['lines'].append(text);en['pages'].append(i+1)
    if finished:break
   if finished:break
  if en:entries.append(en)
 nodes=[];om=[];seen=set()
 for en in entries:
  raw='\n'.join(en['lines']);s=clean(raw);res=parse(s)
  if not res:om.append({'reference':en['num'],'reason':'作者、题名或年份边界未能可靠解析','source':{'pages':sorted(set(en['pages'])),'reference':raw}});continue
  authors,title,year,venue=res
  venue=re.sub(r'[.]\s+\d+(?:\s*,\s*\d+)*[.]?$','',venue).strip() or '原参考文献未注明'
  if authors in ['——','—'] and nodes:authors=nodes[-1]['authors']
  if en['num'] in seen:om.append({'reference':en['num'],'reason':'重复条目编号，待人工核对'});continue
  seen.add(en['num']);g=group(title);n={'id':f'{pid}-ref{en["num"]}','role':'cited','group':g,'label':title[:40],'title':title,'authors':authors,'year':year,'venue':venue,'noteZh':f'原论文参考文献 [{en["num"]}]；分组仅按题名内容整理，不推断具体采用关系。','source':{'pages':sorted(set(en['pages'])),'reference':raw}}
  match=[p['id'] for p in P if norm(p['title'])==norm(title)]
  if len(match)==1:n['libraryId']=match[0]
  nodes.append(n)
 p=pd[pid];center={'id':pid,'role':'center','label':p['title'].split(':')[0],'title':p['title'],'authors':p['authors'],'year':p['year'],'venue':p['venue'] or '论文库未注明','libraryId':pid,'source':{'pages':[1],'reference':d[0].get_text()}}
 cov={'status':'partial','noteZh':f'依据本地PDF编号参考文献整理，已纳入{len(nodes)}条；作者/题名边界仍需人工复核，未将自动解析等同全量审定。无法解析条目及局限见批次审计。','totalReferences':max([e['num'] for e in entries],default=0),'includedReferences':len(nodes)}
 obj={'paperId':pid,'title':p['title'],'titleZh':p.get('title_zh',''),'groups':groups,'nodes':[center]+nodes,'coverage':cov,'omissions':om,'note':'仅建立中心论文直接引用关系，不创建被引论文之间的推测互引。'}
 (out/f'{pid}.json').write_text(json.dumps(obj,ensure_ascii=False,indent=2));report.append({'paperId':pid,'included':len(nodes),'totalNumbered':cov['totalReferences'],'omissions':om});print(pid,len(nodes),cov['totalReferences'])
(R/'data/citation-map-audits').mkdir(exist_ok=True);(R/'data/citation-map-audits/batch-1.json').write_text(json.dumps({'status':'needs-manual-review','papers':report,'limitations':['PDF编号参考文献自动逐条拆分，可能存在作者姓名缩写及题名句号边界误判；必须执行证据审计并人工修正。','非编号参考文献不猜测拆分。']},ensure_ascii=False,indent=2))
