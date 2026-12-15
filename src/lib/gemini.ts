// Gemini API（サーバー側のみ。キーは secret `GEMINI_API_KEY`。未設定なら no_key を返す）
// モデル名は環境変数 GEMINI_MODEL の1か所で差し替える。単価は公式の料金ページで確認すること。
export const geminiReady = (env: any) => !!env.GEMINI_API_KEY
export const GEMINI_DEFAULT_MODEL = 'gemini-flash-lite-latest'
// 混雑（503）や応答なしのときに切り替える軽いモデル。待ち時間は TIMEOUT_MS で打ち切る
const FALLBACK_MODEL = 'gemini-flash-lite-latest', TIMEOUT_MS = 15000
type R<T> = { ok: true; value: T } | { ok: false; error: string }

async function once(env: any, model: string, prompt: string, gen: Record<string, unknown>): Promise<R<string>> {
  const base = env.GEMINI_BASE || 'https://generativelanguage.googleapis.com'
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    const r = await fetch(`${base}/v1beta/models/${model}:generateContent`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt.slice(0, 60000) }] }], generationConfig: { temperature: 0.3, ...gen } }),
    })
    if (!r.ok) return { ok: false, error: r.status === 429 ? 'rate' : r.status === 401 || r.status === 403 ? 'auth' : 'upstream' }
    const j: any = await r.json()
    const text = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || '').join('').trim()
    return text ? { ok: true, value: text } : { ok: false, error: 'empty' }
  } catch (e: any) { return { ok: false, error: e?.name === 'AbortError' ? 'timeout' : 'network' } }
  finally { clearTimeout(timer) }
}
async function call(env: any, prompt: string, gen: Record<string, unknown>): Promise<R<string>> {
  if (!env.GEMINI_API_KEY) return { ok: false, error: 'no_key' }
  const model = env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL
  const r = await once(env, model, prompt, gen)
  // 混雑・時間切れ・通信エラーのときだけ、軽いモデルで1回やり直す
  if (!r.ok && ['upstream', 'timeout', 'network', 'rate'].includes(r.error) && model !== FALLBACK_MODEL) return once(env, FALLBACK_MODEL, prompt, gen)
  return r
}
export async function askGemini(env: any, prompt: string, opt: { max?: number } = {}): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const r = await call(env, prompt, { maxOutputTokens: opt.max || 1500 })
  return r.ok ? { ok: true, text: r.value } : r
}
// 構造化出力（JSONスキーマ指定）。schema は Gemini の responseSchema 形式（型は大文字: OBJECT / STRING / ARRAY）
export async function askJson<T = any>(env: any, prompt: string, schema: unknown, max = 900): Promise<R<T>> {
  const r = await call(env, prompt, { maxOutputTokens: max, responseMimeType: 'application/json', responseSchema: schema })
  if (!r.ok) return r
  try { return { ok: true, value: JSON.parse(r.value) as T } } catch { return { ok: false, error: 'format' } }
}
