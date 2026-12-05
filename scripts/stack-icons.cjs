// Builds lib/dive/stack-icons.json: the single path of each Simple Icons mark in public/logos, keyed by file name.
// Dive.jsx draws them inline in About's tool list, and the engine reads those paths to put the logos in the bubbles.
// Run after adding or replacing a logo: node scripts/stack-icons.cjs
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'public', 'logos');
const out = {};
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.svg')).sort()) {
  const svg = fs.readFileSync(path.join(dir, file), 'utf8');
  const paths = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
  if (paths.length !== 1 || !/viewBox="0 0 24 24"/.test(svg)) { console.warn('skipped ' + file + ': expected one path on a 24 x 24 view box'); continue; }
  out[file.replace(/\.svg$/, '')] = paths[0];
}
fs.writeFileSync(path.join(__dirname, '..', 'lib', 'dive', 'stack-icons.json'), JSON.stringify(out, null, 2) + '\n');
console.log('wrote ' + Object.keys(out).length + ' icons');
