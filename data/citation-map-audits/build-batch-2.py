from pathlib import Path
import fitz,json,re,unicodedata
ROOT=Path('/home/gary/Downloads/av-paper-reader');PAPERS=json.loads((ROOT/'data/papers.json').read_text());IDS=json.load(open('/tmp/citation-batch-2.json'))
def norm(t):return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',t).lower())
def clean(t):return re.sub(r'\s+',' ',re.sub(r'(\w)-\s*\n\s*(\w)',r'\1\2',t)).strip()
def page_lines(p):
 ls=[]
 for b in p.get_text('dict')['blocks']:
  for l in b.get('lines',[]):
   t=''.join(s['text'] for s in l['spans']);x,y,x1,y1=l['bbox']
   if y<40 or y>p.rect.height-38:continue
   ls.append([x,y,x1,y1,t])
 # A full-width line implies single-column references, unless it is merely the title.
 single=sum(1 for x,y,x1,y1,t in ls if x<p.rect.width*.4 and x1>p.rect.width*.75 and len(t)>55)>3
 ls.sort(key=lambda l:0 if single or l[0]<p.rect.width/2 else 1)
 return [l+[0 if single or l[0]<p.rect.width/2 else 1] for l in ls],single

def getrefs(doc):
 start=None
 for i,p in enumerate(doc):
  if re.search(r'(?im)^\s*(references|bibliography)\s*$',p.get_text()):start=i;break
 if start is None:return [],[],None
 rows=[];begun=False;stop=False
 for i in range(start,len(doc)):
  ls,single=page_lines(doc[i])
  for x,y,x1,y1,t,col in ls:
   if re.fullmatch(r'\s*(references|bibliography)\s*',t,re.I):begun=True;continue
   if not begun:continue
   if (re.match(r'^(Appendix\b|Appendices\b|Supplementary\b|[A-Z]\.\s+(Additional|Implementation|More|Experimental))',t,re.I) or t.strip() in ['APPENDIX','Method']):stop=True;break
   if re.fullmatch(r'\d+',t) or t.startswith('Published as a conference paper'):continue
   if ((single and t.strip() in ['A','B']) or re.match(r'^[A-Z]\s+[A-Z][A-Z ]{4,}$',t)) and len(rows)>20:stop=True;break
   rows.append((t,i+1,x,single,col))
  if stop:break
 numbered=any(re.match(r'^\[\d+\]',r[0]) for r in rows[:15]);entries=[];cur=[]
 minxs={}
 for t,p,x,s,c in rows:minxs[c]=min(x,minxs.get(c,x))
 for r in rows:
  t,p,x,s,c=r
  if numbered:new=bool(re.match(r'^\[\d+\]',t))
  elif s:new=x<minxs[c]+3 and bool(re.match(r'^[A-ZÀ-ž][a-zA-ZÀ-ž\-’]+',t))
  else:new=bool(re.match(r'^[A-ZÀ-ž][a-zA-ZÀ-ž\-’]+(?:\s+[A-ZÀ-ž][a-zA-ZÀ-ž\-’]+)?,\s*[A-Z](?:\.|\s)',t))
  if new and cur and not numbered and not s and not re.search(r'\b(?:19|20)\d{2}[a-z]?\b',' '.join(z[0] for z in cur)):new=False
  if new and cur:entries.append(cur);cur=[]
  cur.append(r)
 if cur:entries.append(cur)
 return entries,rows,start+1

def parse(entry):
 raw='\n'.join(x[0] for x in entry);s=clean(raw);s=re.sub(r'^\[\d+\]\s*','',s)
 q=re.search('[“\"](.+?)[”\"]',s)
 year=None
 if q and not s[:q.start()].rstrip().endswith('.'):
  au=s[:q.start()].strip(' ,');title=q[1].strip(' ,');rest=s[q.end():].lstrip(' ,.')
 else:
  ym=re.search(r'\b((?:19|20)\d{2})[a-z]?\.\s+',s)
  # Author-year styles (AAAI) put the year immediately after author initials.
  authoryear=ym and ((';' in s[:ym.start()]) or bool(re.search(r',\s*(?:[A-Z]\.\s*)+$',s[:ym.start()])))
  if authoryear:
   au=s[:ym.start()].strip();ss=s[ym.end():];year=int(ym[1])
  else:
   mt=None
   for candidate in re.finditer(r'\.\s+(?=[A-Z0-9a-z“])',s):
    prev=re.search(r'([^\W\d_]+)$',s[:candidate.start()],re.UNICODE)
    following=s[candidate.end():]
    initial_end=prev and len(prev[1])==1 and not re.match(r'(?:[^\W\d_]+[,.]|[A-Z]\.|and\b)',following,re.UNICODE)
    if prev and (len(prev[1])>1 or initial_end):
     mt=candidate;break
   if not mt:return None,'no author boundary'
   au=s[:mt.start()];ss=s[mt.end():]
  mt2=re.search(r'(?<=[.?!])\s+(?=(?:In\b|in\b|arXiv\b|[A-Z]|\d|https|URL))',ss)
  if mt2:
   title=ss[:mt2.start()].rstrip('.');rest=ss[mt2.end():]
  else:
   # Plain arXiv-style entries often give title, year without venue.
   ytitle=re.search(r'[, ]+((?:19|20)\d{2})[a-z]?(?:\.|$)',ss)
   if ytitle:title=ss[:ytitle.start()];rest=ss[ytitle.start():]
   elif year:title=ss.rstrip('.');rest=''
   else:return None,'no publication boundary'
 if year is None:
  years=re.findall(r'\b((?:19|20)\d{2})[a-z]?\b',rest)
  if not years:
   yt=re.search(r'[, ]+((?:19|20)\d{2})[a-z]?$',title)
   if yt:year=int(yt[1]);title=title[:yt.start()]
   else:return None,'year not stated unambiguously'
  else:year=int(years[-1])
 title=title.strip(' .,“”');au=au.strip(' .')
 if len(title)<8 or len(au)<3:return None,'short metadata'
 if re.match(r'^(In |arXiv|Proceedings|pages |pp\.|Advances in neural information processing systems)',title):return None,'title boundary ambiguous'
 venue=re.split(r'\b'+str(year)+r'\b',rest)[0].strip(' ,.')
 venue=re.sub(r'^In\s+','',venue)
 if not venue or re.match(r'^URL|^https',venue):venue='原参考文献未注明'
 return dict(title=title,authors=au,year=year,venue=venue,source={'pages':sorted(set(x[1] for x in entry)),'reference':raw}),None

