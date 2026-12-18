const fs = require('node:fs');
const vm = require('node:vm');

const files = [
  'server.js',
  'public/profesional.js',
  'lib/desempaque-360.js',
  'tests/desempaque-360.test.js',
];

for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  new vm.Script(source, { filename: file });
  process.stdout.write('OK sintaxis: ' + file + '\n');
}

const html = fs.readFileSync('public/index.html', 'utf8');
const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
let inlineCount = 0;
for (const [index, match] of blocks.entries()) {
  const attributes = match[1] || '';
  const source = match[2] || '';
  if (/\bsrc\s*=/.test(attributes) || !source.trim()) continue;
  new vm.Script(source, { filename: 'public/index.html:inline-script-' + (index + 1) });
  inlineCount++;
}
if (!inlineCount) throw new Error('No se encontró ningún script inline para validar.');
process.stdout.write('OK sintaxis: ' + inlineCount + ' script(s) inline de public/index.html\n');
const desempaqueHtml = fs.readFileSync('public/desempaque-360.html', 'utf8');
const desempaqueBlocks = [...desempaqueHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
let desempaqueInlineCount = 0;
for (const [index, match] of desempaqueBlocks.entries()) {
  const attributes = match[1] || '';
  const source = match[2] || '';
  if (/\bsrc\s*=/.test(attributes) || !source.trim()) continue;
  new vm.Script(source, { filename: 'public/desempaque-360.html:inline-script-' + (index + 1) });
  desempaqueInlineCount++;
}
if (!desempaqueInlineCount) throw new Error('No se encontró el script inline de DESEMPAQUE 360.');
process.stdout.write('OK sintaxis: ' + desempaqueInlineCount + ' script(s) inline de public/desempaque-360.html\n');

