// Failed CSS faces stay in the error state after a network outage. Recreate
// their declarations in place so unicode-range still controls the downloads.
export function retryFailedFonts() {
  const failed = new Set<string>()
  document.fonts.forEach((face) => {
    if (face.status === 'error') failed.add(face.family.replace(/['"]/g, ''))
  })
  if (!failed.size) return
  for (const sheet of Array.from(document.styleSheets)) {
    if (sheet.href && new URL(sheet.href).origin !== location.origin) continue
    Array.from(sheet.cssRules).forEach((rule, index) => {
      if (!(rule instanceof CSSFontFaceRule)) return
      if (!failed.has(rule.style.fontFamily.replace(/['"]/g, ''))) return
      sheet.insertRule(rule.cssText, index)
      sheet.deleteRule(index + 1)
    })
  }
}

// A deferred preview may request more unicode ranges after its first layout.
// Let the measurement observer commit the new pages before print or rasterization.
export async function readyToExport() {
  const preview = document.getElementById('print-area')
  if (!preview) return false
  const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  const deadline = performance.now() + 15000
  do {
    await frame()
    if (preview.ariaBusy === 'true' || document.fonts.status === 'loading') continue
    const images = Array.from(preview.querySelectorAll('img'))
    await Promise.all(images.map((image) => image.decode().catch(() => undefined)))
    await frame()
    await frame()
    if (preview.ariaBusy !== 'true' && document.fonts.status === 'loaded'
      && images.every((image) => image.isConnected)) return true
  } while (performance.now() < deadline)
  return false
}
