import assert from 'node:assert/strict'
import test from 'node:test'
import { buildAiOptimizationPrompt, parseAiOptimizationResult } from '../src/resume/ai.ts'
import { createBlankResume, hasEntryContent, hasResumeContent, resumeFonts, resumeTemplateIds } from '../src/resume/model.ts'
import { resumeTemplatePresets, readableAccent, themeCategories } from '../src/resume/templates.ts'
import { columnFor, combineColumns, isShortSection, paginateMeasuredBlocks, pairAdjacent } from '../src/resume/pagination.ts'
import { sampleResume } from '../src/resume/sample.ts'
import {
  normalizeResumeData,
  parseAnyResumeImport,
  parseResumeImport,
  parseWorkspaceRaw,
  serializeResumeDocument,
  serializeWorkspaceBackup,
} from '../src/resume/storage.ts'

test('normalizeResumeData safely normalizes malformed entry fields and invalid visual settings', () => {
  const malformed = {
    profile: { fullName: '张三', email: 12345, avatarDataUrl: 'javascript:alert(1)', showAvatar: true },
    summary: null,
    experience: [
      { id: 'dup', role: '工程师', company: null, highlights: ['重构架构', 999] },
      { id: 'dup', role: '前端', highlights: 'not-an-array' },
      'invalid-row',
    ],
    projects: [{ id: 'p1', name: '项目A', link: 42, highlights: ['完成上线'] }],
    education: [{ id: 'e1', school: '某大学', details: 123 }],
    skills: ['TypeScript', null, 'React'],
    visibility: { summary: false, experience: 'invalid' },
    typographyScale: 99,
    density: 'giant',
    accentColor: 'red',
    templateId: 'non-existent',
  }

  const normalized = normalizeResumeData(malformed)
  assert.equal(normalized.profile.fullName, '张三')
  assert.equal(normalized.profile.email, '')
  assert.equal(normalized.profile.avatarDataUrl, '')
  assert.equal(normalized.profile.showAvatar, false)
  assert.equal(normalized.summary, '')
  assert.equal(normalized.experience.length, 2)
  assert.notEqual(normalized.experience[0].id, normalized.experience[1].id)
  assert.deepEqual(normalized.experience[0].highlights, ['重构架构'])
  assert.deepEqual(normalized.experience[1].highlights, [])
  assert.equal(normalized.education[0].details, '')
  assert.deepEqual(normalized.skills, ['TypeScript', 'React'])
  assert.equal(normalized.visibility.summary, false)
  assert.equal(normalized.visibility.experience, true)
  assert.equal(normalized.typographyScale, 3)
  assert.equal(normalized.density, 'normal')
  assert.equal(normalized.accentColor, '')
  assert.equal(normalized.templateId, 'classic')
})

test('new documents follow the theme and old JSON retains system typography', () => {
  assert.equal(createBlankResume().fontFamily, 'theme')
  assert.equal(sampleResume.fontFamily, 'theme')
  const old = JSON.parse(JSON.stringify({ ...sampleResume, fontFamily: undefined }))
  assert.equal(parseResumeImport(JSON.stringify(old), '历史简历').data.fontFamily, 'system')
  for (const fontFamily of [null, 'unknown', '__proto__', 'constructor', 1]) {
    assert.equal(normalizeResumeData({ ...old, fontFamily }).fontFamily, 'theme')
  }
  for (const fontFamily of Object.keys(resumeFonts)) {
    const data = normalizeResumeData({ ...old, fontFamily })
    assert.equal(parseResumeImport(serializeResumeDocument({ name: '字体', data }), '').data.fontFamily, fontFamily)
  }
})

test('normalizeResumeData accepts valid density and hex accentColor', () => {
  const normalized = normalizeResumeData({
    ...sampleResume,
    density: 'compact',
    accentColor: '#24745E',
  })
  assert.equal(normalized.density, 'compact')
  assert.equal(normalized.accentColor, '#24745e')
})

