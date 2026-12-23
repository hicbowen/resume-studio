import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  accentColorPresets,
  coreSectionTitles,
  hasEntryContent,
  type CoreResumeSection,
  type EducationItem,
  type ExperienceItem,
  type ProjectItem,
  type ResumeData,
  resumeFonts,
  type ResumeFontFamily,
  type ResumeDensity,
  type ResumeModuleItem,
  type ResumeTemplateId,
  type ResumeTypographyScale,
} from './model'
import { columnFor, combineColumns, isShortSection, paginateMeasuredBlocks, pairAdjacent, type Column, type SectionKind } from './pagination'
import { splitBlock } from './splitBlock'
import { getResumeTemplate, readableAccent, type ResumeLayout } from './templates'
import { sampleResume } from './sample'
import { Icon } from '../components/Icon'

const typographyOptions: Array<{ value: ResumeTypographyScale; label: string }> = [
  { value: 1, label: '更小一点' },
  { value: 2, label: '稍小' },
  { value: 3, label: '标准' },
  { value: 4, label: '稍大' },
  { value: 5, label: '更大一点' },
]

const densityOptions: Array<{ value: ResumeDensity; label: string }> = [
  { value: 'compact', label: '紧凑' },
  { value: 'normal', label: '标准' },
  { value: 'relaxed', label: '舒展' },
]

function SectionTitle({ children, ordinal }: { children: ReactNode; ordinal: number }) {
  return (
    <div className="resume-section-title">
      <span className="resume-section-marker" aria-hidden="true">{String(ordinal).padStart(2, '0')}</span>
      <h2>{children}</h2>
      <span className="resume-section-title-rule" aria-hidden="true" />
    </div>
  )
}

function formatPeriod(start: string, end: string) {
  return [start, end].filter((date) => date.trim()).join(' — ')
}

function HighlightText({ text, emphasizeMetrics }: { text: string; emphasizeMetrics: boolean }) {
  if (!emphasizeMetrics) return text
  const matches = Array.from(text.matchAll(/\d+(?:\.\d+)?(?:\s?(?:%|％|万元|元|美元|万|亿|倍|个|项|人|家|天|周|月|年|小时|分钟|秒|k|K|w|W))?(?:\+|以上|以内)?/g))
  if (!matches.length) return text
  const parts: ReactNode[] = []
  let cursor = 0
  matches.forEach((match, index) => {
    const start = match.index ?? cursor
    if (start > cursor) parts.push(text.slice(cursor, start))
    parts.push(<strong className="resume-metric" key={`metric-${index}`}>{match[0]}</strong>)
    cursor = start + match[0].length
  })
  if (cursor < text.length) parts.push(text.slice(cursor))
  return parts
}

function HighlightList({ items, emphasizeMetrics = false }: { items: string[]; emphasizeMetrics?: boolean }) {
  const highlights = items.map((item) => item.trim()).filter(Boolean)
  if (!highlights.length) return null
  return (
    <ul className="resume-highlights">
      {highlights.map((item, index) => <li key={`${index}-${item}`}><HighlightText text={item} emphasizeMetrics={emphasizeMetrics} /></li>)}
    </ul>
  )
}

function Entry({ title, subtitle, period, children }: {
  title: string
  subtitle: ReactNode
  period: string
  children: ReactNode
}) {
  const dated = Boolean(period.trim())
  return (
    <article className="resume-entry" data-dated={dated || undefined}>
      {(title.trim() || subtitle || dated) && (
        <div className="resume-entry-heading">
          {/* The splitter consumes DOM order. Keep dates ahead of wrapping links. */}
          {dated && <span className="resume-period">{period}<span className="date-dot" aria-hidden="true" /></span>}
          <div>
            {title.trim() && <h3>{title}</h3>}
            {subtitle && <p className="resume-entry-subtitle">{subtitle}</p>}
          </div>
        </div>
      )}
      {children}
    </article>
  )
}

function ExperienceEntry({ item, emphasizeMetrics }: { item: ExperienceItem; emphasizeMetrics: boolean }) {
  return (
    <Entry
      title={item.role}
      subtitle={[item.company, item.location].filter((part) => part.trim()).join(' · ')}
      period={formatPeriod(item.startDate, item.endDate)}
    >
      <HighlightList items={item.highlights} emphasizeMetrics={emphasizeMetrics} />
    </Entry>
  )
}

