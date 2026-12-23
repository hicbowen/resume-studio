import {
  createBlankResume,
  createId,
  optionalResumeModuleCatalog,
  resumeDensities,
  resumeFonts,
  type ResumeFontFamily,
  resumeSectionOrder,
  resumeTemplateIds,
  type EducationItem,
  type ExperienceItem,
  type ProjectItem,
  type ResumeData,
  type ResumeDensity,
  type ResumeDocument,
  type ResumeModule,
  type ResumeModuleItem,
  type ResumeModuleKind,
  type ResumeTemplateId,
  type ResumeTypographyScale,
  type ResumeWorkspace,
} from './model.ts'
import { sampleResume } from './sample.ts'

export const STORAGE_KEY = 'resume-studio.workspace.v1'
export const WORKSPACE_BACKUP_FORMAT = 'resume-studio-workspace-backup'
const ASSET_REF_PREFIX = 'asset:'
const VALID_AVATAR_DATA_URL_RE = /^data:image\/(?:jpeg|png|webp);base64,[a-z\d+/]+=*$/i
const MAX_AVATAR_DATA_URL_LENGTH = 900_000

export type ResumeImportPayload = {
  name: string
  data: ResumeData
}

export type WorkspaceBackupDocument = {
  name: string
  updatedAt: string
  data: ResumeData
}

export type ParsedResumeImport =
  | { kind: 'single'; document: ResumeImportPayload }
  | { kind: 'workspace'; documents: WorkspaceBackupDocument[]; activeIndex: number }

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim())
}

function isWorkspace(value: unknown): value is ResumeWorkspace {
  if (!isRecord(value)) return false
  return Array.isArray(value.documents) && typeof value.activeId === 'string'
}

function isValidAvatarDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_AVATAR_DATA_URL_LENGTH && VALID_AVATAR_DATA_URL_RE.test(value)
}

function hashAvatarDataUrl(value: string): string {
  // Dual 32-bit FNV-1a hash + length keeps storage serialization synchronous (safe in pagehide).
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    h1 ^= code
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= code + (i & 0xff)
    h2 = Math.imul(h2, 0x01000193)
  }
  return `img_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}_${value.length.toString(36)}`
}

function deduplicateWorkspaceForStorage(workspace: ResumeWorkspace) {
  const assets: Record<string, string> = {}
  const documents = workspace.documents.map((document) => {
    const rawAvatar = document.data.profile.avatarDataUrl
    if (!isValidAvatarDataUrl(rawAvatar)) return document

    const baseId = hashAvatarDataUrl(rawAvatar)
    let assetId = baseId
    let suffix = 2
    while (assetId in assets && assets[assetId] !== rawAvatar) {
      assetId = `${baseId}_${suffix}`
      suffix += 1
    }
    assets[assetId] = rawAvatar

    return {
      ...document,
      data: {
        ...document.data,
        profile: {
          ...document.data.profile,
          avatarDataUrl: `${ASSET_REF_PREFIX}${assetId}`,
        },
      },
    }
  })

  return Object.keys(assets).length > 0
    ? { activeId: workspace.activeId, assets, documents }
    : { activeId: workspace.activeId, documents }
}

function resolveDocumentAvatarAsset(rawData: unknown, assets?: Record<string, unknown>): unknown {
  if (!isRecord(rawData) || !isRecord(rawData.profile)) return rawData
  const avatar = rawData.profile.avatarDataUrl
  if (typeof avatar !== 'string' || !avatar.startsWith(ASSET_REF_PREFIX)) return rawData
  const assetId = avatar.slice(ASSET_REF_PREFIX.length)
  const resolved = assets && isValidAvatarDataUrl(assets[assetId]) ? assets[assetId] : ''
  return {
    ...rawData,
    profile: {
      ...rawData.profile,
      avatarDataUrl: resolved,
    },
  }
}

export function createDocument(name: string, data = createBlankResume()): ResumeDocument {
  return { id: createId(), name, updatedAt: new Date().toISOString(), data }
}

export function parseWorkspaceRaw(raw: string): ResumeWorkspace | null {
  const parsed: unknown = JSON.parse(raw)
  if (!isWorkspace(parsed) || parsed.documents.length === 0) return null
  const assets = isRecord((parsed as Record<string, unknown>).assets)
    ? (parsed as Record<string, unknown>).assets as Record<string, unknown>
    : undefined
  if (!parsed.documents.every((document) => isRecord(document) && typeof document.id === 'string' && typeof document.name === 'string' && isResumeData(document.data))) {
    return null
  }
  const documents = parsed.documents.map((document) => ({
    ...document,
    updatedAt: typeof document.updatedAt === 'string' && !Number.isNaN(Date.parse(document.updatedAt)) ? document.updatedAt : '',
    data: normalizeResumeData(resolveDocumentAvatarAsset(document.data, assets)),
  }))
  const activeId = documents.some((document) => document.id === parsed.activeId)
    ? parsed.activeId
    : documents[0].id
  return { documents, activeId }
}

