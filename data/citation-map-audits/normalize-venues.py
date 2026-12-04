"""Keep arXiv IDs intact and omit pagination from venue labels; raw evidence is unchanged."""
from pathlib import Path
import json,re
root=Path(__file__).resolve().parents[2];changes=[]
for path in (root/'data/citation-maps').glob('*.json'):
 if path.stem=='p121':continue
 m=json.loads(path.read_text())
 for n in m['nodes']:
  if n.get('role')=='center':continue
  old=n['venue'];venue=old
  if re.match(r'arxiv',venue,re.I):
   ref=n.get('source',{}).get('reference','')
   match=re.search(r'arxiv\s*:\s*(\d{4}\.\d{4,5})(?!\d)',ref,re.I)
   venue='arXiv preprint'+(' arXiv:'+match[1] if match else '')
  else:
   venue=re.split(r',?\s+(?:pages|pp\.)\s+',venue,maxsplit=1,flags=re.I)[0].rstrip(' ,.')
  if venue!=old:n['venue']=venue;changes.append(dict(paperId=m['paperId'],nodeId=n['id'],before=old,after=venue))
 path.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
(root/'data/citation-map-audits/venue-normalization.json').write_text(json.dumps(changes,ensure_ascii=False,indent=2)+'\n')
print('Venue labels normalized:',len(changes))
