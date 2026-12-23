import { useEffect, useRef, useState } from 'react'
import { ResumeTemplateThumbnail } from '../resume/ResumePreview'
import { getResumeTemplate, resumeTemplatePresets, themeCategories, type ThemeCategory } from '../resume/templates'
import type { ResumeFontFamily, ResumeTemplateId } from '../resume/model'
import { Icon } from './Icon'
import { Modal } from './Modal'

export default function ThemePickerModal({
  open,
  currentTemplateId,
  fontFamily,
  onSelect,
  onClose,
}: {
  open: boolean
  currentTemplateId: ResumeTemplateId
  fontFamily: ResumeFontFamily
  onSelect: (templateId: ResumeTemplateId) => void
  onClose: () => void
}) {
  const [category, setCategory] = useState(() => getResumeTemplate(currentTemplateId).category)
  const selectedCard = useRef<HTMLButtonElement>(null)
  const templates = resumeTemplatePresets.filter((template) => template.category === category)

  useEffect(() => {
    const card = selectedCard.current
    if (!open || !card) return
    card.focus({ preventScroll: true })
    card.scrollIntoView({ block: 'center', inline: 'nearest' })
  }, [open, currentTemplateId])

  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropClassName="template-gallery-backdrop"
      dialogClassName="template-gallery-modal"
      labelledBy="template-gallery-title"
      describedBy="template-gallery-description"
    >
      <header className="template-gallery-header">
        <div>
          <h2 id="template-gallery-title">选择简历主题</h2>
          <p id="template-gallery-description">切换主题保留内容和可见性。侧栏主题按模块类型分栏，各栏内沿用原顺序。</p>
        </div>
        <button type="button" className="modal-close" aria-label="关闭主题库" onClick={onClose}><Icon name="close" size={19} /></button>
      </header>
      <div className="template-filters" role="group" aria-label="主题分类">
        {(Object.keys(themeCategories) as ThemeCategory[]).map((key) => (
          <button type="button" key={key} aria-pressed={key === category} onClick={() => setCategory(key)}>
            {themeCategories[key]}
          </button>
        ))}
      </div>
      <div key={category} className="template-gallery-grid" tabIndex={0} aria-label="简历主题列表，可滚动浏览">
        {templates.map((template) => (
          <button
            type="button"
            key={template.id}
            ref={currentTemplateId === template.id ? selectedCard : undefined}
            className={`template-card${currentTemplateId === template.id ? ' is-selected' : ''}`}
            aria-pressed={currentTemplateId === template.id}
            onClick={() => {
              onSelect(template.id)
              onClose()
            }}
          >
            <div className="template-preview-stage" aria-hidden="true">
              <ResumeTemplateThumbnail templateId={template.id} fontFamily={fontFamily} />
            </div>
            <span className="template-card-copy">
              <span className="template-card-title">
                <strong>{template.name}</strong>
                {currentTemplateId === template.id && <span className="template-card-current"><Icon name="check" size={12} />当前</span>}
              </span>
              <span className="template-card-description">{template.description}</span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  )
}
