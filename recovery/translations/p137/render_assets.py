"""Render original assets with the system Python (PyMuPDF required)."""
from pathlib import Path
import json
import fitz
ROOT=Path(__file__).resolve().parents[2]
meta=json.loads(Path(__file__).with_name('assets.json').read_text())
doc=fitz.open(ROOT/meta['source'])
out=ROOT/'tmp/pdfs';out.mkdir(parents=True,exist_ok=True)
for group in ['figures','tables','equations','algorithms']:
 for asset in meta[group]:
  doc[asset['page']-1].get_pixmap(matrix=fitz.Matrix(3,3),clip=fitz.Rect(asset['rect'])).save(out/f"p137-{asset['id']}.png")
