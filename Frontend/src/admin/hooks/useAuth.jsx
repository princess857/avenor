import { useState, useEffect, useCallback } from 'react'
import { apiRequest } from '../../lib/api'

export function useAuth() {
  const [user, setUser] = useState(null)
  const [role, setRole] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('avenor-admin-token')))
  const [error, setError] = useState(null)

  useEffect(() => {
    const token = localStorage.getItem('avenor-admin-token')
    if (!token) return

    apiRequest('/user/profile')
      .then(({ data }) => {
        setUser(data)
        setRole(data.role)
        localStorage.setItem('avenor-admin-user', JSON.stringify(data))
      })
      .catch(() => {
        localStorage.removeItem('avenor-admin-token')
        localStorage.removeItem('avenor-admin-user')
      })
      .finally(() => setLoading(false))
  }, [])

  const signIn = useCallback(async (email, password) => {
    setError(null)
    setLoading(true)
    try {
      const result = await apiRequest('/user/admin-login', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ email, password }),
      })
      if (!result.accessToken || !result.data) {
        throw new Error('The server did not return a valid admin session.')
      }
      localStorage.setItem('avenor-admin-token', result.accessToken)
      localStorage.setItem('avenor-admin-user', JSON.stringify(result.data))
      setUser(result.data)
      setRole(result.data.role)
      return { data: { user: result.data }, error: null }
    } catch (err) {
      setError(err.message || 'Login failed.')
      return { data: { user: null }, error: err }
    } finally {
      setLoading(false)
    }
  }, [])

  const updateProfile = useCallback(async (updates) => {
    if (!user?.email) throw new Error('You must be signed in to update your profile.')
    const { data } = await apiRequest(`/user/${encodeURIComponent(user.email)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    })
    setUser(data)
    setRole(data.role)
    localStorage.setItem('avenor-admin-user', JSON.stringify(data))
    return data
  }, [user])

  const signOut = useCallback(async () => {
    setError(null)
    let signOutError = null
    try {
      await apiRequest('/user/logout', { method: 'POST', auth: false })
    } catch (requestError) {
      signOutError = requestError
      setError(requestError.message || 'Unable to clear the refresh token.')
    } finally {
      localStorage.removeItem('avenor-admin-token')
      localStorage.removeItem('avenor-admin-user')
      setUser(null)
      setRole(null)
    }
    return { error: signOutError }
  }, [])

  const isAuthenticated = Boolean(user)
  const isAdmin = role === 'super_administrator' || role === 'hospital_administrator'
  const hasRole = (allowedRoles) => role && allowedRoles.includes(role)

  return {
    user,
    role,
    loading,
    error,
    isAuthenticated,
    isAdmin,
    hasRole,
    signIn,
    signOut,
    updateProfile,
  }
}

export default useAuth
