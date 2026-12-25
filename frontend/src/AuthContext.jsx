import { createContext, useContext, useEffect, useState } from 'react'
import api from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [unreachable, setUnreachable] = useState(false)
  const [loading, setLoading] = useState(!!localStorage.getItem('fovi_token'))

  useEffect(() => {
    if (!localStorage.getItem('fovi_token')) return
    api.get('/auth/me/')
      .then((r) => setUser(r.data))
      .catch((err) => {
        if (err.response?.status === 401) localStorage.removeItem('fovi_token')
        else setUnreachable(true) // still logged in, so don't show the site as if they weren't
      })
      .finally(() => setLoading(false))
  }, [])

  const saveSession = ({ token, user }) => {
    localStorage.setItem('fovi_token', token)
    setUser(user)
    return user
  }

  const login = async (username, password) => saveSession((await api.post('/auth/login/', { username, password })).data)
  const register = async (payload) => saveSession((await api.post('/auth/register/', payload)).data)
  const logout = () => {
    // Ends the login on the server too, so a copied key stops working
    api.post('/auth/logout/', null, { headers: { Authorization: `Token ${localStorage.getItem('fovi_token')}` } }).catch(() => {})
    localStorage.removeItem('fovi_token')
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, setUser, saveSession, loading, unreachable, login, register, logout, isCreator: user?.role === 'creator' }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
