export type MeasurableBlockSpec = {
  key: string
  overflowPartCount: number
}

export function paginateMeasuredBlocks(
  blocks: MeasurableBlockSpec[],
  normalHeights: ReadonlyMap<string, number>,
  partHeights: ReadonlyMap<string, number>,
  availableHeight: number,
  gap: number,
): string[][] {
  if (availableHeight <= 0) return [blocks.map((block) => block.key)]

  const measurements = blocks.flatMap((block) => {
    const normalHeight = normalHeights.get(block.key) ?? 0
    if (normalHeight <= availableHeight || block.overflowPartCount === 0) {
      return [[block.key, normalHeight] as const]
    }
    return Array.from({ length: block.overflowPartCount }, (_, index) => {
      const key = `${block.key}::part::${index}`
      return [key, partHeights.get(key) ?? 0] as const
    })
  })

  const nextPages: string[][] = []
  let page: string[] = []
  let used = 0

  measurements.forEach(([key, height]) => {
    const addition = (page.length ? gap : 0) + height
    if (page.length && used + addition > availableHeight) {
      nextPages.push(page)
      page = []
      used = 0
    }
    page.push(key)
    used += (page.length > 1 ? gap : 0) + height
  })

  if (page.length || nextPages.length === 0) nextPages.push(page)
  return nextPages
}

export function arePagesEqual(a: string[][], b: string[][]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].length !== b[i].length) return false
    for (let j = 0; j < a[i].length; j += 1) {
      if (a[i][j] !== b[i][j]) return false
    }
  }
  return true
}
