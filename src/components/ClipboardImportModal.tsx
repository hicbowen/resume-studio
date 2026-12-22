import { useEffect, useRef, useState } from 'react'
import { parseAnyResumeImport, type ParsedResumeImport } from '../resume/storage'
import { Icon } from './Icon'
import { Modal } from './Modal'

export default function ClipboardImportModal({
  open,
  onConfirm,
  onClose,
}: {
  open: boolean
  onConfirm: (payload: ParsedResumeImport) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [candidate, setCandidate] = useState<ParsedResumeImport | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }))
    return () => window.cancelAnimationFrame(frame)
  }, [open])

  async function pasteFromClipboard() {
    try {
      if (!navigator.clipboard?.readText) throw new Error('浏览器不支持读取剪切板，请在文本框中手动粘贴。')
      const clipboardText = await navigator.clipboard.readText()
      if (!clipboardText.trim()) throw new Error('剪切板没有可导入的内容。')
      setText(clipboardText)
      setCandidate(null)
      setError('')
    } catch (err) {
      setError(err instanceof Error && !err.message.includes('permission') && !err.message.includes('denied')
        ? err.message
        : '浏览器未允许读取剪切板，请在文本框中手动粘贴。')
    }
  }

  function validate() {
    try {
      const payload = parseAnyResumeImport(text, '剪切板导入简历')
      setCandidate(payload)
      setError('')
    } catch (err) {
      setCandidate(null)
      setError(err instanceof SyntaxError ? '无法解析 JSON，请检查粘贴内容。' : err instanceof Error ? err.message : '无法读取这份简历数据。')
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropClassName="clipboard-import-backdrop"
      dialogClassName="clipboard-import-modal"
      labelledBy="clipboard-import-title"
      describedBy="clipboard-import-description"
    >
      <header className="clipboard-import-header">
        <div>
          <h2 id="clipboard-import-title">从剪切板导入</h2>
          <p id="clipboard-import-description">粘贴单份简历 JSON 或全部简历备份 JSON，不会直接覆盖当前内容。</p>
        </div>
        <button type="button" className="modal-close" aria-label="关闭导入" onClick={onClose}><Icon name="close" size={19} /></button>
      </header>
      <div className="clipboard-import-toolbar">
        <span>简历 JSON</span>
        <button type="button" className="button button-secondary" onClick={() => void pasteFromClipboard()}><Icon name="copy" size={14} />粘贴剪切板内容</button>
      </div>
      <textarea
        ref={textareaRef}
        className="clipboard-import-textarea"
        aria-label="粘贴简历 JSON"
        value={text}
        placeholder="在这里粘贴单份简历 JSON 或全部简历备份 JSON…"
        onChange={(event) => { setText(event.target.value); setCandidate(null); setError('') }}
      />
      {candidate && (
        <div className="clipboard-import-success" role="status">
          <Icon name="check" size={15} />
          <span>
            {candidate.kind === 'single'
              ? `已识别「${candidate.document.name}」，可以导入为新简历。`
              : `已识别全部备份（共 ${candidate.documents.length} 份简历），点击下一步选择导入方式。`}
          </span>
        </div>
      )}
      {error && <p className="clipboard-import-error" role="alert">{error}</p>}
      <footer className="clipboard-import-footer">
        <button type="button" className="button button-secondary" onClick={onClose}>取消</button>
        {candidate
          ? (
            <button type="button" className="button button-primary" onClick={() => onConfirm(candidate)}>
              {candidate.kind === 'single' ? '导入为新简历' : '继续导入备份'}
            </button>
          )
          : <button type="button" className="button button-primary clipboard-import-primary" disabled={!text.trim()} onClick={validate}>校验 JSON</button>}
      </footer>
    </Modal>
  )
}
