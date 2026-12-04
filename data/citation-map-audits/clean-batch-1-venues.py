import json,re
from pathlib import Path
R=Path('/home/gary/Downloads/av-paper-reader');ids=json.load(open('/tmp/citation-batch-1.json'));count=0
for pid in ids:
 p=R/f'data/citation-maps/{pid}.json';x=json.loads(p.read_text())
 for n in x['nodes'][1:]:
  v=n['venue'];orig=v
  if re.fullmatch(r'[\d,\s.]+',v):v='原参考文献未注明'
  else:
   matches=list(re.finditer(r'\b'+str(n['year'])+r'[a-z]?\.',v))
   if matches:v=v[:matches[-1].end()].strip()
   v=re.sub(r'\s+\d+(?:\s*,\s*\d+)*\s*$','',v).strip()
  if not v or re.fullmatch(r'[\d,\s.]+',v):v='原参考文献未注明'
  n['venue']=v
  if v!=orig:count+=1
 p.write_text(json.dumps(x,ensure_ascii=False,indent=2))
print('cleaned',count)
