import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from './components/ConfirmDialog'
import { EditorSidebar } from './components/EditorSidebar'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Icon } from './components/Icon'
import { Modal } from './components/Modal'
import type { GuideTab } from './components/GuideModal'
import { readyToExport, retryFailedFonts } from './resume/fonts'
import { useWorkspace } from './hooks/useWorkspace'
import ResumePreview from './resume/ResumePreview'
import {
  cloneResumeData,
  coreSectionTitles,
  createId,
  optionalResumeModuleCatalog,
  resumeSectionOrder,
  type BuiltInModuleKind,
  type CoreResumeSection,
  type ResumeData,
  type ResumeDensity,
  type ResumeDocument,
  type ResumeModule,
  type ResumeTemplateId,
  type ResumeTypographyScale,
} from './resume/model'
import {
  createDocument,
  parseAnyResumeImport,
  serializeResumeDocument,
  serializeWorkspaceBackup,
  type ParsedResumeImport,
  type WorkspaceBackupDocument,
} from './resume/storage'
import './App.css'
import './resume/themes.css'

const ThemePickerModal = lazy(() => import('./components/ThemePickerModal'))
const SectionOrderModal = lazy(() => import('./components/SectionOrderModal'))
const ModulePickerModal = lazy(() => import('./components/ModulePickerModal'))
const DocumentManagerModal = lazy(() => import('./components/DocumentManagerModal'))
const ClipboardImportModal = lazy(() => import('./components/ClipboardImportModal'))
const AiWizardModal = lazy(() => import('./components/AiWizardModal'))
const GuideModal = lazy(() => import('./components/GuideModal'))

const mobileResumeHintStorageKey = 'resume-studio:mobile-resume-hint-dismissed'
const documentPickerUpdatedAtFormatter = new Intl.DateTimeFormat('zh-CN', {
  month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
})
const documentPickerTimeFormatter = new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit', minute: '2-digit', hour12: false,
})

