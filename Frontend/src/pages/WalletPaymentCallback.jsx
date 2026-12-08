import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { apiRequest } from '../lib/api'

export default function WalletPaymentCallback() {
  const [searchParams] = useSearchParams()
  const reference = searchParams.get('reference') || searchParams.get('trxref') || ''
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState(() => reference
    ? { status: 'loading', message: 'Confirming your payment with the provider…' }
    : { status: 'error', message: 'No payment reference was returned.' })

  useEffect(() => {
    if (!reference) return undefined
    let active = true
    apiRequest(`/public/wallet/topups/${encodeURIComponent(reference)}/verify`, { auth: false })
      .then(({ data }) => {
        if (!active) return
        const messages = {
          succeeded: 'Your payment has been verified and your hospital wallet has been credited.',
          failed: 'The payment was not completed. No wallet funds were added.',
          pending: 'The payment is still being confirmed. Check again in a moment.',
        }
        setResult({
          status: data.status,
          amountKobo: data.amountKobo,
          currency: data.currency,
          message: messages[data.status] || 'The payment status could not be determined.',
        })
      })
      .catch((error) => {
        if (active) setResult({
          status: 'error',
          message: error.message || 'Unable to confirm this payment. Try checking again.',
        })
      })
    return () => { active = false }
  }, [reference, attempt])

  const amount = result.amountKobo == null ? null : new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: result.currency || 'NGN',
  }).format(result.amountKobo / 100)

  return (
    <div className="min-h-[70vh] bg-slate-50 px-4 py-16 sm:px-6">
      <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-9">
        <p className="text-sm font-semibold uppercase tracking-widest text-[#8A5A10]">Patient payments</p>
        <h1 className="mt-2 font-serif text-3xl text-[#003B3D]">Wallet top-up status</h1>
        <p role={result.status === 'error' || result.status === 'failed' ? 'alert' : 'status'} className="mt-5 text-slate-700">
          {result.status === 'loading' && <span className="mr-2 inline-block size-3 animate-spin rounded-full border-2 border-[#003B3D] border-t-transparent" aria-hidden="true" />}
          {result.message}
        </p>
        {amount && <p className="mt-3 text-lg font-semibold text-[#003B3D]">{amount}</p>}
        {reference && <p className="mt-3 break-all font-mono text-xs text-slate-500">Reference: {reference}</p>}
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          {['pending', 'error'].includes(result.status) && (
            <button type="button" onClick={() => setAttempt((value) => value + 1)} className="rounded-xl border border-slate-300 px-5 py-3 font-semibold text-slate-800">
              Check status again
            </button>
          )}
          <Link to="/wallet/top-up" className="rounded-xl bg-[#003B3D] px-5 py-3 font-semibold text-white">Top up another card</Link>
        </div>
      </section>
    </div>
  )
}
