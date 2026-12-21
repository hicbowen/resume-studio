import { Icon } from './Icon'
import { Modal } from './Modal'

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = '确认',
  cancelLabel = '取消',
  tone = 'danger',
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'danger' | 'primary'
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      backdropClassName="confirm-dialog-backdrop"
      dialogClassName="confirm-dialog"
      labelledBy="confirm-dialog-title"
      describedBy="confirm-dialog-description"
    >
      <header className="document-modal-header">
        <h2 id="confirm-dialog-title">{title}</h2>
        <button type="button" className="modal-close" aria-label="关闭" onClick={onCancel}><Icon name="close" size={19} /></button>
      </header>
      <p id="confirm-dialog-description" className="confirm-dialog-description">{description}</p>
      <footer className="confirm-dialog-footer">
        <button type="button" className="button button-secondary" onClick={onCancel}>{cancelLabel}</button>
        <button
          type="button"
          className={`button ${tone === 'danger' ? 'button-danger' : 'button-primary'}`}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </footer>
    </Modal>
  )
}
