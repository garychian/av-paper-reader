import json,re,unicodedata
from pathlib import Path
R=Path('/home/gary/Downloads/av-paper-reader');audit=json.loads((R/'data/citation-map-audits/batch-2.json').read_text());papers=json.loads((R/'data/papers.json').read_text())
def norm(t):return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',t).lower())
fix={
('p120',5):('π0: A vision-language-action flow model for general robot control','Kevin Black, Noah Brown, Danny Driess, Adnan Esmail, Michael Equi, Chelsea Finn, Niccolo Fusai, Lachy Groom, Karol Hausman, Brian Ichter, Szymon Jakubczak, Tim Jones, Liyiming Ke, Sergey Levine, Adrian Li-Bell, Mohith Mothukuri, Suraj Nair, Karl Pertsch, Lucy Xiaoyang Shi, James Tanner, Quan Vuong, Anna Walling, Haohuan Wang, and Ury Zhilinsky',2024,'原参考文献未注明'),
('p94',25):('Automated vehicle control at freeway lane-drops: a deep reinforcement learning approach','MS Seliman, A W Sadek, and He',2020,'Journal of Big Data Analytics in Transportation, 2(2):147–166'),
('p91',25):('Predicting future instance segmentation by forecasting convolutional features','Pauline Luc, Camille Couprie, Yann LeCun, and Jakob Verbeek',2018,'Computer Vision – ECCV 2018'),
('p96',11):('Survey of maneuvering target tracking. Part I. Dynamic models','X. Rong Li and V.P. Jilkov',2003,'IEEE Transactions on Aerospace and Electronic Systems, 39(4):1333–1364'),
('p96',20):('Protocols for determination of limits of detection and limits of quantitation; approved guideline','Clinical and Laboratory Standards Institute',2004,'EP17-A'),
('p96',21):('pymoo: Multi-Objective Optimization in Python','J. Blank and K. Deb',2020,'IEEE Access, 8:89497–89509'),
('p96',23):('Argoverse User Guide: 3D Object Detection Task - Metrics','Argoverse 2',2021,'原参考文献未注明'),
('p53',14):('Novel view synthesis from a single rgbd image for indoor scenes','C. Hetang and Y. Wang',2023,'International Conference on Image Processing, Computer Vision and Machine Learning (ICICML)'),
('p53',43):('Position: Prospective of autonomous driving-multimodal llms world models embodied intelligence ai alignment and mamba','Y. Ma, W. Ye, C. Cui, H. Zhang, S. Xing, F. Ke, J. Wang, C. Miao, J. Chen, H. Rezatofighi, et al.',2025,'Proceedings of the Winter Conference on Applications of Computer Vision'),
('p53',61):('Eqdrive: Efficient equivariant motion forecasting with multi-modality for autonomous driving','Y. Wang and J. Chen',2023,'8th International Conference on Robotics and Automation Engineering (ICRAE)'),
('p53',62):('Equivariant map and agent geometry for autonomous driving motion prediction','Y. Wang and J. Chen',2023,'International Conference on Electrical, Computer and Energy Technologies (ICECET)'),
('p53',68):('Motionsc: Data set and network for real-time semantic mapping in dynamic environments','J. Wilson, J. Song, Y. Fu, A. Zhang, A. Capodieci, P. Jayakumar, K. Barton, and M. Ghaffari',2022,'IEEE Robotics and Automation Letters, 7(3):8439–8446'),
('p50',1):('Latte: Latent diffusion transformer for video generation','原参考文献未注明作者',2024,'arXiv preprint arXiv:2401.03048'),
('p114',3):('The normal distributions transform: a new approach to laser scan matching','P. Biber and W. Strasser',2003,'IEEE/RSJ International Conference on Intelligent Robots and Systems (IROS)'),
('p114',21):('Learning for vehicle-to-vehicle cooperative perception under lossy communication','Jinlong Li, Runsheng Xu, Xinyu Liu, Jin Ma, Zicheng Chi, Jiaqi Ma, and Hongkai Yu',2023,'IEEE Transactions on Intelligent Vehicles, 8(4):2650–2660'),
('p48',4):('Qwen2. 5-vl technical report','Shuai Bai, Keqin Chen, Xuejing Liu, Jialin Wang, Wenbin Ge, Sibo Song, Kai Dang, Peng Wang, Shijie Wang, Jun Tang, et al.',2025,'arXiv preprint arXiv:2502.13923'),
('p48',51):('Med-flamingo: a multimodal medical few-shot learner','Michael Moor, Qian Huang, Shirley Wu, Michihiro Yasunaga, Yash Dalmia, Jure Leskovec, Cyril Zakka, Eduardo Pontes Reis, and Pranav Rajpurkar',2023,'Machine Learning for Health (ML4H)'),
('p92',29):('Cyberdet: Real-time adversarial attacks detection for autonomous robots and self-driving cars','Lucian M. Sasu and Sorin M. Grigorescu',2025,'IEEE Intelligent Vehicles Symposium (IV)'),
('p53',78):('Towards generalizable safety in crowd navigation via conformal uncertainty handling','J. Yao, X. Zhang, Y. Xia, A. K. Roy-Chowdhury, and J. Li',2025,'Conference on Robot Learning (CoRL)'),
('p57',14):('Random sample consensus: a paradigm for model fitting with applications to image analysis and automated cartography','Martin A. Fischler and Robert C. Bolles',1981,'Commun. ACM, 24(6):381–395'),
('p96',16):('“Direct Search” Solution of Numerical and Statistical Problems','Robert Hooke and Terry A Jeeves',1961,'Journal of the ACM (JACM), 8(2):212–229'),
}
for row in audit['papers']:
 pid=row['paperId'];path=R/f'data/citation-maps/{pid}.json';d=json.loads(path.read_text())
 for (p,num),(title,authors,year,venue) in fix.items():
  if p!=pid:continue
  id=f'{pid}-ref-{num}';node=next((n for n in d['nodes'] if n['id']==id),None)
  if node is None:
   o=next(o for o in row['omissions'] if o['entry']==num);node=dict(id=id,role='cited',group='method',source={'pages':o['pages'],'reference':o['reference']});d['nodes'].append(node);row['omissions'].remove(o)
  node.update(title=title,authors=authors,year=year,venue=venue,label=title.split(':')[0][:80],noteZh='原论文参考文献直接列出的条目；作者、题名与年份按原条目核对，不推断引用用途。')
 # Do not turn an access year into a publication year.
 if pid=='p94':
  for num in [17,18]:
   node=next(n for n in d['nodes'] if n['id']==f'p94-ref-{num}');d['nodes'].remove(node);row['omissions'].append({'entry':num,'reason':'原条目只有访问日期及URL路径，不能核定出版年份','reference':node['source']['reference'],'pages':node['source']['pages']})
  n=next(n for n in d['nodes'] if n['id']=='p94-ref-19');n['year']=2024;n['venue']='TechCrunch（原URL含2024/05/14日期）';n['noteZh']='原参考条目为新闻网页；年份依据所列URL的发布日期，访问日期2025不当作出版年。'
 # Clean publication/page fragments from titles.
 for n in d['nodes'][1:]:
  t=n['title'];m=re.search(r'\. (?:pages |pp\.|e-Prime-)',t)
  if m:n['title']=t[:m.start()];n['label']=n['title'].split(':')[0][:80];n['venue']=t[m.end()-len('e-Prime-'):] if 'e-Prime-' in m[0] else '原参考文献未注明'
  if re.search(r', (?:19|20)\d{2}$',n['title']):n['title']=re.sub(r', (?:19|20)\d{2}$','',n['title']);n['label']=n['title'].split(':')[0][:80]
  n.pop('libraryId',None)
  for lib in papers:
   a,b=norm(n['title']),norm(lib['title'])
   if len(a)>18 and len(b)>18 and (a in b or b in a):n['libraryId']=lib['id'];break
  t=n['title'].lower()
  n['group']='dataset' if any(k in t for k in ['dataset','benchmark','challenge','evaluation','nuscenes','carla:','nuplan','waymo','kitti']) else 'foundation' if any(k in t for k in ['language model','foundation model','gpt','llama','qwen','diffusion','visual instruction','generative adversarial']) else 'tool' if any(k in t for k in ['adam:','adamw','attention is all','residual learning','focal loss','pytorch','optimization','batch normalization','dropout']) else 'method'
 d['nodes']=[d['nodes'][0]]+sorted(d['nodes'][1:],key=lambda n:int(n['id'].split('-')[-1]));row['included']=len(d['nodes'])-1
 count=len(row['omissions']);d['coverage']={'status':'partial','totalReferences':row['detectedEntries'],'includedReferences':row['included'],'noteZh':f'参考文献区检测到{row["detectedEntries"]}条，纳入{row["included"]}条，另{count}条暂未纳入（若有漏项，详见批次审计）。提供原条目和PDF页码；已校正缩写作者、引号题名与附录边界。保守标为部分覆盖，不将自动解析等同完整人工书目校勘。'}
 path.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
audit['manualCorrections']=[f'{p}-ref-{n}' for p,n in fix];audit['method']='逐栏保留PDF原生文本顺序；定位参考文献/附录边界；编号/作者年制分段；全部题名证据核对，缩写作者及引号题名专项检查。覆盖状态保守标为partial，未虚称全量人工核验。'
(R/'data/citation-map-audits/batch-2.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
print('papers',len(audit['papers']),'citations',sum(x['included'] for x in audit['papers']),'omits',sum(len(x['omissions']) for x in audit['papers']))
