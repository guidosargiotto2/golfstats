/* Vercel build step (vercel.json: buildCommand). Lays the site out in dist/:
     /      <- lean.html      the landing alone
     /es    <- lean-es.html   the landing alone, in Spanish
     /app   <- index.html     the product
   Everything else is copied as it is. The functions in /api stay at the root, outside dist. Nothing here changes the source files. */
const fs = require('fs'), path = require('path');
const root = __dirname, dist = path.join(root, 'dist');
const SKIP = new Set(['api', 'design', 'dist', 'node_modules', 'package.json', 'package-lock.json', 'vercel.json', 'build-dist.js', 'lean.html', 'lean-es.html', 'index.html', 'es.html']);
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);
for (const name of fs.readdirSync(root)) {
  if (name.startsWith('.') || SKIP.has(name) || /\.xlsx$/.test(name)) continue;
  fs.cpSync(path.join(root, name), path.join(dist, name), { recursive: true });
}
for (const need of ['lean.html', 'lean-es.html', 'index.html']) if (!fs.existsSync(path.join(root, need))) { console.error('build-dist: missing ' + need); process.exit(1); }
fs.copyFileSync(path.join(root, 'lean.html'), path.join(dist, 'index.html'));
fs.copyFileSync(path.join(root, 'lean-es.html'), path.join(dist, 'es.html'));
fs.copyFileSync(path.join(root, 'index.html'), path.join(dist, 'app.html'));
const kb = f => Math.round(fs.statSync(path.join(dist, f)).size / 1024) + ' KB';
console.log('dist: / ' + kb('index.html') + ' · /es ' + kb('es.html') + ' · /app ' + kb('app.html') + ' · ' + fs.readdirSync(dist).length + ' entries');
