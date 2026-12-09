import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { CalendarDays, ChevronDown, ClipboardList, CreditCard, FlaskConical, Home, LifeBuoy, LogOut, Pill, ScanLine, UserRound, Video, WalletCards } from 'lucide-react'
import { apiRequest, patientSessionKey } from '../lib/api'
import WalletCardArtwork from '../components/WalletCardArtwork'
import WalletCardActions from '../components/WalletCardActions'
import WalletReceiptDialog from '../components/WalletReceiptDialog'

const portalUserKey = `${patientSessionKey}-user`
const portalInputClass = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/20'
const money = (kobo) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format((Number(kobo) || 0) / 100)
const secureCheckoutUrl = (value) => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === 'checkout.paystack.com' ? url.href : ''
  } catch {
    return ''
  }
}

function PortalNavigation({ groups, onSignOut }) {
  const linkClass = 'flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-[#003B3D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003B3D]'

  return (
    <nav aria-label="Patient portal" className="space-y-5">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">{group.label}</p>
          <ul className="space-y-1">
            {group.items.map(({ label, icon: Icon, href, to, emphasized }) => (
              <li key={label}>
                {to ? (
                  <NavLink
                    to={to}
                    end
                    className={({ isActive }) => `${linkClass} ${emphasized ? 'bg-amber-50 text-[#7A4B00] hover:bg-amber-100 hover:text-[#7A4B00]' : ''} ${isActive && !emphasized ? 'bg-[#E8F2F1] font-semibold text-[#003B3D]' : ''}`}
                  >
                    <Icon size={17} aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                ) : (
                  <a href={href} className={`${linkClass} ${emphasized ? 'bg-amber-50 text-[#7A4B00] hover:bg-amber-100 hover:text-[#7A4B00]' : ''}`}>
                    <Icon size={17} aria-hidden="true" />
                    <span>{label}</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="space-y-1 border-t border-slate-200 pt-4">
        <Link to="/" className={linkClass}>
          <Home size={17} aria-hidden="true" />
          <span>Hospital home</span>
        </Link>
        <Link to="/contact" className={linkClass}>
          <LifeBuoy size={17} aria-hidden="true" />
          <span>Contact support</span>
        </Link>
        <button type="button" onClick={onSignOut} className={`${linkClass} w-full text-left`}>
          <LogOut size={17} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </nav>
  )
}

function PortalSection({ id, title, icon: Icon, records, empty, render }) {
  return (
    <section id={id} className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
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

function PatientWalletCard({ card, patientName, needsLink, cardFeeKobo, cardFeeError, feesLoaded, pendingCardPurchase }) {
  const cardRef = useRef(null)
  const [requestingCard, setRequestingCard] = useState(false)
  const [requestError, setRequestError] = useState('')
  const payableCardFee = pendingCardPurchase?.amountKobo || cardFeeKobo

  const requestCard = async () => {
    setRequestingCard(true)
    setRequestError('')
    try {
      const { authorizationUrl } = await apiRequest('/patient-portal/wallet-card/purchase', {
        method: 'POST',
        sessionKey: patientSessionKey,
        body: JSON.stringify({ expectedFeeKobo: payableCardFee }),
      })
      const checkoutUrl = new URL(authorizationUrl)
      if (checkoutUrl.protocol !== 'https:' || checkoutUrl.hostname !== 'checkout.paystack.com') {
        throw new Error('The payment provider returned an unsafe checkout URL.')
      }
      window.location.assign(checkoutUrl.href)
    } catch (error) {
      setRequestError(error.message || 'Unable to start your patient card purchase.')
      setRequestingCard(false)
    }
  }

  return (
    <section id="payment-card" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#003B3D]">Hospital wallet card</h2>
          <p className="mt-1 text-sm text-slate-500">Your card identifier and available hospital wallet balance.</p>
        </div>
        {card && <WalletCardActions cardRef={cardRef} cardNumber={card.cardNumber} />}
      </div>
      {card ? (
        <>
          <div className="wallet-card-print">
            <WalletCardArtwork card={card} patientName={patientName} cardRef={cardRef} />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="text-slate-500">Status: <span className={`font-semibold ${card.status === 'active' ? 'text-green-700' : 'text-amber-700'}`}>{card.status}</span></p>
            <p className="text-slate-500">Use this number for hospital wallet payments and top-ups.</p>
          </div>
          {card.status !== 'active' && <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">This card is currently suspended. Please contact the hospital billing desk for assistance.</p>}
        </>
      ) : (
        <div className="rounded-xl bg-slate-50 p-4">
          <p className="text-sm text-slate-600">No hospital wallet card has been issued to your patient record yet.</p>
          {needsLink ? (
            <div className="mt-2">
              <p className="text-sm text-amber-800">Link your hospital patient record before requesting a payment card.</p>
              <Link to="/portal/medical-records" className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-[#003B3D] px-4 text-sm font-semibold text-[#003B3D]">
                Open medical records
              </Link>
            </div>
          ) : cardFeeError && !pendingCardPurchase ? (
            <p role="alert" className="mt-2 text-sm text-red-700">{cardFeeError}</p>
          ) : !feesLoaded && !pendingCardPurchase ? (
            <p role="status" className="mt-2 text-sm text-slate-500">Loading the payment card fee…</p>
          ) : payableCardFee > 0 ? (
            <div className="mt-4">
              <p className="text-sm font-semibold text-slate-800">
                {pendingCardPurchase ? 'Pending card payment:' : 'One-time card fee:'} {money(payableCardFee)}
              </p>
              <button type="button" onClick={requestCard} disabled={requestingCard} className="mt-3 min-h-11 rounded-xl bg-[#003B3D] px-5 font-semibold text-white disabled:opacity-60">
                {requestingCard ? 'Opening secure checkout…' : pendingCardPurchase ? 'Continue card purchase' : 'Request card and pay fee'}
              </button>
            </div>
          ) : (
            <p className="mt-2 text-sm text-amber-800">The hospital has not configured the payment card fee yet.</p>
          )}
          {requestError && <p role="alert" className="mt-3 text-sm text-red-700">{requestError}</p>}
        </div>
      )}
    </section>
  )
}

function PatientWalletTransactions({ transactions, patientName, cardNumber }) {
  const [receipt, setReceipt] = useState(null)

  return (
    <>
      <section id="wallet-transactions" className="scroll-mt-32 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="font-serif text-lg font-bold text-[#003B3D]">Wallet transactions</h2>
        {transactions.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No card transactions yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {transactions.map((transaction) => {
              const checkoutUrl = transaction.type === 'appointment_payment' && transaction.status === 'pending'
                ? secureCheckoutUrl(transaction.checkoutUrl)
                : ''
              return (
              <li key={transaction.reference} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{transaction.description}</p>
                  <p className="mt-1 text-xs text-slate-500">{transaction.reference} · {new Date(transaction.createdAt).toLocaleString()} · {transaction.status}</p>
                </div>
                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <span className="text-sm font-semibold text-slate-800">{money(transaction.amountKobo)}</span>
                  {checkoutUrl && (
                    <a href={checkoutUrl} className="rounded-lg bg-[#003B3D] px-3 py-2 text-xs font-semibold text-white">
                      Continue payment
                    </a>
                  )}
                  {transaction.status !== 'pending' && (
                    <button
                      type="button"
                      onClick={() => setReceipt({ transaction, patientName, cardNumber })}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-[#003B3D]"
                    >
                      Print receipt
                    </button>
                  )}
                </div>
              </li>
              )
            })}
          </ul>
        )}
      </section>
      <WalletReceiptDialog receipt={receipt} onClose={() => setReceipt(null)} />
    </>
  )
}

export default function PatientPortal() {
  const { pathname } = useLocation()
  const requestedPage = pathname.replace(/^\/portal\/?/, '').split('/')[0] || 'overview'
  const portalPageKey = [
    'appointments', 'medical-records', 'payment-card', 'transactions', 'visit-summaries',
    'prescriptions', 'lab-results', 'imaging-reports', 'invoices', 'telemedicine',
  ].includes(requestedPage) ? requestedPage : 'overview'
  const [mode, setMode] = useState('login')
  const [portalState, setPortalState] = useState(() => localStorage.getItem(patientSessionKey) ? 'loading' : 'signedOut')
  const [portalData, setPortalData] = useState(null)
  const [form, setForm] = useState({ userName: '', email: '', password: '', confirmPassword: '' })
  const [linkForm, setLinkForm] = useState({ medicalRecordNumber: '', dateOfBirth: '' })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [cardFeeKobo, setCardFeeKobo] = useState(0)
  const [feesLoaded, setFeesLoaded] = useState(false)
  const [cardFeeError, setCardFeeError] = useState('')

  useEffect(() => {
    let active = true
    apiRequest('/public/wallet/fees', { auth: false })
      .then(({ data }) => {
        if (active) setCardFeeKobo(Number(data.cardFeeKobo) || 0)
      })
      .catch(() => {
        if (active) setCardFeeError('Unable to load the patient card fee. Refresh and try again.')
      })
      .finally(() => {
        if (active) setFeesLoaded(true)
      })
    return () => { active = false }
  }, [])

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

  const portalNavigationGroups = portalData ? [
    {
      label: 'My care',
      items: [
        { label: 'Overview', to: '/portal', icon: Home },
        { label: 'Book appointment', to: '/book-appointment', icon: CalendarDays },
        { label: 'Appointments', to: '/portal/appointments', icon: CalendarDays },
        { label: 'Telemedicine', to: '/portal/telemedicine', icon: Video },
      ],
    },
    {
      label: 'Wallet & billing',
      items: [
        { label: 'Request a payment card', to: '/portal/payment-card', icon: WalletCards, emphasized: true },
        ...(portalData.walletCard ? [{
          label: 'Top up wallet',
          to: `/wallet/top-up?cardNumber=${encodeURIComponent(portalData.walletCard.cardNumber)}`,
          icon: CreditCard,
        }] : []),
        { label: 'Transactions', to: '/portal/transactions', icon: CreditCard },
        { label: 'Invoices', to: '/portal/invoices', icon: ClipboardList },
      ],
    },
    {
      label: 'Health records',
      items: [
        { label: 'Medical Records', to: '/portal/medical-records', icon: UserRound },
        { label: 'Visit summaries', to: '/portal/visit-summaries', icon: ClipboardList },
        { label: 'Prescriptions', to: '/portal/prescriptions', icon: Pill },
        { label: 'Lab results', to: '/portal/lab-results', icon: FlaskConical },
        { label: 'Imaging reports', to: '/portal/imaging-reports', icon: ScanLine },
      ],
    },
  ] : []

  const portalPageTitle = {
    overview: 'Overview',
    appointments: 'Appointments',
    'medical-records': 'Medical Records',
    'payment-card': 'Payment card',
    transactions: 'Wallet transactions',
    'visit-summaries': 'Visit summaries',
    prescriptions: 'Prescriptions',
    'lab-results': 'Laboratory results',
    'imaging-reports': 'Imaging reports',
    invoices: 'Invoices',
    telemedicine: 'Telemedicine',
  }[portalPageKey]

  const renderPortalPage = () => {
    if (portalPageKey === 'overview') {
      const overviewItems = [
        {
          title: 'Appointments',
          detail: `${portalData.appointments.length} appointment${portalData.appointments.length === 1 ? '' : 's'} on your account`,
          to: '/portal/appointments',
          icon: CalendarDays,
        },
        {
          title: 'Medical record',
          detail: portalData.profile.medicalRecordNumber || 'Your record has not been linked yet',
          to: '/portal/medical-records',
          icon: UserRound,
        },
        {
          title: 'Payment card',
          detail: portalData.walletCard
            ? `${portalData.walletCard.status} · ${money(portalData.walletCard.balanceKobo)} available`
            : 'Request your hospital payment card',
          to: '/portal/payment-card',
          icon: WalletCards,
        },
        {
          title: 'Wallet transactions',
          detail: `${portalData.walletTransactions.length} transaction${portalData.walletTransactions.length === 1 ? '' : 's'}`,
          to: '/portal/transactions',
          icon: CreditCard,
        },
      ]

      return (
        <div className="space-y-6">
          <section className="flex flex-col gap-4 rounded-2xl bg-[#003B3D] p-6 text-white sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-white/70">Welcome back</p>
              <h2 className="font-serif text-2xl font-bold">{portalData.profile.name}</h2>
              <p className="mt-1 text-sm text-white/80">{portalData.profile.email}{portalData.profile.phone ? ` · ${portalData.profile.phone}` : ''}</p>
              {portalData.profile.medicalRecordNumber && (
                <p className="mt-2 text-sm text-white/80">Medical record number: <strong className="font-mono text-white">{portalData.profile.medicalRecordNumber}</strong></p>
              )}
            </div>
            <Link to="/book-appointment" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-[#003B3D]">
              Book appointment
            </Link>
          </section>
          <div className="grid gap-4 sm:grid-cols-2">
            {overviewItems.map(({ title, detail, to, icon: Icon }) => (
              <Link key={title} to={to} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-[#8BBAB4] hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003B3D]">
                <div className="flex items-start gap-4">
                  <span className="rounded-xl bg-[#E8F2F1] p-3 text-[#003B3D]"><Icon size={20} aria-hidden="true" /></span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-[#003B3D]">{title}</span>
                    <span className="mt-1 block break-words text-sm text-slate-600">{detail}</span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )
    }

    if (portalPageKey === 'appointments') {
      return (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">View your requests and their current status, or arrange another visit.</p>
            <Link to="/book-appointment" className="inline-flex min-h-11 items-center rounded-xl bg-[#003B3D] px-5 font-semibold text-white">Book appointment</Link>
          </div>
          <PortalSection title="Appointments" icon={CalendarDays} records={portalData.appointments} empty="No appointments are linked to your account." render={(record) => <><strong>{record.appointment_date || 'Date pending'}</strong> · {record.department || 'Hospital visit'} · {record.status}</>} />
        </div>
      )
    }

    if (portalPageKey === 'medical-records') {
      return (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="font-serif text-lg font-bold text-[#003B3D]">Your medical record number</h3>
            {portalData.profile.medicalRecordNumber ? (
              <>
                <p className="mt-3 break-all font-mono text-xl font-bold text-slate-900">{portalData.profile.medicalRecordNumber}</p>
                <p className="mt-2 text-sm text-slate-600">Use this number when contacting the hospital or registering for care.</p>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm leading-6 text-slate-600">No medical record is linked to your account yet. You can pay for your first appointment and the hospital will create a record and assign your number after payment is verified.</p>
                <Link to="/book-appointment" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[#003B3D] px-5 font-semibold text-white">Continue to appointment payment</Link>
              </>
            )}
          </section>
          {portalData.needsLink && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-950">
              <h3 className="font-semibold">Already have a hospital medical record?</h3>
              <p className="mt-1 text-sm">Enter your medical record number and date of birth registered with the hospital to link it to this portal.</p>
              {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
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
        </div>
      )
    }

    if (portalPageKey === 'payment-card') {
      return (
        <PatientWalletCard
          card={portalData.walletCard}
          patientName={portalData.profile.name}
          needsLink={portalData.needsLink}
          cardFeeKobo={feesLoaded ? cardFeeKobo : 0}
          cardFeeError={cardFeeError}
          feesLoaded={feesLoaded}
          pendingCardPurchase={(portalData.walletTransactions || []).find((transaction) =>
            transaction.type === 'card_purchase' && transaction.status === 'pending')}
        />
      )
    }

    if (portalPageKey === 'transactions') {
      return (
        <PatientWalletTransactions
          transactions={portalData.walletTransactions || []}
          patientName={portalData.profile.name}
          cardNumber={portalData.walletCard?.cardNumber}
        />
      )
    }

    const records = {
      'visit-summaries': {
        title: 'Visit summaries',
        icon: ClipboardList,
        records: portalData.encounters,
        empty: 'No completed visit summaries are available.',
        render: (record) => <><strong>{record.visit_date || record.encounter_number}</strong> · {record.assessment || record.chief_complaint || record.status}</>,
      },
      prescriptions: {
        title: 'Prescriptions',
        icon: Pill,
        records: portalData.prescriptions,
        empty: 'No prescriptions are available.',
        render: (record) => <><strong>{record.medication_name}</strong> · {record.dose} · {record.frequency} · {record.status}</>,
      },
      'lab-results': {
        title: 'Laboratory results',
        icon: FlaskConical,
        records: portalData.labOrders,
        empty: 'No laboratory results are available.',
        render: (record) => <><strong>{record.test_name}</strong> · {record.result || record.status} {record.result_unit || ''}</>,
      },
      'imaging-reports': {
        title: 'Imaging reports',
        icon: ScanLine,
        records: portalData.radiologyOrders,
        empty: 'No imaging reports are available.',
        render: (record) => <><strong>{record.exam_name}</strong> · {record.report || record.status}</>,
      },
      invoices: {
        title: 'Invoices',
        icon: CreditCard,
        records: portalData.invoices,
        empty: 'No invoices are linked to your account.',
        render: (record) => <><strong>{record.service_name}</strong> · NGN {Number(record.amount || record.amountKobo / 100 || 0).toLocaleString()} · {record.status}</>,
      },
      telemedicine: {
        title: 'Telemedicine',
        icon: Video,
        records: portalData.telemedicineSessions,
        empty: 'No virtual visits are scheduled.',
        render: (record) => <><strong>{record.scheduled_at}</strong> · {record.provider_name} · {record.status} {record.id && <Link to={`/telemedicine/${record.id}`} className="ml-2 font-semibold text-[#003B3D] underline">Join visit</Link>}</>,
      },
    }[portalPageKey]

    return records ? (
      <PortalSection
        title={records.title}
        icon={records.icon}
        records={records.records}
        empty={records.empty}
        render={records.render}
      />
    ) : null
  }

  return (
    <div className="min-h-[70vh] bg-slate-50 px-4 pb-12 pt-28 sm:px-6 sm:pt-32">
      <main className="mx-auto max-w-7xl">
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
          <div className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <aside className="lg:sticky lg:top-28">
              <details className="group rounded-2xl border border-slate-200 bg-white shadow-sm lg:hidden">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 font-semibold text-[#003B3D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#003B3D] [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2"><UserRound size={18} aria-hidden="true" /> Portal menu</span>
                  <ChevronDown size={18} aria-hidden="true" className="transition-transform group-open:rotate-180" />
                </summary>
                <div className="border-t border-slate-100 p-3">
                  <div className="mb-4 rounded-xl bg-slate-50 p-3">
                    <p className="font-semibold text-slate-900">{portalData.profile.name}</p>
                    <p className="mt-1 break-all text-xs text-slate-500">{portalData.profile.email}</p>
                  </div>
                  <PortalNavigation groups={portalNavigationGroups} onSignOut={signOut} />
                </div>
              </details>
              <div className="hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:block">
                <div className="mb-5 rounded-xl bg-slate-50 p-3">
                  <p className="font-semibold text-slate-900">{portalData.profile.name}</p>
                  <p className="mt-1 break-all text-xs text-slate-500">{portalData.profile.email}</p>
                </div>
                <PortalNavigation groups={portalNavigationGroups} onSignOut={signOut} />
              </div>
            </aside>
            <div className="min-w-0 space-y-6">
              <header>
                <h2 className="font-serif text-2xl font-bold text-[#003B3D]">{portalPageTitle}</h2>
                <p className="mt-1 text-sm text-slate-600">Your private patient information and hospital services.</p>
              </header>
              {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
              {renderPortalPage()}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