export function loadWorkspace(): ResumeWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const workspace = parseWorkspaceRaw(raw)
      if (workspace) return workspace
    }
  } catch {
    // A damaged or unavailable local record falls back to a usable sample document.
  }

  const sample = createDocument('产品设计师 · 示例简历', sampleResume)
  return { documents: [sample], activeId: sample.id }
}

export function saveWorkspace(workspace: ResumeWorkspace) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(deduplicateWorkspaceForStorage(workspace)))
}

export function isResumeData(value: unknown): value is ResumeDocument['data'] {
  if (!isRecord(value)) return false
  return Boolean(
    isRecord(value.profile)
      && Array.isArray(value.experience)
      && Array.isArray(value.projects)
      && Array.isArray(value.education)
      && Array.isArray(value.skills)
      && isRecord(value.visibility),
  )
}

function normalizeExperienceItem(value: unknown): ExperienceItem | null {
  if (!isRecord(value)) return null
  return {
    id: typeof value.id === 'string' && value.id.trim() ? value.id : createId(),
    role: asString(value.role),
    company: asString(value.company),
    location: asString(value.location),
    startDate: asString(value.startDate),
    endDate: asString(value.endDate),
    highlights: asStringArray(value.highlights),
  }
}

function normalizeProjectItem(value: unknown): ProjectItem | null {
  if (!isRecord(value)) return null
  return {
    id: typeof value.id === 'string' && value.id.trim() ? value.id : createId(),
    name: asString(value.name),
    role: asString(value.role),
    link: asString(value.link),
    startDate: asString(value.startDate),
    endDate: asString(value.endDate),
    highlights: asStringArray(value.highlights),
  }
}

function normalizeEducationItem(value: unknown): EducationItem | null {
  if (!isRecord(value)) return null
  return {
    id: typeof value.id === 'string' && value.id.trim() ? value.id : createId(),
    school: asString(value.school),
    degree: asString(value.degree),
    major: asString(value.major),
    startDate: asString(value.startDate),
    endDate: asString(value.endDate),
    details: asString(value.details),
  }
}

function normalizeModule(value: unknown): ResumeModule | null {
  if (!isRecord(value)) return null
  const validKinds: ResumeModuleKind[] = [...optionalResumeModuleCatalog.map(({ kind }) => kind), 'custom']
  if (typeof value.id !== 'string' || !value.id || typeof value.kind !== 'string' || !validKinds.includes(value.kind as ResumeModuleKind)) return null
  const items: ResumeModuleItem[] = Array.isArray(value.items)
    ? value.items
      .filter((item): item is Record<string, unknown> => isRecord(item))
      .map((item) => ({
        id: typeof item.id === 'string' && item.id.trim() ? item.id : createId(),
        title: asString(item.title),
        subtitle: asString(item.subtitle),
        time: asString(item.time),
        description: asString(item.description),
      }))
    : []
  const defaultTitle = optionalResumeModuleCatalog.find(({ kind }) => kind === value.kind)?.title ?? '自定义模块'
  return {
    id: value.id,
    kind: value.kind as ResumeModuleKind,
    title: typeof value.title === 'string' && value.title.trim() ? value.title.trim().slice(0, 60) : defaultTitle,
    items,
  }
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>()
  return items.map((item) => {
    if (!seen.has(item.id)) {
      seen.add(item.id)
      return item
    }
    const nextId = createId()
    seen.add(nextId)
    return { ...item, id: nextId }
  })
}

