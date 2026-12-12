"""Convert the Bar Association's bar exam case files into content/cases/lawyer/<year>/*.md.

Usage: python3 scripts/convert-cases.py <download-dir> content/cases/lawyer

<download-dir> holds the official files named <year>_<irgen|eruu|zah>.<pdf|docx> and urls.tsv
(file name, tab, the file's address on mglbar.mn). Add the year's news page to PAGES.
Needs pdftotext (poppler-utils). Each output file has the sections "## Бодлого", "## Бодолт" and
"## Онооны хуваарилалт", which src/lib/cases.ts reads. Check a new year's split by eye: the
solution starts at the first line matching SOL, and the points table at SCORE or MIDSCORE.
"""
import re, sys, os, zipfile, subprocess, html
from xml.etree import ElementTree as ET
SRC, OUT = sys.argv[1], sys.argv[2]
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
BR = {'irgen': ('Иргэний эрх зүй', 'irgen'), 'eruu': ('Эрүүгийн эрх зүй', 'eruu'), 'zah': ('Захиргааны эрх зүй', 'zahirgaa')}
ORDER = {'zah': 1, 'irgen': 2, 'eruu': 3}
PAGES = {2023: 'https://www.mglbar.mn/a/4680', 2024: 'https://www.mglbar.mn/a/5011', 2025: 'https://www.mglbar.mn/a/5348', 2026: 'https://www.mglbar.mn/a/5746'}
URLS = {}
for line in open(os.path.join(SRC, 'urls.tsv'), encoding='utf-8'):
    k, u = line.rstrip('\n').split('\t'); URLS[k] = u
SCORE = re.compile(r'ОНООНЫ ХУВААРИЛАЛТ|Онооны хуваарилалт|ОНООНЫ\s+ХУВААРИЛАЛТ', re.I)
END = re.compile(r'[.:;?!»”")]$')
ITEM = re.compile(r'^(\d+(\.\d+)*[.)]\s|[а-яөү][.)]\s|[IVX]+\.\s|[-–•*]\s|Асуулт|Бодолт|Шийдэл|Бодлогын|БОДОЛТ)')

def reflow(lines):
    paras, cur = [], ''
    for ln in lines:
        s = ln.strip()
        if not s or re.fullmatch(r'\d{1,3}', s):  # blank or page number
            if not s and cur: paras.append(cur); cur = ''
            continue
        if cur and (END.search(cur) or ITEM.match(s) or s.isupper()) :
            paras.append(cur); cur = s
        elif cur and cur.isupper() and not s.isupper():
            paras.append(cur); cur = s
        else:
            cur = (cur + ' ' + s) if cur else s
    if cur: paras.append(cur)
    out = []
    for p in paras:
        p = re.sub(r'\s+', ' ', p)
        if p.isupper() and len(p) < 120: p = '### ' + p
        elif re.match(r'^(Асуулт|Бодолт|Шийдэл|Бодлогын өгөгдөл|Бодлогын асуулт)\s*\d*\s*[:.]?\s*$', p): p = '### ' + p.rstrip(':. ')
        elif re.match(r'^[-–•]\s', p): p = '- ' + p[2:]
        out.append(p)
    return '\n\n'.join(out)

SOL = re.compile(r'^\s*(БОДОЛТЫН ҮЛГЭРЧЛЭЛ|БОДОЛТ|Бодолт:?|Бодолтын шийдэл:?|Шийдэл:?|Б\. Бодлогын дэлгэрэнгүй шийдэл:?|Асуулт 1\. 17 төгрөгийг.*)\s*$', re.M)
MIDSCORE = re.compile(r'^\s*А\. Шалгах үзүүлэлт ба оноо хуваарилалт:?\s*$', re.M)

def block(tbl):
    tbl = '\n'.join(l.rstrip() for l in tbl.replace('\f', '\n').splitlines())
    tbl = re.sub(r'\n{3,}', '\n\n', tbl).strip('\n')
    import textwrap
    return '```text\n' + textwrap.dedent(tbl) + '\n```'

def assemble(problem, solution, score):
    return '## Бодлого\n\n' + problem.strip() + '\n\n## Бодолт\n\n' + solution.strip() + '\n\n## Онооны хуваарилалт\n\n' + score.strip()

