"""Genera recursos-recomendados.qmd desde data/recursos-externos.json.

Agregue o corrija enlaces en el JSON y vuelva a ejecutar:
    python scripts/build_recursos.py
Genera también en/recommended-resources.qmd.
Campos por recurso: nombre, url, tema, tipo, espanol (true/false), nota,
nota_en, nombre_en (opcional), propio (opcional: texto, texto_en, url y
url_en de un recurso del laboratorio parecido) y por_verificar (opcional,
no se muestra; sirve para marcar notas pendientes).
"""
import json, sys
from html import escape
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
from catalogo_lib import ROOT, load

e = lambda s: escape(str(s), quote=True)

TEMAS = ['Química general y laboratorio', 'Moléculas y química orgánica',
         'Estructura atómica y orbitales', 'Tablas periódicas']
TEMAS_EN = ['General chemistry and laboratory', 'Molecules and organic chemistry',
            'Atomic structure and orbitals', 'Periodic tables']
TIPOS_EN = {
    'Laboratorio virtual': 'Virtual lab', 'Diagramas de montajes': 'Setup diagrams',
    'Simulaciones': 'Simulations', 'Editor de moléculas': 'Molecule editor',
    'Animaciones 3D': '3D animations', 'Visualizador 3D': '3D viewer',
    'Tabla periódica interactiva': 'Interactive periodic table',
}

recursos = load('recursos-externos')
errores = []
for r in recursos:
    for k in ('nombre', 'url', 'tema', 'tipo', 'nota'):
        if not r.get(k):
            errores.append(f"{r.get('nombre', '?')}: falta «{k}»")
    if r.get('tema') not in TEMAS:
        errores.append(f"{r.get('nombre', '?')}: tema desconocido «{r.get('tema')}»")
    if not r.get('nota_en'):
        errores.append(f"{r.get('nombre', '?')}: falta «nota_en»")
    if r.get('propio') and not r['propio'].get('texto_en'):
        errores.append(f"{r.get('nombre', '?')}: falta «propio.texto_en»")
    if not str(r.get('url', '')).startswith(('http://', 'https://')):
        errores.append(f"{r.get('nombre', '?')}: la url debe ser absoluta")
if errores:
    print('\n'.join('ERROR: ' + x for x in errores))
    sys.exit(1)

recursos.sort(key=lambda r: (TEMAS.index(r['tema']), r['nombre'].lower()))

TXT = {
    'es': dict(
        es_si='Disponible en español', todos='Todos', tema='Tema', tipo='Tipo', idioma='Idioma',
        filtrar='Filtrar por', buscar='Buscar en la selección', ph='Nombre, tema, herramienta…',
        cuenta='{v} de {t} recursos', lab='En el laboratorio:', visitar='Visitar',
        title='Recursos recomendados',
        sub='Sitios externos para enseñar y aprender química y ciencias',
        desc='Enlaces a simulaciones, editores de moléculas, visualizadores de orbitales y tablas periódicas interactivas seleccionados por el Laboratorio MACEDONIA, UMCE.',
        intro=('Selección del laboratorio de sitios externos que pueden servir para preparar clases, '
               'explorar conceptos o practicar. Algunos se parecen a lo que ofrece este sitio; en esos casos '
               'indicamos cuál es el recurso del laboratorio equivalente. Los enlaces llevan a sitios de '
               'terceros, con sus propias condiciones de uso, idioma y disponibilidad.'),
        cierre='¿Conoces otro recurso que debería estar aquí? Escríbenos desde la página de [contacto](contacto.qmd).',
        archivo='recursos-recomendados.qmd'),
    'en': dict(
        es_si='Available in Spanish', todos='All', tema='Topic', tipo='Type', idioma='Language',
        filtrar='Filter by', buscar='Search the selection', ph='Name, topic, tool…',
        cuenta='{v} of {t} resources', lab='At the laboratory:', visitar='Visit',
        title='Recommended resources',
        sub='External sites for teaching and learning chemistry and science',
        desc='Links to simulations, molecule editors, orbital viewers and interactive periodic tables selected by the MACEDONIA Laboratory, UMCE.',
        intro=('A selection of external sites that can help you plan lessons, explore concepts or practice. '
               'Some are similar to what this site offers; in those cases we point to the equivalent '
               'laboratory resource. The links lead to third-party sites, with their own terms of use, '
               'language and availability.'),
        cierre="Know another resource that should be here? Write to us from the [contact](contact.qmd) page.",
        archivo='en/recommended-resources.qmd'),
}

