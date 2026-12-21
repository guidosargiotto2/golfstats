"""Builds lean.html: the landing page alone, without the product inside it (about a tenth of index.html).
It is a PREVIEW at golfimbul.com/lean (not indexed) until it replaces the home page. Run by build_staging.py.
Taken from index.html on every build: the head, the landing's styles and markup, and the few scripts the landing needs.
"Start free" and "I have an account" go to the full page (/?signup, /?login)."""
import io, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
s = io.open(os.path.join(root, 'index.html'), encoding='utf-8').read()
head = s[:s.index('</head>')]
# the preview always shows the landing, signed in or not
head = head.replace("document.documentElement.classList.add('nolanding');", '')
head = re.sub(r'<link rel="canonical" href="[^"]*">', '<link rel="canonical" href="https://golfimbul.com/"><meta name="robots" content="noindex">', head, count=1)
i = s.index('<div id="landing"'); j = s.index('<div id="loginOverlay"', i)
land = s[i:j]
styles = [m.group(0) for m in re.finditer(r'<style[^>]*>.*?</style>', s[s.index('</head>'):], re.S) if '#landing{' in m.group(0)]
assert len(styles) == 1, len(styles)
WANT = ['"Which golfer is in control?"', 'Botón de arrepentimiento (Argentina', '"Is Golfimbul right for you?"', 'Funnel counters', 'first-golfers offer']
scripts = []
for m in re.finditer(r'<script>(.*?)</script>', s, re.S):
    c = m.group(1)
    if any(w in c[:400] for w in WANT):
        scripts.append(m.group(0))
assert len(scripts) == len(WANT), (len(scripts), [w for w in WANT if not any(w in x[:420] for x in scripts)])
a = s.index('function landing(){'); b = s.index('return true;}', a) + len('return true;}')
fn = s[a:b]
k1 = fn.index("L.querySelectorAll('[data-go]')"); k2 = fn.index("try{var nv=L.querySelector('.lnav')")
fn = fn[:k1] + "L.querySelectorAll('[data-go]').forEach(function(b){b.onclick=function(){location.href='/?'+(b.getAttribute('data-go')==='up'?'signup':'login');};});\n   " + fn[k2:]
init = '<script>/* the landing on its own: language, menu, scrolling, the buttons into the product */\n(function(){var ov=null,paintLogin=function(){};\n' + fn + '\nlanding();})();</script>'
out = head + '</head>\n<body>\n' + styles[0] + '\n' + land + '\n' + '\n'.join(scripts) + '\n' + init + '\n</body></html>\n'
io.open(os.path.join(root, 'lean.html'), 'w', encoding='utf-8').write(out)
print('lean.html', len(out) // 1024, 'KB (index.html', len(s) // 1024, 'KB)')
