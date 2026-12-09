const formatMoney = (kobo, currency = 'NGN') => new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency,
}).format((Number(kobo) || 0) / 100)

const transactionTitle = (type) => ({
  topup: 'Wallet top-up',
  card_purchase: 'Payment card purchase',
  appointment_payment: 'Appointment payment',
  office_payment: 'Point-of-sale payment',
  refund: 'Wallet refund',
}[type] || 'Patient wallet transaction')

export default function WalletReceipt({ transaction, patientName, cardNumber, cardLastFour, balanceKobo }) {
  const lastFour = cardLastFour || cardNumber?.slice(-4)
  const maskedCard = lastFour ? `•••• ${lastFour}` : ''

  return (
    <article className="wallet-pos-receipt" aria-label="Patient wallet payment receipt">
      <header className="text-center">
        <p className="text-lg font-bold tracking-wide">AVENOR</p>
        <p className="text-[0.65rem] font-semibold uppercase tracking-[0.16em]">International Hospital</p>
        <p className="mt-4 border-y border-dashed border-black py-2 text-sm font-bold uppercase">
          {transactionTitle(transaction.type)}
        </p>
      </header>
      <dl className="mt-4 space-y-2 text-xs">
        <div className="flex justify-between gap-3">
          <dt>Patient</dt><dd className="max-w-[42mm] text-right font-semibold">{patientName || 'Patient'}</dd>
        </div>
        {maskedCard && <div className="flex justify-between gap-3"><dt>Wallet card</dt><dd>{maskedCard}</dd></div>}
        <div className="flex justify-between gap-3"><dt>Status</dt><dd className="font-semibold uppercase">{transaction.status}</dd></div>
        <div className="flex justify-between gap-3"><dt>Date</dt><dd>{transaction.createdAt ? new Date(transaction.createdAt).toLocaleString() : 'Not available'}</dd></div>
        <div className="flex justify-between gap-3"><dt>Description</dt><dd className="max-w-[42mm] text-right">{transaction.description}</dd></div>
      </dl>
      <div className="mt-4 border-y border-dashed border-black py-3">
        <div className="flex justify-between gap-3 text-sm font-bold">
          <span>Amount</span>
          <span>{formatMoney(transaction.amountKobo, transaction.currency || 'NGN')}</span>
        </div>
        {balanceKobo != null && (
          <div className="mt-2 flex justify-between gap-3 text-xs">
            <span>Wallet balance</span><span>{formatMoney(balanceKobo, transaction.currency || 'NGN')}</span>
          </div>
        )}
      </div>
      <p className="mt-3 break-all text-center font-mono text-[0.6rem]">Ref: {transaction.reference}</p>
      <p className="mt-4 text-center text-[0.65rem]">Thank you. Keep this receipt for your records.</p>
    </article>
  )
}