function ProjectEntry({ item, emphasizeMetrics }: { item: ProjectItem; emphasizeMetrics: boolean }) {
  const subtitle = item.link.trim()
    ? <>{item.role.trim() && `${item.role} · `}<span className="resume-project-link">{item.link}</span></>
    : item.role.trim()
  return (
    <Entry title={item.name} subtitle={subtitle} period={formatPeriod(item.startDate, item.endDate)}>
      <HighlightList items={item.highlights} emphasizeMetrics={emphasizeMetrics} />
    </Entry>
  )
}

function EducationEntry({ item }: { item: EducationItem }) {
  return (
    <Entry
      title={item.school}
      subtitle={[item.degree, item.major].filter((part) => part.trim()).join(' · ')}
      period={formatPeriod(item.startDate, item.endDate)}
    >
      {item.details.trim() && <p className="resume-entry-details">{item.details}</p>}
    </Entry>
  )
}

function ModuleEntry({ item }: { item: ResumeModuleItem }) {
  return (
    <Entry title={item.title} subtitle={item.subtitle.trim()} period={item.time}>
      {item.description.trim() && <p className="resume-entry-details">{item.description}</p>}
    </Entry>
  )
}

function profileHeader(profile: ResumeData['profile'], part: 'all' | 'name' | 'contacts') {
  const showName = part !== 'contacts' && Boolean(profile.fullName.trim() || profile.headline.trim())
  const contacts = part === 'name' ? [] : [
    { label: '邮箱', value: profile.email },
    { label: '电话', value: profile.phone },
    { label: '城市', value: profile.location },
    { label: '网站', value: profile.website },
  ].filter((contact) => contact.value.trim())
  const avatar = part !== 'name' && profile.showAvatar && profile.avatarDataUrl
  if (!showName && !contacts.length && !avatar) return null
  return (
    <header className="resume-header">
      <div className="resume-header-top">
        {avatar && <img className="resume-avatar" src={avatar} alt="个人头像" />}
        {(showName || contacts.length > 0) && (
          <div className="resume-header-info">
            {showName && (
              <div className="resume-name-group">
                {profile.fullName.trim() && <h1>{profile.fullName}</h1>}
                {profile.headline.trim() && <p>{profile.headline}</p>}
              </div>
            )}
            {contacts.length > 0 && (
              <div className="resume-contact-list">
                {contacts.map((contact) => (
                  <span className="resume-contact-item" key={contact.label}>
                    <span className="resume-contact-label">{contact.label}</span>
                    <span className="resume-contact-value">{contact.value}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  )
}

type Block = {
  key: string
  sectionId: string
  content?: ReactNode
  cells?: Block[][]
  fragment?: HTMLElement
}
type Sheet = Record<Column, Block[]>
type Layout = Sheet & { candidates: Map<string, Block[]> }

function buildLayout(data: ResumeData): Layout {
  const layout = getResumeTemplate(data.templateId).layout
  const result: Layout = { main: [], sidebar: [], candidates: new Map() }
  const { profile } = data
  const separateContacts = layout === 'sidebar-right'
  const header = profileHeader(profile, separateContacts ? 'name' : 'all')
  if (header) result[columnFor(layout, 'profile')].push({ key: 'profile', sectionId: 'profile', content: header })
  const contacts = separateContacts && profileHeader(profile, 'contacts')
  if (contacts) result.sidebar.push({ key: 'contacts', sectionId: 'profile', content: contacts })

  const emphasizeMetrics = data.templateId === 'data-impact'
  let ordinal = 0
  for (const id of data.sectionOrder) {
    if (data.visibility[id] === false) continue
    let kind: SectionKind = id as CoreResumeSection
    let title = coreSectionTitles[kind]
    let entries: ReactNode[]
    switch (id) {
      case 'summary':
        if (!data.summary.trim()) continue
        entries = [<p key="summary" className="resume-summary">{data.summary}</p>]
        break
      case 'experience':
        entries = data.experience.filter(hasEntryContent).map((item) => <ExperienceEntry key={item.id} item={item} emphasizeMetrics={emphasizeMetrics} />)
        break
      case 'projects':
        entries = data.projects.filter(hasEntryContent).map((item) => <ProjectEntry key={item.id} item={item} emphasizeMetrics={emphasizeMetrics} />)
        break
      case 'education':
        entries = data.education.filter(hasEntryContent).map((item) => <EducationEntry key={item.id} item={item} />)
        break
      case 'skills': {
        const skills = data.skills.filter((skill) => skill.trim())
        if (!skills.length) continue
        entries = [<div key="skills" className="resume-skill-list">{skills.map((skill, index) => <span key={index}>{skill}</span>)}</div>]
        break
      }
      default: {
        const module = data.modules.find((item) => item.id === id)
        if (!module) continue
        kind = module.kind
        title = module.title
        entries = module.items.filter(hasEntryContent).map((item) => <ModuleEntry key={item.id} item={item} />)
      }
    }
    if (!entries.length) continue
    ordinal += 1
    const blocks = entries.map((entry, index) => ({
      key: `section-${ordinal}-${index}`,
      sectionId: id,
      content: index ? entry : (
        <section className="resume-section-group">
          <SectionTitle ordinal={ordinal}>{title}</SectionTitle>
          {entry}
        </section>
      ),
    }))
    result[columnFor(layout, kind)].push(...blocks)
    if (layout === 'mixed-columns' && isShortSection(kind)) result.candidates.set(id, blocks)
  }
  return result
}

function matrixRows(layout: Layout, fits: (id: string) => boolean): Block[] {
  if (!layout.candidates.size) return layout.main
  const sections = Array.from(new Set(layout.main.map((block) => block.sectionId)))
  return pairAdjacent(sections, (id) => layout.candidates.has(id) && fits(id)).flatMap((ids): Block[] => {
    if (ids.length === 1) return layout.main.filter((block) => block.sectionId === ids[0])
    const cells = ids.map((id) => layout.candidates.get(id)!)
    return [{ key: `row-${cells[0][0].key}`, sectionId: '', cells }]
  })
}

type SelectSection = (sectionId: string) => void

function MatrixCell({ blocks, onSelect }: { blocks: Block[]; onSelect?: SelectSection }) {
  return (
    <div className="matrix-cell" data-cell={blocks[0].sectionId}>
      <Blocks blocks={blocks} onSelect={onSelect} />
    </div>
  )
}

function Blocks({ blocks, onSelect }: { blocks: Block[]; onSelect?: SelectSection }) {
  return blocks.map(({ key, sectionId, content, cells, fragment }) => (
    <div
      className={cells ? 'resume-block matrix-row' : 'resume-block'}
      data-block-key={key}
      data-section-id={onSelect && sectionId ? sectionId : undefined}
      key={key}
      onClick={onSelect && sectionId ? () => {
        if (!window.getSelection()?.toString()) onSelect(sectionId)
      } : undefined}
      title={onSelect && sectionId ? '点击跳转到左侧对应编辑区' : undefined}
      ref={fragment ? (node) => {
        if (node) node.replaceChildren(...Array.from(fragment.childNodes, (child) => child.cloneNode(true)))
      } : undefined}
    >
      {cells ? cells.map((cell) => <MatrixCell key={cell[0].key} blocks={cell} onSelect={onSelect} />) : content}
    </div>
  ))
}

function SheetContent({ layout, sheet, candidates, onSelect }: {
  layout: ResumeLayout
  sheet: Sheet
  candidates?: Map<string, Block[]>
  onSelect?: SelectSection
}) {
  const sidebar = (
    <div className="resume-sidebar">
      <div className="page-content" data-column="sidebar"><Blocks blocks={sheet.sidebar} onSelect={onSelect} /></div>
    </div>
  )
  return (
    <>
      {layout === 'sidebar-left' && sidebar}
      <div className="page-content" data-column="main">
        <Blocks blocks={sheet.main} onSelect={onSelect} />
        {candidates && Array.from(candidates, ([id, blocks]) => <MatrixCell key={id} blocks={blocks} />)}
      </div>
      {layout === 'sidebar-right' && sidebar}
    </>
  )
}

function measureColumn(content: HTMLElement, blocks: Block[], cells = new Map<string, number>()) {
  const height = content.getBoundingClientRect().height
  const gap = Number.parseFloat(getComputedStyle(content).rowGap) || 0
  const nodes = new Map(Array.from(content.querySelectorAll<HTMLElement>(':scope > .resume-block'), (node) => [node.dataset.blockKey, node]))
  const measured = blocks.map((block) => ({
    block,
    height: block.cells
      ? Math.max(...block.cells.map((cell) => cells.get(cell[0].sectionId)!))
      : nodes.get(block.key)!.getBoundingClientRect().height,
  }))
  return paginateMeasuredBlocks(measured, height, gap, (block, remaining) =>
    splitBlock(nodes.get(block.key)!, height, remaining).map((part, i) => ({
      block: { key: `${block.key}-part-${i}`, sectionId: block.sectionId, fragment: part.content },
      height: part.height,
    })),
  )
}

function measureSheet(page: HTMLElement, layout: Layout) {
  const main = page.querySelector<HTMLElement>('[data-column="main"]')!
  const sidebar = page.querySelector<HTMLElement>('[data-column="sidebar"]')
  const height = main.getBoundingClientRect().height
  if (!height) return
  const cells = new Map(Array.from(main.querySelectorAll<HTMLElement>(':scope > .matrix-cell'),
    (node) => [node.dataset.cell!, node.getBoundingClientRect().height]))
  const rows = matrixRows(layout, (id) => (cells.get(id) ?? Infinity) <= height / 2)
  return combineColumns(measureColumn(main, rows, cells), sidebar ? measureColumn(sidebar, layout.sidebar) : [])
}

// Measure at unscaled A4 size for both the editor and gallery. Only the
// visible first page is scaled down for the thumbnail.
function useMeasuredSheets(data: ResumeData) {
  const layout = useMemo(() => buildLayout(data), [data])
  const theme = getResumeTemplate(data.templateId)
  const layoutType = theme.layout
  const bodyFont = data.fontFamily === 'theme' ? theme.bodyFont ?? 'sans' : data.fontFamily
  const headingFont = data.fontFamily === 'theme' ? theme.headingFont : undefined
  const typographyScale = data.typographyScale ?? 3
  const density = data.density ?? 'normal'
  const accentColor = data.accentColor ?? ''
  const fontScaleFactors = [1.02, 1.06, 1.1, 1.14, 1.18]
  const [pages, setPages] = useState<Sheet[]>([layout])
  const measurementPageRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const page = measurementPageRef.current
    if (!page) return
    const paginate = () => {
      const next = measureSheet(page, layout)
      if (next) setPages(next)
    }
    paginate()
    const observer = new ResizeObserver(paginate)
    page.querySelectorAll('.page-content, .page-content > *').forEach((element) => observer.observe(element))
    document.fonts.addEventListener('loadingdone', paginate)
    page.addEventListener('load', paginate, true)
    return () => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone', paginate)
      page.removeEventListener('load', paginate, true)
    }
  }, [layout, typographyScale, density])

  const pageStyle = {
    '--resume-body-font': `var(--font-${bodyFont})`,
    '--resume-heading-font': headingFont ? `var(--font-${headingFont})` : undefined,
    '--resume-base-font-size': `${11.5 * fontScaleFactors[typographyScale - 1]}px`,
    ...(accentColor ? { '--resume-accent-override': readableAccent(accentColor) } : {}),
  } as CSSProperties

  const pageProps = {
    'data-template-id': data.templateId,
    'data-density': density,
    'data-font': data.fontFamily,
    'data-custom-accent': accentColor ? 'true' : undefined,
    style: pageStyle,
  }
  const measurement = (
    <div className="measurement-stage" aria-hidden="true">
      <div className="resume-page" {...pageProps} ref={measurementPageRef}>
        <SheetContent layout={layoutType} sheet={layout} candidates={layout.candidates} />
      </div>
    </div>
  )
  return { pages, pageProps, layoutType, measurement, measurementPageRef }
}

export function ResumeTemplateThumbnail({ templateId, fontFamily = 'theme' }: { templateId: ResumeTemplateId; fontFamily?: ResumeFontFamily }) {
  const sample = useMemo(() => ({ ...sampleResume, templateId, fontFamily }), [templateId, fontFamily])
  const { pages, pageProps, layoutType, measurement } = useMeasuredSheets(sample)
  return (
    <>
      <div className="resume-page template-preview-sheet" {...pageProps}>
        <SheetContent layout={layoutType} sheet={pages[0]} />
      </div>
      {measurement}
    </>
  )
}

export default function ResumePreview({
  data,
  onTypographyScaleChange,
  onFontFamilyChange,
  onDensityChange,
  onAccentColorChange,
  onOpenThemePicker,
  onSelectSection,
}: {
  data: ResumeData
  onTypographyScaleChange: (scale: ResumeTypographyScale) => void
  onFontFamilyChange: (font: ResumeFontFamily) => void
  onDensityChange: (density: ResumeDensity) => void
  onAccentColorChange: (color: string) => void
  onOpenThemePicker: () => void
  onSelectSection?: (sectionId: string) => void
}) {
  const previewData = useDeferredValue(data)
  const { pages, pageProps, layoutType, measurement, measurementPageRef } = useMeasuredSheets(previewData)
  const { typographyScale, density, accentColor } = data
  const viewportRef = useRef<HTMLDivElement>(null)
  const pickerRef = useRef<HTMLDivElement>(null)
  const [openPicker, setOpenPicker] = useState<'accent' | 'typography' | null>(null)
  const [fitScale, setFitScale] = useState(0.76)
  const [manualScale, setManualScale] = useState<number | null>(null)
  const scale = manualScale ?? fitScale

  useEffect(() => {
    if (!openPicker) return
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) setOpenPicker(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      pickerRef.current?.querySelector('button')?.focus()
      setOpenPicker(null)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [openPicker])

  useLayoutEffect(() => {
    const viewport = viewportRef.current
    const page = measurementPageRef.current
    if (!viewport || !page) return
    let lastWidth = viewport.clientWidth
    const resizeObserver = new ResizeObserver(() => {
      if (lastWidth !== viewport.clientWidth) {
        lastWidth = viewport.clientWidth
        setOpenPicker(null)
      }
      const pageWidth = page.getBoundingClientRect().width
      if (pageWidth <= 0) return
      const styles = window.getComputedStyle(viewport)
      const horizontalPadding = Number.parseFloat(styles.paddingLeft) + Number.parseFloat(styles.paddingRight)
      const availableWidth = Math.max(200, viewport.clientWidth - horizontalPadding - 8)
      setFitScale(Math.min(1, Math.max(0.32, availableWidth / pageWidth)))
    })
    resizeObserver.observe(viewport)
    return () => resizeObserver.disconnect()
  }, [measurementPageRef])

  const scaleStyle = { '--page-scale': scale } as CSSProperties
  return (
    <div className="preview-workspace">
      <div className="preview-toolbar">
        <div className="theme-controls">
          <button type="button" className="template-picker-trigger" aria-haspopup="dialog" aria-label={`当前主题：${getResumeTemplate(data.templateId).name}，点击切换`} onClick={onOpenThemePicker}>
            <Icon name="layout" size={15} />
            <span className="template-picker-name">{getResumeTemplate(data.templateId).name}</span>
            <svg className="template-picker-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 6 3.5 3.5L11.5 6" /></svg>
          </button>
          <div className="accent-picker" ref={openPicker === 'accent' ? pickerRef : undefined}>
            <button
              type="button"
              className="accent-picker-trigger"
              aria-expanded={openPicker === 'accent'}
              aria-label="自定义主题强调色"
              title="自定义主题强调色"
              onClick={() => setOpenPicker(openPicker === 'accent' ? null : 'accent')}
            >
              <span
                className={`accent-swatch-dot${accentColor ? '' : ' is-default'}`}
                style={accentColor ? { background: accentColor } : undefined}
              />
              <span className="accent-label">配色</span>
            </button>
            {openPicker === 'accent' && (
              <div className="accent-picker-popover" role="group" aria-label="主题强调色预设">
                <div className="accent-swatch-grid">
                  {accentColorPresets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={`accent-swatch-option${accentColor === preset.value ? ' is-selected' : ''}`}
                      title={preset.label}
                      aria-label={preset.label}
                      aria-pressed={accentColor === preset.value}
                      onClick={() => { onAccentColorChange(preset.value); setOpenPicker(null) }}
                    >
                      <span
                        className={`accent-swatch-circle${preset.value ? '' : ' is-default'}`}
                        style={preset.value ? { background: preset.value } : undefined}
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
                <label className="accent-custom-row">
                  <span>自定义色值</span>
                  <input
                    type="color"
                    aria-label="选择自定义强调色"
                    value={accentColor || '#315e9c'}
                    onChange={(event) => onAccentColorChange(event.target.value)}
                  />
                </label>
              </div>
            )}
          </div>
        </div>
        <div className="typography-picker" ref={openPicker === 'typography' ? pickerRef : undefined}>
          <button
            className="typography-trigger"
            type="button"
            aria-expanded={openPicker === 'typography'}
            aria-controls="typography-options"
            onClick={() => setOpenPicker(openPicker === 'typography' ? null : 'typography')}
          >
            排版 <Icon name="down" size={14} />
          </button>
          <div className="typography-options" id="typography-options">
            <div className="typography-controls">
              <label htmlFor="resume-font">字体</label>
              <select id="resume-font" aria-label="简历字体" value={data.fontFamily}
                onChange={(event) => onFontFamilyChange(event.target.value as ResumeFontFamily)}>
                {Object.entries(resumeFonts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
              <Icon name="down" size={14} />
            </div>
            <div className="typography-controls" role="group" aria-label="简历字号">
              <label htmlFor="resume-typography-scale">字号</label>
              <select
                id="resume-typography-scale"
                aria-label="简历字号"
                value={typographyScale}
                onChange={(event) => onTypographyScaleChange(Number(event.target.value) as ResumeTypographyScale)}
              >
                {typographyOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
              <Icon name="down" size={14} />
            </div>
            <div className="typography-controls" role="group" aria-label="排版间距">
              <label htmlFor="resume-density">间距</label>
              <select
                id="resume-density"
                aria-label="排版间距"
                value={density}
                onChange={(event) => onDensityChange(event.target.value as ResumeDensity)}
              >
                {densityOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
              <Icon name="down" size={14} />
            </div>
          </div>
        </div>
        <span className="preview-page-meta" aria-label={`A4 纵向，${pages.length} 页`}>
          <span>A4</span><span className="preview-page-meta-dot" aria-hidden="true">·</span><span className="preview-page-count">{pages.length} 页</span>
        </span>
        <div className="zoom-controls" role="group" aria-label="预览缩放">
          <div className="zoom-stepper">
            <button type="button" aria-label="缩小预览" onClick={() => setManualScale(Math.max(0.45, (manualScale ?? fitScale) - 0.08))}>−</button>
            <output aria-live="polite">{Math.round(scale * 100)}%</output>
            <button type="button" aria-label="放大预览" onClick={() => setManualScale(Math.min(1.25, (manualScale ?? fitScale) + 0.08))}>+</button>
          </div>
          <button type="button" className="fit-button" aria-label="适合窗口" title="适合窗口" onClick={() => setManualScale(null)}>
            <Icon name="fit" size={18} />
          </button>
          <button
            type="button"
            className="mobile-zoom-toggle"
            onClick={() => setManualScale(manualScale === null ? 1 : null)}
          >
            {manualScale === null ? '放大' : '适合'}
          </button>
        </div>
      </div>

      <div className="preview-scroll" ref={viewportRef}>
        <div className="preview-pages" id="print-area" aria-busy={previewData !== data}>
          {pages.map((sheet, index) => (
            <div className="page-slot" style={scaleStyle} key={`page-${index}`}>
              <article className="resume-page" {...pageProps}>
                <SheetContent layout={layoutType} sheet={sheet} onSelect={onSelectSection} />
                {pages.length > 1 && (
                  <footer className="resume-page-footer" aria-label={`第 ${index + 1} 页，共 ${pages.length} 页`}>
                    <span>{index + 1} / {pages.length}</span>
                  </footer>
                )}
              </article>
            </div>
          ))}
        </div>
      </div>

      {measurement}
    </div>
  )
}
