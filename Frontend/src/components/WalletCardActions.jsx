import { useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { downloadWalletCardImage } from '../lib/walletCardImage'

export default function WalletCardActions({ cardRef, cardNumber }) {
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')

  const downloadImage = async () => {
    setDownloading(true)
    setError('')
    try {
      await downloadWalletCardImage(cardRef.current, cardNumber)
    } catch (downloadError) {
      setError(downloadError.message || 'Unable to create the wallet card image.')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <>
      <div className="wallet-card-print-controls flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-[#003B3D] hover:bg-slate-50"
        >
          <Printer size={16} aria-hidden="true" /> Print / Save as PDF
        </button>
        <button
          type="button"
          onClick={downloadImage}
          disabled={downloading}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#003B3D] px-3 text-sm font-semibold text-white hover:bg-[#082B3B] disabled:cursor-wait disabled:opacity-60"
        >
          <Download size={16} aria-hidden="true" />
          {downloading ? 'Preparing image…' : 'Download PNG image'}
        </button>
      </div>
      {error && <p role="alert" className="wallet-card-print-controls text-sm text-red-700">{error}</p>}
    </>
  )
}
