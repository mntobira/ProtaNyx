// ログイン画面でだけ読み込む Firebase の最小バンドル（app + auth のみ）。ここから window.QFB を公開する。
// 端末にログイン状態を残さない（inMemory）。サーバーのセッションだけが残る。
import { initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, inMemoryPersistence, setPersistence } from 'firebase/auth'

let auth = null
// スマホのブラウザは、ボタンを押してすぐでないと別画面を開かせない。そのため準備は先に済ませておく
const prepare = cfg => {
  if (auth) return
  auth = getAuth(initializeApp(cfg)); auth.languageCode = 'ja'
  setPersistence(auth, inMemoryPersistence).catch(() => {})
}
window.QFB = {
  prepare,
  /** Googleのポップアップでログインし、Firebaseの ID トークンを返す。失敗時は { error: コード } */
  async login(cfg) {
    try {
      prepare(cfg)
      const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' })
      const r = await signInWithPopup(auth, p) // ここより前で await しない
      const token = await r.user.getIdToken()
      await signOut(auth).catch(() => {})
      return { token }
    } catch (e) { return { error: String((e && e.code) || 'unknown') } }
  },
}
