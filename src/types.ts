export type Plan = 'light' | 'solo' | 'standard' | 'premium'
export type User = {
  id: number; role: 'coach' | 'client'; email: string; name: string; pass_hash: string
  plan: Plan; coach_id: number | null; handle: string | null; goal: string | null; onboarded: number
  profile: string | null; next_session_at: string | null; meet_url: string | null; session_note: string | null
  last_seen_at: string | null; created_at: string
  google_sub?: string | null; contract_status?: string; contract_email?: string | null
  cal_token?: string | null; share_goal?: number; goal_due?: string | null; share_asked?: number; league?: number
}
export type Bindings = { DB: any; SESSION_SECRET: string; DEMO_MODE?: string; PUBLIC_URL?: string; SETUP_KEY?: string; GEMINI_API_KEY?: string; GEMINI_MODEL?: string; GEMINI_BASE?: string; VAPID_PUBLIC?: string; VAPID_PRIVATE_JWK?: string; VAPID_SUBJECT?: string; CRON_SECRET?: string; FIREBASE_API_KEY?: string; FIREBASE_AUTH_DOMAIN?: string; FIREBASE_PROJECT_ID?: string; FIREBASE_APP_ID?: string; COACH_GOOGLE_EMAIL?: string }
export type Env = { Bindings: Bindings; Variables: { user: User } }
