"""Stamps the build: writes the moment of this build into index.html (window.__BUILD) and into version.txt.
Run from the repo root, after copying the new index.html and before build_staging.py:  python design/stamp.py"""
import io, os, datetime
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
v = (datetime.datetime.utcnow() - datetime.timedelta(hours=3)).strftime('%Y-%m-%d %H:%M:%S')
p = os.path.join(root, 'index.html')
s = io.open(p, encoding='utf-8').read()
assert s.count("window.__BUILD='__BUILD__'") == 1, 'build placeholder missing'
io.open(p, 'w', encoding='utf-8').write(s.replace("window.__BUILD='__BUILD__'", "window.__BUILD='" + v + "'"))
io.open(os.path.join(root, 'version.txt'), 'w', encoding='utf-8').write(v)
print('build', v)