def select(t, etiqueta, campo, pares):
    opts = f'<option value="">{t["todos"]}</option>' + ''.join(
        f'<option value="{e(v)}">{e(x)}</option>' for v, x in pares)
    return (f'<label>{etiqueta}<select data-filter-field="{campo}" '
            f'aria-label="{t["filtrar"]} {etiqueta}">{opts}</select></label>')

for lg, t in TXT.items():
    es = lg == 'es'
    tema_de = (lambda r: r['tema']) if es else (lambda r: TEMAS_EN[TEMAS.index(r['tema'])])
    tipo_de = (lambda r: r['tipo']) if es else (lambda r: TIPOS_EN[r['tipo']])
    registros = []
    for r in recursos:
        nombre = r['nombre'] if es else r.get('nombre_en', r['nombre'])
        nota = r['nota'] if es else r['nota_en']
        sub = f"{tema_de(r)} · {tipo_de(r)}"
        cuerpo = f"<p>{e(nota)}</p>"
        if r.get('propio'):
            pr = r['propio']
            txt = pr['texto'] if es else pr['texto_en']
            url = pr['url'] if es else pr.get('url_en', pr['url'])
            cuerpo += (f'<p class="record-source"><strong>{t["lab"]}</strong> '
                       f'<a href="{e(url)}">{e(txt)}</a></p>')
        cuerpo += (f'<p class="record-link"><a href="{e(r["url"])}" rel="noopener">'
                   f'{t["visitar"]} {e(nombre)}</a></p>')
        attrs = (f'data-tema="{e(tema_de(r))}" data-tipo="{e(tipo_de(r))}" '
                 f'data-espanol="{"si" if r.get("espanol") else "no"}"')
        badge = f' · {t["es_si"]}' if r.get('espanol') else ''
        registros.append(
            f'<article class="catalog-record" data-record {attrs}>'
            f'<h2>{e(nombre)}</h2><p class="record-sub">{e(sub)}{badge}</p>{cuerpo}</article>')
    tipos = sorted({tipo_de(r) for r in recursos})
    filtro_es = (f'<label>{t["idioma"]}<select data-filter-field="espanol" aria-label="{t["filtrar"]} {t["idioma"]}">'
                 f'<option value="">{t["todos"]}</option>'
                 f'<option value="si">{t["es_si"]}</option></select></label>')
    partes = [
        '---', f'title: "{t["title"]}"', f'subtitle: "{t["sub"]}"', f'description: "{t["desc"]}"', '---', '',
        t['intro'], '',
        f'<div data-catalog data-count-text="{t["cuenta"]}">',
        '<div class="catalog-filters">',
        f'<label>{t["buscar"]}<input type="search" placeholder="{t["ph"]}" data-filter-text aria-label="{t["buscar"]}"></label>',
        select(t, t['tema'], 'tema', [(x, x) for x in (TEMAS if es else TEMAS_EN)]),
        select(t, t['tipo'], 'tipo', [(x, x) for x in tipos]),
        filtro_es,
        '</div>',
        '<p class="catalog-count" role="status" aria-live="polite" data-count></p>',
        '<div class="catalog-records">',
        *registros,
        '</div>', '</div>', '', t['cierre'], '',
    ]
    (ROOT / t['archivo']).write_text('\n'.join(partes), encoding='utf8')
    print(f"{t['archivo']}: {len(recursos)} recursos")
