import { useEffect } from 'react'
import { Printer, X } from 'lucide-react'
import WalletReceipt from './WalletReceipt'

export default function WalletReceiptDialog({ receipt, onClose }) {
  useEffect(() => {
    if (!receipt) return undefined
    document.body.classList.add('wallet-receipt-print-open')
    return () => document.body.classList.remove('wallet-receipt-print-open')
  }, [receipt])

  if (!receipt) return null

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/50 p-4">
      <section role="dialog" aria-modal="true" aria-label="Payment receipt" className="wallet-receipt-dialog relative max-h-[90vh] overflow-y-auto rounded-xl bg-white p-5 shadow-2xl">
        <div className="wallet-receipt-controls mb-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} aria-label="Close receipt" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-800">
            <X size={16} aria-hidden="true" /> Close
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#003B3D] px-3 text-sm font-semibold text-white">
            <Printer size={16} aria-hidden="true" /> Print receipt
          </button>
        </div>
        <WalletReceipt {...receipt} />
      </section>
    </div>
  )
}
