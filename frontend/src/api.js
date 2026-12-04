import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1'

export const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
})

let refreshRequest

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('thryve_access_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config
    const isAuthRequest = /\/auth\/(login|refresh)$/.test(config?.url || '')
    if (error.response?.status !== 401 || !config || config._retry || isAuthRequest) {
      return Promise.reject(error)
    }

    const refreshToken = localStorage.getItem('thryve_refresh_token')
    if (!refreshToken) {
      localStorage.removeItem('thryve_access_token')
      localStorage.removeItem('thryve_refresh_token')
      localStorage.removeItem('thryve_session')
      window.dispatchEvent(new Event('thryve:session-expired'))
      return Promise.reject(error)
    }

    config._retry = true
    try {
      if (!refreshRequest) {
        refreshRequest = axios.post(`${baseURL.replace(/\/+$/, '')}/auth/refresh`, { refreshToken })
          .then((response) => {
            const tokens = response.data?.data ?? response.data
            localStorage.setItem('thryve_access_token', tokens.accessToken)
            localStorage.setItem('thryve_refresh_token', tokens.refreshToken)
            return tokens
          })
          .finally(() => { refreshRequest = undefined })
      }
      const tokens = await refreshRequest
      config.headers.Authorization = `Bearer ${tokens.accessToken}`
      return api(config)
    } catch (refreshError) {
      localStorage.removeItem('thryve_access_token')
      localStorage.removeItem('thryve_refresh_token')
      localStorage.removeItem('thryve_session')
      window.dispatchEvent(new Event('thryve:session-expired'))
      return Promise.reject(refreshError)
    }
  },
)

export const unwrap = (response) => response.data?.data ?? response.data
