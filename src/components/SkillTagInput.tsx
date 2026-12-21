import { useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Icon } from './Icon'

function parseSkillTokens(raw: string): string[] {
  return raw
    .split(/[\n,，、;；]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

export function SkillTagInput({
  skills,
  onChange,
}: {
  skills: string[]
  onChange: (nextSkills: string[]) => void
}) {
  const [draft, setDraft] = useState('')
  const cleanSkills = skills.map((skill) => skill.trim()).filter(Boolean)

  function addTokens(tokens: string[]) {
    if (!tokens.length) return
    const next = [...cleanSkills]
    for (const token of tokens) {
      if (!next.includes(token)) next.push(token)
    }
    onChange(next)
  }

  function commitDraft() {
    const tokens = parseSkillTokens(draft)
    if (tokens.length) addTokens(tokens)
    setDraft('')
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
      event.preventDefault()
      commitDraft()
      return
    }
    if (event.key === 'Backspace' && !draft && cleanSkills.length > 0) {
      onChange(cleanSkills.slice(0, -1))
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData('text')
    if (/[\n,，、;；]/.test(pasted)) {
      event.preventDefault()
      addTokens(parseSkillTokens(pasted))
    }
  }

  function removeAt(index: number) {
    onChange(cleanSkills.filter((_, currentIndex) => currentIndex !== index))
  }

  return (
    <div className="field">
      <span className="field-label">技能标签</span>
      <div className="skill-tag-box">
        {cleanSkills.map((skill, index) => (
          <span className="skill-chip" key={`${index}-${skill}`}>
            <span>{skill}</span>
            <button
              type="button"
              className="skill-chip-remove"
              aria-label={`移除技能 ${skill}`}
              onClick={() => removeAt(index)}
            >
              <Icon name="close" size={12} />
            </button>
          </span>
        ))}
        <input
          type="text"
          className="skill-tag-input"
          aria-label="添加技能"
          value={draft}
          placeholder={cleanSkills.length ? '继续输入，回车添加…' : '输入技能后按回车，或粘贴逗号/换行分隔的列表'}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={commitDraft}
        />
      </div>
      <span className="field-hint">按回车或逗号添加标签，支持批量粘贴；按退格键可删除最后一项。</span>
    </div>
  )
}
