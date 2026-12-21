"""Builds es.html (served as golfimbul.com/es): the same page as index.html, with the landing written in Spanish in the HTML itself,
so search engines index the Spanish version. Run from the repo root after stamp.py:  python design/build_es.py
(build_staging.py runs it too, so every deploy refreshes it.)"""
import io, os, re, html
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = io.open(os.path.join(root, 'index.html'), encoding='utf-8').read()


def rep(s, a, b):
    assert s.count(a) == 1, ('build_es: anchor not found once', a[:60], s.count(a))
    return s.replace(a, b)


out = rep(src, '<html lang="en">', '<html lang="es">')
out = re.sub(r'<title>[^<]*</title>', '<title>Golfimbul: estadísticas de golf y strokes gained para mejorar de verdad</title>', out, count=1)
DESC = 'Cargá tu vuelta en 5 minutos. Strokes gained, Tiger 5 y gráficos de control te dicen si mejoraste o fue un buen día. Gratis hasta tu 8.ª vuelta.'
out = re.sub(r'<meta name="description" content="[^"]*">', '<meta name="description" content="' + DESC + '">', out, count=1)
out = rep(out, '<link rel="canonical" href="https://golfimbul.com/">', '<link rel="canonical" href="https://golfimbul.com/es">')
for k, v in [('og:title', 'Golfimbul: ¿mejoraste, o solo tuviste un buen día?'), ('og:description', DESC), ('og:url', 'https://golfimbul.com/es'),
             ('og:image:alt', '¿Mejoraste, o solo tuviste un buen día? Golfimbul te dice cuál.'), ('og:locale', 'es_AR'), ('og:locale:alternate', 'en_US')]:
    out = re.sub(r'<meta property="' + re.escape(k) + r'" content="[^"]*">', '<meta property="' + k + '" content="' + html.escape(v) + '">', out, count=1)
for k, v in [('twitter:title', 'Golfimbul: estadísticas de golf y strokes gained para mejorar de verdad'), ('twitter:description', DESC)]:
    out = re.sub(r'<meta name="' + re.escape(k) + r'" content="[^"]*">', '<meta name="' + k + '" content="' + html.escape(v) + '">', out, count=1)

# the landing block: every data-l / data-lh element holds its Spanish text in the HTML (data-lh keeps simple markup such as <b>)
i = out.index('<div id="landing"')
j = out.index('<div id="loginOverlay"', i)
seg = out[i:j]


def to_es(m):
    """<tag ... data-l="EN|ES" ...>plain text</tag>  ->  the same tag holding the Spanish text"""
    parts = html.unescape(m.group(3)).split('|')
    if len(parts) < 2:
        return m.group(0)
    return m.group(1) + html.escape(parts[1], quote=False) + m.group(4)


ATTRS = r'(?:[^>"]|"[^"]*")*?'   # attribute values may hold < and > (data-lh carries markup)
seg = re.sub(r'(<([a-zA-Z0-9]+)\b' + ATTRS + r'\sdata-l="([^"]*)"' + ATTRS + r'>)[^<]*(</\2>)', to_es, seg)
seg = re.sub(r'(<([a-zA-Z0-9]+)\b' + ATTRS + r'\sdata-lh="([^"]*)"' + ATTRS + r'>)(?:.*?)(</\2>)',
             lambda m: m.group(1) + html.unescape(m.group(3)).split('|')[-1] + m.group(4), seg, flags=re.S)
for en_slug, es_slug in [('/what-is-strokes-gained', '/que-es-strokes-gained'), ('/tiger-5-golf', '/tiger-5-en-golf'), ('/control-charts-golf', '/graficos-de-control-golf'), ('/process-driven-golf', '/golf-guiado-por-procesos'), ('/how-golfimbul-works', '/como-funciona-golfimbul'), ('/guides', '/guias'), ('/about', '/sobre-nosotros'), ('/help', '/ayuda'), ('/privacy', '/privacidad'), ('/terms', '/terminos'), ('/refund', '/reembolsos')]:
    seg = seg.replace('href="' + en_slug + '"', 'href="' + es_slug + '"')   # the Spanish guides
out = out[:i] + seg + out[j:]
io.open(os.path.join(root, 'es.html'), 'w', encoding='utf-8').write(out)
print('es.html', len(out) // 1024, 'KB')
