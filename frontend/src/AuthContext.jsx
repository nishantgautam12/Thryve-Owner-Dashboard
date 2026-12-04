import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { api, unwrap } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('thryve_session') || 'null') } catch { return null }
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const expireSession = () => setSession(null)
    window.addEventListener('thryve:session-expired', expireSession)
    const token = localStorage.getItem('thryve_access_token')
    if (!token) { setLoading(false); return () => window.removeEventListener('thryve:session-expired', expireSession) }
    api.get('/auth/me').then((response) => {
      const data = unwrap(response)
      setSession(data)
      localStorage.setItem('thryve_session', JSON.stringify(data))
    }).catch(() => setSession(null)).finally(() => setLoading(false))
    return () => window.removeEventListener('thryve:session-expired', expireSession)
  }, [])

  const login = async (email, password) => {
    const response = await api.post('/auth/login', { email, password })
    const tokens = unwrap(response)
    localStorage.setItem('thryve_access_token', tokens.accessToken)
    localStorage.setItem('thryve_refresh_token', tokens.refreshToken)
    const me = await api.get('/auth/me')
    const data = unwrap(me)
    setSession(data)
    localStorage.setItem('thryve_session', JSON.stringify(data))
    return data
  }

  const logout = async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      localStorage.removeItem('thryve_access_token')
      localStorage.removeItem('thryve_refresh_token')
      localStorage.removeItem('thryve_session')
      setSession(null)
    }
  }

  const logoutAll = async () => {
    try {
      await api.post('/auth/logout-all')
    } finally {
      localStorage.removeItem('thryve_access_token')
      localStorage.removeItem('thryve_refresh_token')
      localStorage.removeItem('thryve_session')
      setSession(null)
    }
  }

  const value = useMemo(() => ({ session, loading, login, logout, logoutAll }), [session, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
