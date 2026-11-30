const NICKNAME_KEY = 'snake:nickname'

export interface Session {
  token: string
  playerId: string
}

export function loadNickname(): string {
  try {
    return localStorage.getItem(NICKNAME_KEY) || ''
  } catch {
    return ''
  }
}

export function saveNickname(nickname: string): void {
  try {
    localStorage.setItem(NICKNAME_KEY, nickname)
  } catch {
    // 隐私模式下忽略
  }
}

function sessionKey(code: string): string {
  return `snake:session:${code}`
}

export function saveSession(code: string, session: Session): void {
  try {
    sessionStorage.setItem(sessionKey(code), JSON.stringify(session))
  } catch {
    // 忽略
  }
}

export function loadSession(code: string): Session | null {
  try {
    const raw = sessionStorage.getItem(sessionKey(code))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Session
    return parsed?.token && parsed?.playerId ? parsed : null
  } catch {
    return null
  }
}

export function clearSession(code: string): void {
  try {
    sessionStorage.removeItem(sessionKey(code))
  } catch {
    // 忽略
  }
}
