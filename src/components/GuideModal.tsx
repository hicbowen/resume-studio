import { useState } from 'react'
import { Icon } from './Icon'
import { Modal } from './Modal'

export type GuideTab = 'guide' | 'privacy'

const workflowSteps = [
  {
    number: '01',
    title: '沉淀一份完整「母版简历」',
    description: '先将你的全部工作经历、项目成果、教育背景与技能完整填进一份基础简历，无需一开始就纠结字数和页数。',
  },
  {
    number: '02',
    title: '配合外部 AI 按岗位 JD 定制',
    description: '点击左侧「AI 优化」，粘贴目标岗位 JD 并选择优化风格，复制自动脱敏的提示词发给你常用的 AI 平台（ChatGPT / DeepSeek / Claude / Kimi / 豆包等），再把返回的 JSON 粘回来即可生成专属副本，原母版保持不变。',
    note: '本网站不内置也不提供付费 AI 服务，你可以自由使用任何顺手的 AI 平台。',
  },
  {
    number: '03',
    title: '多版本维护与一页排版微调',
    description: '在「管理简历」里按公司或岗位维护多份简历；右侧提供 21 套 A4 主题、字体、字号、间距紧凑度与强调色调节，支持点击预览定位编辑与 Ctrl/⌘+Z 撤销重做。',
  },
  {
    number: '04',
    title: '导出投递与换设备一键迁移',
    description: '投递直接点击顶栏「导出 PDF」（在打印弹窗中关闭页眉页脚效果最佳），微信发图可导出 PNG；更换设备或浏览器时，在「管理简历」底部点「导出全部备份」，到新设备一键导入即可全部带走。',
  },
] as const

const privacyCommitments = [
  {
    title: '100% 本地存储，无后端服务器',
    description: '你的简历内容、证件照和历史版本全部仅保存在当前浏览器的本地存储（localStorage）中。本站没有后端数据库，不会上传、收集或分析你的任何个人信息，断网也可离线使用。',
  },
  {
    title: 'AI 优化默认自动脱敏',
    description: '生成 AI 提示词时，系统会自动剔除姓名、邮箱、电话、所在地、个人网站和头像，仅将经历文本与 JD 组装成提示词；导入结果时由本地自动恢复。内容仅在你手动复制并提交时，才会发送给你选择的第三方 AI 平台。',
  },
  {
    title: '免登录、无账号、无追踪',
    description: '无需注册账号，不绑定手机号或邮箱，无广告或第三方行为追踪脚本，打开网页即可直接使用。',
  },
  {
    title: '本地数据防丢与备份建议',
    description: '由于数据只存在当前浏览器，清理浏览器网站数据、使用无痕模式或更换设备后不会自动同步。建议在重要更新后，通过「管理简历 → 导出全部备份」保存一份 .json 文件（含全部简历与去重后的头像）到本地或网盘。',
    highlight: true,
  },
] as const

export default function GuideModal({
  open,
  initialTab,
  onOpenAiWizard,
  onOpenDocumentManager,
  onClose,
}: {
  open: boolean
  initialTab: GuideTab
  onOpenAiWizard: () => void
  onOpenDocumentManager: () => void
  onClose: () => void
}) {
  const [activeTab, setActiveTab] = useState<GuideTab>(initialTab)

  return (
    <Modal
      open={open}
      onClose={onClose}
      dialogClassName="guide-modal"
      labelledBy="guide-modal-title"
      describedBy="guide-modal-description"
    >
      <header className="guide-modal-header">
        <div>
          <h2 id="guide-modal-title">使用指南与隐私说明</h2>
          <p id="guide-modal-description">纯前端本地优先的多简历工作台，数据安全与隐私始终放在第一位。</p>
        </div>
        <button type="button" className="modal-close" aria-label="关闭说明" onClick={onClose}><Icon name="close" size={19} /></button>
      </header>

      <div className="guide-tabs" role="tablist" aria-label="说明分类">
        <button
          type="button"
          role="tab"
          id="guide-tab-usage"
          aria-selected={activeTab === 'guide'}
          aria-controls="guide-panel-usage"
          className={`guide-tab${activeTab === 'guide' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('guide')}
        >
          <Icon name="help" size={15} />
          <span>使用指南</span>
        </button>
        <button
          type="button"
          role="tab"
          id="guide-tab-privacy"
          aria-selected={activeTab === 'privacy'}
          aria-controls="guide-panel-privacy"
          className={`guide-tab${activeTab === 'privacy' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('privacy')}
        >
          <Icon name="shield" size={15} />
          <span>隐私与数据</span>
        </button>
      </div>

      <div className="guide-modal-scroll">
        {activeTab === 'guide' ? (
          <div id="guide-panel-usage" role="tabpanel" aria-labelledby="guide-tab-usage" className="guide-panel">
            <p className="guide-lead">
              推荐用法：先维护一份完整的<strong>「母版简历」</strong>，再借助你常用的 AI 平台为每个目标岗位快速生成定制版本，所有版本统一在本地管理、随时修改与导出。
            </p>
            <div className="guide-step-list">
              {workflowSteps.map((step) => (
                <article className="guide-step-card" key={step.number}>
                  <span className="guide-step-number">{step.number}</span>
                  <div className="guide-step-copy">
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                    {'note' in step && step.note && <p className="guide-step-note">{step.note}</p>}
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div id="guide-panel-privacy" role="tabpanel" aria-labelledby="guide-tab-privacy" className="guide-panel">
            <div className="guide-privacy-list">
              {privacyCommitments.map((item) => (
                <article className={`guide-privacy-card${'highlight' in item && item.highlight ? ' is-highlight' : ''}`} key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>

      <footer className="guide-modal-footer">
        {activeTab === 'guide' ? (
          <button
            type="button"
            className="button button-secondary"
            onClick={() => { onClose(); onOpenAiWizard() }}
          >
            <Icon name="spark" size={14} />立即体验 AI 优化
          </button>
        ) : (
          <button
            type="button"
            className="button button-secondary"
            onClick={() => { onClose(); onOpenDocumentManager() }}
          >
            <Icon name="documents" size={14} />去管理与备份简历
          </button>
        )}
        <button type="button" className="button button-primary" onClick={onClose}>我知道了</button>
      </footer>
    </Modal>
  )
}
