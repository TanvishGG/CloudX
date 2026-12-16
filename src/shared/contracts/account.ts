export type Account = { id: string; email: string; name: string; linked: boolean }
export type AuthState = { user: Account | null; google: boolean; smtp: boolean }
