import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiRequest } from '../lib/api'

export default function WalletTopUp() {
  const [searchParams] = useSearchParams()
  const [cardNumber, setCardNumber] = useState(searchParams.get('cardNumber') || '')
  const [email, setEmail] = useState('')
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const submitTopup = async (event) => {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { authorizationUrl } = await apiRequest('/public/wallet/topups', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({ cardNumber, email, amount }),
      })
      const checkoutUrl = new URL(authorizationUrl)
      if (checkoutUrl.protocol !== 'https:' || checkoutUrl.hostname !== 'checkout.paystack.com') {
        throw new Error('The payment provider returned an unsafe checkout URL.')
      }
      window.location.assign(checkoutUrl.href)
    } catch (requestError) {
      setError(requestError.message || 'Unable to start your wallet top-up.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-[70vh] bg-slate-50 px-4 py-16 sm:px-6">
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
        <p className="text-sm font-semibold uppercase tracking-widest text-[#8A5A10]">Patient payments</p>
        <h1 className="mt-2 font-serif text-3xl text-[#003B3D]">Top up your hospital wallet</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Enter your hospital wallet card number and choose an amount. You will be redirected to Paystack's secure checkout to pay with an eligible bank card or supported payment method.
        </p>
        <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
          The hospital wallet card number is an account identifier, not a bank-card number. Never enter your bank-card details on this page.
        </div>
        <form onSubmit={submitTopup} className="mt-6 space-y-4">
          <label className="block space-y-2 text-sm font-semibold text-slate-800">
            <span>Hospital wallet card number</span>
            <input
              required
              autoComplete="off"
              maxLength={28}
              value={cardNumber}
              onChange={(event) => setCardNumber(event.target.value.toUpperCase())}
              placeholder="AVH-…"
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 font-mono text-slate-900 focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/20"
            />
          </label>
          <label className="block space-y-2 text-sm font-semibold text-slate-800">
            <span>Email for payment receipt</span>
            <input
              required
              type="email"
              autoComplete="email"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/20"
            />
          </label>
          <label className="block space-y-2 text-sm font-semibold text-slate-800">
            <span>Amount (NGN)</span>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="1000.00"
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 focus:border-[#003B3D] focus:outline-none focus:ring-2 focus:ring-[#003B3D]/20"
            />
          </label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={loading} className="w-full rounded-xl bg-[#003B3D] px-5 py-3 font-semibold text-white transition hover:bg-[#082B3B] disabled:cursor-not-allowed disabled:opacity-60">
            {loading ? 'Connecting to secure checkout…' : 'Continue to secure payment'}
          </button>
        </form>
        <p className="mt-5 text-center text-sm text-slate-500">
          <Link to="/" className="font-medium text-[#003B3D] hover:underline">Return to Avenor</Link>
        </p>
      </div>
    </div>
  )
}
