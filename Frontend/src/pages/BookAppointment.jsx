import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { apiRequest } from '../lib/api'
import { usePublicResource } from '../hooks/usePublicResource'

const formFieldClass = 'w-full rounded-xl border border-slate-400 bg-white p-3 text-slate-900 placeholder:text-slate-600 shadow-sm ring-1 ring-slate-200 transition focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/30'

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

  const today = new Date().toISOString().split('T')[0]
  const directoryError = departmentsError || doctorsError || servicesError

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name || !form.email || !form.phone || !form.dept || !form.date || !form.consent) {
      setStatus('Please complete required fields.')
      return
    }
    if (form.date < today) {
      setStatus('Appointment date cannot be in the past.')
      return
    }
    setLoading(true)
    setStatus('')
    try {
      const { message } = await apiRequest('/public/appointments', {
        method: 'POST',
        auth: false,
        body: JSON.stringify(form),
      })
      setForm(initialForm)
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
          <form onSubmit={submit} aria-label="Appointment request" className="bg-[#F8FAFC] p-5 sm:p-8 rounded-2xl space-y-4">
            {directoryError && <p role="alert" className="text-sm text-red-700">{directoryError}</p>}
            <label className="block space-y-2 text-sm font-medium text-slate-700">
              <span>Full name *</span>
              <input aria-label="Full name" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="John Doe" className={formFieldClass} />
            </label>
            <label className="block space-y-2 text-sm font-medium text-slate-700">
              <span>Email address *</span>
              <input aria-label="Email address" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" type="email" autoComplete="email" className={formFieldClass} />
            </label>
            <label className="block space-y-2 text-sm font-medium text-slate-700">
              <span>Phone number *</span>
              <input aria-label="Phone number" required value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+234 800 000 0000" type="tel" autoComplete="tel" className={formFieldClass} />
            </label>
            <label className="block space-y-2 text-sm font-medium text-slate-700">
              <span>Date of birth</span>
              <input aria-label="Date of birth" value={form.dob} onChange={e => setForm({ ...form, dob: e.target.value })} type="date" className={formFieldClass} />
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
              {loading ? 'Submitting...' : 'Submit Appointment'}
            </button>
            {status && <p role="status" aria-live="polite" className="text-sm text-[#003B3D]">{status}</p>}
          </form>
          <div className="space-y-6">
            <img src="https://res.cloudinary.com/hpjbmdes/image/upload/f_auto,q_auto,w_600/v1794953032/Doctor-patient_consultation_fd66fc90_2K.jpg" alt="Consultation" loading="lazy" className="rounded-2xl w-full object-cover aspect-video" />
            <div className="bg-[#F8FAFC] p-6 rounded-2xl">
              <h3 className="font-serif text-xl text-[#003B3D] mb-3">Guidelines</h3>
            <ul className="text-gray-600 text-sm space-y-4">
              <li><strong>Provide Accurate Personal Information:</strong> Enter your correct full name, phone number, email and other requested details so the hospital can contact you and maintain proper appointment records.</li>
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
    </div>
  )
}
