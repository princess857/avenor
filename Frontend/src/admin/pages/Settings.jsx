import { useEffect, useState } from 'react'
import { Bell, KeyRound, Palette, Sun, Moon, User } from 'lucide-react'
import { apiRequest } from '../../lib/api'
import { useAdminAuth } from '../hooks/useAdminAuth'
import { useTheme } from '../hooks/useTheme'

const settingsSections = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'preferences', label: 'Preferences', icon: Bell },
  { id: 'security', label: 'Security', icon: KeyRound },
]

const accentColors = ['#003B3D', '#082B3B', '#065F46', '#1D4ED8']
const inputClass = 'w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-gray-900 transition focus:border-[#003B3D] focus:outline-none focus:ring-1 dark:border-[#1E3A3D] dark:bg-[#163A3F] dark:text-white'
const saveClass = 'w-full rounded-xl bg-[#003B3D] py-3 font-semibold text-white transition hover:bg-[#082B3B] disabled:cursor-not-allowed disabled:opacity-60'

function StatusMessage({ error, message }) {
  if (!error && !message) return null
  return (
    <p role={error ? 'alert' : 'status'} className={`text-sm ${error ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}>
      {error || message}
    </p>
  )
}

export default function Settings() {
  const { user, updateProfile } = useAdminAuth()
  const { theme, setTheme, accent, setAccent } = useTheme()
  const [activeSection, setActiveSection] = useState('profile')
  const [userName, setUserName] = useState(() => user?.userName || '')
  const [emailNotifications, setEmailNotifications] = useState(false)
  const [pushNotifications, setPushNotifications] = useState(false)
  const [settingsRecord, setSettingsRecord] = useState(null)
  const [settingsResponse, setSettingsResponse] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const settingsId = user?.id ? `admin-settings-${user.id}` : null
  const loadingSettings = Boolean(settingsId) && settingsResponse?.settingsId !== settingsId

  useEffect(() => {
    if (!settingsId) return undefined

    let active = true
    apiRequest('/admin/resources/settings?limit=500')
      .then(({ data = [] }) => {
        if (!active) return
        const savedSettings = data.find((item) => item.id === settingsId)
        if (savedSettings) {
          setSettingsRecord(savedSettings)
          setEmailNotifications(Boolean(savedSettings.emailNotifications))
          setPushNotifications(Boolean(savedSettings.pushNotifications))
          if (savedSettings.theme === 'light' || savedSettings.theme === 'dark') setTheme(savedSettings.theme)
          if (accentColors.includes(savedSettings.accent)) setAccent(savedSettings.accent)
        }
        setSettingsResponse({ settingsId, status: 'loaded' })
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.message || 'Unable to load saved preferences.')
          setSettingsResponse({ settingsId, status: 'error' })
        }
      })

    return () => { active = false }
  }, [settingsId, setAccent, setTheme])

  const clearStatus = () => {
    setError('')
    setMessage('')
  }

  const saveSettings = async (e) => {
    e.preventDefault()
    clearStatus()
    setSaving(true)
    const body = {
      id: settingsId,
      emailNotifications,
      pushNotifications,
      theme,
      accent,
    }
    try {
      const result = settingsRecord
        ? await apiRequest(`/admin/resources/settings/${encodeURIComponent(settingsId)}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        })
        : await apiRequest('/admin/resources/settings', {
          method: 'POST',
          body: JSON.stringify(body),
        })
      setSettingsRecord(result.data)
      setMessage('Preferences saved.')
    } catch (requestError) {
      setError(requestError.message || 'Unable to save preferences.')
    } finally {
      setSaving(false)
    }
  }

  const saveProfile = async (e) => {
    e.preventDefault()
    clearStatus()
    setSaving(true)
    try {
      await updateProfile({ userName: userName.trim() })
      setMessage('Profile updated.')
    } catch (requestError) {
      setError(requestError.message || 'Unable to update profile.')
    } finally {
      setSaving(false)
    }
  }

  const changePassword = async (e) => {
    e.preventDefault()
    clearStatus()
    setSaving(true)
    try {
      const result = await apiRequest('/user/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setMessage(result.message || 'Password updated.')
    } catch (requestError) {
      setError(requestError.message || 'Unable to update password.')
    } finally {
      setSaving(false)
    }
  }

  const sectionContent = {
        profile: (
          <form onSubmit={saveProfile} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="admin-name" className="text-sm font-medium text-gray-700 dark:text-gray-300">Full name</label>
              <input id="admin-name" required maxLength={100} value={userName} onChange={(e) => setUserName(e.target.value)} placeholder="Your full name" className={inputClass} />
            </div>
            <div className="space-y-2">
              <label htmlFor="admin-email" className="text-sm font-medium text-gray-700 dark:text-gray-300">Email address</label>
              <input id="admin-email" readOnly value={user?.email || ''} className={`${inputClass} cursor-not-allowed opacity-75`} />
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Email is managed by account verification.</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="admin-role" className="text-sm font-medium text-gray-700 dark:text-gray-300">Role</label>
              <input id="admin-role" readOnly value={(user?.role || '').replaceAll('_', ' ')} className={`${inputClass} cursor-not-allowed opacity-75`} />
            </div>
            <StatusMessage error={error} message={message} />
            <button type="submit" disabled={saving || !userName.trim()} className={saveClass}>{saving ? 'Saving…' : 'Save profile'}</button>
          </form>
        ),
    appearance: (
      <form onSubmit={saveSettings} className="space-y-6">
        <div className="space-y-3">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Theme</label>
          <div className="grid gap-3 sm:grid-cols-2">
            {['light', 'dark'].map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={theme === value}
                onClick={() => setTheme(value)}
                className={`flex items-center gap-3 rounded-xl border p-4 transition ${theme === value ? 'border-[#003B3D] bg-[#003B3D]/10 text-[#003B3D] dark:text-[#F4BE65]' : 'border-gray-200 bg-white dark:border-[#1E3A3D] dark:bg-[#0F2B30]'}`}
              >
                {value === 'light' ? <Sun size={18} /> : <Moon size={18} />}
                <span>{value === 'light' ? 'Light' : 'Dark'}</span>
              </button>
            ))}
          </div>
        </div>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-gray-700 dark:text-gray-300">Accent color</legend>
          <div className="flex flex-wrap gap-3">
            {accentColors.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`Set accent color ${color}`}
                aria-pressed={accent === color}
                onClick={() => setAccent(color)}
                className="h-9 w-9 rounded-full border-2 border-white shadow ring-offset-2 focus-visible:ring-2 focus-visible:ring-[#003B3D]"
                style={{ backgroundColor: color, outline: accent === color ? '2px solid currentColor' : 'none' }}
              />
            ))}
          </div>
        </fieldset>
        <StatusMessage error={error} message={message} />
        <button type="submit" disabled={saving || loadingSettings} className={saveClass}>{saving ? 'Saving…' : 'Save appearance'}</button>
      </form>
    ),
    preferences: (
      <form onSubmit={saveSettings} className="space-y-5">
        {[
          { key: 'email', label: 'Email notifications', description: 'Save your preference for email alerts about appointments and payments.', value: emailNotifications, setValue: setEmailNotifications },
          { key: 'push', label: 'Push notifications', description: 'Save your preference for browser push alerts.', value: pushNotifications, setValue: setPushNotifications },
        ].map((preference) => (
          <div key={preference.key} className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50 p-4 dark:border-[#1E3A3D] dark:bg-[#163A3F]">
            <div>
              <p className="text-sm font-medium text-gray-900 dark:text-white">{preference.label}</p>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{preference.description}</p>
            </div>
            <button
              type="button"
              onClick={() => preference.setValue(!preference.value)}
              aria-pressed={preference.value}
              aria-label={preference.label}
              className={`relative h-6 w-12 rounded-full transition ${preference.value ? 'bg-[#003B3D]' : 'bg-gray-300 dark:bg-[#0F2B30]'}`}
            >
              <span className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${preference.value ? 'translate-x-7' : 'translate-x-1'}`} />
            </button>
          </div>
        ))}
        {loadingSettings && <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">Loading saved preferences…</p>}
        <StatusMessage error={error} message={message} />
        <button type="submit" disabled={saving || loadingSettings} className={saveClass}>{saving ? 'Saving…' : 'Save preferences'}</button>
      </form>
    ),
        security: (
          <form onSubmit={changePassword} className="space-y-5">
            <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">Use at least 6 characters with uppercase and lowercase letters, a number, and a symbol.</p>
            {[
              { id: 'current-password', label: 'Current password', value: currentPassword, setValue: setCurrentPassword, placeholder: 'Enter current password' },
              { id: 'new-password', label: 'New password', value: newPassword, setValue: setNewPassword, placeholder: 'Enter new password' },
              { id: 'confirm-password', label: 'Confirm new password', value: confirmPassword, setValue: setConfirmPassword, placeholder: 'Confirm new password' },
            ].map((field) => (
              <div key={field.id} className="space-y-2">
                <label htmlFor={field.id} className="text-sm font-medium text-gray-700 dark:text-gray-300">{field.label}</label>
                <input id={field.id} type="password" autoComplete={field.id === 'current-password' ? 'current-password' : 'new-password'} required minLength={6} value={field.value} onChange={(e) => field.setValue(e.target.value)} placeholder={field.placeholder} className={inputClass} />
              </div>
            ))}
            <StatusMessage error={error} message={message} />
            <button type="submit" disabled={saving} className={saveClass}>{saving ? 'Updating…' : 'Update password'}</button>
          </form>
        ),
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-[#0F172A] dark:text-white">Settings</h1>
        <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">Manage your administrator account and dashboard preferences.</p>
      </div>
      {error && loadingSettings && activeSection !== 'profile' && activeSection !== 'security' && (
        <StatusMessage error={error} />
      )}
      <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="flex flex-wrap gap-2 lg:flex-col">
          {settingsSections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => { setActiveSection(id); clearStatus() }}
              aria-current={activeSection === id ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${activeSection === id ? 'bg-[#003B3D] text-white' : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-[#163A3F]'}`}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>
        <section className="min-w-0 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm dark:border-[#1E3A3D] dark:bg-[#0F2B30]">
          {sectionContent[activeSection]}
        </section>
      </div>
    </div>
  )
}
