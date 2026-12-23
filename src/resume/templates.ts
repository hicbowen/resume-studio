import type { ResumeFontFamily, ResumeTemplateId } from './model'

export const themeCategories = {
  minimal: '简约',
  business: '商务',
  modern: '现代',
  'two-column': '双栏',
  creative: '创意',
  professional: '专业',
} as const

export type ThemeCategory = keyof typeof themeCategories
export type ResumeLayout = 'single-column' | 'section-columns' | 'sidebar-left' | 'sidebar-right' | 'mixed-columns'

type ThemeFont = Exclude<ResumeFontFamily, 'theme' | 'system'>

export type ResumeTemplatePreset = {
  id: ResumeTemplateId
  name: string
  description: string
  layout: ResumeLayout
  bodyFont?: ThemeFont
  headingFont?: ThemeFont
  category: ThemeCategory
}

export const resumeTemplatePresets: ResumeTemplatePreset[] = [
  { id: 'classic', name: '经典蓝线', description: '开放式页头与蓝色通栏标题，清晰利落。', layout: 'single-column', category: 'business' },
  { id: 'gray-band', name: '雾灰档案', description: '左侧照片、档案式信息与灰阶分区。', layout: 'single-column', category: 'business' },
  { id: 'editorial', bodyFont: 'serif', name: '墨色书刊', description: '居中衬线姓名与黑白排版，沉静正式。', layout: 'single-column', category: 'minimal' },
  { id: 'navy-ribbon', headingFont: 'modern', name: '海军旗标', description: '深蓝名片式页头与章节旗标，层级鲜明。', layout: 'single-column', category: 'business' },
  { id: 'blue-dotted', bodyFont: 'modern', name: '蓝点时间线', description: '编号圆标串联经历，阅读路径清晰。', layout: 'single-column', category: 'modern' },
  { id: 'ice-band', name: '冰蓝卡片', description: '浅蓝信息卡与留白分区，轻盈有序。', layout: 'single-column', category: 'modern' },
  { id: 'emerald-line', headingFont: 'serif', name: '青绿雅致', description: '左侧照片与青绿标题，简洁舒展。', layout: 'single-column', category: 'minimal' },
  { id: 'ledger', headingFont: 'modern', name: '极简分栏', description: '左侧章节索引、右侧正文，编辑式布局。', layout: 'section-columns', category: 'minimal' },
  { id: 'swiss-grid', bodyFont: 'modern', name: '瑞士网格', description: '黑白网格、朱红标记与严谨的文字对齐。', layout: 'single-column', category: 'modern' },
  { id: 'executive-signature', headingFont: 'serif', name: '高管履历', description: '墨色标题与克制金调，突出资历和领导成果。', layout: 'single-column', category: 'business' },
  { id: 'data-impact', bodyFont: 'modern', name: '数据成果', description: '清晰强调经历中的数字、规模与业务结果。', layout: 'single-column', category: 'professional' },
  { id: 'pure-paper', name: '素白简历', description: '居中页头、黑色细线与纯文本技能。', layout: 'single-column', category: 'minimal' },
  { id: 'ink-sidebar', bodyFont: 'modern', name: '深墨侧栏', description: '深墨左栏放联系方式与技能，右栏展开经历。', layout: 'sidebar-left', category: 'two-column' },
  { id: 'sand-sidebar', headingFont: 'serif', name: '浅砂双栏', description: '浅砂右栏收纳联系方式、教育与技能。', layout: 'sidebar-right', category: 'two-column' },
  { id: 'engineering', bodyFont: 'modern', name: '工程手册', description: '紧凑横排页头，突出项目链接与技术细节。', layout: 'single-column', category: 'professional' },
  { id: 'chronicle', headingFont: 'serif', name: '岁序履历', description: '左侧日期轨标记每段经历的起止时间。', layout: 'single-column', category: 'creative' },
  { id: 'formal-grid', name: '方正履历', description: '网格联系方式与灰蓝通栏标题，端正规整。', layout: 'single-column', category: 'business' },
  { id: 'studio', bodyFont: 'modern', name: '创意名片', description: '陶橙顶线、大字姓名与可选圆形头像。', layout: 'single-column', category: 'creative' },
  { id: 'academic', bodyFont: 'serif', name: '学术书简', description: '衬线标题与紧凑分区，突出机构与成果。', layout: 'single-column', category: 'professional' },
  { id: 'urban', bodyFont: 'modern', name: '都会留白', description: '宽页边距与紫灰细线，轻盈舒展。', layout: 'single-column', category: 'minimal' },
  { id: 'matrix', name: '双栏矩阵', description: '核心经历通栏，相邻短模块自动并排。', layout: 'mixed-columns', category: 'two-column' },
]

export function getResumeTemplate(id: ResumeTemplateId) {
  return resumeTemplatePresets.find((template) => template.id === id) ?? resumeTemplatePresets[0]
}

// A custom accent can be text on white or a 10% tint, or the background
// behind light text. Use the darkest possible tint (#e6e6e6) as the bound.
export function readableAccent(hex: string) {
  if (!/^#[a-f0-9]{6}$/i.test(hex)) return '#263746'
  const rgb = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
  const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  const maxLuminance = (linear(0.9) + 0.05) / 4.5 - 0.05
  for (;;) {
    const [r, g, b] = rgb.map((channel) => linear(channel / 255))
    if (0.2126 * r + 0.7152 * g + 0.0722 * b <= maxLuminance) break
    for (let i = 0; i < 3; i += 1) rgb[i] = Math.floor(rgb[i] * 0.95)
  }
  return '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('')
}
