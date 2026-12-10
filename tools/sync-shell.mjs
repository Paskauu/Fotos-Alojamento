import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const cssAndScripts = ['styles.css', 'vendor/fflate-0.8.2.umd.js', 'vendor/jpeg-js-0.4.4.js', 'template/modelo.js', 'pptx.js', 'offline.js', 'app.js'];
const files = ['index.html', ...cssAndScripts, 'sw.js'];
const digest = (bytes, encoding) => createHash('sha256').update(bytes).digest(encoding);
const integrity = bytes => `sha256-${digest(bytes, 'base64')}`;

export function release(source) {
  assert.deepEqual(files.filter(file => !source.has(file)), []);
  let html = source.get('index.html').toString();
  const token = /(<p id="offline-status"[^>]*\bdata-versao=")[^"]+("[^>]*>)/g;
  assert.equal([...html.matchAll(token)].length, 1);
  const assets = Object.fromEntries(cssAndScripts.map(path => [path, integrity(source.get(path))]));
  const vistos = new Set();
  html = html.replace(/(<(?:link rel="stylesheet" href|script src)="([^"]+)" integrity=")[^"]+("[^>]*>)/g,
    (_, inicio, path, fim) => {
      assert.ok(Object.hasOwn(assets, path) && !vistos.has(path), `dependência inesperada ou duplicada: ${path}`);
      vistos.add(path);
      return inicio + assets[path] + fim;
    });
  assert.deepEqual([...vistos], cssAndScripts);
  const loaders = [...html.matchAll(/<script id="shell-loader">([\s\S]*?)<\/script>/g)];
  const csp = /(\bscript-src 'self' file: ')sha256-[^']+(';)/g;
  assert.equal(loaders.length, 1);
  assert.equal([...html.matchAll(csp)].length, 1);
  html = html.replace(csp, `$1${integrity(loaders[0][1])}$2`);
  const version = digest(JSON.stringify([html.replace(token, '$1PENDENTE$2'), assets]), 'hex');
  html = html.replace(token, `$1${version}$2`);
  const manifest = { 'index.html': integrity(html), ...assets };
  let sw = source.get('sw.js').toString();
  assert.match(sw, /^const VERSAO = '[^']+';\nconst ARQUIVOS = \{[^}]*\};/m);
  const entries = Object.entries(manifest).map(([path, sri]) => `  '${path}': '${sri}',`).join('\n');
  sw = sw.replace(/^const VERSAO = '[^']+';\nconst ARQUIVOS = \{[^}]*\};/m, `const VERSAO = '${version}';\nconst ARQUIVOS = {\n${entries}\n};`);
  return new Map([['index.html', Buffer.from(html)], ['sw.js', Buffer.from(sw)]]);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [root, mode] = process.argv.slice(2);
  assert.ok(root && ['--check', '--write'].includes(mode), 'node tools/sync-shell.mjs <worktree> --check|--write');
  const source = new Map(files.map(file => [file, readFileSync(join(root, file))]));
  for (const [file, bytes] of release(source)) {
    if (mode === '--write') writeFileSync(join(root, file), bytes);
    else assert.ok(source.get(file).equals(bytes), `${file} está desatualizado`);
  }
  console.log(`Shell offline ${mode === '--write' ? 'atualizado' : 'verificado'}: ${root}`);
}
