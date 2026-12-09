export async function downloadWalletCardImage(cardElement, cardNumber) {
  if (!cardElement) {
    throw new Error('The wallet card preview is not available.')
  }

  const safeCardNumber = String(cardNumber || '').replace(/[^a-z0-9-]/gi, '')
  if (!safeCardNumber) {
    throw new Error('The wallet card number is not available.')
  }

  if (document.fonts?.ready) await document.fonts.ready
  const { toPng } = await import('html-to-image')
  const image = await toPng(cardElement, { cacheBust: true, pixelRatio: 3 })
  const link = document.createElement('a')
  link.download = `avenor-wallet-card-${safeCardNumber}.png`
  link.href = image
  document.body.appendChild(link)
  link.click()
  link.remove()
}
