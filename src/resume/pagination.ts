import type { CoreResumeSection, ResumeModuleKind } from './model'
import type { ResumeLayout } from './templates'

export type Column = 'main' | 'sidebar'
export type SectionKind = ResumeModuleKind | CoreResumeSection | 'profile'

export function isShortSection(kind: SectionKind) {
  return kind === 'skills' || kind === 'education' || kind === 'certification' || kind === 'language' || kind === 'award'
}

export function columnFor(layout: ResumeLayout, kind: SectionKind): Column {
  if (layout === 'sidebar-left' && (kind === 'profile' || (isShortSection(kind) && kind !== 'education'))) return 'sidebar'
  if (layout === 'sidebar-right' && isShortSection(kind)) return 'sidebar'
  return 'main'
}

// Only adjacent, visible sections can form a row. A rejected section stays
// full-width and its neighbour may still pair with the following section.
export function pairAdjacent<T>(items: T[], eligible: (item: T) => boolean): T[][] {
  const rows: T[][] = []
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]
    if (i + 1 < items.length && eligible(item) && eligible(items[i + 1])) rows.push([item, items[++i]])
    else rows.push([item])
  }
  return rows
}

type Measured<T> = { block: T; height: number }

export function paginateMeasuredBlocks<T>(
  blocks: Measured<T>[],
  availableHeight: number,
  gap: number,
  split: (block: T, remaining: number) => Measured<T>[],
): T[][] {
  const pages: T[][] = [[]]
  let used = 0
  function place({ block, height }: Measured<T>) {
    let page = pages[pages.length - 1]
    if (page.length && used + gap + height > availableHeight) {
      page = []
      pages.push(page)
      used = 0
    }
    used += (page.length ? gap : 0) + height
    page.push(block)
  }
  for (const item of blocks) {
    if (item.height <= availableHeight) place(item)
    else split(item.block, availableHeight - used - (used ? gap : 0)).forEach(place)
  }
  return pages
}

export function combineColumns<T>(main: T[][], sidebar: T[][]) {
  return Array.from({ length: Math.max(main.length, sidebar.length) }, (_, i) => ({
    main: main[i] ?? [],
    sidebar: sidebar[i] ?? [],
  }))
}
