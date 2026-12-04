import json,re,shutil
from pathlib import Path
R=Path('/home/gary/Downloads/av-paper-reader');ids=json.loads(Path('/tmp/citation-batch-1.json').read_text());rows=[]
for pid in ids:
 path=R/f'data/citation-maps/{pid}.json';x=json.loads(path.read_text());unnumbered=pid in ['p27','p124']
 if pid=='p124':
  omission=next(o for o in x['omissions'] if o['reference']==35)
  source=omission['source'];raw=source['reference'];title='Xvii. on a new geometry of space'
  assert title.lower() in re.sub(r'\s+',' ',raw).lower()
  x['nodes'].append({'id':'p124-ref35','role':'cited','group':'tools','label':title[:40],'title':title,'authors':'Julius Plucker','year':1865,'venue':'Philosophical Transactions of the Royal Society of London, (155):725–791','noteZh':'原文未编号参考条目第35项；按原参考文献拼写保存作者，未从外部补订。','source':source})
  x['omissions'].remove(omission)
 for n in x['nodes'][1:]:
  num=int(n['id'].split('ref')[-1]);n['label']=n['title'][:40]
  n['venue']=re.sub(r'[.]\s+\d+(?:\s*,\s*\d+)*[.]?$','',n['venue']).strip()
  if re.fullmatch(r'(?:18|19|20)\d{2}[a-z]?[.,]?',n['venue']):n['venue']='原参考文献未注明'
  if not n['venue']:n['venue']='原参考文献未注明'
  if unnumbered:n['noteZh']=f'原文未编号参考条目第{num}项；分组仅按题名内容整理，不推断具体采用关系。'
  if pid=='p149' and num==4:n['noteZh']+=' 作者在原文以重复记号表示，沿用前一条[3]作者。'
 for o in x['omissions']:
  raw=o.get('source',{}).get('reference','')
  if not re.search(r'\b(?:18|19|20)\d{2}',raw):o['reason']='原参考条目未明确注明年份；不猜测年份，因此暂不纳入图谱。'
  elif pid=='p138' and o['reference']==14:o['reason']='原条目未列作者；为避免补造作者暂不纳入，原条目完整保存在审计中。'
 n=len(x['nodes'])-1;total=x['coverage']['totalReferences'];complete=n==total and not x['omissions']
 x['coverage']={'status':'complete' if complete else 'partial','noteZh':f'依据本地PDF实际参考文献整理，纳入{n}/{total}条。'+('非编号文献的条目号为本地图谱顺序标识。' if unnumbered else '')+('已覆盖全部识别条目；仅表示直接引用，不推断被引论文之间关系。' if complete else '未纳入条目的原因及原文见 omissions；未写年份或作者的信息不猜补。'),'totalReferences':total,'includedReferences':n}
 path.write_text(json.dumps(x,ensure_ascii=False,indent=2));rows.append({'paperId':pid,'status':x['coverage']['status'],'includedReferences':n,'totalReferences':total,'omissions':x['omissions'],'checks':['PDF参考文献区域边界','作者/题名/年份原条目证据','IEEE引号及非编号悬挂缩进格式修正','题名匹配libraryId','仅中心星形引用关系']})
report={'batch':1,'status':'completed-with-explicit-omissions','papers':rows,'summary':{'papers':len(rows),'includedReferences':sum(r['includedReferences'] for r in rows),'totalReferences':sum(r['totalReferences'] for r in rows),'partialPapers':[r['paperId'] for r in rows if r['status']=='partial']},'limitations':['缺失年份不通过外部猜测补齐，保留可追溯漏项。','PDF断行连字符按文本层规范化，可能与视觉排版不同；source保留原条目文本。','venue仅沿用原参考条目的出版信息；中文分组不代表正文实际采用或评价关系。']}
(R/'data/citation-map-audits/batch-1.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
shutil.copy('/tmp/citation_batch1.py',R/'data/citation-map-audits/extract-batch-1.py');shutil.copy('/tmp/finalize_citation_batch1.py',R/'data/citation-map-audits/finalize-batch-1.py');print(report['summary'])
