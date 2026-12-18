// public-api and messaging-api payloads, named and cased as the portfolio-common models' json tags

// The columns every table's row carries
export interface Row {
  id: number
  createdAt: string
  updatedAt: string
}

export interface StorageFile {
  id: number
  fileName: string
  fileSize: number
  mimeType: string
  fileType: string
  url?: string
  createdAt: string
}

export interface Profile extends Row {
  name: string
  title: string
  tagline: string
  email: string
  phone?: string
  location?: string
  github?: string
  linkedin?: string
  avatarFileId?: number
  avatarFile?: StorageFile
  resumeFileId?: number
  resumeFile?: StorageFile
}

export interface WorkExperience extends Row {
  company: string
  position: string
  description: string
  startDate: string
  endDate?: string
  isCurrent: boolean
}

export interface Certification extends Row {
  name: string
  issuer: string
  issueDate: string
  expiryDate?: string
  credentialId?: string
  credentialUrl?: string
}

export interface SkillType extends Row {
  name: string
  description?: string
  displayOrder?: number
}

export interface Skill extends Row {
  skill: string
  skillTypeId: number
  skillType?: SkillType
  isVisible: boolean
  displayOrder?: number
  // The skill type's name
  type: string
}

export interface Project extends Row {
  title: string
  category?: string
  description: string
  // Markdown
  longDescription?: string
  imageFileId?: number
  githubUrl?: string
  liveUrl?: string
  startDate?: string
  endDate?: string
  isOngoing: boolean
  teamSize?: number
  role?: string
  featured: boolean
  features?: string[]
  challenges?: string[]
  learnings?: string[]
  displayOrder?: number
  imageFile?: StorageFile
  technologies?: Skill[]
}

export interface MiniatureTheme extends Row {
  name: string
  description: string
  coverImageId?: number
  displayOrder?: number
  // Only the theme by id carries them
  miniatures?: Miniature[]
  coverImageFile?: StorageFile
}

export interface MiniatureImage {
  id: number
  url: string
  caption: string
}

export interface MiniatureTechnique extends Row {
  name: string
  description: string
  difficultyLevel?: string
  displayOrder?: number
}

export interface MiniaturePaint extends Row {
  name: string
  manufacturer: string
  // #RRGGBB or #RGB
  colorHex?: string
  paintType?: string
}

interface MiniatureProjectTechnique {
  id: number
  miniatureProjectId: number
  techniqueId: number
  notes?: string
  createdAt: string
  technique?: MiniatureTechnique
}

interface MiniatureProjectPaint {
  id: number
  miniatureProjectId: number
  paintId: number
  notes?: string
  createdAt: string
  paint?: MiniaturePaint
}

export interface Miniature extends Row {
  themeId?: number
  name: string
  description: string
  completedDate?: string
  scale?: string
  manufacturer?: string
  // Hours
  timeSpent?: number
  difficulty?: string
  displayOrder?: number
  // Only the miniature by id carries it
  theme?: MiniatureTheme
  techniques?: MiniatureProjectTechnique[]
  paints?: MiniatureProjectPaint[]
  images?: MiniatureImage[]
}

export interface ContactMessage {
  name: string
  email: string
  subject: string
  message: string
  // Honeypot: people leave it empty
  website?: string
}

export interface PortfolioApi {
  getProfile: () => Promise<Profile>
  getExperience: () => Promise<WorkExperience[]>
  getCertifications: () => Promise<Certification[]>
  getSkills: () => Promise<Skill[]>
  getProjects: () => Promise<Project[]>
  getProjectById: (id: string) => Promise<Project>
  getMiniatureThemes: () => Promise<MiniatureTheme[]>
  getMiniatureThemeById: (id: string) => Promise<MiniatureTheme>
  getMiniatureById: (id: string) => Promise<Miniature>
  sendContactMessage: (message: ContactMessage) => Promise<void>
}