function getDocumentPickerLabel(document: { id: string; name: string; updatedAt: string }, documents: Array<{ id: string; name: string; updatedAt: string }>) {
  const name = document.name || '未命名简历'
  const sameName = documents.filter((candidate) => (candidate.name || '未命名简历') === name)
  if (sameName.length < 2) return name

  const date = new Date(document.updatedAt)
  const calendarDay = Number.isNaN(date.getTime()) ? '' : `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
  const sameCalendarDay = sameName.every((candidate) => {
    const candidateDate = new Date(candidate.updatedAt)
    return !Number.isNaN(candidateDate.getTime())
      && `${candidateDate.getFullYear()}-${candidateDate.getMonth()}-${candidateDate.getDate()}` === calendarDay
  })
  const timestamp = Number.isNaN(date.getTime())
    ? ''
    : sameCalendarDay ? documentPickerTimeFormatter.format(date) : documentPickerUpdatedAtFormatter.format(date)
  const sameTimestamp = sameName.filter((candidate) => {
    const candidateDate = new Date(candidate.updatedAt)
    const candidateTimestamp = Number.isNaN(candidateDate.getTime())
      ? ''
      : sameCalendarDay ? documentPickerTimeFormatter.format(candidateDate) : documentPickerUpdatedAtFormatter.format(candidateDate)
    return candidateTimestamp === timestamp
  })
  const duplicateNumber = sameTimestamp.findIndex((candidate) => candidate.id === document.id) + 1
  const suffix = timestamp || `副本 ${sameName.findIndex((candidate) => candidate.id === document.id) + 1}`
  return `${name} · ${suffix}${sameTimestamp.length > 1 ? ` ${duplicateNumber}` : ''}`
}

function sanitizeFilename(name: string) {
  return (name || 'resume').replace(/[\\/:*?"<>|]/g, '-').trim() || 'resume'
}

function AppContent() {
  const [notice, setNotice] = useState('')
  const showNotice = useCallback((message: string) => setNotice(message), [])
  const { workspace, setWorkspace, activeDocument, data, updateData, canUndo, canRedo, undo, redo } = useWorkspace(showNotice)

  const [mobileView, setMobileView] = useState<'editor' | 'preview'>('editor')
  const [showMobileResumeHint, setShowMobileResumeHint] = useState(() => {
    try {
      return window.localStorage.getItem(mobileResumeHintStorageKey) !== 'true'
    } catch {
      return true
    }
  })
  const [pngBusy, setPngBusy] = useState(false)
  const [expandedSections, setExpandedSections] = useState<string[]>(['profile'])
  const [documentManagerOpen, setDocumentManagerOpen] = useState(false)
  const [themePickerOpen, setThemePickerOpen] = useState(false)
  const [sectionOrderOpen, setSectionOrderOpen] = useState(false)
  const [modulePickerOpen, setModulePickerOpen] = useState(false)
  const [aiWizardOpen, setAiWizardOpen] = useState(false)
  const [aiWizardMounted, setAiWizardMounted] = useState(false)
  const [clipboardImportOpen, setClipboardImportOpen] = useState(false)
  const [importExportOpen, setImportExportOpen] = useState(false)
  const [guideTab, setGuideTab] = useState<GuideTab | null>(null)
  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<ResumeDocument | null>(null)
  const [pendingWorkspaceImport, setPendingWorkspaceImport] = useState<{ documents: WorkspaceBackupDocument[]; activeIndex: number } | null>(null)

  const importInputRef = useRef<HTMLInputElement>(null)
  const importExportRef = useRef<HTMLDivElement>(null)
  const importExportTriggerRef = useRef<HTMLButtonElement>(null)
  const pendingFocusSectionRef = useRef<string | null>(null)

  const anyModalOpen = documentManagerOpen || themePickerOpen || sectionOrderOpen || modulePickerOpen || aiWizardOpen || clipboardImportOpen || Boolean(guideTab) || Boolean(pendingDeleteDoc) || Boolean(pendingWorkspaceImport)

  useEffect(() => {
    const warn = () => setNotice('部分字体加载失败，预览和导出将使用备用字体。')
    document.fonts.addEventListener('loadingerror', warn)
    window.addEventListener('online', retryFailedFonts)
    return () => {
      document.fonts.removeEventListener('loadingerror', warn)
      window.removeEventListener('online', retryFailedFonts)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [notice])

  useEffect(() => {
    if (!importExportOpen) return
    const closeOnPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !importExportRef.current?.contains(event.target)) setImportExportOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setImportExportOpen(false)
        importExportTriggerRef.current?.focus({ preventScroll: true })
      }
    }
    document.addEventListener('pointerdown', closeOnPointerDown)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnPointerDown)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [importExportOpen])

  useEffect(() => {
    const handleShortcuts = (event: KeyboardEvent) => {
      if (anyModalOpen) return
      const modifier = event.metaKey || event.ctrlKey
      if (!modifier || event.altKey) return
      const key = event.key.toLowerCase()
      if (key === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
      } else if (key === 'y' && event.ctrlKey && !event.metaKey) {
        event.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', handleShortcuts)
    return () => window.removeEventListener('keydown', handleShortcuts)
  }, [anyModalOpen, undo, redo])

  const scrollToEditorSection = useCallback((sectionId: string, focusField = true) => {
    setMobileView('editor')
    setExpandedSections((current) => current.includes(sectionId) ? current : [...current, sectionId])
    pendingFocusSectionRef.current = focusField ? sectionId : null
    window.requestAnimationFrame(() => {
      const section = Array.from(document.querySelectorAll<HTMLElement>('[data-editor-section]'))
        .find((element) => element.dataset.editorSection === sectionId)
      if (!section) return
      section.scrollIntoView({ behavior: 'smooth', block: 'start' })
      if (focusField) {
        const field = section.querySelector<HTMLInputElement | HTMLTextAreaElement>('input:not([type="file"]), textarea')
        if (field) field.focus({ preventScroll: true })
        else section.querySelector<HTMLButtonElement>('.add-item-button')?.focus({ preventScroll: true })
      }
      pendingFocusSectionRef.current = null
    })
  }, [])

  useEffect(() => {
    if (modulePickerOpen || !pendingFocusSectionRef.current) return
    const sectionId = pendingFocusSectionRef.current
    const frame = window.requestAnimationFrame(() => {
      const section = Array.from(document.querySelectorAll<HTMLElement>('[data-editor-section]'))
        .find((element) => element.dataset.editorSection === sectionId)
      if (!section) return
      section.scrollIntoView({ behavior: 'smooth', block: 'start' })
      const field = section.querySelector<HTMLInputElement | HTMLTextAreaElement>('input:not([type="file"]), textarea')
      if (field) field.focus({ preventScroll: true })
      else section.querySelector<HTMLButtonElement>('.add-item-button')?.focus({ preventScroll: true })
      pendingFocusSectionRef.current = null
    })
    return () => window.cancelAnimationFrame(frame)
  }, [modulePickerOpen, activeDocument?.id, data.sectionOrder])

  function dismissMobileResumeHint() {
    setShowMobileResumeHint(false)
    try {
      window.localStorage.setItem(mobileResumeHintStorageKey, 'true')
    } catch {
      // Hint still dismisses for this session when storage is unavailable.
    }
  }

  function toggleEditorSection(sectionId: string) {
    setExpandedSections((current) => current.includes(sectionId)
      ? current.filter((id) => id !== sectionId)
      : [...current, sectionId])
  }

  function activateModule(module: ResumeModule) {
    pendingFocusSectionRef.current = module.id
    setExpandedSections((current) => current.includes(module.id) ? current : [...current, module.id])
    updateData((current) => ({
      ...current,
      sectionOrder: current.sectionOrder.includes(module.id) ? current.sectionOrder : [...current.sectionOrder, module.id],
      visibility: { ...current.visibility, [module.id]: true },
    }), { discrete: true })
  }

  function addBuiltInModule(kind: BuiltInModuleKind) {
    const existing = data.modules.find((module) => module.kind === kind)
    if (existing) {
      if (!data.sectionOrder.includes(existing.id)) activateModule(existing)
      return
    }
    const definition = optionalResumeModuleCatalog.find((module) => module.kind === kind)
    if (!definition) return
    const module: ResumeModule = { id: createId(), kind, title: definition.title, items: [] }
    pendingFocusSectionRef.current = module.id
    setExpandedSections((current) => [...current, module.id])
    updateData((current) => ({
      ...current,
      modules: [...current.modules, module],
      sectionOrder: [...current.sectionOrder, module.id],
      visibility: { ...current.visibility, [module.id]: true },
    }), { discrete: true })
  }

  function addCustomModule(title: string) {
    const module: ResumeModule = { id: createId(), kind: 'custom', title: title.slice(0, 60), items: [] }
    pendingFocusSectionRef.current = module.id
    setExpandedSections((current) => [...current, module.id])
    updateData((current) => ({
      ...current,
      modules: [...current.modules, module],
      sectionOrder: [...current.sectionOrder, module.id],
      visibility: { ...current.visibility, [module.id]: true },
    }), { discrete: true })
  }

  function removeModule(moduleId: string) {
    updateData((current) => ({ ...current, sectionOrder: current.sectionOrder.filter((section) => section !== moduleId) }), { discrete: true })
    setNotice('模块已移除，可撤销或在“添加模块”中恢复。')
  }

  function resetSectionOrder() {
    updateData((current) => ({
      ...current,
      sectionOrder: [...resumeSectionOrder, ...current.sectionOrder.filter((section) => !resumeSectionOrder.includes(section as CoreResumeSection))],
    }), { discrete: true })
  }

  function createNewDocumentName() {
    const now = new Date()
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
    const baseName = `空白简历 · ${date} ${time}`
    const existingNames = new Set(workspace.documents.map((document) => document.name))
    if (!existingNames.has(baseName)) return baseName
    let suffix = 2
    while (existingNames.has(`${baseName} (${suffix})`)) suffix += 1
    return `${baseName} (${suffix})`
  }

  function newDocument() {
    const document = createDocument(createNewDocumentName())
    setWorkspace((current) => ({ documents: [...current.documents, document], activeId: document.id }))
  }

  function duplicateDocument(documentId: string) {
    const source = workspace.documents.find((document) => document.id === documentId)
    if (!source) return
    const duplicate = createDocument(`${source.name}（副本）`, cloneResumeData(source.data))
    setWorkspace((current) => ({ documents: [...current.documents, duplicate], activeId: duplicate.id }))
  }

  function renameDocument(documentId: string, value: string) {
    setWorkspace((current) => ({
      ...current,
      documents: current.documents.map((document) => document.id === documentId ? { ...document, name: value, updatedAt: new Date().toISOString() } : document),
    }))
  }

  function confirmDeleteDocument() {
    if (!pendingDeleteDoc) return
    const documentId = pendingDeleteDoc.id
    setWorkspace((current) => {
      const remaining = current.documents.filter((document) => document.id !== documentId)
      if (!remaining.length) {
        const blank = createDocument('未命名简历')
        return { documents: [blank], activeId: blank.id }
      }
      return { documents: remaining, activeId: current.activeId === documentId ? remaining[0].id : current.activeId }
    })
    setPendingDeleteDoc(null)
    setNotice('已删除简历。')
  }

  function selectDocument(documentId: string) {
    dismissMobileResumeHint()
    setWorkspace((current) => ({ ...current, activeId: documentId }))
    setDocumentManagerOpen(false)
  }

  function downloadJson() {
    if (!activeDocument) return
    const content = serializeResumeDocument(activeDocument)
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${sanitizeFilename(activeDocument.name)}.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setImportExportOpen(false)
    setNotice('已导出当前简历 JSON。')
  }

  function exportWorkspaceBackup() {
    const now = new Date()
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    const content = serializeWorkspaceBackup(workspace)
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `纸间简历-全部备份-${date}.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice(`已导出全部简历备份（共 ${workspace.documents.length} 份）。`)
  }

  async function copyResumeJson() {
    if (!activeDocument) return
    try {
      await navigator.clipboard.writeText(serializeResumeDocument(activeDocument))
      setImportExportOpen(false)
      setNotice('当前简历 JSON 已复制到剪切板。')
    } catch {
      setNotice('复制失败，请检查剪切板权限，或改为导出 JSON 文件。')
    }
  }

  function handleParsedImport(parsed: ParsedResumeImport, source: 'file' | 'clipboard') {
    if (parsed.kind === 'single') {
      const imported = createDocument(parsed.document.name, parsed.document.data)
      setWorkspace((current) => ({ documents: [...current.documents, imported], activeId: imported.id }))
      setDocumentManagerOpen(false)
      setNotice(source === 'clipboard' ? '已将剪切板中的简历导入为新简历。' : '简历已导入。')
      return
    }
    setPendingWorkspaceImport({ documents: parsed.documents, activeIndex: parsed.activeIndex })
  }

  function applyWorkspaceImport(mode: 'merge' | 'replace') {
    if (!pendingWorkspaceImport) return
    const importedDocs: ResumeDocument[] = pendingWorkspaceImport.documents.map((doc) => ({
      id: createId(),
      name: doc.name,
      updatedAt: doc.updatedAt,
      data: cloneResumeData(doc.data),
    }))
    const nextActiveId = importedDocs[pendingWorkspaceImport.activeIndex]?.id ?? importedDocs[0].id
    setWorkspace((current) => (
      mode === 'replace'
        ? { documents: importedDocs, activeId: nextActiveId }
        : { documents: [...current.documents, ...importedDocs], activeId: nextActiveId }
    ))
    const count = importedDocs.length
    setPendingWorkspaceImport(null)
    setDocumentManagerOpen(false)
    setNotice(mode === 'replace' ? `已从备份恢复 ${count} 份简历。` : `已合并导入 ${count} 份简历。`)
  }

  async function importJson(file?: File) {
    if (!file) return
    try {
      const parsed = parseAnyResumeImport(await file.text(), file.name.replace(/\.json$/i, '') || '导入的简历')
      setImportExportOpen(false)
      handleParsedImport(parsed, 'file')
    } catch (error) {
      setNotice(error instanceof SyntaxError ? '无法解析这个 JSON 文件，请检查文件内容。' : error instanceof Error ? error.message : '无法读取这个 JSON 文件。')
    } finally {
      if (importInputRef.current) importInputRef.current.value = ''
    }
  }

  function confirmClipboardImport(payload: ParsedResumeImport) {
    setClipboardImportOpen(false)
    handleParsedImport(payload, 'clipboard')
  }

  function createAiOptimizedCopy(name: string, optimizedData: ResumeData) {
    const optimized = createDocument(name, optimizedData)
    setWorkspace((current) => ({ documents: [...current.documents, optimized], activeId: optimized.id }))
    setNotice('已创建 AI 优化副本，原简历保持不变。')
  }

  async function exportPdf() {
    setImportExportOpen(false)
    if (!await readyToExport()) return setNotice('字体或排版仍在加载，请稍后重试，或切换为系统默认字体。')
    const previousTitle = document.title
    const targetTitle = sanitizeFilename(activeDocument?.name || '纸间简历')
    let restored = false
    const restoreTitle = () => {
      if (restored) return
      restored = true
      document.title = previousTitle
      window.removeEventListener('afterprint', restoreTitle)
    }
    document.title = targetTitle
    window.addEventListener('afterprint', restoreTitle)
    window.print()
    window.setTimeout(restoreTitle, 1500)
  }

  async function downloadPng(mode: 'long' | 'pages' = 'long') {
    setImportExportOpen(false)
    setPngBusy(true)
    try {
      const { downloadResumePng } = await import('./resume/export')
      if (!await readyToExport()) return setNotice('字体或排版仍在加载，请稍后重试，或切换为系统默认字体。')
      const pages = Array.from(document.querySelectorAll<HTMLElement>('#print-area .resume-page'))
      const name = sanitizeFilename(activeDocument?.name || 'resume')
      await downloadResumePng(pages, name, mode)
      setNotice(mode === 'pages' && pages.length > 1 ? `已按页导出 ${pages.length} 张 PNG 图片。` : 'PNG 图片已导出。')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'PNG 导出失败，请重试。')
    } finally {
      setPngBusy(false)
    }
  }

  const sectionSummaries: Record<CoreResumeSection, string> = {
    summary: data.summary.trim() ? '已填写' : '未填写',
    experience: `${data.experience.length} 段`,
    projects: `${data.projects.length} 个`,
    education: `${data.education.length} 条`,
    skills: `${data.skills.filter((skill) => skill.trim()).length} 项`,
  }
  const getSectionTitle = (section: string) => coreSectionTitles[section as CoreResumeSection] ?? data.modules.find((module) => module.id === section)?.title ?? '简历模块'
  const getSectionSummary = (section: string) => section in sectionSummaries
    ? sectionSummaries[section as CoreResumeSection]
    : `${data.modules.find((module) => module.id === section)?.items.length ?? 0} 项`

  return (
    <div className="app-shell">
      <header className={`topbar${showMobileResumeHint ? ' has-mobile-resume-hint' : ''}`}>
        <a className="brand" href="#top" aria-label="纸间简历 Studio">
          <span className="brand-mark"><i /><i /><i /></span>
          <span className="brand-text">纸间 <small>RESUME STUDIO</small></span>
        </a>
        <div className="topbar-document-context">
          <span className="topbar-current-resume-label">当前简历</span>
          <label className="topbar-document-select" title="切换简历">
            <Icon name="documents" size={15} />
            <select aria-label="当前简历" value={activeDocument?.id ?? ''} onChange={(event) => selectDocument(event.target.value)}>
              {workspace.documents.map((document) => <option key={document.id} value={document.id}>{getDocumentPickerLabel(document, workspace.documents)}</option>)}
            </select>
            <Icon name="down" size={14} />
          </label>
          <button type="button" className="button button-secondary topbar-manage-button" aria-label="管理简历" title="管理简历" onClick={() => { dismissMobileResumeHint(); setDocumentManagerOpen(true) }}>
            <Icon name="documents" size={15} /><span>管理简历</span>
          </button>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="button button-secondary topbar-guide-button"
            aria-label="使用指南与隐私说明"
            title="使用指南与隐私说明"
            onClick={() => { dismissMobileResumeHint(); setGuideTab('guide') }}
          >
            <Icon name="help" size={15} /><span className="topbar-guide-label">指南</span>
          </button>
          <div className="import-export-menu" ref={importExportRef}>
            <button
              ref={importExportTriggerRef}
              type="button"
              className="import-export-trigger"
              aria-label="导入 / 导出"
              title="导入 / 导出"
              aria-haspopup="true"
              aria-expanded={importExportOpen}
              onClick={() => { dismissMobileResumeHint(); setImportExportOpen((open) => !open) }}
            >
              <Icon name="file" size={15} /><span className="import-export-label">导入 / 导出</span><Icon name="down" size={13} />
            </button>
            {importExportOpen && (
              <div className="import-export-popover">
                <div className="import-export-group" aria-label="导出成品">
                  <span className="import-export-group-title">导出成品（当前简历）</span>
                  <button type="button" className="import-export-mobile-pdf" onClick={exportPdf}><Icon name="printer" size={15} />导出 PDF</button>
                  <button type="button" disabled={pngBusy} onClick={() => void downloadPng('long')}><Icon name="download" size={15} />{pngBusy ? '正在生成 PNG…' : '导出 PNG 长图'}</button>
                  <button type="button" disabled={pngBusy} onClick={() => void downloadPng('pages')}><Icon name="download" size={15} />按页导出 PNG 图片</button>
                </div>
                <div className="import-export-divider" />
                <div className="import-export-group" aria-label="数据备份">
                  <span className="import-export-group-title">单份数据（当前简历）</span>
                  <button type="button" onClick={downloadJson}><Icon name="download" size={15} />导出当前简历 JSON</button>
                  <button type="button" onClick={() => void copyResumeJson()}><Icon name="copy" size={15} />复制当前简历 JSON</button>
                </div>
                <div className="import-export-divider" />
                <div className="import-export-group" aria-label="导入简历">
                  <span className="import-export-group-title">导入</span>
                  <button type="button" onClick={() => { setImportExportOpen(false); importInputRef.current?.click() }}><Icon name="file" size={15} />从 JSON 文件导入</button>
                  <button type="button" onClick={() => { setImportExportOpen(false); setClipboardImportOpen(true) }}><Icon name="copy" size={15} />从剪切板导入</button>
                </div>
              </div>
            )}
          </div>
          <button type="button" className="button button-primary topbar-pdf-button" aria-label="导出 PDF" title="导出 PDF（使用当前简历名）" onClick={exportPdf}>
            <Icon name="printer" size={15} /><span>导出 PDF</span>
          </button>
          <input ref={importInputRef} type="file" accept="application/json,.json" hidden onChange={(event) => void importJson(event.target.files?.[0])} />
        </div>
        {showMobileResumeHint && (
          <div className="topbar-mobile-resume-hint" role="note">
            <span>切换简历；「管理简历」中可新建、整理。</span>
            <button type="button" aria-label="关闭简历提示" onClick={dismissMobileResumeHint}><Icon name="close" size={13} /></button>
          </div>
        )}
      </header>

      <main className="workspace-layout" data-mobile-view={mobileView}>
        <div className="mobile-view-switch" role="group" aria-label="切换工作区视图">
          <button type="button" aria-controls="editor-pane" aria-pressed={mobileView === 'editor'} onClick={() => setMobileView('editor')}>编辑内容</button>
          <button type="button" aria-controls="preview-pane" aria-pressed={mobileView === 'preview'} onClick={() => setMobileView('preview')}>简历预览</button>
        </div>

        <EditorSidebar
          data={data}
          expandedSections={expandedSections}
          onToggleEditorSection={toggleEditorSection}
          onUpdateData={updateData}
          onRemoveModule={removeModule}
          onUploadAvatarSuccess={(avatarDataUrl) => updateData((current) => ({ ...current, profile: { ...current.profile, avatarDataUrl, showAvatar: true } }), { discrete: true })}
          onOpenAiWizard={() => { setAiWizardMounted(true); setAiWizardOpen(true) }}
          onOpenSectionOrder={() => setSectionOrderOpen(true)}
          onOpenModulePicker={() => setModulePickerOpen(true)}
          onOpenPrivacyGuide={() => setGuideTab('privacy')}
          onNotice={showNotice}
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={undo}
          onRedo={redo}
        />

        <section id="preview-pane" className="preview-panel" aria-label="简历预览">
          <ResumePreview
            data={data}
            onTypographyScaleChange={(typographyScale: ResumeTypographyScale) => updateData((current) => ({ ...current, typographyScale }), { discrete: true })}
            onFontFamilyChange={(fontFamily) => updateData((current) => ({ ...current, fontFamily }), { discrete: true })}
            onDensityChange={(density: ResumeDensity) => updateData((current) => ({ ...current, density }), { discrete: true })}
            onAccentColorChange={(accentColor: string) => updateData((current) => ({ ...current, accentColor }), { discrete: true })}
            onOpenThemePicker={() => setThemePickerOpen(true)}
            onSelectSection={(sectionId) => {
              if (window.matchMedia('(max-width: 760px)').matches) return
              scrollToEditorSection(sectionId)
            }}
          />
        </section>
      </main>

      <Suspense fallback={null}>
        {themePickerOpen && (
          <ThemePickerModal
            open={themePickerOpen}
            currentTemplateId={data.templateId}
            fontFamily={data.fontFamily}
            onSelect={(templateId: ResumeTemplateId) => updateData((current) => ({ ...current, templateId }), { discrete: true })}
            onClose={() => setThemePickerOpen(false)}
          />
        )}
        {clipboardImportOpen && (
          <ClipboardImportModal
            open={clipboardImportOpen}
            onConfirm={confirmClipboardImport}
            onClose={() => setClipboardImportOpen(false)}
          />
        )}
        {aiWizardMounted && (
          <AiWizardModal
            key={`${activeDocument?.id ?? ''}:${activeDocument?.updatedAt ?? ''}`}
            open={aiWizardOpen}
            activeDocument={activeDocument}
            onCreateOptimizedCopy={createAiOptimizedCopy}
            onClose={() => setAiWizardOpen(false)}
          />
        )}
        {documentManagerOpen && (
          <DocumentManagerModal
            open={documentManagerOpen}
            documents={workspace.documents}
            activeDocumentId={activeDocument?.id ?? ''}
            onSelect={selectDocument}
            onNew={newDocument}
            onRename={renameDocument}
            onDuplicate={duplicateDocument}
            onRequestDelete={(document) => setPendingDeleteDoc(document)}
            onExportBackup={exportWorkspaceBackup}
            onImportBackup={() => importInputRef.current?.click()}
            onClose={() => setDocumentManagerOpen(false)}
          />
        )}
        {sectionOrderOpen && (
          <SectionOrderModal
            open={sectionOrderOpen}
            sectionOrder={data.sectionOrder}
            visibility={data.visibility}
            getSectionTitle={getSectionTitle}
            getSectionSummary={getSectionSummary}
            onReorder={(sectionOrder) => updateData((current) => ({ ...current, sectionOrder }), { discrete: true })}
            onReset={resetSectionOrder}
            onClose={() => setSectionOrderOpen(false)}
          />
        )}
        {modulePickerOpen && (
          <ModulePickerModal
            open={modulePickerOpen}
            modules={data.modules}
            sectionOrder={data.sectionOrder}
            onAddBuiltIn={addBuiltInModule}
            onActivateModule={activateModule}
            onAddCustom={addCustomModule}
            onClose={() => setModulePickerOpen(false)}
          />
        )}
        {guideTab && (
          <GuideModal
            key={guideTab}
            open={Boolean(guideTab)}
            initialTab={guideTab}
            onOpenAiWizard={() => { setAiWizardMounted(true); setAiWizardOpen(true) }}
            onOpenDocumentManager={() => setDocumentManagerOpen(true)}
            onClose={() => setGuideTab(null)}
          />
        )}
      </Suspense>

      <ConfirmDialog
        open={Boolean(pendingDeleteDoc)}
        title="删除简历"
        description={`确定删除“${pendingDeleteDoc?.name || '未命名简历'}”吗？此操作无法撤销。`}
        confirmLabel="确认删除"
        onConfirm={confirmDeleteDocument}
        onCancel={() => setPendingDeleteDoc(null)}
      />

      <Modal
        open={Boolean(pendingWorkspaceImport)}
        onClose={() => setPendingWorkspaceImport(null)}
        backdropClassName="confirm-dialog-backdrop"
        dialogClassName="confirm-dialog backup-import-dialog"
        labelledBy="backup-import-title"
        describedBy="backup-import-description"
      >
        <header className="document-modal-header">
          <h2 id="backup-import-title">导入全部简历备份</h2>
          <button type="button" className="modal-close" aria-label="关闭" onClick={() => setPendingWorkspaceImport(null)}><Icon name="close" size={19} /></button>
        </header>
        <p id="backup-import-description" className="confirm-dialog-description">
          已识别备份文件中的 <strong>{pendingWorkspaceImport?.documents.length ?? 0}</strong> 份简历（包含头像和排版设置）。请选择导入方式：
        </p>
        <footer className="backup-import-footer">
          <button type="button" className="button button-secondary" onClick={() => setPendingWorkspaceImport(null)}>取消</button>
          <div className="backup-import-actions">
            <button type="button" className="button button-secondary backup-replace-button" onClick={() => applyWorkspaceImport('replace')}>覆盖本设备简历</button>
            <button type="button" className="button button-primary" onClick={() => applyWorkspaceImport('merge')}>合并导入（推荐）</button>
          </div>
        </footer>
      </Modal>

      {notice && <div className="toast" role="status"><span className="toast-dot" />{notice}</div>}
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  )
}