groups=[{'id':'dataset','label':'数据集与评测基准','colorHint':'rose'},{'id':'foundation','label':'基础模型与生成方法','colorHint':'indigo'},{'id':'tool','label':'通用工具与训练方法','colorHint':'gray'},{'id':'method','label':'相关方法与研究','colorHint':'teal'}]
def group(title):
 t=title.lower()
 if any(k in t for k in ['dataset','benchmark','challenge','evaluation','nuscenes','carla:','nuplan','waymo','kitti']):return 'dataset'
 if any(k in t for k in ['language model','foundation model','gpt','llama','qwen','diffusion','visual instruction','generative adversarial']):return 'foundation'
 if any(k in t for k in ['adam:','adamw','attention is all','residual learning','focal loss','pytorch','optimization','batch normalization','dropout']):return 'tool'
 return 'method'
REPORT=[]
for pid in IDS:
 doc=fitz.open(ROOT/f'data/local-documents/{pid}/pdf.pdf');entries,rows,start=getrefs(doc);paper=next(p for p in PAPERS if p['id']==pid);nodes=[dict(id=pid,role='center',label=paper['title'].split(':')[0],title=paper['title'],authors=paper['authors'],year=paper['year'],venue=paper.get('venue') or '文库未注明',libraryId=pid)];omits=[]
 for i,e in enumerate(entries):
  n,err=parse(e)
  if n:
   # Reject inferred substrings not supported by original PDF text stream.
   combined=''.join(norm(doc[p-1].get_text()) for p in n['source']['pages']);cols=''.join(norm(doc[p-1].get_text(clip=fitz.Rect(0,0,doc[p-1].rect.width/2,doc[p-1].rect.height)))+norm(doc[p-1].get_text(clip=fitz.Rect(doc[p-1].rect.width/2,0,doc[p-1].rect.width,doc[p-1].rect.height))) for p in n['source']['pages'])
   if norm(n['title']) not in combined and norm(n['title']) not in cols:err='title extraction order not verifiable';n=None
  if not n:omits.append({'entry':i+1,'reason':err,'reference':'\n'.join(x[0] for x in e),'pages':sorted(set(x[1] for x in e))});continue
  n.update(id=f'{pid}-ref-{i+1}',role='cited',label=n['title'].split(':')[0][:80],group=group(n['title']),noteZh='原论文参考文献中直接列出的条目；分组依题名主题归类，不推断具体影响或被引论文之间的关系。')
  for lib in PAPERS:
   a,b=norm(n['title']),norm(lib['title'])
   if len(a)>18 and len(b)>18 and (a in b or b in a):n['libraryId']=lib['id'];break
  nodes.append(n)
 coverage={'status':'partial','noteZh':f'依据本地PDF第{start}页起参考文献提取并逐项保留原条目。纳入{len(nodes)-1}条；{len(omits)}条因年份或边界无法可靠解析暂未纳入。自动提取后保守选录，不声称完整覆盖。','totalReferences':len(entries),'includedReferences':len(nodes)-1}
 out=dict(paperId=pid,title=paper['title'],titleZh=paper.get('title_zh',''),authors=paper['authors'],venue=paper.get('venue',''),absUrl=paper.get('abs_url',''),note='仅中心论文到其参考文献的直接引用；source保留原PDF条目和页码。',groups=groups,nodes=nodes,coverage=coverage)
 (ROOT/f'data/citation-maps/{pid}.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');REPORT.append(dict(paperId=pid,referenceStartPage=start,detectedEntries=len(entries),included=len(nodes)-1,omissions=omits));print(pid,len(entries),len(nodes)-1,len(omits))
(ROOT/'data/citation-map-audits/batch-2.json').write_text(json.dumps({'method':'PDF reference section; column order and entry segmentation; conservative metadata extraction; exact title evidence checked. Partial coverage explicitly reported.','papers':REPORT},ensure_ascii=False,indent=2))
