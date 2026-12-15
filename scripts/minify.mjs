// 配信用の圧縮: 指定フォルダの .js / .css をその場で最小化する（ソースの public/ は触らない）。
// 使い方: node scripts/minify.mjs dist/static/v
import { transform } from 'esbuild'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const dir = resolve(process.argv[2] || 'dist/static/v')
let before = 0, after = 0
for (const f of readdirSync(dir)) {
  const loader = f.endsWith('.js') ? 'js' : f.endsWith('.css') ? 'css' : ''
  if (!loader) continue
  const p = join(dir, f), src = readFileSync(p, 'utf8')
  // 古典スクリプト（IIFE）のまま。トップレベルの名前は変えない
  const out = await transform(src, { loader, minify: true, target: loader === 'js' ? 'es2020' : 'chrome90', legalComments: 'none', charset: 'utf8' })
  writeFileSync(p, out.code)
  before += Buffer.byteLength(src); after += Buffer.byteLength(out.code)
}
console.log(`minify: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB (${dir})`)