test('serializeResumeDocument and parseResumeImport round-trip cleanly', () => {
  const json = serializeResumeDocument({ name: '前端简历', data: sampleResume })
  const imported = parseResumeImport(json, '兜底名称')
  assert.equal(imported.name, '前端简历')
  assert.equal(imported.data.profile.fullName, sampleResume.profile.fullName)
  assert.equal(imported.data.experience.length, sampleResume.experience.length)

  assert.throws(() => parseResumeImport('{"foo":"bar"}'), /有效的简历数据/)
})

test('serializeWorkspaceBackup and parseAnyResumeImport distinguish single vs full workspace backups', () => {
  const doc1 = { id: 'doc-1', name: '简历 A', updatedAt: '2026-12-20T10:00:00.000Z', data: sampleResume }
  const doc2 = { id: 'doc-2', name: '简历 B', updatedAt: '2026-12-22T10:00:00.000Z', data: { ...sampleResume, templateId: 'editorial' as const, fontFamily: 'modern' as const } }
  const backupJson = serializeWorkspaceBackup({ documents: [doc1, doc2], activeId: 'doc-2' })

  const parsedBackup = parseAnyResumeImport(backupJson)
  assert.equal(parsedBackup.kind, 'workspace')
  if (parsedBackup.kind === 'workspace') {
    assert.equal(parsedBackup.documents.length, 2)
    assert.equal(parsedBackup.activeIndex, 1)
    assert.equal(parsedBackup.documents[0].name, '简历 A')
    assert.equal(parsedBackup.documents[1].data.templateId, 'editorial')
    assert.equal(parsedBackup.documents[1].data.fontFamily, 'modern')
  }

  const singleJson = serializeResumeDocument({ name: '单份简历', data: sampleResume })
  const parsedSingle = parseAnyResumeImport(singleJson)
  assert.equal(parsedSingle.kind, 'single')
  if (parsedSingle.kind === 'single') {
    assert.equal(parsedSingle.document.name, '单份简历')
  }

  assert.throws(() => parseAnyResumeImport('{"documents":[]}'), /没有包含任何简历/)
})

test('workspace backup and storage deduplicate identical avatars and transparently restore them', () => {
  const sharedAvatar = `data:image/jpeg;base64,${'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo'.repeat(20)}=`
  const otherAvatar = `data:image/png;base64,${'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQ='}`
  const doc1 = {
    id: 'doc-1',
    name: '简历 1',
    updatedAt: '2026-12-20T10:00:00.000Z',
    data: { ...sampleResume, profile: { ...sampleResume.profile, avatarDataUrl: sharedAvatar, showAvatar: true } },
  }
  const doc2 = {
    id: 'doc-2',
    name: '简历 2（副本）',
    updatedAt: '2026-12-21T10:00:00.000Z',
    data: { ...sampleResume, profile: { ...sampleResume.profile, avatarDataUrl: sharedAvatar, showAvatar: true } },
  }
  const doc3 = {
    id: 'doc-3',
    name: '简历 3（另一张头像）',
    updatedAt: '2026-12-22T10:00:00.000Z',
    data: { ...sampleResume, profile: { ...sampleResume.profile, avatarDataUrl: otherAvatar, showAvatar: true } },
  }

  const backupJson = serializeWorkspaceBackup({ documents: [doc1, doc2, doc3], activeId: 'doc-2' })
  // Shared avatar must appear only once in serialized JSON even though 2 resumes reference it.
  assert.equal(backupJson.split(sharedAvatar).length - 1, 1)
  assert.equal(backupJson.split(otherAvatar).length - 1, 1)

  const parsedBackup = parseAnyResumeImport(backupJson)
  assert.equal(parsedBackup.kind, 'workspace')
  if (parsedBackup.kind === 'workspace') {
    assert.equal(parsedBackup.documents[0].data.profile.avatarDataUrl, sharedAvatar)
    assert.equal(parsedBackup.documents[1].data.profile.avatarDataUrl, sharedAvatar)
    assert.equal(parsedBackup.documents[2].data.profile.avatarDataUrl, otherAvatar)
    assert.equal(parsedBackup.documents[0].data.profile.showAvatar, true)
  }

  // parseWorkspaceRaw also restores deduplicated workspace records seamlessly.
  const restoredWorkspace = parseWorkspaceRaw(backupJson)
  assert.ok(restoredWorkspace)
  assert.equal(restoredWorkspace.documents[0].data.profile.avatarDataUrl, sharedAvatar)
  assert.equal(restoredWorkspace.documents[1].data.profile.avatarDataUrl, sharedAvatar)

  // Single-resume export keeps the avatar inline so it stays self-contained.
  const singleJson = serializeResumeDocument(doc1)
  assert.ok(singleJson.includes(sharedAvatar))
})

