import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ClipboardList, CreditCard, FlaskConical, Pill, Printer, ScanLine, Video } from 'lucide-react'
import { apiRequest, patientSessionKey } from '../lib/api'

const portalUserKey = `${patientSessionKey}-user`
const portalInputClass = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/20'

const walletMoney = (kobo) => new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
}).format((Number(kobo) || 0) / 100)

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

function PatientWalletCard({ card, patientName }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#003B3D]">Hospital wallet card</h2>
          <p className="mt-1 text-sm text-slate-500">Your card identifier and available hospital wallet balance.</p>
        </div>
        {card && (
          <button
            type="button"
            onClick={() => window.print()}
            className="wallet-card-print-controls inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-[#003B3D] hover:bg-slate-50"
          >
            <Printer size={16} aria-hidden="true" /> Print card
          </button>
        )}
      </div>
      {card ? (
        <>
          <div className="wallet-card-print">
            <article
              aria-label={`Avenor hospital wallet card for ${patientName}`}
              className="relative mx-auto flex aspect-[1.586] w-full max-w-[32rem] flex-col justify-between overflow-hidden rounded-[1.4rem] bg-gradient-to-br from-[#003B3D] via-[#0B5558] to-[#102C45] p-5 text-white shadow-xl sm:p-7"
            >
              <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-20 size-64 rounded-full border-[28px] border-white/5" />
              <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-[#F4BE65]/10 blur-2xl" />
              <div className="relative flex items-start justify-between gap-4">
                <div>
                  <p className="font-serif text-lg font-bold tracking-wide">AVENOR</p>
                  <p className="text-[0.6rem] font-semibold uppercase tracking-[0.24em] text-white/70">International Hospital</p>
                </div>
                <CreditCard size={26} className="text-[#F4BE65]" aria-hidden="true" />
              </div>
              <div className="relative">
                <p className="text-[0.6rem] font-semibold uppercase tracking-[0.2em] text-white/65">Hospital wallet number</p>
                <p className="mt-1 break-all font-mono text-lg font-semibold tracking-wider sm:text-2xl">{card.cardNumber}</p>
              </div>
              <div className="relative flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[0.55rem] font-semibold uppercase tracking-[0.2em] text-white/65">Cardholder</p>
                  <p className="mt-1 truncate text-sm font-semibold uppercase tracking-wide sm:text-base">{patientName}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[0.55rem] font-semibold uppercase tracking-[0.2em] text-white/65">Available balance</p>
                  <p className="mt-1 text-sm font-bold text-[#F4BE65] sm:text-base">{walletMoney(card.balanceKobo)}</p>
                </div>
              </div>
            </article>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="text-slate-500">Status: <span className={`font-semibold ${card.status === 'active' ? 'text-green-700' : 'text-amber-700'}`}>{card.status}</span></p>
            <p className="text-slate-500">Use this number for hospital wallet payments and top-ups.</p>
          </div>
          {card.status !== 'active' && <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">This card is currently suspended. Please contact the hospital billing desk for assistance.</p>}
        </>
      ) : (
        <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">No hospital wallet card has been issued to your patient record yet. Please contact the registration desk.</p>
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
                <label htmlFor="portal-full-name" className="block space-y-2 text-sm font-semibold text-slate-700">
                  <span>Full name</span>
                  <input id="portal-full-name" required maxLength={100} value={form.userName} onChange={(event) => updateForm('userName', event.target.value)} placeholder="e.g. Ada Okafor" className={portalInputClass} autoComplete="name" />
                </label>
              )}
              <label htmlFor="portal-email" className="block space-y-2 text-sm font-semibold text-slate-700">
                <span>Email address</span>
                <input id="portal-email" required type="email" autoComplete="email" value={form.email} onChange={(event) => updateForm('email', event.target.value)} placeholder="you@example.com" className={portalInputClass} />
              </label>
              <label htmlFor="portal-password" className="block space-y-2 text-sm font-semibold text-slate-700">
                <span>Password</span>
                <input id="portal-password" required type="password" minLength={6} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={(event) => updateForm('password', event.target.value)} placeholder={mode === 'login' ? 'Enter your password' : 'Create a strong password'} className={portalInputClass} />
              </label>
              {mode === 'register' && (
                <p className="-mt-2 text-xs leading-5 text-slate-500">
                  Use at least 6 characters, including uppercase and lowercase letters, a number, and a symbol.
                </p>
              )}
              {mode === 'register' && (
                <label htmlFor="portal-confirm-password" className="block space-y-2 text-sm font-semibold text-slate-700">
                  <span>Confirm password</span>
                  <input id="portal-confirm-password" required type="password" minLength={6} autoComplete="new-password" value={form.confirmPassword} onChange={(event) => updateForm('confirmPassword', event.target.value)} placeholder="Re-enter your password" className={portalInputClass} />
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
                <Link
                  to={portalData.walletCard
                    ? `/wallet/top-up?cardNumber=${encodeURIComponent(portalData.walletCard.cardNumber)}`
                    : '/wallet/top-up'}
                  className="rounded-lg border border-white/40 px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Top up wallet
                </Link>
                <button type="button" onClick={signOut} className="rounded-lg border border-white/40 px-4 py-2.5 text-sm font-semibold text-white">Sign out</button>
              </div>
            </section>
            <PatientWalletCard card={portalData.walletCard} patientName={portalData.profile.name} />
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            {portalData.needsLink && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
                <h2 className="font-semibold">Link your patient record</h2>
                <p className="mt-1 text-sm">For privacy, records are not matched by email alone. Enter the medical record number and date of birth registered with the hospital.</p>
                <form onSubmit={linkPatientRecord} className="mt-4 grid gap-3 sm:grid-cols-3">
                  <label htmlFor="portal-medical-record-number" className="space-y-1 text-sm font-semibold">
                    <span className="block">Medical record number</span>
                    <input id="portal-medical-record-number" required autoComplete="off" value={linkForm.medicalRecordNumber} onChange={(event) => setLinkForm((current) => ({ ...current, medicalRecordNumber: event.target.value.toUpperCase() }))} placeholder="e.g. AVH-MRN-123456" className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm placeholder:text-amber-700/60 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/25" />
                  </label>
                  <label htmlFor="portal-date-of-birth" className="space-y-1 text-sm font-semibold">
                    <span className="block">Date of birth</span>
                    <input id="portal-date-of-birth" required type="date" value={linkForm.dateOfBirth} onChange={(event) => setLinkForm((current) => ({ ...current, dateOfBirth: event.target.value }))} aria-describedby="portal-date-of-birth-hint" className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2.5 text-sm text-slate-900 shadow-sm focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/25" />
                    <span id="portal-date-of-birth-hint" className="block text-xs font-normal text-amber-900/75">Choose the date registered with the hospital.</span>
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
              <PortalSection title="Telemedicine" icon={Video} records={portalData.telemedicineSessions} empty="No virtual visits are scheduled." render={(record) => <><strong>{record.scheduled_at}</strong> · {record.provider_name} · {record.status} {record.id && <Link to={`/telemedicine/${record.id}`} className="ml-2 font-semibold text-[#003B3D] underline">Join visit</Link>}</>} />
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
