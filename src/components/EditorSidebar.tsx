import { useRef, useState, type ReactNode } from 'react'
import {
  coreSectionTitles,
  createId,
  hasResumeContent,
  type CoreResumeSection,
  type EducationItem,
  type ExperienceItem,
  type ProjectItem,
  type ResumeData,
  type ResumeModule,
  type ResumeModuleItem,
  type ResumeModuleKind,
  type ResumeProfile,
} from '../resume/model'
import { Icon, IconButton } from './Icon'
import { SkillTagInput } from './SkillTagInput'

const moduleItemLabels: Record<ResumeModuleKind, { title: string; subtitle: string; description: string }> = {
  competition: { title: '竞赛名称', subtitle: '奖项 / 名次', description: '竞赛成果与个人贡献' },
  award: { title: '奖项名称', subtitle: '颁发机构', description: '补充说明' },
  certification: { title: '证书名称', subtitle: '颁发机构', description: '补充说明' },
  campus: { title: '组织 / 活动', subtitle: '担任职务', description: '主要经历与成果' },
  language: { title: '语言', subtitle: '熟练程度', description: '补充说明' },
  volunteering: { title: '服务项目', subtitle: '服务组织', description: '服务内容与成果' },
  custom: { title: '条目名称', subtitle: '副标题 / 组织', description: '内容描述' },
}

const profileFields: Array<{ key: Exclude<keyof ResumeProfile, 'avatarDataUrl' | 'showAvatar'>; label: string; placeholder: string; type?: string }> = [
  { key: 'fullName', label: '姓名', placeholder: '你的姓名' },
  { key: 'headline', label: '求职目标 / 职位', placeholder: '例如：产品设计师' },
  { key: 'email', label: '电子邮箱', placeholder: 'name@email.com', type: 'email' },
  { key: 'phone', label: '联系电话', placeholder: '+86 138 0000 0000' },
  { key: 'location', label: '所在地', placeholder: '城市 · 国家' },
  { key: 'website', label: '个人网站', placeholder: 'portfolio.com' },
]

async function compressAvatar(file: File) {
  if (!file.type.match(/^image\/(?:jpeg|png|webp)$/)) throw new Error('请上传 JPG、PNG 或 WebP 图片。')
  if (file.size > 8 * 1024 * 1024) throw new Error('头像文件不能超过 8 MB。')

  const bitmap = await createImageBitmap(file)
  try {
    const maxDimension = 384
    const ratio = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法处理这张图片，请换一张再试。')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const avatarDataUrl = canvas.toDataURL('image/jpeg', 0.84)
    if (avatarDataUrl.length > 900_000) throw new Error('图片无法压缩到本地保存限制内，请换一张图片。')
    return avatarDataUrl
  } finally {
    bitmap.close()
  }
}

