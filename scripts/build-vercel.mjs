// Vercel 用ビルド: Build Output API (v3) で .vercel/output を作る。
//   .vercel/output/static                ← public/ をそのまま配信
//   .vercel/output/functions/index.func  ← Hono アプリ全体（esbuild で1ファイルに束ねる）
import { build } from 'esbuild'
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, '.vercel/output')
const fn = join(out, 'functions/index.func')
const local = process.env.VERCEL_LOCAL_TEST === '1' // 手元の動作確認用: 本物のsqliteで動かす

rmSync(out, { recursive: true, force: true })
mkdirSync(fn, { recursive: true })

const plugin = {
  name: 'protanyx',
  setup(b) {
    b.onResolve({ filter: /\?raw$/ }, a => ({ path: resolve(a.resolveDir, a.path.replace(/\?raw$/, '')), namespace: 'raw' }))
    b.onLoad({ filter: /.*/, namespace: 'raw' }, a => ({ contents: readFileSync(a.path, 'utf8'), loader: 'text' }))
    b.onResolve({ filter: /^virtual:(migrations|seed)$/ }, a => ({ path: a.path.replace('virtual:', ''), namespace: 'virtual' }))
    b.onLoad({ filter: /^migrations$/, namespace: 'virtual' }, () => {
      const dir = join(root, 'migrations'), m = {}
      for (const f of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) m[f] = readFileSync(join(dir, f), 'utf8')
      return { contents: 'export default ' + JSON.stringify(m), loader: 'js' }
    })
    b.onLoad({ filter: /^seed$/, namespace: 'virtual' }, () => {
      // seed.mjs は最後に console.log するだけの作り。関数に包んで、呼ばれた時点の日付で作る
      let s = readFileSync(join(root, 'scripts/seed.mjs'), 'utf8')
      const imp = s.match(/^import .*$/gm) || []
      s = s.replace(/^import .*$/gm, '').replace(/console\.log\(out\.join\('\\n'\)\)\s*$/, 'return out.join("\\n")')
      return { contents: imp.join('\n') + '\nexport default function seed(){\n' + s + '\n}', loader: 'js', resolveDir: root }
    })
    if (local) b.onResolve({ filter: /^@libsql\/client\/web$/ }, () => ({ path: '@libsql/client', external: true }))
  },
}

await build({
  entryPoints: [join(root, 'src/vercel/handler.ts')],
  outfile: join(fn, 'index.mjs'),
  bundle: true, platform: 'node', format: 'esm', target: 'node22', minify: false, legalComments: 'none',
  jsx: 'automatic', jsxImportSource: 'hono/jsx',
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  plugins: [plugin], logLevel: 'info',
})
writeFileSync(join(fn, 'package.json'), JSON.stringify({ type: 'module' }))
writeFileSync(join(fn, '.vc-config.json'), JSON.stringify({
  runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: true,
}, null, 2))
if (existsSync(join(root, 'public'))) cpSync(join(root, 'public'), join(out, 'static'), { recursive: true })
await import('node:child_process').then(({ execFileSync }) => execFileSync('node', [join(root, 'scripts/minify.mjs'), join(out, 'static/static/v')], { stdio: 'inherit' }))
// 定期実行（任意）。ビルド時の環境変数 PUSH_SCHEDULE（cron式）を入れたときだけ、/api/cron/tick を呼ぶ設定を足す。
//   Hobby：Schedules（ベータ）で15分おきまで（例 */15 * * * *）。Pro：1分おきまで。未指定なら何も足さない（いまの公開を壊さない）。
//   呼び出しには、環境変数 CRON_SECRET が Authorization: Bearer で自動的に付く。
const sched = String(process.env.PUSH_SCHEDULE || '').trim()
if (sched && !/^[0-9*\/,-]+( [0-9*\/,-]+){4}$/.test(sched)) { console.error('PUSH_SCHEDULE の形が正しくありません（例: */15 * * * *）'); process.exit(1) }
writeFileSync(join(out, 'config.json'), JSON.stringify({
  version: 3,
  ...(sched ? { schedules: { 'protanyx-tick': { schedule: sched, path: '/api/cron/tick', requestMethod: 'GET' } } } : {}),
  routes: [
    { src: '/static/(.*)', headers: { 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=0, must-revalidate' }, continue: true },
    { src: '/static/v/fonts/(.*)', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { handle: 'filesystem' },
    { src: '/(.*)', dest: '/index' },
  ],
}, null, 2))
console.log('vercel output ready:', out)
