import { useEffect, useRef, useState } from 'react'
import {
  aiOptimizationStyles,
  aiWizardStepTitles,
  buildAiOptimizationPrompt,
  parseAiOptimizationResult,
  type AiOptimizationReview,
  type AiOptimizationSource,
  type AiOptimizationStyle,
} from '../resume/ai'
import { cloneResumeData, type ResumeData } from '../resume/model'
import { Icon } from './Icon'
import { Modal } from './Modal'

export default function AiWizardModal({
  open,
  activeDocument,
  onCreateOptimizedCopy,
  onClose,
}: {
  open: boolean
  activeDocument?: { id: string; name: string; updatedAt: string; data: ResumeData }
  onCreateOptimizedCopy: (name: string, data: ResumeData) => void
  onClose: () => void
}) {
  const [step, setStep] = useState(0)
  const [source, setSource] = useState<AiOptimizationSource | null>(() => (
    activeDocument
      ? {
        id: activeDocument.id,
        name: activeDocument.name,
        updatedAt: activeDocument.updatedAt,
        data: cloneResumeData(activeDocument.data),
      }
      : null
  ))
  const [jobTitle, setJobTitle] = useState(() => activeDocument?.data.profile.headline ?? '')
  const [company, setCompany] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [style, setStyle] = useState<AiOptimizationStyle>('balanced')
  const [extraNotes, setExtraNotes] = useState('')
  const [prompt, setPrompt] = useState('')
  const [promptCopied, setPromptCopied] = useState(false)
  const [resultText, setResultText] = useState('')
  const [review, setReview] = useState<AiOptimizationReview | null>(null)
  const [error, setError] = useState('')
  const resultInputRef = useRef<HTMLInputElement>(null)
  const stepHeadingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => stepHeadingRef.current?.focus({ preventScroll: true }))
    return () => window.cancelAnimationFrame(frame)
  }, [open, step])

  function invalidateGeneratedPrompt() {
    setPrompt('')
    setPromptCopied(false)
    setReview(null)
    setError('')
    setStep(0)
  }

  function updateJobField(setter: (value: string) => void, value: string) {
    setter(value)
    invalidateGeneratedPrompt()
  }

  function updateStyle(nextStyle: AiOptimizationStyle) {
    setStyle(nextStyle)
    invalidateGeneratedPrompt()
  }

  function nextStep() {
    setError('')
    if (step === 0) {
      if (!jobDescription.trim()) {
        setError('请先填写岗位 JD。')
        return
      }
      if (!source) {
        setError('找不到当前简历，请关闭向导后重试。')
        return
      }
      setPrompt(buildAiOptimizationPrompt(source, { jobTitle, company, jobDescription, style, extraNotes }))
      setPromptCopied(false)
      setStep(1)
      return
    }
    if (step === 1) {
      setStep(2)
      return
    }
    if (step === 2) {
      if (!source) {
        setError('找不到原始简历，请关闭向导后重试。')
        return
      }
      try {
        setReview(parseAiOptimizationResult(resultText, source.data))
        setStep(3)
      } catch (err) {
        setError(err instanceof Error ? err.message : '无法读取 AI 返回的 JSON。')
      }
    }
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt)
      setPromptCopied(true)
      setError('')
    } catch {
      setPromptCopied(false)
      setError('无法访问剪贴板。你可以在提示词框中全选并手动复制。')
    }
  }

  async function loadResultFile(file?: File) {
    if (!file) return
    try {
      const content = await file.text()
      setResultText(content)
      setReview(null)
      setError('')
    } catch {
      setError('无法读取这个 JSON 文件。')
    } finally {
      if (resultInputRef.current) resultInputRef.current.value = ''
    }
  }

  function handleConfirmImport() {
    if (!source || !review) return
    const matchName = company.trim() || jobTitle.trim() || '岗位匹配'
    const name = `${source.name || '简历'} · ${matchName}版`.slice(0, 60)
    onCreateOptimizedCopy(name, cloneResumeData(review.data))
    setStep(0)
    setSource(null)
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeOnBackdrop={false}
      backdropClassName="ai-wizard-backdrop"
      dialogClassName="ai-wizard-modal"
      labelledBy="ai-wizard-title"
      describedBy="ai-wizard-description"
    >
      <header className="ai-wizard-header">
        <div>
          <h2 id="ai-wizard-title"><Icon name="spark" size={19} />AI 优化简历</h2>
          <p id="ai-wizard-description">复制提示词到你常用的 AI 平台，再把生成的 JSON 带回这里。</p>
        </div>
        <button type="button" className="modal-close" aria-label="关闭向导，草稿会保留" title="关闭向导，草稿会保留" onClick={onClose}><Icon name="close" size={19} /></button>
      </header>

      <div className="ai-wizard-body">
        <nav className="ai-wizard-steps" aria-label="AI 优化步骤">
          {aiWizardStepTitles.map((title, index) => {
            const completed = index === 0 ? Boolean(prompt) : index === 1 ? promptCopied : index === 2 ? Boolean(review) : false
            const available = index === 0 || (index === 1 && Boolean(prompt)) || (index === 2 && Boolean(prompt)) || (index === 3 && Boolean(review))
            return (
              <button
                type="button"
                key={title}
                className={`ai-wizard-step ${step === index ? 'is-active' : ''} ${completed ? 'is-complete' : ''}`}
                aria-current={step === index ? 'step' : undefined}
                disabled={!available}
                onClick={() => setStep(index)}
              >
                <span className="ai-wizard-step-number">{completed ? <Icon name="check" size={14} /> : String(index + 1).padStart(2, '0')}</span>
                <span>{title}</span>
              </button>
            )
          })}
        </nav>

        <div className="ai-wizard-content" role="tabpanel" aria-labelledby={`ai-step-title-${step}`}>
          {step === 0 && (
            <section className="ai-wizard-panel">
              <div className="ai-wizard-panel-heading">
                <span>步骤 01</span>
                <h3 ref={stepHeadingRef} tabIndex={-1} id="ai-step-title-0">准备岗位信息</h3>
                <p>网站会把这份简历和岗位 JD 组合成专业提示词，不会直接连接 AI 平台。</p>
              </div>
              <div className="ai-wizard-source-card">
                <span>当前简历</span>
                <strong>{source?.name || '未命名简历'}</strong>
              </div>
              <div className="ai-wizard-grid">
                <label className="ai-wizard-field">
                  <span>目标岗位</span>
                  <input value={jobTitle} maxLength={100} placeholder="例如：高级产品设计师" onChange={(event) => updateJobField(setJobTitle, event.target.value)} />
                </label>
                <label className="ai-wizard-field">
                  <span>公司 <small>可选</small></span>
                  <input value={company} maxLength={100} placeholder="例如：某某科技" onChange={(event) => updateJobField(setCompany, event.target.value)} />
                </label>
              </div>
              <div className="ai-wizard-field">
                <span>优化风格</span>
                <div className="ai-style-selector" role="radiogroup" aria-label="优化风格">
                  {aiOptimizationStyles.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={style === option.value}
                      className={`ai-style-option${style === option.value ? ' is-selected' : ''}`}
                      onClick={() => updateStyle(option.value)}
                    >
                      <strong>{option.label}</strong>
                      <span>{option.description}</span>
                    </button>
                  ))}
                </div>
              </div>
              <label className="ai-wizard-field">
                <span>补充诉求 <small>可选</small></span>
                <input
                  value={extraNotes}
                  maxLength={300}
                  placeholder="例如：重点突出数据分析与跨团队推进；或要求保持英文输出"
                  onChange={(event) => updateJobField(setExtraNotes, event.target.value)}
                />
              </label>
              <label className="ai-wizard-field ai-jd-field">
                <span>岗位 JD</span>
                <textarea value={jobDescription} maxLength={30000} rows={8} placeholder="粘贴完整的岗位职责和任职要求…" onChange={(event) => updateJobField(setJobDescription, event.target.value)} />
                <small>{jobDescription.length.toLocaleString()} / 30,000</small>
              </label>
              {error && <p className="ai-wizard-error" role="alert">{error}</p>}
              <p className="ai-wizard-privacy-note">提示词仅包含简历内容与 JD，不会包含姓名、联系方式、所在地、个人网站、头像或排版样式；导入时由本地自动恢复。</p>
            </section>
          )}

          {step === 1 && (
            <section className="ai-wizard-panel">
              <div className="ai-wizard-panel-heading">
                <span>步骤 02</span>
                <h3 ref={stepHeadingRef} tabIndex={-1} id="ai-step-title-1">复制优化提示词</h3>
                <p>打开任意 AI 平台，将提示词粘贴到对话中，并要求它按指定格式返回 JSON。</p>
              </div>
              <div className="ai-prompt-toolbar">
                <span>{promptCopied ? '提示词已复制' : '提示词已根据当前简历、JD 和风格生成'}</span>
                <button type="button" className="ai-copy-prompt" onClick={() => void copyPrompt()}><Icon name={promptCopied ? 'check' : 'copy'} size={14} />{promptCopied ? '再次复制' : '复制提示词'}</button>
              </div>
              <textarea className="ai-prompt-preview" aria-label="生成的 AI 优化提示词" readOnly value={prompt} onFocus={(event) => event.currentTarget.select()} />
              <p className="ai-wizard-privacy-note">复制后请切换到你选择的 AI 平台生成结果，再回到此向导继续。简历内容只会在你手动提交时发送给该平台。</p>
              {error && <p className="ai-wizard-error" role="alert">{error}</p>}
            </section>
          )}

          {step === 2 && (
            <section className="ai-wizard-panel">
              <div className="ai-wizard-panel-heading">
                <span>步骤 03</span>
                <h3 ref={stepHeadingRef} tabIndex={-1} id="ai-step-title-2">粘贴 AI 返回的 JSON</h3>
                <p>直接粘贴 AI 的整段回复即可（会自动提取其中的 JSON 代码块），也可以选择 .json 文件。</p>
              </div>
              <div className="ai-result-toolbar">
                <span>AI 优化结果</span>
                <button type="button" className="ai-file-button" onClick={() => resultInputRef.current?.click()}><Icon name="file" size={14} />选择 JSON 文件</button>
                <input ref={resultInputRef} className="ai-result-file-input" type="file" accept="application/json,.json" aria-label="选择 AI 结果 JSON 文件" onChange={(event) => void loadResultFile(event.target.files?.[0])} />
              </div>
              <textarea className="ai-json-input" aria-label="粘贴 AI 结果 JSON" value={resultText} placeholder={'在这里粘贴 AI 的回复或 JSON…\n\n支持自动识别 Markdown 代码块与前后说明文字。'} onChange={(event) => { setResultText(event.target.value); setReview(null); setError('') }} />
              {error && <p className="ai-wizard-error" role="alert">{error}</p>}
            </section>
          )}

          {step === 3 && review && (
            <section className="ai-wizard-panel">
              <div className="ai-wizard-panel-heading">
                <span>步骤 04</span>
                <h3 ref={stepHeadingRef} tabIndex={-1} id="ai-step-title-3">核对优化结果</h3>
                <p>确认后会新增一份优化简历，原简历和版式设置都会保留。</p>
              </div>
              <div className="ai-review-status"><span><Icon name="check" size={15} /></span><div><strong>JSON 校验通过</strong><small>将创建「{source?.name || '简历'} · {company.trim() || jobTitle.trim() || '岗位匹配'}版」</small></div></div>
              <section className="ai-review-section">
                <h4>修改摘要</h4>
                <ul>{review.changeSummary.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
              </section>
              <section className={`ai-review-section ${review.claimsToVerify.length ? 'needs-verification' : ''}`}>
                <h4>{review.claimsToVerify.length ? '需要你核实 / 补充建议' : '事实核对'}</h4>
                {review.claimsToVerify.length
                  ? <ul>{review.claimsToVerify.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
                  : <p>未检测到关键事实变动或待核实项。导入前仍建议快速核对经历、时间和成果数据。</p>}
              </section>
              <p className="ai-wizard-privacy-note">导入会保留原简历不变，并恢复本地的姓名、联系方式、头像、模块顺序、配色和排版设置。</p>
            </section>
          )}
        </div>
      </div>

      <footer className="ai-wizard-footer">
        <button type="button" className="ai-wizard-secondary" onClick={onClose}>取消</button>
        <div>
          {step > 0 && <button type="button" className="ai-wizard-secondary" onClick={() => { setError(''); setStep((s) => Math.max(0, s - 1)) }}>上一步</button>}
          {step < 3
            ? (
              <button
                type="button"
                className="ai-wizard-primary"
                disabled={(step === 1 && !prompt) || (step === 2 && !resultText.trim())}
                onClick={nextStep}
              >
                {step === 0 ? '生成提示词' : step === 2 ? '校验并预览' : '下一步'}
              </button>
            )
            : <button type="button" className="ai-wizard-primary" disabled={!review} onClick={handleConfirmImport}>导入为新简历</button>}
        </div>
      </footer>
    </Modal>
  )
}
