import { CreditCard } from 'lucide-react'

const walletMoney = (kobo) => new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
}).format((Number(kobo) || 0) / 100)

export default function WalletCardArtwork({ card, patientName, cardRef }) {
  return (
    <article
      ref={cardRef}
      aria-label={`Avenor hospital wallet card for ${patientName}`}
      className="relative mx-auto flex aspect-[1.586] w-full max-w-[32rem] flex-col justify-between overflow-hidden rounded-[1.4rem] bg-gradient-to-br from-[#003B3D] via-[#0B5558] to-[#102C45] p-5 text-white shadow-xl sm:p-7"
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-20 size-64 rounded-full border-[28px] border-white/5" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 size-56 rounded-full bg-[#F4BE65]/10 blur-2xl" />
      <div className="relative flex items-start justify-between gap-4">
        <div>
          <p className="font-serif text-lg font-bold tracking-wide">AVENOR</p>
          <p className="text-[0.6rem] font-semibold uppercase tracking-[0.24em] text-white/70">International Hospital</p>
        </div>
        <CreditCard size={26} className="text-[#F4BE65]" aria-hidden="true" />
      </div>
      <div className="relative">
        <p className="text-[0.6rem] font-semibold uppercase tracking-[0.2em] text-white/65">Hospital wallet number</p>
        <p className="mt-1 break-all font-mono text-lg font-semibold tracking-wider sm:text-2xl">{card.cardNumber}</p>
      </div>
      <div className="relative flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.55rem] font-semibold uppercase tracking-[0.2em] text-white/65">Cardholder</p>
          <p className="mt-1 truncate text-sm font-semibold uppercase tracking-wide sm:text-base">{patientName}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[0.55rem] font-semibold uppercase tracking-[0.2em] text-white/65">Available balance</p>
          <p className="mt-1 text-sm font-bold text-[#F4BE65] sm:text-base">{walletMoney(card.balanceKobo)}</p>
        </div>
      </div>
    </article>
  )
}
