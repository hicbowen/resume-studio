import { useEffect, useRef, useState } from 'react'
import type { ResumeDocument } from '../resume/model'
import { Icon } from './Icon'
import { Modal } from './Modal'

const documentUpdatedAtFormatter = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
})

function formatDocumentUpdatedAt(updatedAt: string) {
  const date = new Date(updatedAt)
  return Number.isNaN(date.getTime()) ? '更新时间暂无记录' : `更新于 ${documentUpdatedAtFormatter.format(date)}`
}

export default function DocumentManagerModal({
  open,
  documents,
  activeDocumentId,
  onSelect,
  onNew,
  onRename,
  onDuplicate,
  onRequestDelete,
  onExportBackup,
  onImportBackup,
  onClose,
}: {
  open: boolean
  documents: ResumeDocument[]
  activeDocumentId: string
  onSelect: (documentId: string) => void
  onNew: () => void
  onRename: (documentId: string, name: string) => void
  onDuplicate: (documentId: string) => void
  onRequestDelete: (document: ResumeDocument) => void
  onExportBackup: () => void
  onImportBackup: () => void
  onClose: () => void
}) {
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const activeRowRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open || !activeDocumentId) return
    const frame = window.requestAnimationFrame(() => activeRowRef.current?.scrollIntoView({ block: 'nearest' }))
    return () => window.cancelAnimationFrame(frame)
  }, [open, activeDocumentId])

  function startRename(document: ResumeDocument) {
    setRenamingId(document.id)
    setRenameDraft(document.name)
  }

  function saveRename() {
    if (!renamingId) return
    onRename(renamingId, renameDraft.trim() || '未命名简历')
    setRenamingId(null)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      dialogClassName="document-modal"
      labelledBy="document-modal-title"
    >
      <header className="document-modal-header">
        <h2 id="document-modal-title">管理简历</h2>
        <button type="button" className="modal-close" aria-label="关闭" onClick={onClose}><Icon name="close" size={19} /></button>
      </header>
      <button type="button" className="document-new-button" onClick={onNew}><Icon name="plus" size={16} />新建空白简历</button>
      <div className="document-list">
        {documents.map((document) => (
          <article ref={document.id === activeDocumentId ? activeRowRef : null} className={`document-row ${document.id === activeDocumentId ? 'is-active' : ''}`} key={document.id}>
            {renamingId === document.id ? (
              <form className="document-rename-form" onSubmit={(event) => { event.preventDefault(); saveRename() }}>
                <input aria-label="简历名称" autoFocus maxLength={60} value={renameDraft} onChange={(event) => setRenameDraft(event.target.value)} />
                <button type="submit">保存</button>
                <button type="button" onClick={() => setRenamingId(null)}>取消</button>
              </form>
            ) : (
              <>
                <button type="button" className="document-row-select" onClick={() => onSelect(document.id)}>
                  <span className="document-row-content">
                    <span className="document-row-title-line">
                      <span className="document-row-name">{document.name || '未命名简历'}</span>
                      {document.id === activeDocumentId && <span className="document-current-badge">当前</span>}
                    </span>
                    <span className="document-row-updated">{formatDocumentUpdatedAt(document.updatedAt)}</span>
                  </span>
                </button>
                <div className="document-row-actions">
                  <button type="button" onClick={() => startRename(document)}>重命名</button>
                  <button type="button" onClick={() => onDuplicate(document.id)}>复制</button>
                  <button type="button" className="document-row-delete" onClick={() => onRequestDelete(document)}>删除</button>
                </div>
              </>
            )}
          </article>
        ))}
      </div>
      <footer className="document-modal-footer">
        <span>保存在此设备 · 共 {documents.length} 份</span>
        <div className="document-modal-backup-actions">
          <button type="button" className="document-backup-button" onClick={onImportBackup}>
            <Icon name="file" size={14} />导入备份
          </button>
          <button type="button" className="document-backup-button" onClick={onExportBackup}>
            <Icon name="download" size={14} />导出全部备份
          </button>
        </div>
      </footer>
    </Modal>
  )
}
