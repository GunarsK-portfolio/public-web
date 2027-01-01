import type { ContentId, MonsterKind, PanelId, PropKind } from './level'
import type { RoomRole } from './settings'

// What of the portfolio each object holds
export const SUBJECTS: Record<PanelId, string> & Partial<Record<ContentId, string>> = {
  intro: 'Who I am',
  about: 'About me',
  skills: 'Skills',
  experience: 'Experience',
  project: 'Projects',
  miniatures: 'Miniatures',
  certifications: 'Certifications',
  built: 'How this was built',
  contact: 'Get in touch',
}

// What the readout calls the objects a visitor can use
export const OBJECT_NAMES: Partial<Record<PropKind, string>> = {
  sign: 'Signpost',
  lectern: 'Lectern',
  rack: 'Weapon rack',
  tapestry: 'Tapestry',
  bannerpole: 'Banner',
  minis: 'Painted miniatures',
  stall: 'Painted miniatures',
  diplomas: 'Framed diplomas',
  board: 'Notice board',
  drafting: 'Drafting table',
  chest: 'Chest',
  chestOpen: 'The hoard',
  shrine: 'Coffee shrine',
}

// By its keeper
export const LAIRS: Partial<Record<MonsterKind, string>> = {
  monolith: "The Monolith's hall",
  angel: "The Deadline's roost",
  dragon: "Ashmaw's lair",
}

export const ROOM_SUBJECTS: Partial<Record<RoomRole, string>> = {
  entrance: SUBJECTS.intro,
  library: SUBJECTS.about,
  armory: SUBJECTS.skills,
  records: SUBJECTS.experience,
  treasury: SUBJECTS.project,
  workshop: 'Miniatures and certifications',
  making: SUBJECTS.built,
  lair: SUBJECTS.contact,
}
