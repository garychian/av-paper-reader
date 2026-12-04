from pathlib import Path
import fitz,json
ROOT=Path(__file__).resolve().parents[2]
HERE=Path(__file__).resolve().parent
D=fitz.open(ROOT/'data/local-documents/p120/pdf.pdf')
for rows in json.loads((HERE/'assets.json').read_text()).values():
 for x in rows:
  D[x['page']-1].get_pixmap(matrix=fitz.Matrix(3,3),clip=fitz.Rect(x['rect'])).save(ROOT/'tmp/pdfs'/f"p120-{x['id']}.png")
