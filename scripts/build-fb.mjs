// Firebase の最小バンドルを public/static/v/fb.js に作る（ログイン画面で遅延読み込み）。
// 使い方: npm run build:fb  （firebase のバージョンを上げたときだけ実行して、出力をコミットする）
import { build } from 'esbuild'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { statSync } from 'node:fs'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outfile = join(root, 'public/static/v/fb.js')
await build({
  entryPoints: [join(root, 'src/client/fb-entry.js')], outfile, bundle: true, format: 'iife', platform: 'browser', target: 'es2020',
  minify: true, legalComments: 'none', charset: 'utf8', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'warning',
})
console.log(`fb.js: ${(statSync(outfile).size / 1024).toFixed(0)} KB`)