export function normalizeResumeData(value: unknown): ResumeData {
  if (!isResumeData(value)) throw new Error('文件中没有有效的简历数据。')
  const defaults = createBlankResume()
  const candidate = value as unknown as Record<string, unknown>
  const rawProfile = isRecord(candidate.profile) ? candidate.profile : {}
  const modules = Array.isArray(candidate.modules)
    ? candidate.modules
      .map(normalizeModule)
      .filter((module): module is ResumeModule => module !== null)
      .filter((module, index, all) => all.findIndex((item) => item.id === module.id) === index)
    : []
  const validSections = new Set<string>([...resumeSectionOrder, ...modules.map((module) => module.id)])
  const savedOrder = Array.isArray(candidate.sectionOrder)
    ? candidate.sectionOrder.filter((section, index, order): section is string => typeof section === 'string' && validSections.has(section) && order.indexOf(section) === index)
    : []
  const savedTypographyScale = candidate.typographyScale
  const typographyScale: ResumeTypographyScale = savedTypographyScale === 1 || savedTypographyScale === 2 || savedTypographyScale === 3 || savedTypographyScale === 4 || savedTypographyScale === 5
    ? savedTypographyScale
    : defaults.typographyScale
  // A missing key denotes a document created before font selection existed.
  const savedFont = candidate.fontFamily
  const fontFamily = savedFont === undefined ? 'system'
    : typeof savedFont === 'string' && Object.hasOwn(resumeFonts, savedFont)
      ? savedFont as ResumeFontFamily : defaults.fontFamily
  const savedDensity = candidate.density
  const density: ResumeDensity = typeof savedDensity === 'string' && resumeDensities.includes(savedDensity as ResumeDensity)
    ? savedDensity as ResumeDensity
    : defaults.density
  const accentColor = isValidHexColor(candidate.accentColor) ? candidate.accentColor.trim().toLowerCase() : ''
  const savedTemplateId = candidate.templateId
  const templateId: ResumeTemplateId = typeof savedTemplateId === 'string' && resumeTemplateIds.includes(savedTemplateId as ResumeTemplateId)
    ? savedTemplateId as ResumeTemplateId
    : defaults.templateId
  const rawAvatar = asString(rawProfile.avatarDataUrl)
  const avatarDataUrl = isValidAvatarDataUrl(rawAvatar) ? rawAvatar : ''
  const showAvatar = Boolean(avatarDataUrl) && (typeof rawProfile.showAvatar === 'boolean' ? rawProfile.showAvatar : true)
  const rawVisibility = isRecord(candidate.visibility) ? candidate.visibility : {}
  const visibility: Record<string, boolean> = { ...defaults.visibility }
  for (const [key, entry] of Object.entries(rawVisibility)) {
    if (typeof entry === 'boolean') visibility[key] = entry
  }
  modules.forEach((module) => {
    if (typeof visibility[module.id] !== 'boolean') visibility[module.id] = true
  })

  return {
    profile: {
      fullName: asString(rawProfile.fullName),
      headline: asString(rawProfile.headline),
      email: asString(rawProfile.email),
      phone: asString(rawProfile.phone),
      location: asString(rawProfile.location),
      website: asString(rawProfile.website),
      avatarDataUrl,
      showAvatar,
    },
    summary: asString(candidate.summary),
    experience: dedupeById((candidate.experience as unknown[]).map(normalizeExperienceItem).filter((item): item is ExperienceItem => item !== null)),
    projects: dedupeById((candidate.projects as unknown[]).map(normalizeProjectItem).filter((item): item is ProjectItem => item !== null)),
    education: dedupeById((candidate.education as unknown[]).map(normalizeEducationItem).filter((item): item is EducationItem => item !== null)),
    skills: asStringArray(candidate.skills),
    modules,
    visibility,
    sectionOrder: [...savedOrder, ...resumeSectionOrder.filter((section) => !savedOrder.includes(section))],
    typographyScale,
    fontFamily,
    density,
    accentColor,
    templateId,
  }
}

export function serializeResumeDocument(document: Pick<ResumeDocument, 'name' | 'data'>): string {
  return JSON.stringify({ schemaVersion: 1, name: document.name, data: document.data }, null, 2)
}

export function serializeWorkspaceBackup(workspace: ResumeWorkspace): string {
  const deduplicated = deduplicateWorkspaceForStorage(workspace)
  return JSON.stringify({
    format: WORKSPACE_BACKUP_FORMAT,
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    ...deduplicated,
  }, null, 2)
}

export function parseResumeImport(raw: string, fallbackName = '导入的简历'): ResumeImportPayload {
  const parsed: unknown = JSON.parse(raw)
  const candidate = isRecord(parsed) && 'data' in parsed ? parsed.data : parsed
  if (!isResumeData(candidate)) throw new Error('JSON 中没有有效的简历数据。')
  const sourceName = isRecord(parsed) && typeof parsed.name === 'string' ? parsed.name.trim() : ''
  return { name: sourceName || fallbackName, data: normalizeResumeData(candidate) }
}

export function parseAnyResumeImport(raw: string, fallbackName = '导入的简历'): ParsedResumeImport {
  const parsed: unknown = JSON.parse(raw)
  if (isRecord(parsed) && Array.isArray(parsed.documents)) {
    const rawDocs = parsed.documents
    if (rawDocs.length === 0) throw new Error('备份文件中没有包含任何简历。')
    const assets = isRecord(parsed.assets) ? parsed.assets : undefined
    const validDocs: Array<{ sourceId: string; name: string; updatedAt: string; data: ResumeData }> = []
    for (const item of rawDocs) {
      if (!isRecord(item) || !isResumeData(item.data)) {
        throw new Error('备份文件中存在格式无效的简历条目。')
      }
      const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 60) : '未命名简历'
      const updatedAt = typeof item.updatedAt === 'string' && !Number.isNaN(Date.parse(item.updatedAt))
        ? item.updatedAt
        : new Date().toISOString()
      validDocs.push({
        sourceId: typeof item.id === 'string' ? item.id : '',
        name,
        updatedAt,
        data: normalizeResumeData(resolveDocumentAvatarAsset(item.data, assets)),
      })
    }
    const activeId = typeof parsed.activeId === 'string' ? parsed.activeId : ''
    const matchedIndex = activeId ? validDocs.findIndex((doc) => doc.sourceId === activeId) : -1
    return {
      kind: 'workspace',
      documents: validDocs.map(({ name, updatedAt, data }) => ({ name, updatedAt, data })),
      activeIndex: matchedIndex >= 0 ? matchedIndex : 0,
    }
  }

  return {
    kind: 'single',
    document: parseResumeImport(raw, fallbackName),
  }
}