function Field({ label, value, onChange, placeholder, type = 'text', hint }: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: string
  hint?: string
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input type={type} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

function TextArea({ label, value, onChange, placeholder, rows = 4, hint }: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  rows?: number
  hint?: string
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <textarea value={value} rows={rows} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

function EditorSection({ id, number, title, summary, expanded, onExpandToggle, visible, onToggle, onRemove, children }: {
  id: string
  number: string
  title: string
  summary?: string
  expanded: boolean
  onExpandToggle: () => void
  visible?: boolean
  onToggle?: () => void
  onRemove?: () => void
  children: ReactNode
}) {
  return (
    <section data-editor-section={id} className={`editor-section ${expanded ? 'section-expanded' : 'section-collapsed'} ${visible === false ? 'section-muted' : ''}`}>
      <div className="editor-section-heading">
        <button type="button" className="section-trigger" aria-expanded={expanded} aria-controls={`section-content-${id}`} onClick={onExpandToggle}>
          <span className="section-number">{number}</span>
          <span className="section-labels"><span className="section-title">{title}</span>{summary && <span className="section-summary">{summary}</span>}</span>
          <span className="section-chevron"><Icon name="down" size={16} /></span>
        </button>
        <div className="editor-section-actions">
          {onToggle && <IconButton label={visible ? '在预览中隐藏' : '在预览中显示'} icon={visible ? 'eye' : 'eyeOff'} onClick={onToggle} />}
          {onRemove && expanded && <IconButton label="移除模块（内容可恢复）" icon="trash" onClick={onRemove} tone="danger" />}
        </div>
      </div>
      {expanded && <div className="editor-section-content" id={`section-content-${id}`}>{children}</div>}
    </section>
  )
}

type ItemCardProps<T extends { id: string }> = {
  item: T
  index: number
  total: number
  title: string
  subtitle: string
  collapsed: boolean
  onToggleCollapse: () => void
  onChange: (item: T) => void
  onMove: (direction: -1 | 1) => void
  onDelete: () => void
  children: (update: (patch: Partial<T>) => void) => ReactNode
}

function ItemCard<T extends { id: string }>({
  item,
  index,
  total,
  title,
  subtitle,
  collapsed,
  onToggleCollapse,
  onChange,
  onMove,
  onDelete,
  children,
}: ItemCardProps<T>) {
  return (
    <article className={`item-card${collapsed ? ' is-collapsed' : ''}`}>
      <div className="item-card-heading">
        <button
          type="button"
          className="item-card-toggle"
          aria-expanded={!collapsed}
          onClick={onToggleCollapse}
          title={collapsed ? '展开编辑' : '收起条目'}
        >
          <span className="item-card-chevron"><Icon name="down" size={14} /></span>
          <span className="item-card-title"><strong>{title || '新条目'}</strong>{subtitle && <span>{subtitle}</span>}</span>
        </button>
        <div className="item-card-actions">
          <IconButton label="上移" icon="up" onClick={() => onMove(-1)} disabled={index === 0} />
          <IconButton label="下移" icon="down" onClick={() => onMove(1)} disabled={index === total - 1} />
          <IconButton label="删除条目" icon="trash" onClick={onDelete} tone="danger" />
        </div>
      </div>
      {!collapsed && <div className="item-card-fields">{children((patch) => onChange({ ...item, ...patch }))}</div>}
    </article>
  )
}

function RepeatableSection<T extends { id: string }>({
  title,
  items,
  onChange,
  onDiscreteChange,
  onAdd,
  getTitle,
  getSubtitle,
  addLabel,
  children,
}: {
  title: string
  items: T[]
  onChange: (items: T[]) => void
  onDiscreteChange: (items: T[]) => void
  onAdd: () => T
  getTitle: (item: T) => string
  getSubtitle: (item: T) => string
  addLabel?: string
  children: (item: T, update: (patch: Partial<T>) => void) => ReactNode
}) {
  const [collapsedIds, setCollapsedIds] = useState<string[]>([])

  const toggleCollapse = (id: string) => {
    setCollapsedIds((current) => current.includes(id) ? current.filter((itemId) => itemId !== id) : [...current, id])
  }

  const updateItem = (nextItem: T) => onChange(items.map((item) => item.id === nextItem.id ? nextItem : item))

  const moveItem = (index: number, direction: -1 | 1) => {
    const destination = index + direction
    if (destination < 0 || destination >= items.length) return
    const next = [...items]
    ;[next[index], next[destination]] = [next[destination], next[index]]
    onDiscreteChange(next)
  }

  return (
    <>
      <div className="repeater-list">
        {items.map((item, index) => (
          <ItemCard
            key={item.id}
            item={item}
            index={index}
            total={items.length}
            title={getTitle(item)}
            subtitle={getSubtitle(item)}
            collapsed={collapsedIds.includes(item.id)}
            onToggleCollapse={() => toggleCollapse(item.id)}
            onChange={updateItem}
            onMove={(direction) => moveItem(index, direction)}
            onDelete={() => onDiscreteChange(items.filter((current) => current.id !== item.id))}
          >
            {(update) => children(item, update)}
          </ItemCard>
        ))}
      </div>
      <button type="button" className="add-item-button" onClick={() => onDiscreteChange([...items, onAdd()])}>
        <Icon name="plus" size={15} />{addLabel ?? `添加${title.replace('经历', '').replace('背景', '')}`}
      </button>
    </>
  )
}

function highlightsToText(highlights: string[]) {
  return highlights.join('\n')
}

function textToHighlights(text: string) {
  return text.split('\n')
}

function dateFields(start: string, end: string, update: (patch: { startDate: string; endDate: string }) => void) {
  return (
    <div className="field-grid date-grid">
      <Field label="开始时间" value={start} placeholder="2022.06" onChange={(startDate) => update({ startDate, endDate: end })} />
      <Field label="结束时间" value={end} placeholder="至今" onChange={(endDate) => update({ startDate: start, endDate })} />
    </div>
  )
}

export function EditorSidebar({
  data,
  expandedSections,
  onToggleEditorSection,
  onUpdateData,
  onRemoveModule,
  onUploadAvatarSuccess,
  onOpenAiWizard,
  onOpenSectionOrder,
  onOpenModulePicker,
  onOpenPrivacyGuide,
  onNotice,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: {
  data: ResumeData
  expandedSections: string[]
  onToggleEditorSection: (sectionId: string) => void
  onUpdateData: (updater: (current: ResumeData) => ResumeData, options?: { discrete?: boolean }) => void
  onRemoveModule: (moduleId: string) => void
  onUploadAvatarSuccess: (avatarDataUrl: string) => void
  onOpenAiWizard: () => void
  onOpenSectionOrder: () => void
  onOpenModulePicker: () => void
  onOpenPrivacyGuide: () => void
  onNotice: (message: string) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
}) {
  const [avatarHoverActive, setAvatarHoverActive] = useState(false)
  const avatarInputRef = useRef<HTMLInputElement>(null)
  const hasContent = hasResumeContent(data)

  function updateModule(moduleId: string, updater: (module: ResumeModule) => ResumeModule, discrete = false) {
    onUpdateData((current) => ({ ...current, modules: current.modules.map((module) => module.id === moduleId ? updater(module) : module) }), { discrete })
  }

  function updateProfile<K extends keyof ResumeProfile>(field: K, value: ResumeProfile[K], discrete = false) {
    onUpdateData((current) => ({ ...current, profile: { ...current.profile, [field]: value } }), { discrete })
  }

  function toggleSection(section: string) {
    onUpdateData((current) => ({ ...current, visibility: { ...current.visibility, [section]: !current.visibility[section] } }), { discrete: true })
  }

  async function uploadAvatar(file?: File) {
    if (!file) return
    try {
      const avatarDataUrl = await compressAvatar(file)
      onUploadAvatarSuccess(avatarDataUrl)
      onNotice('头像已保存在此设备。')
    } catch (error) {
      onNotice(error instanceof Error ? error.message : '头像处理失败，请换一张图片。')
    } finally {
      if (avatarInputRef.current) avatarInputRef.current.value = ''
      setAvatarHoverActive(false)
    }
  }

  const sectionSummaries: Record<CoreResumeSection, string> = {
    summary: data.summary.trim() ? '已填写' : '未填写',
    experience: `${data.experience.length} 段`,
    projects: `${data.projects.length} 个`,
    education: `${data.education.length} 条`,
    skills: `${data.skills.filter((skill) => skill.trim()).length} 项`,
  }

  const sectionEditorProps = (section: CoreResumeSection) => ({
    id: section,
    number: String(data.sectionOrder.indexOf(section) + 2).padStart(2, '0'),
    title: coreSectionTitles[section],
    summary: sectionSummaries[section],
    expanded: expandedSections.includes(section),
    onExpandToggle: () => onToggleEditorSection(section),
    visible: data.visibility[section],
    onToggle: () => toggleSection(section),
  })

  const sectionEditors: Record<CoreResumeSection, ReactNode> = {
    summary: (
      <EditorSection key="summary" {...sectionEditorProps('summary')}>
        <TextArea label="简介" value={data.summary} onChange={(summary) => onUpdateData((current) => ({ ...current, summary }))} rows={5} placeholder="描述你的经验、专长和想解决的问题…" hint="建议 2–4 句话，突出与你的目标职位相关的能力。" />
      </EditorSection>
    ),
    experience: (
      <EditorSection key="experience" {...sectionEditorProps('experience')}>
        <RepeatableSection<ExperienceItem>
          title="工作经历"
          items={data.experience}
          onChange={(experience) => onUpdateData((current) => ({ ...current, experience }))}
          onDiscreteChange={(experience) => onUpdateData((current) => ({ ...current, experience }), { discrete: true })}
          onAdd={() => ({ id: createId(), role: '', company: '', location: '', startDate: '', endDate: '', highlights: [''] })}
          getTitle={(item) => item.role}
          getSubtitle={(item) => item.company}
        >
          {(item, update) => <>
            <div className="field-grid">
              <Field label="职位" value={item.role} placeholder="产品设计师" onChange={(role) => update({ role })} />
              <Field label="公司" value={item.company} placeholder="公司名称" onChange={(company) => update({ company })} />
              <Field label="地点" value={item.location} placeholder="上海" onChange={(location) => update({ location })} />
            </div>
            {dateFields(item.startDate, item.endDate, update)}
            <TextArea label="主要成果" value={highlightsToText(item.highlights)} onChange={(value) => update({ highlights: textToHighlights(value) })} rows={4} placeholder={'一条成果或职责占一行\n尽量用行动与结果说明影响'} hint="每行会作为一条简历要点。" />
          </>}
        </RepeatableSection>
      </EditorSection>
    ),
    projects: (
      <EditorSection key="projects" {...sectionEditorProps('projects')}>
        <RepeatableSection<ProjectItem>
          title="项目经历"
          items={data.projects}
          onChange={(projects) => onUpdateData((current) => ({ ...current, projects }))}
          onDiscreteChange={(projects) => onUpdateData((current) => ({ ...current, projects }), { discrete: true })}
          onAdd={() => ({ id: createId(), name: '', role: '', link: '', startDate: '', endDate: '', highlights: [''] })}
          getTitle={(item) => item.name}
          getSubtitle={(item) => item.role}
        >
          {(item, update) => <>
            <div className="field-grid">
              <Field label="项目名称" value={item.name} placeholder="项目名称" onChange={(name) => update({ name })} />
              <Field label="担任角色" value={item.role} placeholder="项目负责人" onChange={(role) => update({ role })} />
              <Field label="项目链接" value={item.link} placeholder="可选" onChange={(link) => update({ link })} />
            </div>
            {dateFields(item.startDate, item.endDate, update)}
            <TextArea label="项目成果" value={highlightsToText(item.highlights)} onChange={(value) => update({ highlights: textToHighlights(value) })} rows={4} placeholder="描述项目目标、你的贡献和结果" />
          </>}
        </RepeatableSection>
      </EditorSection>
    ),
    education: (
      <EditorSection key="education" {...sectionEditorProps('education')}>
        <RepeatableSection<EducationItem>
          title="教育背景"
          items={data.education}
          onChange={(education) => onUpdateData((current) => ({ ...current, education }))}
          onDiscreteChange={(education) => onUpdateData((current) => ({ ...current, education }), { discrete: true })}
          onAdd={() => ({ id: createId(), school: '', degree: '', major: '', startDate: '', endDate: '', details: '' })}
          getTitle={(item) => item.school}
          getSubtitle={(item) => [item.degree, item.major].filter(Boolean).join(' · ')}
        >
          {(item, update) => <>
            <div className="field-grid">
              <Field label="学校" value={item.school} placeholder="院校名称" onChange={(school) => update({ school })} />
              <Field label="学位" value={item.degree} placeholder="本科" onChange={(degree) => update({ degree })} />
              <Field label="专业" value={item.major} placeholder="专业名称" onChange={(major) => update({ major })} />
            </div>
            {dateFields(item.startDate, item.endDate, update)}
            <Field label="补充信息" value={item.details} placeholder="荣誉、课程或成就（可选）" onChange={(details) => update({ details })} />
          </>}
        </RepeatableSection>
      </EditorSection>
    ),
    skills: (
      <EditorSection key="skills" {...sectionEditorProps('skills')}>
        <SkillTagInput skills={data.skills} onChange={(skills) => onUpdateData((current) => ({ ...current, skills }), { discrete: true })} />
      </EditorSection>
    ),
  }

  function renderOrderedSection(section: string, index: number) {
    const coreEditor = sectionEditors[section as CoreResumeSection]
    if (coreEditor) return coreEditor
    const module = data.modules.find((item) => item.id === section)
    if (!module) return null
    const labels = moduleItemLabels[module.kind]

    return (
      <EditorSection
        key={module.id}
        id={module.id}
        number={String(index + 2).padStart(2, '0')}
        title={module.title}
        summary={`${module.items.length} 项`}
        expanded={expandedSections.includes(module.id)}
        onExpandToggle={() => onToggleEditorSection(module.id)}
        visible={data.visibility[module.id] !== false}
        onToggle={() => toggleSection(module.id)}
        onRemove={() => onRemoveModule(module.id)}
      >
        {module.kind === 'custom' && <Field label="模块名称" value={module.title} placeholder="例如：作品发表" onChange={(title) => updateModule(module.id, (current) => ({ ...current, title }))} />}
        <RepeatableSection<ResumeModuleItem>
          title={module.title}
          addLabel="添加一条内容"
          items={module.items}
          onChange={(items) => updateModule(module.id, (current) => ({ ...current, items }))}
          onDiscreteChange={(items) => updateModule(module.id, (current) => ({ ...current, items }), true)}
          onAdd={() => ({ id: createId(), title: '', subtitle: '', time: '', description: '' })}
          getTitle={(item) => item.title}
          getSubtitle={(item) => item.subtitle}
        >
          {(item, update) => <>
            <div className="field-grid">
              <Field label={labels.title} value={item.title} placeholder={labels.title} onChange={(title) => update({ title })} />
              <Field label={labels.subtitle} value={item.subtitle} placeholder={labels.subtitle} onChange={(subtitle) => update({ subtitle })} />
            </div>
            <Field label="时间" value={item.time} placeholder="例如：2024.05 或 2022.09 — 2023.06" onChange={(time) => update({ time })} />
            <TextArea label={labels.description} value={item.description} onChange={(description) => update({ description })} rows={3} placeholder="可填写主要内容、个人贡献或成果" />
          </>}
        </RepeatableSection>
      </EditorSection>
    )
  }

  return (
    <aside id="editor-pane" className="editor-sidebar">
      <div className="editor-title-row">
        <h1>编辑内容</h1>
        <div className="editor-title-actions">
          <div className="history-button-group" role="group" aria-label="撤销与重做">
            <IconButton label="撤销 (Ctrl/⌘+Z)" icon="undo" onClick={onUndo} disabled={!canUndo} />
            <IconButton label="重做 (Ctrl/⌘+Shift+Z)" icon="redo" onClick={onRedo} disabled={!canRedo} />
          </div>
          <button type="button" className="button button-primary" aria-label="AI 优化" title="AI 优化" onClick={onOpenAiWizard}><Icon name="spark" size={14} /><span>AI 优化</span></button>
          <button type="button" className="button button-secondary section-order-trigger" aria-label="调整模块顺序" title="调整模块顺序" onClick={onOpenSectionOrder}><Icon name="sort" size={17} /></button>
        </div>
      </div>

      <div className="editor-scroll">
        {!hasContent && <p className="empty-resume-hint">从姓名和求职目标开始填写，右侧会同步预览。</p>}
        <EditorSection id="profile" number="01" title="基本信息" expanded={expandedSections.includes('profile')} onExpandToggle={() => onToggleEditorSection('profile')}>
          <div className="field-grid">
            {profileFields.map(({ key, label, placeholder, type }) => (
              <Field key={key} label={label} value={data.profile[key]} placeholder={placeholder} type={type} onChange={(value) => updateProfile(key, value)} />
            ))}
          </div>
          <div className="avatar-field">
            <div className="avatar-field-label"><span className="field-label">头像</span><span>5:7 证件照</span></div>
            <div className="avatar-field-actions">
              <label
                className={`avatar-upload-tile ${data.profile.avatarDataUrl ? 'has-avatar' : ''} ${avatarHoverActive ? 'avatar-hover-active' : ''}`}
                title={data.profile.avatarDataUrl ? '更换头像' : '上传头像'}
                onPointerMove={() => setAvatarHoverActive(true)}
                onPointerLeave={() => setAvatarHoverActive(false)}
                onClick={() => setAvatarHoverActive(false)}
              >
                {data.profile.avatarDataUrl
                  ? <><img className="avatar-thumbnail" src={data.profile.avatarDataUrl} alt="" /><span className="avatar-change-overlay"><Icon name="camera" size={17} /></span></>
                  : <span className="avatar-upload-placeholder"><Icon name="camera" size={17} /><span>上传</span></span>}
                <input ref={avatarInputRef} type="file" accept="image/jpeg,image/png,image/webp" title={data.profile.avatarDataUrl ? '更换头像' : '上传头像'} aria-label={data.profile.avatarDataUrl ? '更换简历头像' : '上传简历头像'} onChange={(event) => void uploadAvatar(event.target.files?.[0])} />
              </label>
              <IconButton
                label={data.profile.showAvatar ? '在简历中隐藏照片' : '在简历中显示照片'}
                icon={data.profile.showAvatar ? 'eye' : 'eyeOff'}
                onClick={() => updateProfile('showAvatar', !data.profile.showAvatar, true)}
                disabled={!data.profile.avatarDataUrl}
              />
              {data.profile.avatarDataUrl && (
                <IconButton
                  label="删除头像"
                  icon="trash"
                  onClick={() => onUpdateData((current) => ({ ...current, profile: { ...current.profile, avatarDataUrl: '', showAvatar: false } }), { discrete: true })}
                  tone="danger"
                />
              )}
            </div>
          </div>
        </EditorSection>

        {data.sectionOrder.map((section, index) => renderOrderedSection(section, index))}

        <button type="button" className="add-module-button" onClick={onOpenModulePicker}><Icon name="plus" size={16} />添加模块</button>

        <div className="sidebar-footer">
          <button type="button" className="sidebar-footer-link" onClick={onOpenPrivacyGuide}>
            <Icon name="shield" size={13} /><span>本地存储 · 隐私与使用说明</span>
          </button>
          <span className="sidebar-footer-desktop-hint">点击右侧可定位编辑</span>
        </div>
      </div>
    </aside>
  )
}
