import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, KeyRound, Lock, Mail, User } from 'lucide-react'
import { apiRequest } from '../../lib/api'

export default function AdminRegister() {
  const [form, setForm] = useState({
    userName: '',
    email: '',
    password: '',
    confirmPassword: '',
    registrationKey: '',
  })
  const [error, setError] = useState('')
  const [registered, setRegistered] = useState(false)
  const [loading, setLoading] = useState(false)

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      await apiRequest('/user/admin-register', {
        method: 'POST',
        auth: false,
        headers: { 'X-Admin-Registration-Key': form.registrationKey },
        body: JSON.stringify({
          userName: form.userName,
          email: form.email,
          password: form.password,
          confirmPassword: form.confirmPassword,
        }),
      })
      setRegistered(true)
      setForm((current) => ({
        ...current,
        password: '',
        confirmPassword: '',
        registrationKey: '',
      }))
    } catch (requestError) {
      setError(requestError.message || 'Unable to create the administrator account.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#082B3B] flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl shadow-2xl border border-white/10 p-8 md:p-12 max-w-md w-full">
        <div className="text-center mb-8">
          <div className="flex items-center gap-3 justify-center mb-4">
            <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="44" height="44" rx="12" stroke="#F4BE65" strokeWidth="2" />
              <path d="M14 34 L24 12 L34 34" stroke="#F4BE65" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <path d="M18 26 H30" stroke="#FFD78D" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="24" cy="12" r="2" fill="#FFD78D" />
            </svg>
            <div className="text-left">
              <div className="font-serif font-bold text-2xl text-[#003B3D] tracking-wide">Avenor</div>
              <div className="text-[#003B3D] text-xs tracking-[0.25em] uppercase">Admin</div>
            </div>
          </div>
          <h1 className="font-serif text-3xl font-bold text-[#003B3D] mb-2">Create admin account</h1>
          <p className="text-gray-600">Initial administrator setup</p>
        </div>

        {registered ? (
          <div className="space-y-5 text-center">
            <p role="status" className="p-3 rounded-xl bg-green-50 border border-green-100 text-green-800 text-sm">
              Administrator account created. You can now sign in.
            </p>
            <Link
              to="/admin/login"
              className="w-full bg-[#003B3D] text-white font-semibold py-4 rounded-xl hover:bg-[#082B3B] transition flex items-center justify-center gap-2"
            >
              Go to sign in <ArrowRight size={18} />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="admin-name" className="block text-sm font-medium text-gray-700">Full name</label>
              <div className="relative">
                <User size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="admin-name"
                  name="userName"
                  type="text"
                  autoComplete="name"
                  required
                  value={form.userName}
                  onChange={updateField('userName')}
                  placeholder="John Doe"
                  className="w-full pl-9 pr-4 py-3 rounded-xl border border-gray-200 text-gray-900 focus:outline-none focus:border-[#003B3D] focus:ring-1 focus:ring-[#003B3D] transition"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="admin-email" className="block text-sm font-medium text-gray-700">Email address</label>
              <div className="relative">
                <Mail size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={form.email}
                  onChange={updateField('email')}
                  placeholder="admin@avenorhospital.com"
                  className="w-full pl-9 pr-4 py-3 rounded-xl border border-gray-200 text-gray-900 focus:outline-none focus:border-[#003B3D] focus:ring-1 focus:ring-[#003B3D] transition"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="admin-password" className="block text-sm font-medium text-gray-700">Password</label>
              <div className="relative">
                <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="admin-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={form.password}
                  onChange={updateField('password')}
                  placeholder="Enter a strong password"
                  className="w-full pl-9 pr-4 py-3 rounded-xl border border-gray-200 text-gray-900 focus:outline-none focus:border-[#003B3D] focus:ring-1 focus:ring-[#003B3D] transition"
                />
              </div>
              <p className="text-xs text-gray-500">Use at least 6 characters, including uppercase, lowercase, a number, and a symbol.</p>
            </div>

            <div className="space-y-2">
              <label htmlFor="admin-confirm-password" className="block text-sm font-medium text-gray-700">Confirm password</label>
              <div className="relative">
                <Lock size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="admin-confirm-password"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  required
                  value={form.confirmPassword}
                  onChange={updateField('confirmPassword')}
                  placeholder="Confirm your password"
                  className="w-full pl-9 pr-4 py-3 rounded-xl border border-gray-200 text-gray-900 focus:outline-none focus:border-[#003B3D] focus:ring-1 focus:ring-[#003B3D] transition"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="admin-registration-key" className="block text-sm font-medium text-gray-700">Admin setup key</label>
              <div className="relative">
                <KeyRound size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  id="admin-registration-key"
                  name="registrationKey"
                  type="password"
                  autoComplete="off"
                  required
                  value={form.registrationKey}
                  onChange={updateField('registrationKey')}
                  placeholder="Enter the admin setup key"
                  className="w-full pl-9 pr-4 py-3 rounded-xl border border-gray-200 text-gray-900 focus:outline-none focus:border-[#003B3D] focus:ring-1 focus:ring-[#003B3D] transition"
                />
              </div>
            </div>

            {error && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-100 text-red-700 text-sm">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#003B3D] text-white font-semibold py-4 rounded-xl hover:bg-[#082B3B] transition disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {loading ? 'Creating account...' : <>Create admin account <ArrowRight size={18} /></>}
            </button>
            <p className="text-center text-sm text-gray-600">
              Already registered? <Link to="/admin/login" className="font-medium text-[#003B3D] hover:underline">Sign in</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}