test('hasResumeContent recognizes custom module content as non-empty', () => {
  const blank = createBlankResume()
  assert.equal(hasResumeContent(blank), false)

  const withModule = {
    ...blank,
    modules: [{ id: 'mod-1', kind: 'award' as const, title: '荣誉奖项', items: [{ id: 'a1', title: '一等奖', subtitle: '', time: '', description: '' }] }],
    sectionOrder: [...blank.sectionOrder, 'mod-1'],
  }
  assert.equal(hasResumeContent(withModule), true)
})

test('AI prompt strips PII and layout noise, wraps XML boundaries, and includes style directives', () => {
  const sourceData = {
    ...sampleResume,
    density: 'compact' as const,
    fontFamily: 'serif' as const,
    accentColor: '#24745e',
    templateId: 'data-impact' as const,
  }
  const prompt = buildAiOptimizationPrompt(
    { id: 'doc-1', name: '示例', updatedAt: '2026-01-01T00:00:00Z', data: sourceData },
    {
      jobTitle: '高级前端工程师',
      company: '星辰科技',
      jobDescription: '熟悉 React、TypeScript 与性能优化',
      style: 'concise',
      extraNotes: '重点突出设计系统与跨团队协作',
    },
  )
  assert.ok(!prompt.includes(sourceData.profile.fullName))
  assert.ok(!prompt.includes(sourceData.profile.email))
  assert.ok(!prompt.includes(sourceData.profile.phone))
  assert.ok(!prompt.includes('typographyScale'))
  assert.ok(!prompt.includes('accentColor'))
  assert.ok(prompt.includes('<job_description>'))
  assert.ok(prompt.includes('<candidate_notes>'))
  assert.ok(prompt.includes('重点突出设计系统与跨团队协作'))
  assert.ok(prompt.includes('<resume_json>'))
  assert.ok(prompt.includes('精简控页'))
  assert.ok(prompt.includes('严禁使用 Markdown'))
})

