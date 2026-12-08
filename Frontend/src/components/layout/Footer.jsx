import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Phone, Mail, MapPin, Clock, ArrowUp } from 'lucide-react'
import AvenorLogo from './AvenorLogo'
import { apiRequest } from '../../lib/api'
import { useSiteContent } from '../../hooks/useSiteContent'
import { usePublicResource } from '../../hooks/usePublicResource'

export default function Footer() {
  const [email, setEmail] = useState('')
  const [subStatus, setSubStatus] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const { getContent } = useSiteContent()
  const { data: services, error: servicesError } = usePublicResource('services')
  const address = getContent('Contact', 'Address', '').trim()
  const phone = getContent('Contact', 'Phone Number', '').trim()
  const emailAddress = getContent('Contact', 'Email Address', '').trim()
  const hours = getContent('Contact', 'Hours', '').trim()
  const year = new Date().getFullYear()

  const subscribe = async (e) => {
    e.preventDefault()
    setSubStatus('')
    setSubmitting(true)
    try {
      const { message } = await apiRequest('/public/newsletter', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ email }),
      })
      setSubStatus(message)
      setEmail('')
    } catch (error) {
      setSubStatus(error.message || 'Unable to save your subscription. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const scrollTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

  const navLinks = [
    ['Home', '/'], ['About Us', '/about'], ['Our Doctors', '/doctors'], ['Departments', '/departments'],
    ['Medical Services', '/services'], ['Facilities', '/facilities'], ['Book Appointment', '/book-appointment'], ['Contact Us', '/contact'],
  ]

  return (
    <footer className="bg-[#082B3B] text-white">
      <div className="max-w-7xl mx-auto px-6 py-20 lg:py-24 grid md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-16">
        <div className="lg:col-span-1">
          <AvenorLogo />
          <p className="text-white/60 text-sm leading-relaxed mt-6 lg:mt-8">
            {getContent('About', 'About Description', 'Avenor International Hospital is committed to delivering quality, compassionate and patient-centred healthcare.')}
          </p>
        </div>

        <div>
          <h4 className="font-serif text-[#DFAF55] text-base md:text-lg tracking-wide mb-6 lg:mb-8">Quick Navigation</h4>
          {navLinks.map(([l, p]) => (
            <Link key={l} to={p} className="block text-white/60 text-sm md:text-base mb-3 hover:text-[#FFD78D] transition">{l}</Link>
          ))}
        </div>

        <div>
          <h4 className="font-serif text-[#DFAF55] text-base md:text-lg tracking-wide mb-6 lg:mb-8">Our Services</h4>
          {servicesError && <p role="alert" className="mb-3 text-sm text-white/60">Services are temporarily unavailable.</p>}
          {services.map((service) => (
            <Link key={service.id} to="/services" className="block text-white/60 text-sm md:text-base mb-3 hover:text-[#FFD78D] transition">{service.name}</Link>
          ))}
          {services.length === 0 && <Link to="/services" className="block text-white/60 text-sm md:text-base mb-3 hover:text-[#FFD78D] transition">View services</Link>}
        </div>

        <div>
          <h4 className="font-serif text-[#DFAF55] text-base md:text-lg tracking-wide mb-6 lg:mb-8">Contact Information</h4>
          <div className="space-y-5 text-sm md:text-base">
            <div className="flex items-start gap-3"><MapPin size={17} className="text-[#DFAF55] mt-0.5" /><span>{address || 'Address not provided'}</span></div>
            <div className="flex items-center gap-3"><Phone size={17} className="text-[#DFAF55]" />{phone ? <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="hover:text-[#FFD78D] transition">{phone}</a> : <span>Phone number not provided</span>}</div>
            <div className="flex items-center gap-3"><Mail size={17} className="text-[#DFAF55]" />{emailAddress ? <a href={`mailto:${emailAddress}`} className="hover:text-[#FFD78D] transition">{emailAddress}</a> : <span>Email address not provided</span>}</div>
            <div className="flex items-start gap-3"><Clock size={17} className="text-[#DFAF55] mt-0.5" /><span>{hours || 'Operating hours not provided'}</span></div>
          </div>
          {phone && <p className="mt-8 text-sm text-white/50 md:text-base">Emergency contact: {phone}</p>}
        </div>
      </div>

      <section className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
        <div className="bg-[#003B3D]/90 backdrop-blur-lg rounded-[24px] p-5 sm:p-8 lg:p-12 border border-white/10 shadow-2xl">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="text-center lg:text-left flex-1">
              <h2 className="font-serif text-3xl sm:text-4xl text-white mb-4 lg:mb-5">Stay Connected</h2>
              <p className="text-white/60 text-sm lg:text-base mb-6 lg:mb-0">
                Register your email address for hospital updates, health information and announcements.
              </p>
            </div>
            <div className="flex-1 min-w-0">
              <form onSubmit={subscribe} className="flex w-full max-w-lg flex-col gap-3 sm:flex-row lg:ml-auto">
                <label htmlFor="newsletter-email" className="block text-sm font-medium text-white/80 mb-1 sm:hidden">Email address</label>
                <input
                  id="newsletter-email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  required
                  aria-describedby={subStatus ? 'newsletter-status' : undefined}
                  placeholder="Enter your email address"
                  className="min-w-0 w-full flex-1 px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl text-[#123B40] placeholder-[#64748B] bg-white border border-white/20 focus:border-[#DFAF55] focus:ring-1 focus:ring-[#DFAF55] transition"
                />
                <button type="submit" disabled={submitting} className="min-h-12 w-full sm:w-auto bg-[#DFAF55] text-[#123B40] font-semibold px-6 py-3.5 sm:py-4 rounded-xl hover:bg-[#FFD78D] transition whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60">{submitting ? 'Subscribing…' : 'Subscribe'}</button>
              </form>
              {subStatus && <p id="newsletter-status" role="status" aria-live="polite" className="mt-3 text-xs text-white/75">{subStatus}</p>}
            </div>
          </div>
          <p className="mt-6 lg:mt-8 text-center lg:text-left text-white/50 text-sm lg:text-base">Your email address is stored securely for hospital update subscriptions.</p>
        </div>
      </section>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-6 lg:py-8 flex flex-col lg:flex-row justify-between items-center gap-4 text-xs lg:text-sm text-white/40">
          <span>© {year} Avenor International Hospital. All rights reserved.</span>
          <div className="flex gap-6 lg:gap-8">
            <span>Privacy Policy</span>
            <span>Terms and Conditions</span>
            <button onClick={scrollTop} className="hover:text-[#F4BE65] flex items-center gap-1 transition"><ArrowUp size={14} /> Back to Top</button>
          </div>
        </div>
      </div>
    </footer>
  )
}
