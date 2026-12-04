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
OUT=ROOT/'output/pdf/CogDriver-中文正文译文.pdf'
OUT.parent.mkdir(parents=True,exist_ok=True)
pdfmetrics.registerFont(TTFont('Chinese','/usr/share/fonts/truetype/arphic/uming.ttc',subfontIndex=0))
body=ParagraphStyle('body',fontName='Chinese',fontSize=10.5,leading=16.5,spaceAfter=7,wordWrap='CJK',textColor=HexColor('#1e293b'))
heading=ParagraphStyle('heading',parent=body,fontSize=14,leading=22,spaceBefore=8,spaceAfter=12,keepWithNext=True,textColor=HexColor('#183e61'))
caption=ParagraphStyle('caption',parent=body,fontSize=10,leading=16,textColor=HexColor('#334155'))
note=ParagraphStyle('note',parent=caption,fontSize=9,leading=14)
meta=json.loads((HERE/'assets.json').read_text())
assets={x['id']:x for k in ['figures','tables','equations','algorithms'] for x in meta[k]}
source=(HERE/'translation.txt').read_text()
font_chars=pdfmetrics.getFont('Chinese').face.charToGlyph
missing=sorted({c for c in source if ord(c)>32 and ord(c) not in font_chars})
if missing: raise ValueError(f'字体缺少字符: {missing}')
parts=re.split(r'=== 原论文第\s*(\d+)\s*页 ===',source)
story=[];used=set()
def addasset(key):
 if key in used:return
 x=assets[key];p=ROOT/'tmp/pdfs'/f'p10-{key}.png'
 w,h=ImageReader(str(p)).getSize()
 maxwidth=499 if key.startswith('table') or (x['rect'][2]-x['rect'][0]>350) else (430 if key.startswith('figure') else 400)
 scale=min(maxwidth/w,320/h)
 story.extend([Spacer(1,6),Image(str(p),width=w*scale,height=h*scale),Spacer(1,6)])
 used.add(key)
for n in range(1,len(parts),2):
 page=int(parts[n]);text=parts[n+1]
 if page!=1:story.append(PageBreak())
 if page==1:
  story.append(Paragraph('CogDriver · 中文正文阅读版',heading))
  story.append(Paragraph('AI 助手辅助译文。覆盖原 PDF 第 1–9 页正文与结论；第 10–12 页参考文献未译。图表和独立公式来自原文，图内英文保留；中文重新排版。',note))
 story.append(Paragraph(f'原论文第 {page} 页',heading))
 for para in text.strip().splitlines():
  para=para.strip()
  if not para:continue
  eq=re.search(r'【(公式|算法)\s*(\d+)[^】]*】',para)
  if eq:
   before=para[:eq.start()].strip();after=para[eq.end():].strip()
   if before:story.append(Paragraph(html.escape(before).replace('\n','<br/>'),body))
   addasset(('equation' if eq[1]=='公式' else 'algorithm')+eq[2])
   if after:story.append(Paragraph(html.escape(after).replace('\n','<br/>'),body))
   continue
  asset=re.match(r'(图|表|算法)\s*(\d+)\s*[：:.．]',para)
  asset_start=len(story)
  if asset:addasset(({'图':'figure','表':'table','算法':'algorithm'}[asset[1]])+asset[2])
  isheading=len(para)<65 and (re.match(r'^\d+(?:\.\d+)*[.、\s]',para) or para in ['摘要','致谢','译者注'])
  style=heading if isheading else (caption if asset else body)
  paragraph=Paragraph(html.escape(para).replace('\n','<br/>'),style)
  if asset:
   items=story[asset_start:]+[paragraph]
   story[asset_start:]=[KeepTogether(items)]
  else: story.append(paragraph)
 for key,x in assets.items():
  if x['page']==page and key not in used:
   addasset(key)
   label={'figure':'图','table':'表','equation':'公式','algorithm':'算法'}
   kind=re.sub(r'\d','',key);num=re.search(r'\d+',key)[0]
   story.append(Paragraph(f'{label[kind]} {num}（原件）',caption))

 if page==9:
  story.append(Paragraph('译者核对说明',heading))
  story.append(Paragraph('原文摘要报告平均 L2 误差改善 21%，未明确比较基线。正文称视觉问答的所有指标均显著提升，但表 3 的 METEOR 分数并非最佳；部分相对增益也未以表中最高基线为比较对象。闭环驾驶分数 22% 和成功率 63% 的提升分别对应不同的最优基线。原文对 IR 指标先使用 infraction rate、后使用 intersection rate，译文保留各处原词并统一注明 IR，未假定二者具有严格相同定义。以上数字和结论按原文保留，不能解读为所有指标均领先。参考文献和补充材料未翻译。',note))

def footer(c,d):
 c.setFont('Chinese',8);c.setFillColor(HexColor('#64748b'))
 c.drawString(48,23,'CogDriver · 中文阅读版 | 图表与公式保留原件')
 c.drawRightString(547,23,str(d.page))
doc=SimpleDocTemplate(str(OUT),pagesize=(595,842),leftMargin=48,rightMargin=48,topMargin=40,bottomMargin=42,title='CogDriver 中文正文译文',author='AI 辅助译文')
doc.build(story,onFirstPage=footer,onLaterPages=footer)
assert used==set(assets),(set(assets)-used)
print(OUT)
