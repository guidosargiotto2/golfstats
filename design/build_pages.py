"""Builds the support pages in two languages, each on its own URL (run by build_staging.py):
  Help, Privacy, Terms, Refunds  <- design/pages/<name>.html, which holds both texts (<div lang="en"> and <div lang="es">). EDIT THOSE, not the files in the root.
  About                          <- about.html (English, with data-l="EN|ES" on each text); the Spanish page is written from it.
English: /help /privacy /terms /refund /about    Spanish: /ayuda /privacidad /terminos /reembolsos /sobre-nosotros"""
import io, os, re, html
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://golfimbul.com'
R = lambda p: io.open(os.path.join(root, p), encoding='utf-8').read()
W = lambda p, s: io.open(os.path.join(root, p), 'w', encoding='utf-8').write(s)
PAGES = {
 'help': ('ayuda', 'Ayuda de Golfimbul: cargar vueltas, gráficos de control, importar', 'Cómo cargar una vuelta en cinco minutos, leer los gráficos de control, importar desde Garmin y conectar con tu coach.'),
 'privacy': ('privacidad', 'Política de privacidad — Golfimbul', 'Qué datos guarda Golfimbul, para qué los usa, y cómo descargarlos o borrarlos.'),
 'terms': ('terminos', 'Términos y condiciones — Golfimbul', 'Las condiciones de uso de Golfimbul.'),
 'refund': ('reembolsos', 'Política de reembolsos — Golfimbul', 'Cómo funcionan los reembolsos y las cancelaciones de las suscripciones de Golfimbul.'),
 'about': ('sobre-nosotros', 'Sobre Golfimbul: tu golf manejado como un proceso', 'Quién hace Golfimbul y por qué: control de procesos aplicado al juego de un golfista amateur, para distinguir un cambio real de un buen día. Misión, visión y valores.'),
}
LINKS = [('/' + en, '/' + v[0]) for en, v in PAGES.items()] + [('/what-is-strokes-gained', '/que-es-strokes-gained'), ('/tiger-5-golf', '/tiger-5-en-golf'), ('/control-charts-golf', '/graficos-de-control-golf'),
         ('/process-driven-golf', '/golf-guiado-por-procesos'), ('/how-golfimbul-works', '/como-funciona-golfimbul'), ('/guides', '/guias')]
ATTRS = r'(?:[^>"]|"[^"]*")*?'


def alternates(en, es):
    return ('<link rel="alternate" hreflang="en" href="%s/%s"><link rel="alternate" hreflang="es" href="%s/%s"><link rel="alternate" hreflang="x-default" href="%s/%s">' % (SITE, en, SITE, es, SITE, en))


def with_alt(s, en, es):
    s = re.sub(r'<link rel="alternate" hreflang="[^"]*" href="[^"]*">', '', s)
    assert s.count('<link rel="icon"') >= 1, 'no icon link in ' + en
    return s.replace('<link rel="icon"', alternates(en, es) + '<link rel="icon"', 1)


def spanish(s, en, es, title, desc):
    s = s.replace('<html lang="en">', '<html lang="es">', 1)
    s = re.sub(r'<title>[^<]*</title>', '<title>' + html.escape(title, quote=False) + '</title>', s, count=1)
    for pat in (r'(<meta name="description" content=")[^"]*(">)', r'(<meta property="og:description" content=")[^"]*(">)'):
        s = re.sub(pat, lambda m: m.group(1) + html.escape(desc) + m.group(2), s, count=1)
    s = re.sub(r'(<meta property="og:title" content=")[^"]*(">)', lambda m: m.group(1) + html.escape(title) + m.group(2), s, count=1)
    s = s.replace('href="%s/%s"' % (SITE, en) + '><meta', 'href="%s/%s"' % (SITE, es) + '><meta')            # canonical
    s = re.sub(r'<link rel="canonical" href="[^"]*">', '<link rel="canonical" href="%s/%s">' % (SITE, es), s, count=1)
    s = re.sub(r'(<meta property="og:url" content=")[^"]*(">)', lambda m: m.group(1) + SITE + '/' + es + m.group(2), s, count=1)
    # every data-l text holds its Spanish in the HTML itself
    def to_es(m):
        parts = html.unescape(m.group(3)).split('|')
        return m.group(0) if len(parts) < 2 else m.group(1) + html.escape(parts[1], quote=False) + m.group(4)
    s = re.sub(r'(<([a-zA-Z0-9]+)\b' + ATTRS + r'\sdata-l="([^"]*)"' + ATTRS + r'>)[^<]*(</\2>)', to_es, s)
    for a, b in LINKS:
        s = s.replace('href="' + a + '"', 'href="' + b + '"')
    return s


for en, (es, title, desc) in PAGES.items():
    if en == 'about':
        src = with_alt(R('about.html'), en, es)
        W('about.html', src)
        W(es + '.html', spanish(src, en, es, title, desc))
        continue
    src = R('design/pages/' + en + '.html')
    i, j, k = src.index('<div lang="en">'), src.index('<div lang="es">'), src.index('</main>')
    assert i < j < k, en
    base = with_alt(src, en, es)
    i, j, k = base.index('<div lang="en">'), base.index('<div lang="es">'), base.index('</main>')
    note = '<!-- built by design/build_pages.py from design/pages/%s.html: edit that file -->' % en
    put = lambda t: re.sub(r'(<head>)', lambda m: m.group(1) + note, t, count=1)   # after the doctype, never before it
    W(en + '.html', put(base[:j] + base[k:]))
    out = spanish(base[:i] + base[j:k] + base[k:], en, es, title, desc)
    out = re.sub(r'<script type="application/ld\+json">.*?</script>', '', out, flags=re.S)   # the question markup is in English
    W(es + '.html', put(out))
print('pages:', ', '.join(v[0] for v in PAGES.values()))
