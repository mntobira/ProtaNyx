import type { Plan } from '../types'
export const PLANS: Record<Plan, { label: string; price: number; branches: number; chat: 'none' | 'limited' | 'unlimited'; chatLimit: number; app: boolean; sessions: number; short: string }> = {
  light: { label: 'ライト', price: 1980, branches: 3, chat: 'unlimited', chatLimit: 0, app: true, sessions: 0, short: 'ライト' },
  solo: { label: 'コーチング単体', price: 5000, branches: 3, chat: 'unlimited', chatLimit: 0, app: false, sessions: 1, short: '単体' },
  standard: { label: 'スタンダード', price: 4980, branches: 4, chat: 'unlimited', chatLimit: 0, app: true, sessions: 1, short: 'スタンダード' },
  premium: { label: 'プレミアム', price: 5980, branches: 5, chat: 'unlimited', chatLimit: 0, app: true, sessions: 2, short: 'プレミアム' },
}
export const isPlan = (p: unknown): p is Plan => typeof p === 'string' && p in PLANS
// 画面側はこのファイルの内容を /plans.js で受け取る（名前・料金を画面側に書き写さない）
export const plansScript = () => `window.QPLANS=${JSON.stringify(PLANS)};`
