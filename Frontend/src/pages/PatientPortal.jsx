import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ClipboardList, CreditCard, FlaskConical, Pill, ScanLine, Video } from 'lucide-react'
import { apiRequest, patientSessionKey } from '../lib/api'

const portalUserKey = `${patientSessionKey}-user`

function PortalSection({ title, icon: Icon, records, empty, render }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-[#003B3D]">
        <Icon size={18} aria-hidden="true" /> {title}
      </h2>
      {records.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">{empty}</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {records.map((record) => <li key={record.id} className="py-3 text-sm">{render(record)}</li>)}
        </ul>
      )}
    </section>
  )
}

export default function PatientPortal() {
  const [mode, setMode] = useState('login')
  const [portalState, setPortalState] = useState(() => localStorage.getItem(patientSessionKey) ? 'loading' : 'signedOut')
  const [portalData, setPortalData] = useState(null)
  const [form, setForm] = useState({ userName: '', email: '', password: '', confirmPassword: '' })
  const [linkForm, setLinkForm] = useState({ medicalRecordNumber: '', dateOfBirth: '' })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadPortal = useCallback(async (isActive = () => true) => {
    setPortalState('loading')
    setError('')
    try {
      const { data } = await apiRequest('/patient-portal/me', { sessionKey: patientSessionKey })
      if (!isActive()) return
      setPortalData(data)
      setPortalState('signedIn')
    } catch (requestError) {
      if (!isActive()) return
      setError(requestError.message || 'Unable to load your patient portal.')
      setPortalState('signedOut')
      localStorage.removeItem(patientSessionKey)
      localStorage.removeItem(portalUserKey)
    }
  }, [])

  useEffect(() => {
    if (!localStorage.getItem(patientSessionKey)) return undefined
    let active = true
    ;(async () => {
      await loadPortal(() => active)
    })()
    return () => { active = false }
  }, [loadPortal])

  const updateForm = (field, value) => setForm((current) => ({ ...current, [field]: value }))

  const linkPatientRecord = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await apiRequest('/patient-portal/link', {
        method: 'POST',
        sessionKey: patientSessionKey,
        body: JSON.stringify(linkForm),
      })
      await loadPortal()
    } catch (requestError) {
      setError(requestError.message || 'Unable to verify your patient record.')
    } finally {
      setSubmitting(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    setMessage('')
    try {
      if (mode === 'register') {
        await apiRequest('/user/register', {
          method: 'POST',
          auth: false,
          body: JSON.stringify(form),
        })
        setMode('login')
        setForm((current) => ({ ...current, password: '', confirmPassword: '' }))
        setMessage('Account created. Verify your email if requested, then sign in.')
        return
      }

      const result = await apiRequest('/user/login', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ email: form.email, password: form.password }),
      })
      if (result.data?.role !== 'user' || !result.accessToken) {
        await apiRequest('/user/logout', { method: 'POST', auth: false })
        throw new Error('Use a patient account to sign in to the portal.')
      }
      localStorage.setItem(patientSessionKey, result.accessToken)
      localStorage.setItem(portalUserKey, JSON.stringify(result.data))
      await loadPortal()
    } catch (requestError) {
      setError(requestError.message || 'Unable to complete this request.')
    } finally {
      setSubmitting(false)
    }
  }

  const signOut = async () => {
    try {
      await apiRequest('/user/logout', { method: 'POST', auth: false })
    } catch (requestError) {
      setError(requestError.message || 'Unable to sign out cleanly.')
    } finally {
      localStorage.removeItem(patientSessionKey)
      localStorage.removeItem(portalUserKey)
      setPortalData(null)
      setPortalState('signedOut')
    }
  }

  return (
    <div className="min-h-[70vh] bg-slate-50 px-4 py-12 sm:px-6">
      <main className="mx-auto max-w-6xl">
        <header className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-[#8A5A10]">Avenor International Hospital</p>
          <h1 className="mt-2 font-serif text-3xl font-bold text-[#003B3D]">Patient portal</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Access your appointments, visit summaries, prescriptions, diagnostic results, invoices, and telemedicine links.
          </p>
        </header>

        {portalState === 'loading' && <p role="status" className="rounded-xl bg-white p-6 text-sm text-slate-600">Loading your secure patient information…</p>}

        {portalState === 'signedOut' && (
          <section className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-5 flex gap-2">
              <button type="button" onClick={() => { setMode('login'); setError(''); setMessage('') }} aria-pressed={mode === 'login'} className={`rounded-lg px-4 py-2 text-sm font-semibold ${mode === 'login' ? 'bg-[#003B3D] text-white' : 'border border-slate-200 text-slate-700'}`}>Sign in</button>
              <button type="button" onClick={() => { setMode('register'); setError(''); setMessage('') }} aria-pressed={mode === 'register'} className={`rounded-lg px-4 py-2 text-sm font-semibold ${mode === 'register' ? 'bg-[#003B3D] text-white' : 'border border-slate-200 text-slate-700'}`}>Create account</button>
            </div>
            <form onSubmit={submit} className="space-y-4">
              {mode === 'register' && (
                <label className="block space-y-2 text-sm font-medium">
                  <span>Full name</span>
                  <input required maxLength={100} value={form.userName} onChange={(event) => updateForm('userName', event.target.value)} className="w-full rounded-xl border border-slate-300 px-4 py-3" autoComplete="name" />
                </label>
              )}
              <label className="block space-y-2 text-sm font-medium">
                <span>Email address</span>
                <input required type="email" autoComplete="email" value={form.email} onChange={(event) => updateForm('email', event.target.value)} className="w-full rounded-xl border border-slate-300 px-4 py-3" />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                <span>Password</span>
                <input required type="password" minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={(event) => updateForm('password', event.target.value)} className="w-full rounded-xl border border-slate-300 px-4 py-3" />
              </label>
              {mode === 'register' && (
                <label className="block space-y-2 text-sm font-medium">
                  <span>Confirm password</span>
                  <input required type="password" minLength={6} autoComplete="new-password" value={form.confirmPassword} onChange={(event) => updateForm('confirmPassword', event.target.value)} className="w-full rounded-xl border border-slate-300 px-4 py-3" />
                </label>
              )}
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              {message && <p role="status" className="text-sm text-green-700">{message}</p>}
              <button type="submit" disabled={submitting} className="w-full rounded-xl bg-[#003B3D] py-3 font-semibold text-white disabled:opacity-60">
                {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in securely' : 'Create patient account'}
              </button>
            </form>
            <p className="mt-5 text-xs leading-5 text-slate-500">Only records associated with your verified account email are shown. Contact the hospital if your records are missing.</p>
          </section>
        )}

        {portalState === 'signedIn' && portalData && (
          <div className="space-y-6">
            <section className="flex flex-col gap-4 rounded-2xl bg-[#003B3D] p-6 text-white sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm text-white/70">Welcome</p>
                <h2 className="font-serif text-2xl font-bold">{portalData.profile.name}</h2>
                <p className="mt-1 text-sm text-white/80">{portalData.profile.email}{portalData.profile.phone ? ` · ${portalData.profile.phone}` : ''}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/book-appointment" className="rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#003B3D]">Book appointment</Link>
                <Link to="/wallet/top-up" className="rounded-lg border border-white/40 px-4 py-2.5 text-sm font-semibold text-white">Top up wallet</Link>
                <button type="button" onClick={signOut} className="rounded-lg border border-white/40 px-4 py-2.5 text-sm font-semibold text-white">Sign out</button>
              </div>
            </section>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            {portalData.needsLink && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
                <h2 className="font-semibold">Link your patient record</h2>
                <p className="mt-1 text-sm">For privacy, records are not matched by email alone. Enter the medical record number and date of birth registered with the hospital.</p>
                <form onSubmit={linkPatientRecord} className="mt-4 grid gap-3 sm:grid-cols-3">
                  <label className="space-y-1 text-sm">
                    <span>Medical record number</span>
                    <input required autoComplete="off" value={linkForm.medicalRecordNumber} onChange={(event) => setLinkForm((current) => ({ ...current, medicalRecordNumber: event.target.value.toUpperCase() }))} className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2.5" />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span>Date of birth</span>
                    <input required type="date" value={linkForm.dateOfBirth} onChange={(event) => setLinkForm((current) => ({ ...current, dateOfBirth: event.target.value }))} className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2.5" />
                  </label>
                  <button type="submit" disabled={submitting} className="self-end rounded-lg bg-[#003B3D] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{submitting ? 'Verifying…' : 'Link record'}</button>
                </form>
              </section>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              <PortalSection title="Appointments" icon={CalendarDays} records={portalData.appointments} empty="No appointments are linked to your account." render={(record) => <><strong>{record.appointment_date || 'Date pending'}</strong> · {record.department || 'Hospital visit'} · {record.status}</>} />
              <PortalSection title="Visit summaries" icon={ClipboardList} records={portalData.encounters} empty="No completed visit summaries are available." render={(record) => <><strong>{record.visit_date || record.encounter_number}</strong> · {record.assessment || record.chief_complaint || record.status}</>} />
              <PortalSection title="Prescriptions" icon={Pill} records={portalData.prescriptions} empty="No prescriptions are available." render={(record) => <><strong>{record.medication_name}</strong> · {record.dose} · {record.frequency} · {record.status}</>} />
              <PortalSection title="Laboratory results" icon={FlaskConical} records={portalData.labOrders} empty="No laboratory results are available." render={(record) => <><strong>{record.test_name}</strong> · {record.result || record.status} {record.result_unit || ''}</>} />
              <PortalSection title="Imaging reports" icon={ScanLine} records={portalData.radiologyOrders} empty="No imaging reports are available." render={(record) => <><strong>{record.exam_name}</strong> · {record.report || record.status}</>} />
              <PortalSection title="Invoices" icon={CreditCard} records={portalData.invoices} empty="No invoices are linked to your account." render={(record) => <><strong>{record.service_name}</strong> · NGN {Number(record.amount || record.amountKobo / 100 || 0).toLocaleString()} · {record.status}</>} />
              <PortalSection title="Telemedicine" icon={Video} records={portalData.telemedicineSessions} empty="No virtual visits are scheduled." render={(record) => <><strong>{record.scheduled_at}</strong> · {record.provider_name} · {record.status} {record.meeting_url && <a className="ml-2 font-semibold text-[#003B3D] underline" href={record.meeting_url} target="_blank" rel="noreferrer">Join visit</a>}</>} />
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
