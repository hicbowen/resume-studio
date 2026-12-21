import { ResumeTemplateThumbnail } from '../resume/ResumePreview'
import { resumeTemplatePresets } from '../resume/templates'
import type { ResumeTemplateId } from '../resume/model'
import { Icon } from './Icon'
import { Modal } from './Modal'

export default function ThemePickerModal({
  open,
  currentTemplateId,
  onSelect,
  onClose,
}: {
  open: boolean
  currentTemplateId: ResumeTemplateId
  onSelect: (templateId: ResumeTemplateId) => void
  onClose: () => void
}) {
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
          <p id="template-gallery-description">只更换样式，简历内容、模块顺序和可见性保持不变。</p>
        </div>
        <button type="button" className="modal-close" aria-label="关闭主题库" onClick={onClose}><Icon name="close" size={19} /></button>
      </header>
      <div className="template-gallery-grid" tabIndex={0} aria-label="简历主题列表，可滚动浏览">
        {resumeTemplatePresets.map((template) => (
          <button
            type="button"
            key={template.id}
            className={`template-card${currentTemplateId === template.id ? ' is-selected' : ''}`}
            aria-pressed={currentTemplateId === template.id}
            onClick={() => {
              onSelect(template.id)
              onClose()
            }}
          >
            <div className="template-preview-stage" aria-hidden="true">
              <ResumeTemplateThumbnail templateId={template.id} />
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