test('parseAiOptimizationResult extracts JSON from conversational prose, tolerates null/omitted fields, and detects fact tampering', () => {
  const sourceData = {
    ...sampleResume,
    density: 'compact' as const,
    fontFamily: 'serif' as const,
    accentColor: '#24745e',
    templateId: 'data-impact' as const,
  }

  // AI adds conversational preamble/postscript, omits locally-restored fields,
  // emits null on optional link, and tampers with company name + startDate.
  const aiResponse = [
    '好的，我已经根据目标岗位 JD 为你完成了简历优化，以下是符合格式要求的 JSON：',
    '```json',
    JSON.stringify({
      format: 'resume-studio-ai-result',
      schemaVersion: 1,
      resume: {
        profile: { headline: '高级前端工程师' },
        summary: '优化后的简介',
        experience: [
          {
            ...sourceData.experience[0],
            company: '被篡改的公司',
            startDate: '2021.01',
          },
          sourceData.experience[1],
        ],
        projects: [
          {
            ...sourceData.projects[0],
            link: null,
          },
        ],
        education: sourceData.education,
        skills: sourceData.skills,
      },
      changeSummary: ['个人简介：围绕岗位职责提炼核心经验'],
      claimsToVerify: ['确认是否具备微前端经验'],
    }),
    '```',
    '希望这份简历能帮到你，祝面试顺利！',
  ].join('\n')

  const review = parseAiOptimizationResult(aiResponse, sourceData)
  assert.equal(review.data.profile.fullName, sourceData.profile.fullName)
  assert.equal(review.data.profile.email, sourceData.profile.email)
  assert.equal(review.data.profile.headline, '高级前端工程师')
  assert.equal(review.data.projects[0].link, '')
  assert.equal(review.data.density, 'compact')
  assert.equal(review.data.fontFamily, 'serif')
  assert.equal(review.data.accentColor, '#24745e')
  assert.equal(review.data.templateId, 'data-impact')
  assert.deepEqual(review.changeSummary, ['个人简介：围绕岗位职责提炼核心经验'])
  assert.ok(review.claimsToVerify.some((item) => item.includes('【自动核查提醒】') && item.includes('公司名')))
  assert.ok(review.claimsToVerify.some((item) => item.includes('【自动核查提醒】') && item.includes('时间')))
  assert.ok(review.claimsToVerify.includes('确认是否具备微前端经验'))

  assert.throws(() => parseAiOptimizationResult('{"format":"wrong","schemaVersion":1}', sourceData), /格式或版本不正确/)
})

test('paginateMeasuredBlocks splits across pages and breaks oversized blocks into overflow parts', () => {
  const blocks = [
    { block: 'profile', height: 200 },
    { block: 'exp-1', height: 1200 },
    { block: 'skills', height: 150 },
  ]
  const pages = paginateMeasuredBlocks(blocks, 900, 20, (block, remaining) => {
    assert.equal(block, 'exp-1')
    assert.equal(remaining, 680)
    return [0, 1, 2].map((n) => ({ block: `exp-1::part::${n}`, height: 400 }))
  })
  assert.deepEqual(pages, [
    ['profile', 'exp-1::part::0'],
    ['exp-1::part::1', 'exp-1::part::2'],
    ['skills'],
  ])
})

test('theme defaults keep serif and mixed headings separate from body text', () => {
  const modernBodies = ['blue-dotted', 'swiss-grid', 'data-impact', 'ink-sidebar', 'engineering', 'studio', 'urban']
  const serifBodies = ['editorial', 'academic']
  const serifTitles = ['emerald-line', 'executive-signature', 'sand-sidebar', 'chronicle']
  const modernTitles = ['navy-ribbon', 'ledger']
  for (const { id, bodyFont = 'sans', headingFont = bodyFont } of resumeTemplatePresets) {
    assert.equal(bodyFont, modernBodies.includes(id) ? 'modern' : serifBodies.includes(id) ? 'serif' : 'sans', id)
    assert.equal(headingFont, serifTitles.includes(id) ? 'serif' : modernTitles.includes(id) ? 'modern' : bodyFont, id)
  }
})

test('all 21 presets round-trip without changing content, order or visibility', () => {
  assert.deepEqual(resumeTemplateIds.slice(0, 11), [
    'classic', 'gray-band', 'editorial', 'navy-ribbon', 'blue-dotted', 'ice-band',
    'emerald-line', 'ledger', 'swiss-grid', 'executive-signature', 'data-impact',
  ])
  assert.equal(new Set(resumeTemplateIds).size, 21)
  assert.deepEqual(resumeTemplatePresets.map((theme) => theme.id), resumeTemplateIds)
  assert.deepEqual(new Set(resumeTemplatePresets.map((theme) => theme.category)), new Set(Object.keys(themeCategories)))
  assert.equal(normalizeResumeData({ ...sampleResume, templateId: undefined }).templateId, 'classic')
  for (const templateId of resumeTemplateIds) {
    const data = {
      ...sampleResume, templateId,
      sectionOrder: [...sampleResume.sectionOrder].reverse(),
      visibility: { ...sampleResume.visibility, projects: false },
    }
    const json = serializeResumeDocument({ name: '主题测试', data })
    assert.deepEqual(parseResumeImport(json, '').data, data)
  }
})

