"""Gera src/lib/i18n/en.ts e es.ts a partir de scripts/i18n/table.txt (pt ¦ en ¦ es)."""
import json, pathlib
root = pathlib.Path(__file__).resolve().parents[2]
en, es = {}, {}
for n, line in enumerate((root / 'scripts/i18n/table.txt').read_text().splitlines(), 1):
    if not line.strip() or line.startswith('#'): continue
    parts = [p.strip() for p in line.split('¦')]
    assert len(parts) == 3 and all(parts), f'linha {n}: {line!r}'
    pt, e, s = parts
    if pt in en and (en[pt] != e or es[pt] != s): raise SystemExit(f'duplicado com tradução diferente: {pt!r} (linha {n})')
    en[pt], es[pt] = e, s
for lang, d in (('en', en), ('es', es)):
    body = ',\n'.join(f'  {json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}' for k, v in sorted(d.items()))
    (root / f'src/lib/i18n/{lang}.ts').write_text(
        f"// Gerado por scripts/i18n/build.py a partir de scripts/i18n/table.txt — não edite à mão.\n"
        f"export {{ {lang}Rules }} from './rules';\nexport const {lang}: Record<string, string> = {{\n{body},\n}};\n")
print(len(en), 'textos')
