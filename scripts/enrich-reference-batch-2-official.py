#!/usr/bin/env python3
"""Supplement official non-arXiv sources and enrich cached arXiv metadata."""
import importlib.util,json,re,fitz
spec=importlib.util.spec_from_file_location('batch',__file__.replace('-official.py','.py'));b=importlib.util.module_from_spec(spec);spec.loader.exec_module(b)
def save(): b.OUT.write_text(json.dumps(b.results,ensure_ascii=False,indent=2)+'\n')
def direct(cid,title,authors,year,absurl,pdfurl,doi=None):
 try:
  path=b.ROOT/'data/local-documents'/cid/'pdf.pdf';path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(path.read_bytes() if path.exists() else b.get(pdfurl).content)
  doc=fitz.open(path);txt=doc[0].get_text();words=set(re.findall('[a-z0-9]+',title.lower()));page=set(re.findall('[a-z0-9]+',txt.lower()));ratio=len(words&page)/len(words)
  if ratio<.68:raise ValueError('Title mismatch '+str(ratio))
  b.results[cid]={'verifiedTitle':title,'verifiedAuthors':authors,'verifiedYear':year,'arxivId':None,'absUrl':absurl,'pdfUrl':pdfurl,'doi':doi,'abstract':None,'metadataSource':absurl,'pdfPath':str(path.relative_to(b.ROOT)),'status':'downloaded','errors':[],'pdfPages':len(doc),'titleTokenMatch':ratio};doc.close();save();print(cid,'downloaded',flush=True)
 except Exception as ex:
  path.unlink(missing_ok=True)
  b.results[cid]={'verifiedTitle':title,'verifiedAuthors':authors,'verifiedYear':year,'arxivId':None,'absUrl':absurl,'pdfUrl':pdfurl,'doi':doi,'abstract':None,'metadataSource':absurl,'pdfPath':None,'status':'metadata_verified','errors':[str(ex)]};save();print(cid,ex,flush=True)
if __name__=='__main__':
 cid='r4ac6296649bc';u='https://openaccess.thecvf.com/content/CVPR2024/html/Weng_PARA-Drive_Parallelized_Architecture_for_Real-time_Autonomous_Driving_CVPR_2024_paper.html'
 p=b.MetaParser();p.feed(b.get(u).text);m=p.meta
 direct(cid,m['citation_title'][0],', '.join(m['citation_author']),2024,u,m['citation_pdf_url'][0])
 direct('r7ae635084795','Are we ready for Autonomous Driving? The KITTI Vision Benchmark Suite','Andreas Geiger, Philip Lenz, Raquel Urtasun',2012,'https://publikationen.bibliothek.kit.edu/1000034452','https://www.cvlibs.net/publications/Geiger2012CVPR.pdf','10.1109/CVPR.2012.6248074')
 u='https://openaccess.thecvf.com/content/CVPR2023/html/Zhou_Query-Centric_Trajectory_Prediction_CVPR_2023_paper.html'
 if b.results.get('rdc0da0bd3bbb',{}).get('status')!='downloaded':
  p=b.MetaParser();p.feed(b.get(u).text);m=p.meta;direct('rdc0da0bd3bbb',m['citation_title'][0],', '.join(m['citation_author']),2023,u,m['citation_pdf_url'][0])
 direct('r09d71ac03298','FVD: A New Metric for Video Generation','Thomas Unterthiner, Sjoerd van Steenkiste, Karol Kurach, Raphaël Marinier, Marcin Michalski, Sylvain Gelly',2019,'https://openreview.net/forum?id=rylgEULtdN','https://openreview.net/pdf?id=rylgEULtdN')
 b.results['r447650533450']={'verifiedTitle':"BEVFormer: Learning Bird’s-Eye-View Representation From LiDAR-Camera via Spatiotemporal Transformers",'verifiedAuthors':'Zhiqi Li, Wenhai Wang, Hongyang Li, Enze Xie, Chonghao Sima, Tong Lu, Qiao Yu, Jifeng Dai','verifiedYear':2024,'arxivId':None,'absUrl':'https://doi.org/10.1109/TPAMI.2024.3515454','pdfUrl':None,'doi':'10.1109/TPAMI.2024.3515454','abstract':None,'metadataSource':'https://hub.hku.hk/handle/10722/353662','pdfPath':None,'status':'metadata_verified','errors':['Official HKU repository explicitly states no files associated with this item; IEEE PDF request returned HTTP 418 HTML, not a PDF. Do not substitute the differently titled multi-camera arXiv version.']};save()
 b.results['rb23c555c9220']={'recordType':'resource','verifiedTitle':'CARLA Autonomous Driving Leaderboard','verifiedAuthors':'CARLA Team','verifiedYear':None,'arxivId':None,'absUrl':'https://leaderboard.carla.org/','pdfUrl':None,'doi':None,'abstract':None,'metadataSource':'https://leaderboard.carla.org/','pdfPath':None,'status':'not_paper','errors':['This reference is the CARLA leaderboard website, not a standalone paper with a PDF.']};save()
 def enrich_one(item):
  cid,rec=item
  if rec.get('status')=='downloaded' and rec.get('arxivId') and (not rec.get('verifiedAuthors') or str(rec.get('abstract','')).startswith('Abstract page for arXiv')):
   try:
    m=b.absmeta(rec['arxivId']);rec.update(abstract=m['abstract'],metadataSource='https://arxiv.org/abs/'+rec['arxivId'],verifiedAuthors=m['verifiedAuthors'],published=m['published'],verifiedYear=int(m['published'][:4]));return cid,rec,None
   except Exception as ex:return cid,rec,str(ex)
  return cid,rec,None
 with b.ThreadPoolExecutor(max_workers=3) as pool:
  for f in b.as_completed([pool.submit(enrich_one,item) for item in list(b.results.items())]):
   cid,rec,err=f.result();b.results[cid]=rec;save();print(cid,'metadata checked',err or '',flush=True)
