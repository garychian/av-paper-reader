#!/usr/bin/env python3
"""Local-only mini-program preview and allowlisted, verified PDF service."""
import argparse,hashlib,json,re
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit,unquote
ROOT=Path(__file__).resolve().parent;PROJECT=ROOT.parent
PAPERS=json.loads((ROOT/'miniprogram/data/papers.json').read_text());IDS={p['id'] for p in PAPERS}
MANIFEST=json.loads((PROJECT/'recovery/manifest.json').read_text());DOCS={}
for item in MANIFEST['files']:
 if item['path'].startswith('local-documents/') and item['path'].endswith('.pdf'):
  kind='translation' if item['path'].endswith('/translation.pdf') else 'pdf';DOCS[item['paper_id'],kind]=item
VERIFIED={}
def document(paper_id,kind):
 item=DOCS.get((paper_id,kind))
 if not item or paper_id not in IDS:return None
 p=PROJECT/'recovery'/item['path']
 if not p.is_file() or p.stat().st_size!=item['size']:return None
 stamp=(p.stat().st_mtime_ns,p.stat().st_size)
 if VERIFIED.get(str(p))!=stamp:
  h=hashlib.sha256()
  with p.open('rb') as f:
   if f.read(5)!=b'%PDF-':return None
   f.seek(0)
   for data in iter(lambda:f.read(1048576),b''):h.update(data)
  if h.hexdigest()!=item['sha256']:return None
  VERIFIED[str(p)]=stamp
 return p
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
 def do_GET(self):self.route(False)
 def do_HEAD(self):self.route(True)
 def route(self,head):
  path=unquote(urlsplit(self.path).path)
  if path=='/':self.send_response(302);self.send_header('Location','/preview/');self.end_headers();return
  match=re.fullmatch(r'/api/papers/([a-zA-Z0-9-]+)/(?P<kind>pdf|translation)',path)
  if match:
   p=document(match.group(1),match.group('kind'))
   if not p:self.send_error(404,'Verified PDF not found');return
   total=p.stat().st_size;start=0;end=total-1;partial=False;range_value=self.headers.get('Range')
   if range_value:
    r=re.fullmatch(r'bytes=(\d*)-(\d*)',range_value)
    if not r or not any(r.groups()):self.range_error(total);return
    if not r[1]:start=max(0,total-int(r[2]))
    else:start=int(r[1]);end=min(end,int(r[2])) if r[2] else end
    if start>=total or start>end:self.range_error(total);return
    partial=True
   self.send_response(206 if partial else 200);self.send_header('Content-Type','application/pdf');self.send_header('Content-Length',str(end-start+1));self.send_header('Accept-Ranges','bytes');self.send_header('Content-Disposition',f'inline; filename="{match.group(1)}-{match.group("kind")}.pdf"');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Cache-Control','private, max-age=3600')
   if partial:self.send_header('Content-Range',f'bytes {start}-{end}/{total}')
   self.end_headers()
   if not head:
    try:
     with p.open('rb') as f:
      f.seek(start);remaining=end-start+1
      while remaining:
       chunk=f.read(min(65536,remaining))
       if not chunk:break
       self.wfile.write(chunk);remaining-=len(chunk)
    except (BrokenPipeError,ConnectionResetError):pass
   return
  if path not in ['/preview/','/preview/index.html','/miniprogram/data/papers.json']:
   self.send_error(404);return
  if head:super().do_HEAD()
  else:super().do_GET()
 def range_error(self,total):self.send_response(416);self.send_header('Content-Range',f'bytes */{total}');self.end_headers()
if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--host',default='127.0.0.1');parser.add_argument('--port',type=int,default=43132);args=parser.parse_args();print(f'Preview: http://{args.host}:{args.port}/preview/',flush=True);ThreadingHTTPServer((args.host,args.port),Handler).serve_forever()
