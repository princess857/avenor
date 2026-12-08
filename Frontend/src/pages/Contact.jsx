import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Phone, Mail, MapPin, Clock } from 'lucide-react'
import { apiRequest } from '../lib/api'
import { useSiteContent } from '../hooks/useSiteContent'

export default function Contact() {
  const { getContent } = useSiteContent()
  const address = getContent('Contact', 'Address', '').trim()
  const phone = getContent('Contact', 'Phone Number', '').trim()
  const email = getContent('Contact', 'Email Address', '').trim()
  const hours = getContent('Contact', 'Hours', '').trim()
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' })
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name || !form.email || !form.message) {
      setStatus('Please complete required fields.')
      return
    }
    setLoading(true)
    setStatus('')
    try {
      const { message } = await apiRequest('/public/contact', {
        method: 'POST',
        auth: false,
        body: JSON.stringify(form),
      })
      setStatus(message)
      setForm({ name: '', email: '', phone: '', subject: '', message: '' })
    } catch (error) {
      setStatus(error.message || 'Unable to send your message. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="bg-white">
      <section className="pt-28 sm:pt-32 md:pt-[136px] pb-10 sm:pb-12 bg-[#003B3D] text-white">
        <div className="max-w-6xl mx-auto px-6">
          <p className="text-[#DFAF55] uppercase tracking-widest text-sm font-semibold mb-2">We're Here to Help</p>
          <h1 className="font-serif text-4xl mb-3">Contact Us</h1>
          <p className="text-white/80 max-w-2xl">We are here to help with your healthcare needs.</p>
        </div>
      </section>

      <section className="py-16">
        <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-2 gap-8">
          <div className="space-y-4">
            {[
              { icon: MapPin, label: 'Address', value: address || 'Address not provided', href: null },
              { icon: Phone, label: 'Phone', value: phone || 'Phone number not provided', href: phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : null },
              { icon: Mail, label: 'Email', value: email || 'Email address not provided', href: email ? `mailto:${email}` : null },
              { icon: Clock, label: 'Hours', value: hours || 'Operating hours not provided', href: null },
            ].map(({ icon: Icon, label, value, href }) => (
              <div key={label} className="flex items-center gap-4 bg-[#F8FAFC] p-4 rounded-xl">
                <Icon className="text-[#F4BE65]" size={20} />
                <div>
                  <p className="text-sm text-gray-500">{label}</p>
                  {href ? <a href={href} className="text-[#003B3D] font-medium hover:underline">{value}</a> : <p className="text-[#003B3D] font-medium">{value}</p>}
                </div>
              </div>
            ))}
            <img src="https://res.cloudinary.com/hpjbmdes/image/upload/f_auto,q_auto,w_600/v1794952914/Emergency_entrance_building_exte__c92e5dc2_2K.jpg" alt="Entrance" loading="lazy" className="rounded-2xl w-full object-cover aspect-video" />
          </div>
          <form onSubmit={submit} aria-label="Contact us" className="space-y-5 rounded-2xl border border-[#CBD5E1] border-t-4 border-t-[#DFAF55] bg-white p-5 shadow-[0_24px_60px_-12px_rgba(0,59,61,0.32)] ring-1 ring-[#003B3D]/10 sm:p-8">
            <div className="mb-2">
              <p className="text-sm font-semibold uppercase tracking-widest text-[#8A5A10]">Get in touch</p>
              <h2 className="mt-1 font-serif text-2xl text-[#003B3D]">Send us a message</h2>
              <p className="mt-2 text-sm leading-6 text-[#475569]">Complete the form below and our team will be in touch.</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="contact-name" className="block text-sm font-semibold text-[#1E293B]">Full name <span className="text-[#B42318]">*</span></label>
              <input id="contact-name" required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Your full name" autoComplete="name" className="w-full rounded-xl border border-[#94A3B8] bg-white px-4 py-3 text-[#0F172A] placeholder:text-[#64748B] focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/20" />
            </div>
            <div className="space-y-2">
              <label htmlFor="contact-email" className="block text-sm font-semibold text-[#1E293B]">Email address <span className="text-[#B42318]">*</span></label>
              <input id="contact-email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" type="email" autoComplete="email" className="w-full rounded-xl border border-[#94A3B8] bg-white px-4 py-3 text-[#0F172A] placeholder:text-[#64748B] focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/20" />
            </div>
            <div className="space-y-2">
              <label htmlFor="contact-phone" className="block text-sm font-semibold text-[#1E293B]">Phone number <span className="font-normal text-[#64748B]">(optional)</span></label>
              <input id="contact-phone" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="Your phone number" type="tel" autoComplete="tel" className="w-full rounded-xl border border-[#94A3B8] bg-white px-4 py-3 text-[#0F172A] placeholder:text-[#64748B] focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/20" />
            </div>
            <div className="space-y-2">
              <label htmlFor="contact-subject" className="block text-sm font-semibold text-[#1E293B]">Subject <span className="font-normal text-[#64748B]">(optional)</span></label>
              <input id="contact-subject" value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} placeholder="What is this regarding?" className="w-full rounded-xl border border-[#94A3B8] bg-white px-4 py-3 text-[#0F172A] placeholder:text-[#64748B] focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/20" />
            </div>
            <div className="space-y-2">
              <label htmlFor="contact-message" className="block text-sm font-semibold text-[#1E293B]">Message <span className="text-[#B42318]">*</span></label>
              <textarea id="contact-message" required value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} placeholder="How can we help you?" rows={5} className="w-full resize-y rounded-xl border border-[#94A3B8] bg-white px-4 py-3 text-[#0F172A] placeholder:text-[#64748B] focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/20" />
            </div>
            <button type="submit" disabled={loading} className="w-full rounded-xl bg-[#F4BE65] py-3 font-semibold text-[#002B30] shadow-sm transition hover:bg-[#FFD78D] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#003B3D] disabled:cursor-not-allowed disabled:opacity-70">
              {loading ? 'Sending...' : 'Send Message'}
            </button>
            {status && <p role="status" aria-live="polite" className="text-sm text-[#003B3D]">{status}</p>}
          </form>
        </div>
      </section>

      <section className="py-16 bg-[#F8FAFC]">
        <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-2 gap-8">
          <img src="https://res.cloudinary.com/hpjbmdes/image/upload/f_auto,q_auto,w_600/v1794953032/Doctor-patient_consultation_fd66fc90_2K.jpg" alt="Consultation" loading="lazy" className="rounded-2xl w-full object-cover aspect-video" />
          <img src="https://res.cloudinary.com/hpjbmdes/image/upload/f_auto,q_auto,w_600/v1794952824/Changing_patient_experience_inte__74596633_2K.jpg" alt="Interior" loading="lazy" className="rounded-2xl w-full object-cover aspect-video" />
        </div>
      </section>

      <section className="py-16 text-center">
        <Link to="/book-appointment" className="bg-[#F4BE65] text-[#002B30] font-semibold px-6 py-3 rounded-xl hover:bg-[#FFD78D] transition">Book an Appointment</Link>
      </section>
    </div>
  )
}
