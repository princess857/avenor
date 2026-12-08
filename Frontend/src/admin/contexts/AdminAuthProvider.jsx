import { useAuth } from '../hooks/useAuth'
import { AdminAuthContext } from './AdminAuthContext'

export function AdminAuthProvider({ children }) {
  const {
    user, role, loading, error, isAuthenticated, isAdmin, hasRole,
    signIn, signOut, updateProfile,
    } = useAuth()

  const value = {
    user,
    role,
    loading,
    error,
    isAuthenticated,
    isAdmin,
    hasRole,
    login: signIn,
    logout: signOut,
    signOut,
    updateProfile,
  }

  return (
    <AdminAuthContext.Provider value={value}>
      {children}
    </AdminAuthContext.Provider>
  )
}

export default AdminAuthProvider
