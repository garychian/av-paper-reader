"""Build the Chinese reading edition with original figure/table/equation crops.
Run with the bundled Python containing reportlab, after assets have been rendered.
"""
from pathlib import Path
import json,re,html
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Image,PageBreak,KeepTogether
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader

ROOT=Path(__file__).resolve().parents[2]
HERE=Path(__file__).resolve().parent
OUT=ROOT/'output/pdf/p45-zh.pdf'
OUT.parent.mkdir(parents=True,exist_ok=True)
pdfmetrics.registerFont(TTFont('Chinese','/usr/share/fonts/truetype/arphic/uming.ttc',subfontIndex=0))
body=ParagraphStyle('body',fontName='Chinese',fontSize=10.5,leading=16.5,spaceAfter=7,wordWrap='CJK',textColor=HexColor('#1e293b'))
heading=ParagraphStyle('heading',parent=body,fontSize=14,leading=22,spaceBefore=8,spaceAfter=12,textColor=HexColor('#183e61'))
caption=ParagraphStyle('caption',parent=body,fontSize=10,leading=16,textColor=HexColor('#334155'))
note=ParagraphStyle('note',parent=caption,fontSize=9,leading=14)
meta=json.loads((HERE/'assets.json').read_text())
assets={x['id']:x for k in ['figures','tables','equations'] for x in meta[k]}
source=(HERE/'translation.txt').read_text()
parts=re.split(r'=== 原论文第\s*(\d+)\s*页 ===',source)
story=[];used=set()
def addasset(key):
 if key in used:return
 x=assets[key];p=ROOT/'tmp/pdfs'/f'p45-{key}.png'
 w,h=ImageReader(str(p)).getSize()
 maxwidth=499 if key.startswith('table') or key in ['figure3','figure7'] else (430 if key.startswith('figure') else 400)
 scale=min(maxwidth/w,320/h)
 story.extend([Spacer(1,6),Image(str(p),width=w*scale,height=h*scale),Spacer(1,6)])
 used.add(key)
for n in range(1,len(parts),2):
 page=int(parts[n]);text=parts[n+1]
 if page!=1:story.append(PageBreak())
 if page==1:
  story.append(Paragraph('主动马尔可夫博弈 · 中文正文阅读版',heading))
  story.append(Paragraph('AI 助手辅助译文。覆盖原 PDF 第 1–8 页正文、结论和致谢；第 9–10 页参考文献未译。图表和独立公式来自原文，图内英文保留；中文重新排版。',note))
 story.append(Paragraph(f'原论文第 {page} 页',heading))
 for para in text.strip().splitlines():
  para=para.strip()
  if not para:continue
  eq=re.search(r'【公式\s*(\d+)[^】]*】',para)
  if eq:
   before=para[:eq.start()].strip();after=para[eq.end():].strip()
   if before:story.append(Paragraph(html.escape(before).replace('\n','<br/>'),body))
   addasset('equation'+eq[1])
   if after:story.append(Paragraph(html.escape(after).replace('\n','<br/>'),body))
   continue
  asset=re.match(r'(图|表)\s*(\d+)\s*[：:.．]',para)
  if asset:addasset(('figure' if asset[1]=='图' else 'table')+asset[2])
  isheading=len(para)<65 and (re.match(r'^\d+(?:\.\d+)*[.、\s]',para) or para in ['摘要','致谢','译者注'])
  style=heading if isheading else (caption if asset else body)
  story.append(Paragraph(html.escape(para).replace('\n','<br/>'),style))
 for key,x in assets.items():
  if x['page']==page and key not in used:
   addasset(key)
   label={'figure':'图','table':'表','equation':'公式'}
   kind=re.sub(r'\d','',key);num=re.search(r'\d+',key)[0]
   story.append(Paragraph(f'{label[kind]} {num}（原件）',caption))
 if page==8:
  story.append(Paragraph('译者核对说明',heading))
  story.append(Paragraph('表 1 中不同实验条件下的最优结果不能合并解释：回报 138.9278 和路径偏差 0.8652 对应规则对手条件；碰撞率 0.02 对应多样对手条件。原文将 IPPO 描述为集中训练、分散执行，此处忠实保留原文表述。式 (8) 的 d 只被解释为到目标的距离，车道势场中的具体含义未另行定义；安全因子中不同量纲的归一化也未说明。“完美感知模块”为原文字面术语。',note))
def footer(c,d):
 c.setFont('Chinese',8);c.setFillColor(HexColor('#64748b'))
 c.drawString(48,23,'AMG · 中文阅读版 | 图表与公式保留原件')
 c.drawRightString(547,23,str(d.page))
doc=SimpleDocTemplate(str(OUT),pagesize=(595,842),leftMargin=48,rightMargin=48,topMargin=40,bottomMargin=42,title='主动马尔可夫博弈 中文正文译文',author='AI 辅助译文')
doc.build(story,onFirstPage=footer,onLaterPages=footer)
assert used==set(assets),(set(assets)-used)
print(OUT)