test('sidebar placement preserves the order within each column and keeps custom sections in the main flow', () => {
  const order = ['profile', 'language', 'experience', 'education', 'custom', 'skills', 'certification'] as const
  assert.deepEqual(order.filter((kind) => columnFor('sidebar-left', kind) === 'sidebar'), ['profile', 'language', 'skills', 'certification'])
  assert.deepEqual(order.filter((kind) => columnFor('sidebar-right', kind) === 'main'), ['profile', 'experience', 'custom'])
  assert.ok(order.every((kind) => columnFor('section-columns', kind) === 'main'))
})

test('custom accents have contrast on white, tinted surfaces and behind sidebar text', () => {
  assert.equal(readableAccent('#263746'), '#263746')
  assert.equal(readableAccent('#315e9c'), '#315e9c')
  for (const color of ['#ffffff', '#ffff80', '#0ffaff', '#eeeeee', '#00ff00', '#ff6655']) {
    const ink = readableAccent(color)
    const channels = [1, 3, 5].map((i) => Number.parseInt(ink.slice(i, i + 2), 16) / 255)
    const [r, g, b] = channels.map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    const inkLuminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
    for (const surface of [1, 0.9, 0.7874]) {
      assert.ok((surface + 0.05) / (inkLuminance + 0.05) >= 4.5, color)
    }
    assert.equal(readableAccent(ink), ink)
  }
})

test('independent columns can finish on either side without repeating earlier blocks', () => {
  const pages = paginateMeasuredBlocks(
    [45, 45, 90, 100].map((height, block) => ({ block, height })),
    100, 10, () => assert.fail('an intact block fits on a new page'),
  )
  assert.deepEqual(pages, [[0, 1], [2], [3]])
  assert.deepEqual(combineColumns(pages, [[4]]), [
    { main: [0, 1], sidebar: [4] }, { main: [2], sidebar: [] }, { main: [3], sidebar: [] },
  ])
  assert.deepEqual(combineColumns([], pages).map(({ sidebar }) => sidebar), pages)
  assert.deepEqual(paginateMeasuredBlocks([], 100, 10, () => []), [[]])
})

test('matrix pairs only consecutive eligible sections, skipping oversized and unpaired sections', () => {
  const sections = ['skills', 'experience', 'education', 'award', 'language', 'custom', 'certification'] as const
  const rows = pairAdjacent([...sections], (kind) => isShortSection(kind) && kind !== 'education')
  assert.deepEqual(rows, [['skills'], ['experience'], ['education'], ['award', 'language'], ['custom'], ['certification']])
  assert.deepEqual(rows.flat(), sections)
})

test('empty editor rows have no printable content, while partial rows are retained', () => {
  const blank = createBlankResume()
  const work = { id: 'w', company: '', location: '', role: '  ', startDate: '', endDate: '', highlights: [' ', ''] }
  const project = { id: 'p', name: '', role: '', link: ' ', startDate: '', endDate: '', highlights: [] }
  const school = { id: 's', school: '', degree: '', major: '', startDate: '', endDate: '', details: '\n' }
  const extra = { id: 'e', title: '', subtitle: '', time: '', description: ' ' }
  blank.experience.push(work)
  blank.projects.push(project)
  blank.education.push(school)
  blank.modules.push({ id: 'notes', kind: 'custom', title: '附注', items: [extra] })
  blank.sectionOrder.push('notes')
  const original = structuredClone(blank)
  assert.equal(hasResumeContent(blank), false)
  assert.deepEqual(blank, original)
  assert.ok([
    { ...work, highlights: ['只填要点'] }, { ...project, link: 'example.org' },
    { ...school, details: '只填详情' }, { ...extra, time: '2025' },
  ].every(hasEntryContent))
})
