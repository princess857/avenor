import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiRequest, patientSessionKey } from '../lib/api'
import { usePublicResource } from '../hooks/usePublicResource'
import WalletReceiptDialog from '../components/WalletReceiptDialog'

const formFieldClass = 'w-full rounded-xl border border-slate-400 bg-white p-3 text-slate-900 placeholder:text-slate-600 shadow-sm ring-1 ring-slate-200 transition focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/30'
const patientUserKey = `${patientSessionKey}-user`
const money = (kobo) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' }).format((Number(kobo) || 0) / 100)

export default function BookAppointment() {
  const [searchParams] = useSearchParams()
  const { data: departments, loading: departmentsLoading, error: departmentsError } = usePublicResource('departments')
  const { data: doctors, loading: doctorsLoading, error: doctorsError } = usePublicResource('doctors')
  const { data: services, loading: servicesLoading, error: servicesError } = usePublicResource('services')
  const initialForm = {
    name: '', email: '', phone: '', dob: '', gender: '',
    dept: searchParams.get('department') || '',
    doctor: searchParams.get('doctor') || '',
    service: searchParams.get('service') || '',
    date: '', time: '', type: 'In-person', reason: '', message: '', consent: false,
  }
  const [form, setForm] = useState(() => initialForm)
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [patientProfile, setPatientProfile] = useState(null)
  const [patientWalletCard, setPatientWalletCard] = useState(null)
  const [needsPatientLink, setNeedsPatientLink] = useState(false)
  const [portalAccess, setPortalAccess] = useState('checking')
  const [portalAccessError, setPortalAccessError] = useState('')
  const [appointmentFeeKobo, setAppointmentFeeKobo] = useState(0)
  const [feesLoaded, setFeesLoaded] = useState(false)
  const [feesError, setFeesError] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [appointmentKey, setAppointmentKey] = useState(() => window.crypto.randomUUID())

  const today = new Date().toISOString().split('T')[0]
  const directoryError = departmentsError || doctorsError || servicesError
  const needsFirstAppointmentPayment = needsPatientLink && !patientWalletCard

  useEffect(() => {
    let active = true
    apiRequest('/public/wallet/fees', { auth: false })
      .then(({ data }) => {
        if (!active) return
        setAppointmentFeeKobo(Number(data.appointmentFeeKobo) || 0)
        setFeesLoaded(true)
      })
      .catch((error) => {
        if (!active) return
        setFeesError(error.message || 'Unable to load the appointment fee.')
        setFeesLoaded(true)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    const loadPatientProfile = async () => {
      if (!localStorage.getItem(patientSessionKey)) {
        setPortalAccess('signedOut')
        return
      }

      try {
        const { data } = await apiRequest('/patient-portal/me', { sessionKey: patientSessionKey })
        if (!active) return
        if (!data?.profile?.name || !data.profile.email) {
          throw new Error('Unable to verify your patient account.')
        }
        setPatientProfile(data.profile)
        setPatientWalletCard(data.walletCard || null)
        setNeedsPatientLink(Boolean(data.needsLink))
        setForm((current) => ({
          ...current,
          name: data.profile.name,
          email: data.profile.email,
          phone: data.profile.phone || current.phone,
        }))
        setPortalAccess('allowed')
      } catch (error) {
        if (!active) return
        localStorage.removeItem(patientSessionKey)
        localStorage.removeItem(patientUserKey)
        setPortalAccessError(error.message || 'Sign in with a verified patient portal account to book an appointment.')
        setPortalAccess('signedOut')
      }
    }

    loadPatientProfile()
    return () => { active = false }
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    if (portalAccess !== 'allowed') {
      setStatus('Sign in with a verified patient portal account to book an appointment.')
      return
    }
    if (!appointmentFeeKobo) {
      setStatus('The hospital appointment fee is unavailable. Please try again later.')
      return
    }
    if (!needsFirstAppointmentPayment &&
        (!patientWalletCard || patientWalletCard.status !== 'active' ||
          patientWalletCard.balanceKobo < appointmentFeeKobo)) {
      setStatus('An active patient card with enough balance is required to book this appointment.')
      return
    }
    if (!form.name || !form.email || !form.phone || !form.dept || !form.date || !form.consent) {
      setStatus('Please complete required fields.')
      return
    }
    if (needsFirstAppointmentPayment && !form.dob) {
      setStatus('Date of birth is required to create your hospital medical record.')
      return
    }
    if (form.date < today) {
      setStatus('Appointment date cannot be in the past.')
      return
    }
    setLoading(true)
    setStatus('')
    try {
      if (needsFirstAppointmentPayment) {
        const { authorizationUrl } = await apiRequest('/patient-portal/appointments/payment', {
          method: 'POST',
          sessionKey: patientSessionKey,
          headers: { 'Idempotency-Key': appointmentKey },
          body: JSON.stringify({ ...form, appointmentFeeKobo }),
        })
        const checkoutUrl = new URL(authorizationUrl)
        if (checkoutUrl.protocol !== 'https:' || checkoutUrl.hostname !== 'checkout.paystack.com') {
          throw new Error('The payment provider returned an unsafe checkout URL.')
        }
        window.location.assign(checkoutUrl.href)
        return
      }

      const { message, receipt: paymentReceipt } = await apiRequest('/public/appointments', {
        method: 'POST',
        sessionKey: patientSessionKey,
        headers: { 'Idempotency-Key': appointmentKey },
        body: JSON.stringify({ ...form, appointmentFeeKobo }),
      })
      setReceipt(paymentReceipt)
      setReceiptOpen(false)
      setPatientWalletCard((current) => current && paymentReceipt
        ? { ...current, balanceKobo: paymentReceipt.balanceKobo }
        : current)
      setAppointmentKey(window.crypto.randomUUID())
      setForm({
        ...initialForm,
        name: patientProfile.name,
        email: patientProfile.email,
        phone: patientProfile.phone || '',
      })
      setStatus(message)
    } catch (error) {
      setStatus(error.message || 'Unable to submit your appointment request. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-white">
      <section className="pt-28 sm:pt-32 md:pt-[136px] pb-10 sm:pb-12 bg-[#003B3D] text-white">
        <div className="max-w-6xl mx-auto px-6">
          <p className="text-[#DFAF55] uppercase tracking-widest text-sm font-semibold mb-2">Appointment Request</p>
          <h1 className="font-serif text-4xl mb-3">Book an Appointment</h1>
          <p className="text-white/80 max-w-2xl">Schedule your visit with our specialists.</p>
        </div>
      </section>
      <section className="py-16">
        <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-2 gap-12">
          {portalAccess === 'checking' ? (
            <p role="status" className="self-start rounded-2xl bg-[#F8FAFC] p-6 text-sm text-slate-700">
              Checking your patient portal account…
            </p>
          ) : portalAccess !== 'allowed' ? (
            <section className="self-start rounded-2xl bg-[#F8FAFC] p-6 sm:p-8">
              <h2 className="font-serif text-xl font-bold text-[#003B3D]">Patient account required</h2>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                Sign in to a verified patient portal account to request an appointment. New patients can create an account first.
              </p>
              {portalAccessError && <p role="alert" className="mt-3 text-sm text-red-700">{portalAccessError}</p>}
              <Link to="/portal" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#003B3D] px-5 font-semibold text-white">
                Sign in or create an account
              </Link>
            </section>
          ) : !feesLoaded ? (
            <p role="status" className="self-start rounded-2xl bg-[#F8FAFC] p-6 text-sm text-slate-700">Loading the appointment fee…</p>
          ) : feesError ? (
            <p role="alert" className="self-start rounded-2xl bg-[#F8FAFC] p-6 text-sm text-red-700">{feesError}</p>
          ) : !appointmentFeeKobo ? (
            <p role="alert" className="self-start rounded-2xl bg-[#F8FAFC] p-6 text-sm text-amber-900">Appointment booking is unavailable until the hospital configures its fee.</p>
          ) : !needsPatientLink && !patientWalletCard ? (
            <section className="self-start rounded-2xl bg-[#F8FAFC] p-6 sm:p-8">
              <h2 className="font-serif text-xl font-bold text-[#003B3D]">Patient payment card required</h2>
              <p className="mt-2 text-sm leading-6 text-slate-700">Request a payment card from your dashboard, pay its one-time fee, then top up its wallet to cover the appointment fee of {money(appointmentFeeKobo)}.</p>
              <Link to="/portal/payment-card" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#003B3D] px-5 font-semibold text-white">Request a card</Link>
            </section>
          ) : patientWalletCard && patientWalletCard.status !== 'active' ? (
            <p role="alert" className="self-start rounded-2xl bg-[#F8FAFC] p-6 text-sm text-amber-900">Your patient payment card is suspended. Contact the hospital billing desk before booking.</p>
          ) : patientWalletCard && patientWalletCard.balanceKobo < appointmentFeeKobo ? (
            <section className="self-start rounded-2xl bg-[#F8FAFC] p-6 sm:p-8">
              <h2 className="font-serif text-xl font-bold text-[#003B3D]">Top up your patient card</h2>
              <p className="mt-2 text-sm leading-6 text-slate-700">The appointment fee is {money(appointmentFeeKobo)} and your current balance is {money(patientWalletCard.balanceKobo)}.</p>
              <Link to={`/wallet/top-up?cardNumber=${encodeURIComponent(patientWalletCard.cardNumber)}`} className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-[#003B3D] px-5 font-semibold text-white">Top up card</Link>
            </section>
          ) : (
            <form onSubmit={submit} aria-label="Appointment request" className="bg-[#F8FAFC] p-5 sm:p-8 rounded-2xl space-y-4">
              {needsFirstAppointmentPayment ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
                  No medical record is linked to your portal yet. After your first appointment payment is verified, we will create your patient record and assign your medical record number. Appointment fee: <strong>{money(appointmentFeeKobo)}</strong>.
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
                  Appointment fee: <strong>{money(appointmentFeeKobo)}</strong> · Patient card balance: <strong>{money(patientWalletCard.balanceKobo)}</strong>. The fee is charged when you submit the request.
                </div>
              )}
              {directoryError && <p role="alert" className="text-sm text-red-700">{directoryError}</p>}
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Full name *</span>
                <input aria-label="Full name" required readOnly value={form.name} className={`${formFieldClass} cursor-not-allowed bg-slate-100`} />
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Email address *</span>
                <input aria-label="Email address" required readOnly value={form.email} type="email" autoComplete="email" className={`${formFieldClass} cursor-not-allowed bg-slate-100`} />
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Phone number *</span>
                <input aria-label="Phone number" required value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+234 800 000 0000" type="tel" autoComplete="tel" className={formFieldClass} />
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Date of birth{needsFirstAppointmentPayment ? ' *' : ''}</span>
                <input aria-label="Date of birth" required={needsFirstAppointmentPayment} value={form.dob} onChange={e => setForm({ ...form, dob: e.target.value })} type="date" max={today} className={formFieldClass} />
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Gender</span>
                <select aria-label="Gender" value={form.gender} onChange={e => setForm({ ...form, gender: e.target.value })} className={formFieldClass}>
                  <option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option>
                </select>
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Preferred department *</span>
                <select aria-label="Preferred department" required value={form.dept} disabled={departmentsLoading || Boolean(departmentsError) || departments.length === 0} onChange={e => setForm({ ...form, dept: e.target.value, doctor: '' })} className={formFieldClass}>
                  <option value="">{departmentsLoading ? 'Loading departments…' : 'Preferred Department *'}</option>
                  {departments.map((department) => <option key={department.id} value={department.name}>{department.name}</option>)}
                </select>
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Preferred service (optional)</span>
                <select aria-label="Preferred service (optional)" value={form.service} onChange={e => setForm({ ...form, service: e.target.value })} className={formFieldClass}>
                  <option value="">{servicesLoading ? 'Loading services…' : 'Preferred Service (optional)'}</option>
                  {services.map((service) => <option key={service.id} value={service.name}>{service.name}</option>)}
                  {form.service && !services.some((service) => service.name === form.service) && <option value={form.service}>{form.service}</option>}
                </select>
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Preferred doctor (optional)</span>
                <select aria-label="Preferred doctor (optional)" value={form.doctor} onChange={e => setForm({ ...form, doctor: e.target.value })} className={formFieldClass}>
                  <option value="">{doctorsLoading ? 'Loading doctors…' : 'Preferred Doctor (optional)'}</option>
                  {doctors.filter((doctor) => !form.dept || doctor.department === form.dept).map((doctor) => <option key={doctor.id} value={doctor.name}>{doctor.name}{doctor.specialty ? ` — ${doctor.specialty}` : ''}</option>)}
                  {form.doctor && !doctors.some((doctor) => doctor.name === form.doctor) && <option value={form.doctor}>{form.doctor}</option>}
                </select>
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Appointment date *</span>
                <input aria-label="Appointment date" required value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} type="date" min={today} className={formFieldClass} />
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Appointment time</span>
                <input aria-label="Appointment time" value={form.time} onChange={e => setForm({ ...form, time: e.target.value })} type="time" className={formFieldClass} />
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Appointment format *</span>
                <select aria-label="Appointment format" required value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} className={formFieldClass}>
                  <option value="In-person">In-person</option>
                  <option value="Virtual">Virtual</option>
                </select>
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Reason for appointment</span>
                <textarea aria-label="Reason for appointment" value={form.reason} onChange={e => setForm({ ...form, reason: e.target.value })} placeholder="Briefly describe your symptoms or reason for visit" rows={3} className={formFieldClass} />
              </label>
              <label className="block space-y-2 text-sm font-medium text-slate-700">
                <span>Additional message</span>
                <textarea aria-label="Additional message" value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} placeholder="Any additional information for the doctor" rows={3} className={formFieldClass} />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" required checked={form.consent} onChange={e => setForm({ ...form, consent: e.target.checked })} className="size-4 shrink-0 accent-[#003B3D]" /> I consent to be contacted.
              </label>
              <button type="submit" disabled={loading} className="w-full bg-[#F4BE65] text-[#002B30] font-semibold py-3 rounded-xl hover:bg-[#FFD78D] transition">
                {loading ? 'Submitting...' : needsFirstAppointmentPayment ? `Pay ${money(appointmentFeeKobo)} and create patient record` : 'Submit Appointment'}
              </button>
              {status && (
                <div role="status" aria-live="polite" className="text-sm text-[#003B3D]">
                  <p>{status}</p>
                  {receipt && <button type="button" onClick={() => setReceiptOpen(true)} className="mt-2 rounded-lg border border-[#003B3D] px-3 py-2 font-semibold">Print receipt</button>}
                </div>
              )}
            </form>
          )}
          <div className="space-y-6">
            <img src="https://res.cloudinary.com/hpjbmdes/image/upload/f_auto,q_auto,w_600/v1794953032/Doctor-patient_consultation_fd66fc90_2K.jpg" alt="Consultation" loading="lazy" className="rounded-2xl w-full object-cover aspect-video" />
            <div className="bg-[#F8FAFC] p-6 rounded-2xl">
              <h3 className="font-serif text-xl text-[#003B3D] mb-3">Guidelines</h3>
            <ul className="text-gray-600 text-sm space-y-4">
              <li><strong>Provide Accurate Contact Information:</strong> Your name and email come from your verified patient account. Add a current phone number so the hospital can contact you.</li>
              <li><strong>Select the Appropriate Department:</strong> Choose the department relevant to your medical concerns and the service you require to ensure you see the right specialist.</li>
              <li><strong>Choose a Convenient Appointment Date and Time:</strong> Select an available date and suitable time and submit early enough to allow proper scheduling.</li>
              <li><strong>Describe Your Medical Concerns:</strong> Provide a brief but useful explanation of your symptoms or reason for consultation to help the team prepare.</li>
              <li><strong>Review Your Appointment Details:</strong> Verify your information, selected department, date and contact details before submitting.</li>
              <li><strong>Wait for Appointment Confirmation:</strong> Submitting a request does not guarantee confirmation; wait for communication from the hospital.</li>
              <li><strong>Arrive on Time:</strong> Arrive 15–20 minutes early for registration and preliminary procedures.</li>
              <li><strong>Bring Relevant Medical Documents:</strong> Bring previous test results, prescriptions, reports and ID where applicable.</li>
            </ul>
            </div>
          </div>
        </div>
      </section>
      <WalletReceiptDialog receipt={receiptOpen ? receipt : null} onClose={() => setReceiptOpen(false)} />
    </div>
  )
}
