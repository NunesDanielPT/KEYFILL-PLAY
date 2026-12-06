#!/usr/bin/env python3
"""Gera as miniaturas da galeria (examples/thumbs/*.jpg) a partir dos exemplos.
Precisa de Node e de Playwright (pip install playwright; playwright install chromium).
    python tools/make-thumbs.py
Cada miniatura mostra o grafismo no frame em que fica no ar, sobre um fundo de exemplo."""
import asyncio, json, os, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EX = ROOT / 'examples'
OUT = EX / 'thumbs'
W, H = 640, 360

BUILD = r"""
const fs=require('fs'),path=require('path');const root=process.argv[1],out=process.argv[2];
const P=require(root+'/src/core/project');const X=require(root+'/src/core/exporter');
const rt=fs.readFileSync(root+'/runtime/keyfill-runtime.js','utf8');
for(const ex of JSON.parse(fs.readFileSync(root+'/examples/index.json','utf8'))){
  const p=P.normalize(JSON.parse(fs.readFileSync(root+'/examples/'+ex.file,'utf8')));
  fs.writeFileSync(path.join(out,ex.file.replace(/\.json$/,'.html')),X.buildTemplateHtml(p,rt));
}
"""

BACKDROP = ("html{background:linear-gradient(135deg,#25344f 0%,#3a2a52 55%,#17171d 100%) !important}"
            "body{background:transparent !important}")

async def main():
    from playwright.async_api import async_playwright
    OUT.mkdir(exist_ok=True)
    tmp = tempfile.mkdtemp()
    subprocess.run(['node', '-e', BUILD, str(ROOT), tmp], check=True)
    index = json.loads((EX / 'index.json').read_text(encoding='utf-8'))
    exe = os.environ.get('CHROME')
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=exe, args=['--no-sandbox']) if exe else await p.chromium.launch()
        pg = await b.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=W / 1920)
        for ex in index:
            html = Path(tmp) / ex['file'].replace('.json', '.html')
            q = f"frame={ex['thumbFrame']}" if ex.get('thumbFrame') is not None else 'hold=1'
            if ex.get('thumbScroll'):  # mostra a rolagem já a meio
                q = f"frame=30&scrollt={ex['thumbScroll']}" 
            await pg.goto(html.as_uri() + '?' + q)
            await pg.add_style_tag(content=BACKDROP)
            await pg.wait_for_timeout(400)
            name = ex['file'].replace('.json', '.jpg')
            await pg.screenshot(path=str(OUT / name), type='jpeg', quality=86)
            ex['thumb'] = 'thumbs/' + name
            print('miniatura:', name)
        await b.close()
    (EX / 'index.json').write_text(json.dumps(index, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')

asyncio.run(main())
