import { useState } from 'react'
import { optionalResumeModuleCatalog, type BuiltInModuleKind, type ResumeModule } from '../resume/model'
import { Icon } from './Icon'
import { Modal } from './Modal'

export default function ModulePickerModal({
  open,
  modules,
  sectionOrder,
  onAddBuiltIn,
  onActivateModule,
  onAddCustom,
  onClose,
}: {
  open: boolean
  modules: ResumeModule[]
  sectionOrder: string[]
  onAddBuiltIn: (kind: BuiltInModuleKind) => void
  onActivateModule: (module: ResumeModule) => void
  onAddCustom: (title: string) => void
  onClose: () => void
}) {
  const [customTitleDraft, setCustomTitleDraft] = useState('')

  function submitCustom() {
    const title = customTitleDraft.trim()
    if (!title) return
    onAddCustom(title)
    setCustomTitleDraft('')
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      dialogClassName="module-picker-modal"
      labelledBy="module-picker-title"
      describedBy="module-picker-help"
    >
      <header className="document-modal-header">
        <h2 id="module-picker-title">添加模块</h2>
        <button type="button" className="modal-close" aria-label="关闭" onClick={onClose}><Icon name="close" size={19} /></button>
      </header>
      <p className="module-picker-help" id="module-picker-help">只添加需要的内容，新增模块会放到编辑区末尾。</p>
      <div className="module-picker-scroll">
        {(['经历与活动', '资质与补充'] as const).map((group) => (
          <section className="module-catalog-group" key={group}>
            <h3>{group}</h3>
            <div className="module-catalog-list">
              {optionalResumeModuleCatalog.filter((module) => module.group === group).map((definition) => {
                const existing = modules.find((module) => module.kind === definition.kind)
                const active = Boolean(existing && sectionOrder.includes(existing.id))
                return (
                  <article className="module-option" key={definition.kind}>
                    <div className="module-option-copy"><strong>{definition.title}</strong><span>{definition.description}</span></div>
                    <button type="button" disabled={active} onClick={() => onAddBuiltIn(definition.kind)}>{active ? '已添加' : existing ? '恢复' : '添加'}</button>
                  </article>
                )
              })}
            </div>
          </section>
        ))}
        {modules.some((module) => module.kind === 'custom' && !sectionOrder.includes(module.id)) && (
          <section className="module-catalog-group">
            <h3>已移除的自定义模块</h3>
            <div className="module-catalog-list">
              {modules.filter((module) => module.kind === 'custom' && !sectionOrder.includes(module.id)).map((module) => (
                <article className="module-option" key={module.id}>
                  <div className="module-option-copy">
                    <strong>{module.title}</strong>
                    <span>{module.items.length ? `${module.items.length} 条内容已保留` : '内容已保留'}</span>
                  </div>
                  <button type="button" onClick={() => onActivateModule(module)}>恢复</button>
                </article>
              ))}
            </div>
          </section>
        )}
        <form className="custom-module-form" onSubmit={(event) => { event.preventDefault(); submitCustom() }}>
          <label htmlFor="custom-module-title">自定义模块</label>
          <div>
            <input
              id="custom-module-title"
              maxLength={60}
              value={customTitleDraft}
              onChange={(event) => setCustomTitleDraft(event.target.value)}
              placeholder="例如：作品发表、培训经历"
            />
            <button type="submit" disabled={!customTitleDraft.trim()}><Icon name="plus" size={14} />创建</button>
          </div>
        </form>
      </div>
      <footer className="module-picker-footer"><button type="button" className="section-order-done" onClick={onClose}>完成</button></footer>
    </Modal>
  )
}
