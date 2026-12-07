from pathlib import Path
import fitz,json
ROOT=Path(__file__).resolve().parents[2]
HERE=Path(__file__).resolve().parent
D=fitz.open(ROOT/'data/local-documents/p92/pdf.pdf')
for rows in json.loads((HERE/'assets.json').read_text()).values():
 for x in rows:
  D[x['page']-1].get_pixmap(matrix=fitz.Matrix(3,3),clip=fitz.Rect(x['rect'])).save(ROOT/'tmp/pdfs'/f"p92-{x['id']}.png")

from PIL import Image,ImageChops,ImageOps
for rows in json.loads((HERE/'assets.json').read_text()).values():
 for x in rows:
  p=ROOT/'tmp/pdfs'/f"p92-{x['id']}.png"
  im=Image.open(p).convert('RGB');diff=ImageChops.difference(im,Image.new('RGB',im.size,'white'))
  box=diff.point(lambda v:255 if v>35 else 0).getbbox()
  if box:ImageOps.expand(im.crop(box),border=6,fill='white').save(p)
