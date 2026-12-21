"""Builds the home page as the landing alone, without the product inside it (about a tenth of the size):
  lean.html     <- index.html   served as golfimbul.com/      (build-dist.js puts it there)
  lean-es.html  <- es.html      served as golfimbul.com/es
The product itself (index.html) is served as golfimbul.com/app. Run by build_staging.py on every build.
Taken from the source page: the head, the landing's styles and markup, and the few scripts the landing needs.
A signed-in golfer, or any link meant for the product (sign-in, shared round, password reset, a payment coming back), is sent on to /app."""
import io, os, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD = "try{if(localStorage.getItem('app-user')||/[?&#](login|signup|gsimport|gsauth|gslinked|r=)/.test(location.search+location.hash))document.documentElement.classList.add('nolanding');"
NEW = ("try{var q0=location.search.replace(/^\\?/,'').split('&').filter(function(p){return p&&!/^(lang|v|fbclid|gclid|utm_[a-z]+)=/.test(p);}),h0=location.hash;"
       "if(localStorage.getItem('app-user')||q0.length||(h0&&!/^#l-[a-z]+$/.test(h0))){location.replace('/app'+location.search+location.hash);}")
WANT = ['"Which golfer is in control?"', 'Botón de arrepentimiento (Argentina', '"Is Golfimbul right for you?"', 'Funnel counters', 'first-golfers offer']


def make(src, dst):
    s = io.open(os.path.join(root, src), encoding='utf-8').read()
    head = s[:s.index('</head>')]
    assert head.count(OLD) == 1, 'build_landing: the first-paint script changed in ' + src
    head = head.replace(OLD, NEW)
    i = s.index('<div id="landing"'); j = s.index('<div id="loginOverlay"', i)
    land = s[i:j]
    styles = [m.group(0) for m in re.finditer(r'<style[^>]*>.*?</style>', s[s.index('</head>'):], re.S) if '#landing{' in m.group(0)]
    assert len(styles) == 1, len(styles)
    scripts = [m.group(0) for m in re.finditer(r'<script>(.*?)</script>', s, re.S) if any(w in m.group(1)[:400] for w in WANT)]
    assert len(scripts) == len(WANT), (src, len(scripts))
    a = s.index('function landing(){'); b = s.index('return true;}', a) + len('return true;}')
    fn = s[a:b]
    k1 = fn.index("L.querySelectorAll('[data-go]')"); k2 = fn.index("try{var nv=L.querySelector('.lnav')")
    fn = fn[:k1] + "L.querySelectorAll('[data-go]').forEach(function(b){b.onclick=function(){location.href='/app?'+(b.getAttribute('data-go')==='up'?'signup':'login');};});\n   " + fn[k2:]
    init = '<script>/* the landing on its own: language, menu, scrolling, the buttons into the product */\n(function(){var ov=null,paintLogin=function(){};\n' + fn + '\nlanding();})();</script>'
    out = head + '</head>\n<body>\n' + styles[0] + '\n' + land + '\n' + '\n'.join(scripts) + '\n' + init + '\n</body></html>\n'
    io.open(os.path.join(root, dst), 'w', encoding='utf-8').write(out)
    return len(out) // 1024


print('home pages: lean.html', make('index.html', 'lean.html'), 'KB · lean-es.html', make('es.html', 'lean-es.html'), 'KB')