def pdf_md(path):
    raw = subprocess.run(['pdftotext', path, '-'], capture_output=True, text=True).stdout
    lay = subprocess.run(['pdftotext', '-layout', path, '-'], capture_output=True, text=True).stdout
    mid = MIDSCORE.search(raw)
    sol = SOL.search(raw)
    if mid:  # points table printed between the questions and the solution
        problem = raw[:mid.start()]
        ml = MIDSCORE.search(lay); ms = SOL.search(lay)
        score = block(lay[ml.end():ms.start()])
        solution = raw[sol.end():]
    else:
        problem = raw[:sol.start()]
        m = SCORE.search(raw, sol.end()); ml = SCORE.search(lay)
        solution = raw[sol.end():m.start()] if m else raw[sol.end():]
        score = block(lay[ml.end():]) if ml else ''
    keep = sol.group(0).strip() if sol.group(0).strip().startswith('Асуулт') else ''
    return assemble(reflow(problem.splitlines()), reflow((keep + '\n' + solution).splitlines()), score)

def text_of(el):
    parts = []
    for n in el.iter():
        if n.tag == W + 't': parts.append(n.text or '')
        elif n.tag == W + 'tab': parts.append(' ')
        elif n.tag == W + 'br': parts.append(' ')
    return re.sub(r'\s+', ' ', ''.join(parts)).strip()

def docx_md(path):
    root = ET.fromstring(zipfile.ZipFile(path).read('word/document.xml'))
    body = root.find(W + 'body'); out = []
    for el in body:
        if el.tag == W + 'p':
            t = text_of(el)
            if not t: continue
            num = el.find(f'{W}pPr/{W}numPr') is not None
            if SCORE.search(t) and len(t) < 40: out.append('@@SCORE@@'); continue
            if not any(x == '@@SOL@@' for x in out) and SOL.match(t):
                out.append('@@SOL@@')
                if t.startswith('Асуулт'): out.append('### ' + t)
                continue
            if t.isupper() and len(t) < 120: out.append('### ' + t)
            elif re.match(r'^(Асуулт|Бодолт|Шийдэл|Бодлогын өгөгдөл|Бодлогын асуулт)\s*\d*\s*[:.]?\s*$', t): out.append('### ' + t.rstrip(':. '))
            else: out.append(('- ' if num else '') + t)
        elif el.tag == W + 'tbl':
            rows = []
            for tr in el.iter(W + 'tr'):
                cells = []
                for tc in tr.findall(W + 'tc'):
                    ps = [text_of(p) for p in tc.iter(W + 'p')]
                    cells.append('<br>'.join(p for p in ps if p).replace('|', '\\|'))
                rows.append(cells)
            if not rows: continue
            n = max(len(r) for r in rows)
            rows = [r + [''] * (n - len(r)) for r in rows]
            t = ['| ' + ' | '.join(rows[0]) + ' |', '|' + '---|' * n] + ['| ' + ' | '.join(r) + ' |' for r in rows[1:]]
            out.append('\n'.join(t))
    i, j = out.index('@@SOL@@'), out.index('@@SCORE@@')
    return assemble('\n\n'.join(out[:i]), '\n\n'.join(out[i+1:j]), '\n\n'.join(out[j+1:]))

index = []
for f in sorted(os.listdir(SRC)):
    m = re.match(r'(\d{4})_(irgen|eruu|zah)\.(pdf|docx)$', f)
    if not m: continue
    year, br, ext = int(m[1]), m[2], m[3]
    name, slug = BR[br]
    md = pdf_md(os.path.join(SRC, f)) if ext == 'pdf' else docx_md(os.path.join(SRC, f))
    d = os.path.join(OUT, str(year)); os.makedirs(os.path.join(d, 'source'), exist_ok=True)
    fn = f'{ORDER[br]}-{slug}.md'
    src_name = f'{ORDER[br]}-{slug}.{ext}'
    subprocess.run(['cp', os.path.join(SRC, f), os.path.join(d, 'source', src_name)])
    head = (f'# {year} оны хуульчийн мэргэжлийн шалгалт — {name}н бодлого\n\n'
            f'> Албан ёсны эх сурвалж: Монголын Хуульчдын Холбоо, [{PAGES[year]}]({PAGES[year]})  \n'
            f'> Эх файл: [{URLS[f]}]({URLS[f].replace(" ", "%20")}) · хуулбар: [`source/{src_name}`](source/{src_name})  \n'
            f'> Доорх текстийг эх файлаас автоматаар хөрвүүлсэн. Зөрүү гарвал эх файлыг баримтална.\n\n')
    open(os.path.join(d, fn), 'w', encoding='utf-8').write(head + md.strip() + '\n')
    index.append((year, ORDER[br], name, f'{year}/{fn}', f'{year}/source/{src_name}'))
    print(year, br, len(md))
