import { useCallback, useEffect, useRef, useState } from 'react'
import { ExternalLink, History, Printer, RefreshCw, ShieldAlert, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Modal } from '../components/Modal'
import { apiRequest } from '../../lib/api'
import WalletCardArtwork from '../../components/WalletCardArtwork'
import WalletCardActions from '../../components/WalletCardActions'
import WalletReceiptDialog from '../../components/WalletReceiptDialog'

const money = (kobo) => new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
}).format((Number(kobo) || 0) / 100)

const newIdempotencyKey = () => window.crypto.randomUUID()

export default function WalletManagement() {
  const [accounts, setAccounts] = useState([])
  const [walletPage, setWalletPage] = useState(1)
  const [walletPagination, setWalletPagination] = useState({ page: 1, total: 0, totalPages: 1 })
  const [loadingAccounts, setLoadingAccounts] = useState(true)
  const [accountsError, setAccountsError] = useState('')
  const [feeForm, setFeeForm] = useState({ appointmentFee: '', cardFee: '' })
  const [feesLoading, setFeesLoading] = useState(true)
  const [feesSaving, setFeesSaving] = useState(false)
  const [feesError, setFeesError] = useState('')
  const [feesMessage, setFeesMessage] = useState('')
  const [printAccount, setPrintAccount] = useState(null)
  const printCardRef = useRef(null)
  const [chargingAccount, setChargingAccount] = useState(null)
  const [charge, setCharge] = useState({ description: '', amount: '' })
  const [chargeKey, setChargeKey] = useState('')
  const [chargeError, setChargeError] = useState('')
  const [charging, setCharging] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [historyAccount, setHistoryAccount] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [refundTarget, setRefundTarget] = useState(null)
  const [refundReason, setRefundReason] = useState('')
  const [refundError, setRefundError] = useState('')
  const [refunding, setRefunding] = useState(false)
  const [statusError, setStatusError] = useState('')

  const loadAccounts = useCallback(async (page = walletPage) => {
    setLoadingAccounts(true)
    setAccountsError('')
    try {
      const response = await apiRequest(`/admin/wallet/accounts?page=${page}&limit=50`)
      if (
        !Array.isArray(response.data) ||
        !response.pagination ||
        typeof response.pagination.total !== 'number' ||
        typeof response.pagination.totalPages !== 'number'
      ) {
        throw new Error('The server returned invalid wallet data.')
      }
      setAccounts(response.data)
      setWalletPagination(response.pagination)
    } catch (error) {
      setAccountsError(error.message || 'Unable to load hospital wallet accounts.')
      setAccounts([])
    } finally {
      setLoadingAccounts(false)
    }
  }, [walletPage])

  useEffect(() => {
    ;(async () => {
      await loadAccounts()
    })()
  }, [loadAccounts])

  useEffect(() => {
    let active = true
    apiRequest('/admin/wallet/settings')
      .then(({ data }) => {
        if (!active) return
        setFeeForm({
          appointmentFee: data.appointmentFeeKobo ? (data.appointmentFeeKobo / 100).toFixed(2) : '',
          cardFee: data.cardFeeKobo ? (data.cardFeeKobo / 100).toFixed(2) : '',
        })
      })
      .catch((error) => {
        if (active) setFeesError(error.message || 'Unable to load payment fees.')
      })
      .finally(() => {
        if (active) setFeesLoading(false)
      })
    return () => { active = false }
  }, [])

  const saveFees = async (event) => {
    event.preventDefault()
    setFeesSaving(true)
    setFeesError('')
    setFeesMessage('')
    try {
      const { data } = await apiRequest('/admin/wallet/settings', {
        method: 'PATCH',
        body: JSON.stringify(feeForm),
      })
      setFeeForm({
        appointmentFee: (data.appointmentFeeKobo / 100).toFixed(2),
        cardFee: (data.cardFeeKobo / 100).toFixed(2),
      })
      setFeesMessage('Patient payment fees saved.')
    } catch (error) {
      setFeesError(error.message || 'Unable to save patient payment fees.')
    } finally {
      setFeesSaving(false)
    }
  }

  const openCharge = (account) => {
    setChargingAccount(account)
    setCharge({ description: '', amount: '', cardNumber: '' })
    setChargeKey(newIdempotencyKey())
    setChargeError('')
  }

  const updateCharge = (field, value) => {
    setCharge((current) => ({ ...current, [field]: value }))
    setChargeKey(newIdempotencyKey())
  }

  const submitCharge = async (event) => {
    event.preventDefault()
    if (!chargingAccount || !chargeKey) return
    setCharging(true)
    setChargeError('')
    try {
      const { data } = await apiRequest(`/admin/wallet/accounts/${encodeURIComponent(chargingAccount.id)}/charges`, {
        method: 'POST',
        headers: { 'Idempotency-Key': chargeKey },
        body: JSON.stringify(charge),
      })
      setChargingAccount(null)
      setReceipt({
        transaction: data.transaction,
        patientName: data.invoice.patient_name || chargingAccount.patientName,
        cardNumber: chargingAccount.cardNumber,
        balanceKobo: data.balanceKobo,
      })
      await loadAccounts()
    } catch (error) {
      setChargeError(error.message || 'Unable to complete this wallet payment.')
    } finally {
      setCharging(false)
    }
  }

  const openHistory = async (account) => {
    setHistoryAccount(account)
    setTransactions([])
    setHistoryError('')
    setHistoryLoading(true)
    try {
      const { data } = await apiRequest(`/admin/wallet/accounts/${encodeURIComponent(account.id)}/transactions`)
      if (!Array.isArray(data)) throw new Error('The server returned invalid wallet transaction data.')
      setTransactions(data)
    } catch (error) {
      setHistoryError(error.message || 'Unable to load wallet activity.')
    } finally {
      setHistoryLoading(false)
    }
  }

  const setCardStatus = async (account) => {
    setStatusError('')
    try {
      await apiRequest(`/admin/wallet/accounts/${encodeURIComponent(account.id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: account.status === 'active' ? 'suspended' : 'active' }),
      })
      await loadAccounts()
    } catch (error) {
      setStatusError(error.message || 'Unable to update card status.')
    }
  }

  const refundPayment = async (event) => {
    event.preventDefault()
    if (!refundTarget) return
    setRefunding(true)
    setRefundError('')
    try {
      const { data } = await apiRequest(`/admin/wallet/transactions/${encodeURIComponent(refundTarget._id)}/refund`, {
        method: 'POST',
        body: JSON.stringify({ reason: refundReason }),
      })
      setRefundTarget(null)
      setRefundReason('')
      setReceipt({
        transaction: data.transaction,
        patientName: historyAccount?.patientName,
        cardNumber: historyAccount?.cardNumber,
        balanceKobo: data.balanceKobo,
      })
      if (historyAccount) await openHistory(historyAccount)
      await loadAccounts()
    } catch (error) {
      setRefundError(error.message || 'Unable to refund this office payment.')
    } finally {
      setRefunding(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold text-[#0F172A] dark:text-white">Patient Wallet Cards</h1>
          <p className="text-sm text-[#64748B] dark:text-[#94A3B8]">
            Review patient cards, configure fees, and record wallet-funded point-of-sale payments.
          </p>
        </div>
        <Link to="/admin/billing" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-gray-200 px-4 text-sm dark:border-[#1E3A3D]">
          <Wallet size={16} aria-hidden="true" /> View invoices
        </Link>
      </header>

      <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-100">
        The hospital card number identifies a patient wallet; it is not a debit or credit card number. Online top-ups redirect to Paystack-hosted checkout. Staff cannot enter or store bank-card details here.
      </div>

      <section className="admin-glass-surface rounded-2xl border border-[var(--border-default)] p-5">
        <h2 className="font-semibold text-[#0F172A] dark:text-white">Patient payment fees</h2>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Appointment fees are debited from the patient wallet when a request is submitted. The one-time card fee is collected through Paystack before a card is issued.
        </p>
        <form onSubmit={saveFees} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-sm font-medium">
            <span className="block">Appointment fee (NGN)</span>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={feeForm.appointmentFee}
              onChange={(event) => setFeeForm((current) => ({ ...current, appointmentFee: event.target.value }))}
              placeholder="e.g. 5000.00"
              disabled={feesLoading}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 dark:border-[#1E3A3D] dark:bg-[#163A3F]"
            />
          </label>
          <label className="space-y-2 text-sm font-medium">
            <span className="block">Payment card fee (NGN)</span>
            <input
              required
              type="number"
              min="0.01"
              step="0.01"
              value={feeForm.cardFee}
              onChange={(event) => setFeeForm((current) => ({ ...current, cardFee: event.target.value }))}
              placeholder="e.g. 2500.00"
              disabled={feesLoading}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 dark:border-[#1E3A3D] dark:bg-[#163A3F]"
            />
          </label>
          {feesError && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{feesError}</p>}
          {feesMessage && <p role="status" className="text-sm text-green-700 sm:col-span-2">{feesMessage}</p>}
          <button type="submit" disabled={feesLoading || feesSaving} className="min-h-11 rounded-xl bg-[#003B3D] px-5 text-sm font-semibold text-white disabled:opacity-60 sm:col-span-2">
            {feesLoading ? 'Loading fees…' : feesSaving ? 'Saving fees…' : 'Save patient fees'}
          </button>
        </form>
      </section>

      {(accountsError || statusError) && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{statusError || accountsError}</p>}

      <section className="admin-glass-surface overflow-hidden rounded-2xl border border-[var(--border-default)]">
        <div className="flex flex-col gap-3 border-b border-[var(--border-default)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-[#0F172A] dark:text-white">Issued cards</h2>
            <p className="text-sm text-[var(--text-muted)]">
              {walletPagination.total} wallet account{walletPagination.total === 1 ? '' : 's'} · Page {walletPagination.page} of {walletPagination.totalPages}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/wallet/top-up" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm dark:border-[#1E3A3D]">
              Patient top-up portal <ExternalLink size={14} aria-hidden="true" />
            </Link>
            <button type="button" onClick={() => loadAccounts()} disabled={loadingAccounts} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-gray-200 px-3 text-sm disabled:opacity-50 dark:border-[#1E3A3D]">
              <RefreshCw size={14} aria-hidden="true" /> Refresh
            </button>
          </div>
        </div>
        {loadingAccounts ? (
          <p role="status" className="p-8 text-center text-sm text-[var(--text-muted)]">Loading wallet accounts…</p>
        ) : accounts.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-muted)]">No hospital wallet cards have been issued.</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="admin-data-table w-full min-w-[72rem] text-sm">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-left">Patient</th>
                  <th className="px-4 py-3 text-left">Hospital card number</th>
                  <th className="px-4 py-3 text-right">Available balance</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((account) => (
                  <tr key={account.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{account.patientName || 'Patient record'}</p>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">{account.patientEmail || 'No email on record'}</p>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {account.patientPhone || 'No phone on record'}
                        {account.patientMedicalRecordNumber ? ` · MRN ${account.patientMedicalRecordNumber}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono">{account.cardNumber}</td>
                    <td className="px-4 py-3 text-right font-semibold">{money(account.balanceKobo)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${account.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800'}`}>
                        {account.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => openCharge(account)} disabled={account.status !== 'active'} className="rounded-lg bg-[#003B3D] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Charge card</button>
                        <button type="button" onClick={() => openHistory(account)} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-[#1E3A3D]">
                          <History size={13} aria-hidden="true" /> Activity
                        </button>
                        <Link to={`/wallet/top-up?cardNumber=${encodeURIComponent(account.cardNumber)}`} target="_blank" rel="noreferrer" className="rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-[#1E3A3D]">Top up</Link>
                        <button type="button" onClick={() => setPrintAccount(account)} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-[#1E3A3D]">
                          <Printer size={13} aria-hidden="true" /> Print card
                        </button>
                        <button type="button" onClick={() => setCardStatus(account)} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-[#1E3A3D]">
                          <ShieldAlert size={13} aria-hidden="true" /> {account.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border-default)] p-4">
              <button
                type="button"
                onClick={() => setWalletPage((page) => Math.max(1, page - 1))}
                disabled={loadingAccounts || walletPage <= 1}
                className="min-h-10 rounded-lg border border-gray-200 px-4 text-sm font-medium disabled:opacity-50 dark:border-[#1E3A3D]"
              >
                Previous
              </button>
              <span className="text-center text-xs text-[var(--text-muted)]">
                Showing {accounts.length} of {walletPagination.total} issued cards
              </span>
              <button
                type="button"
                onClick={() => setWalletPage((page) => Math.min(walletPagination.totalPages, page + 1))}
                disabled={loadingAccounts || walletPage >= walletPagination.totalPages}
                className="min-h-10 rounded-lg border border-gray-200 px-4 text-sm font-medium disabled:opacity-50 dark:border-[#1E3A3D]"
              >
                Next
              </button>
            </div>
          </>
        )}
      </section>

      <Modal
        isOpen={Boolean(printAccount)}
        onClose={() => setPrintAccount(null)}
        title="Print patient payment card"
        size="md"
        contentClassName="wallet-card-print-dialog"
      >
        {printAccount && (
          <div className="space-y-4">
            <p className="wallet-card-print-controls text-sm text-gray-600 dark:text-gray-300">
              Card for {printAccount.patientName || 'Patient'} · {printAccount.cardNumber}
            </p>
            <div className="wallet-card-print">
              <WalletCardArtwork card={printAccount} patientName={printAccount.patientName || 'Patient'} cardRef={printCardRef} />
            </div>
            <WalletCardActions cardRef={printCardRef} cardNumber={printAccount.cardNumber} />
          </div>
        )}
      </Modal>

      <Modal isOpen={Boolean(chargingAccount)} onClose={() => { if (!charging) setChargingAccount(null) }} title="Charge hospital wallet" size="md">
        {chargingAccount && (
          <form onSubmit={submitCharge} className="space-y-4">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {chargingAccount.patientName || 'Patient'} · card <span className="font-mono">{chargingAccount.cardNumber}</span>
            </p>
            <label className="block space-y-2 text-sm font-medium">
              <span>Patient payment card number</span>
              <input
                required
                autoComplete="off"
                maxLength={28}
                value={charge.cardNumber}
                onChange={(event) => updateCharge('cardNumber', event.target.value.toUpperCase())}
                placeholder="Enter the patient's AVH card number"
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 font-mono dark:border-[#1E3A3D] dark:bg-[#163A3F]"
              />
            </label>
            <label className="block space-y-2 text-sm font-medium">
              <span>Charge or service description</span>
              <input required maxLength={120} value={charge.description} onChange={(event) => updateCharge('description', event.target.value)} placeholder="e.g., Consultation fee, medication, lab test" className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 dark:border-[#1E3A3D] dark:bg-[#163A3F]" />
            </label>
            <label className="block space-y-2 text-sm font-medium">
              <span>Amount (NGN)</span>
              <input required type="number" min="0.01" step="0.01" value={charge.amount} onChange={(event) => updateCharge('amount', event.target.value)} placeholder="1000.00" className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 dark:border-[#1E3A3D] dark:bg-[#163A3F]" />
            </label>
            <p className="text-xs text-gray-500">The charge is debited from the wallet balance and creates a paid invoice and receipt record.</p>
            {chargeError && <p role="alert" className="text-sm text-red-600">{chargeError}</p>}
            <button type="submit" disabled={charging} className="w-full rounded-xl bg-[#003B3D] py-3 font-semibold text-white disabled:opacity-60">
              {charging ? 'Processing…' : `Charge ${money(parseFloat(charge.amount || '0') * 100)}`}
            </button>
          </form>
        )}
      </Modal>

      <Modal isOpen={Boolean(historyAccount)} onClose={() => setHistoryAccount(null)} title="Wallet activity" size="lg">
        {historyAccount && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600 dark:text-gray-300">{historyAccount.patientName || 'Patient'} · {historyAccount.cardNumber}</p>
            {historyError && <p role="alert" className="text-sm text-red-600">{historyError}</p>}
            {historyLoading ? (
              <p role="status" className="py-6 text-center text-sm">Loading transactions…</p>
            ) : transactions.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">No wallet transactions yet.</p>
            ) : (
              <div className="max-h-[55vh] space-y-2 overflow-y-auto">
                {transactions.map((transaction) => {
                  const credit = transaction.type === 'topup' || transaction.type === 'refund'
                  return (
                    <div key={transaction._id} className="flex flex-col gap-2 rounded-xl border border-gray-200 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-[#1E3A3D]">
                      <div>
                        <p className="text-sm font-medium">{transaction.description}</p>
                        <p className="text-xs text-gray-500">{transaction.reference} · {new Date(transaction.createdAt).toLocaleString()}</p>
                        <p className="text-xs capitalize text-gray-500">{transaction.type.replaceAll('_', ' ')} · {transaction.status}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`font-semibold ${credit ? 'text-green-700' : 'text-gray-900 dark:text-white'}`}>
                          {credit ? '+' : '−'}{money(transaction.amountKobo)}
                        </span>
                        {transaction.type === 'office_payment' && transaction.status === 'succeeded' && !transaction.refundedKobo && (
                          <button type="button" onClick={() => { setRefundTarget(transaction); setRefundReason(''); setRefundError('') }} className="rounded-lg border border-amber-300 px-3 py-2 text-xs text-amber-800">Refund</button>
                        )}
                        {transaction.refundedKobo > 0 && <span className="text-xs text-amber-700">Refunded</span>}
                        {transaction.status !== 'pending' && (
                          <button
                            type="button"
                            onClick={() => setReceipt({
                              transaction,
                              patientName: historyAccount.patientName,
                              cardNumber: historyAccount.cardNumber,
                            })}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-[#003B3D]"
                          >
                            Print receipt
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal isOpen={Boolean(refundTarget)} onClose={() => { if (!refunding) setRefundTarget(null) }} title="Refund office payment" size="md">
        {refundTarget && (
          <form onSubmit={refundPayment} className="space-y-4">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Refund {money(refundTarget.amountKobo)} to this patient's hospital wallet? The original ledger entry will remain unchanged.
            </p>
            <label className="block space-y-2 text-sm font-medium">
              <span>Refund reason</span>
              <textarea required maxLength={250} rows={3} value={refundReason} onChange={(event) => setRefundReason(event.target.value)} placeholder="Explain the reason for this refund..." className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 dark:border-[#1E3A3D] dark:bg-[#163A3F]" />
            </label>
            {refundError && <p role="alert" className="text-sm text-red-600">{refundError}</p>}
            <button type="submit" disabled={refunding} className="w-full rounded-xl bg-amber-700 py-3 font-semibold text-white disabled:opacity-60">
              {refunding ? 'Refunding…' : 'Refund to wallet'}
            </button>
          </form>
        )}
      </Modal>

      <WalletReceiptDialog receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  )
}
