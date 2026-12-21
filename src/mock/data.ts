// The seeds' sample content in public-api's order, plus what they lack: technologies, a diagram, one miniature's extras
import type {
  Certification,
  Miniature,
  MiniaturePaint,
  MiniatureTechnique,
  MiniatureTheme,
  Profile,
  Project,
  Row,
  Skill,
  SkillType,
  WorkExperience,
} from '../types/api'

const SEEDED = '2026-12-14T00:00:00Z'

// Numbers the rows from 1 and stamps them
const rows = <T extends Row>(items: Omit<T, keyof Row>[]) =>
  items.map((item, i) => ({ ...item, id: i + 1, createdAt: SEEDED, updatedAt: SEEDED }) as T)

export const profile = {
  id: 1,
  name: 'John Doe',
  title: 'Full Stack Developer & Miniature Painter',
  bio: 'Passionate software engineer with expertise in modern web technologies and a creative hobby of miniature painting. I build scalable applications and bring tiny worlds to life.',
  specialty: 'Go microservices and Vue front ends',
  interests: 'Miniature painting, fantasy novels and tabletop games',
  email: 'john.doe@example.com',
  phone: '+1 (555) 123-4567',
  location: 'San Francisco, CA, USA',
  createdAt: SEEDED,
  updatedAt: SEEDED,
} satisfies Profile

export const experience = rows<WorkExperience>([
  {
    company: 'Tech Innovators Inc.',
    position: 'Senior Full Stack Developer',
    description:
      'Led development of cloud-native microservices architecture using Go and Vue.js. Implemented CI/CD pipelines reducing deployment time by 60%. Mentored junior developers and conducted code reviews.',
    startDate: '2022-03-01T00:00:00Z',
    isCurrent: true,
  },
  {
    company: 'Digital Solutions Corp.',
    position: 'Full Stack Developer',
    description:
      'Built and maintained RESTful APIs using Node.js and Express. Developed responsive web applications with Vue.js and React. Collaborated with cross-functional teams in Agile environment.',
    startDate: '2020-01-15T00:00:00Z',
    endDate: '2022-02-28T00:00:00Z',
    isCurrent: false,
  },
  {
    company: 'StartUp Ventures',
    position: 'Junior Developer',
    description:
      'Assisted in development of e-commerce platform using modern web technologies. Fixed bugs, wrote unit tests, and participated in sprint planning. Gained hands-on experience with Git workflows and code reviews.',
    startDate: '2018-06-01T00:00:00Z',
    endDate: '2019-12-31T00:00:00Z',
    isCurrent: false,
  },
  {
    company: 'WebDev Agency',
    position: 'Frontend Developer Intern',
    description:
      'Created responsive landing pages and marketing websites using HTML, CSS, and JavaScript. Optimized website performance and SEO. Collaborated with designers to implement pixel-perfect UI components.',
    startDate: '2017-09-01T00:00:00Z',
    endDate: '2018-05-31T00:00:00Z',
    isCurrent: false,
  },
])

export const certifications = rows<Certification>([
  {
    name: 'AWS Certified Solutions Architect - Associate',
    issuer: 'Amazon Web Services',
    issueDate: '2024-01-15T00:00:00Z',
    expiryDate: '2027-01-15T00:00:00Z',
    credentialId: 'AWS-SAA-12345678',
    credentialUrl: 'https://aws.amazon.com/verification',
  },
  {
    name: 'GitHub Actions Certification',
    issuer: 'GitHub',
    issueDate: '2023-09-15T00:00:00Z',
    credentialId: 'GHA-CERT-2023-456',
    credentialUrl: 'https://github.com/certificates',
  },
  {
    name: 'Certified Kubernetes Administrator (CKA)',
    issuer: 'Cloud Native Computing Foundation',
    issueDate: '2023-06-01T00:00:00Z',
    expiryDate: '2026-06-01T00:00:00Z',
    credentialId: 'CKA-2023-001234',
    credentialUrl: 'https://training.linuxfoundation.org/certification/verify',
  },
  {
    name: 'Professional Scrum Master I (PSM I)',
    issuer: 'Scrum.org',
    issueDate: '2023-03-10T00:00:00Z',
    credentialId: 'PSM1-0123456',
    credentialUrl: 'https://scrum.org/certificates',
  },
  {
    name: 'HashiCorp Certified: Terraform Associate',
    issuer: 'HashiCorp',
    issueDate: '2022-11-20T00:00:00Z',
    expiryDate: '2024-11-20T00:00:00Z',
    credentialId: 'TERRAFORM-00123456',
    credentialUrl: 'https://hashicorp.com/certification/verify',
  },
  {
    name: 'Docker Certified Associate',
    issuer: 'Docker Inc.',
    issueDate: '2022-08-05T00:00:00Z',
    expiryDate: '2025-08-05T00:00:00Z',
    credentialId: 'DCA-123456789',
    credentialUrl: 'https://credentials.docker.com',
  },
])

const skillTypes = rows<SkillType>([
  {
    name: 'Frontend',
    description: 'Frontend development technologies and frameworks',
    displayOrder: 1,
  },
  { name: 'Backend', description: 'Backend development languages and frameworks', displayOrder: 2 },
  { name: 'Database', description: 'Database systems and query languages', displayOrder: 3 },
  {
    name: 'DevOps & Tools',
    description: 'CI/CD, containerization, cloud platforms, and development tools',
    displayOrder: 4,
  },
  { name: 'Languages', description: 'Programming and scripting languages', displayOrder: 5 },
  { name: 'Other', description: 'Other technical skills and competencies', displayOrder: 6 },
])

const SKILL_NAMES: Record<string, string[]> = {
  Frontend: [
    'Vue.js',
    'Vite',
    'Vue Router',
    'Pinia',
    'Naive UI',
    'Axios',
    'ESLint',
    'Prettier',
    'Nginx',
  ],
  Backend: ['Go', 'Gin', 'GORM', 'JWT Authentication', 'RESTful APIs', 'Swagger/OpenAPI'],
  Database: ['PostgreSQL', 'Redis', 'Flyway', 'MinIO (S3)'],
  'DevOps & Tools': [
    'Docker',
    'Docker Compose',
    'Traefik',
    'Prometheus',
    'Grafana',
    'GitHub Actions',
    'Git',
    'VS Code',
    'Linux/Alpine',
  ],
  Languages: ['JavaScript/TypeScript', 'Go (Golang)', 'SQL', 'YAML'],
  Other: [
    'Microservices Architecture',
    'API Design',
    'Security Best Practices',
    'Code Quality & Testing',
  ],
}

export const skills = rows<Skill>(
  skillTypes.flatMap((skillType) =>
    (SKILL_NAMES[skillType.name] ?? []).map((skill, i) => ({
      skill,
      skillTypeId: skillType.id,
      skillType,
      isVisible: true,
      displayOrder: (i + 1) * 10,
      type: skillType.name,
    }))
  )
)

// A project's technologies, in public-api's order
const technologies = (...names: string[]) =>
  skills
    .filter(({ skill }) => names.includes(skill))
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))

const ARCHITECTURE = [
  '```mermaid',
  'flowchart LR',
  '  web[public-web] --> api[public-api]',
  '  web --> msg[messaging-api]',
  '  admin[admin-web] --> adminApi[admin-api]',
  '  admin --> auth[auth-service]',
  '  msg --> queue[SQS] --> worker[messaging-service]',
  '  api --> db[(PostgreSQL)]',
  '  adminApi --> db',
  '```',
].join('\n')

export const projects = rows<Project>([
  {
    title: 'Portfolio Management System',
    slug: 'portfolio',
    category: 'Web Application',
    description: 'Full-stack portfolio management system with admin dashboard and public website',
    longDescription: `A comprehensive portfolio management system built with microservices architecture. Features separate admin and public interfaces, cloud-native deployment, and modern CI/CD practices.\n\n${ARCHITECTURE}`,
    githubUrl: 'https://github.com/yourusername/portfolio',
    liveUrl: 'https://portfolio.example.com',
    startDate: '2024-10-01T00:00:00Z',
    isOngoing: true,
    teamSize: 1,
    role: 'Full Stack Developer',
    featured: true,
    features: [
      'Admin dashboard with CRUD operations',
      'Public portfolio website',
      'Image cropping and upload',
      'Skills and certifications management',
      'Docker containerization',
    ],
    challenges: [
      'Implementing efficient image processing',
      'Setting up microservices communication',
      'Database migration management with Flyway',
    ],
    learnings: [
      'Advanced Vue.js composition API patterns',
      'Go backend architecture',
      'Docker multi-stage builds',
      'PostgreSQL performance optimization',
    ],
    displayOrder: 1,
    technologies: technologies('Vue.js', 'Naive UI', 'Go', 'Gin', 'GORM', 'PostgreSQL', 'Docker'),
  },
  {
    title: 'E-Commerce Platform',
    slug: 'e-commerce-platform',
    category: 'Web Application',
    description: 'Scalable e-commerce platform with payment integration and inventory management',
    longDescription:
      'Built a robust e-commerce platform handling thousands of products and orders. Integrated multiple payment gateways and implemented real-time inventory tracking.',
    githubUrl: 'https://github.com/yourusername/ecommerce',
    liveUrl: 'https://shop.example.com',
    startDate: '2023-05-01T00:00:00Z',
    endDate: '2024-03-31T00:00:00Z',
    isOngoing: false,
    teamSize: 4,
    role: 'Backend Lead',
    featured: true,
    features: [
      'Multi-vendor support',
      'Real-time inventory tracking',
      'Payment gateway integration',
      'Advanced search with Elasticsearch',
      'Order management system',
    ],
    challenges: [
      'Handling high concurrent transactions',
      'Implementing distributed caching',
      'Managing complex product variations',
    ],
    learnings: [
      'Microservices patterns',
      'Event-driven architecture',
      'Database sharding strategies',
    ],
    displayOrder: 2,
    technologies: technologies('Go', 'PostgreSQL', 'Redis', 'Docker'),
  },
  {
    title: 'Task Management CLI Tool',
    slug: 'task-management-cli-tool',
    category: 'CLI Tool',
    description: 'Command-line task management tool with Git-like interface',
    longDescription:
      'A powerful CLI tool for managing tasks and projects with an intuitive Git-like command structure. Supports task dependencies, time tracking, and custom workflows.',
    githubUrl: 'https://github.com/yourusername/taskcli',
    startDate: '2023-01-10T00:00:00Z',
    endDate: '2023-04-20T00:00:00Z',
    isOngoing: false,
    teamSize: 1,
    role: 'Solo Developer',
    featured: false,
    features: [
      'Git-like command interface',
      'Task dependencies',
      'Time tracking',
      'Custom workflows',
      'Export to multiple formats',
    ],
    challenges: [
      'Designing intuitive CLI UX',
      'Handling complex task relationships',
      'Cross-platform compatibility',
    ],
    learnings: ['CLI design patterns', 'Go Cobra framework', 'Terminal UI best practices'],
    displayOrder: 3,
    technologies: technologies('Go', 'Git'),
  },
  {
    title: 'API Gateway Service',
    slug: 'api-gateway-service',
    category: 'Microservice',
    description: 'High-performance API gateway with rate limiting and authentication',
    longDescription:
      'Custom API gateway service built with Go handling authentication, rate limiting, and request routing for microservices architecture.',
    githubUrl: 'https://github.com/yourusername/api-gateway',
    startDate: '2022-08-15T00:00:00Z',
    endDate: '2022-12-10T00:00:00Z',
    isOngoing: false,
    teamSize: 2,
    role: 'Backend Developer',
    featured: false,
    features: [
      'JWT authentication',
      'Rate limiting',
      'Request routing',
      'Health checks',
      'Metrics collection',
    ],
    challenges: [
      'High-performance request handling',
      'Implementing circuit breakers',
      'Managing service discovery',
    ],
    learnings: ['Go concurrency patterns', 'Distributed systems design', 'API gateway patterns'],
    displayOrder: 4,
    technologies: technologies('Go', 'Gin', 'JWT Authentication', 'Redis', 'Prometheus'),
  },
])

export const themes = rows<MiniatureTheme>([
  {
    name: 'Stormlight Archive',
    description: "Characters and scenes from Brandon Sanderson's epic fantasy series",
    displayOrder: 1,
  },
  {
    name: 'Warhammer 40,000',
    description: 'Grimdark science fiction miniatures from the 41st millennium',
    displayOrder: 2,
  },
  {
    name: 'Fantasy Heroes',
    description: 'Classic fantasy adventurers, warriors, and mages',
    displayOrder: 3,
  },
  {
    name: 'Sci-Fi Collection',
    description: 'Futuristic soldiers, mechs, and alien creatures',
    displayOrder: 4,
  },
  {
    name: 'Historical Miniatures',
    description: 'Historically accurate figures from various time periods',
    displayOrder: 5,
  },
  {
    name: 'Terrain & Dioramas',
    description: 'Scenic bases, terrain pieces, and complete dioramas',
    displayOrder: 6,
  },
])

// Rows of R__seed_techniques.sql
const techniques = rows<MiniatureTechnique>([
  {
    name: 'Non-Metallic Metal (NMM)',
    description: 'Painting metallic effects using non-metallic paints',
    difficultyLevel: 'Advanced',
    displayOrder: 11,
  },
  {
    name: 'Object Source Lighting (OSL)',
    description: 'Simulating light sources on the miniature',
    difficultyLevel: 'Advanced',
    displayOrder: 12,
  },
  {
    name: 'Weathering',
    description: 'Adding effects like rust, dirt, and wear',
    difficultyLevel: 'Intermediate',
    displayOrder: 17,
  },
])

// Rows of R__seed_paints.sql
const paints = rows<MiniaturePaint>([
  { name: 'Stormlight Blue', manufacturer: 'Army Painter', colorHex: '#5AAACA', paintType: 'Base' },
  { name: 'Kholin Blue', manufacturer: 'Army Painter', colorHex: '#1A4A8A', paintType: 'Base' },
  {
    name: 'Shardplate Silver',
    manufacturer: 'Army Painter',
    colorHex: '#C0C8D0',
    paintType: 'Metallic',
  },
  { name: 'Highstorm Grey', manufacturer: 'Army Painter', colorHex: '#6A7A8A', paintType: 'Base' },
  { name: 'Cremling Brown', manufacturer: 'Army Painter', colorHex: '#6A5040', paintType: 'Base' },
])

const kaladinExtras = {
  images: ['Front', 'Back', 'Spear'].map((caption, i) => ({
    id: i + 1,
    url: '/avatar-placeholder.svg',
    caption,
  })),
  techniques: techniques.map((technique) => ({
    id: technique.id,
    miniatureProjectId: 1,
    techniqueId: technique.id,
    createdAt: SEEDED,
    technique,
  })),
  paints: paints.map((paint) => ({
    id: paint.id,
    miniatureProjectId: 1,
    paintId: paint.id,
    createdAt: SEEDED,
    paint,
  })),
} satisfies Partial<Miniature>

export const miniatures = rows<Miniature>([
  {
    themeId: 1,
    name: 'Kaladin Stormblessed',
    description:
      'Bridge Four captain painted with weathered blue uniform and spear. Used NMM techniques for the spear blade and OSL for the Stormlight glow effect.',
    completedDate: '2024-01-15T00:00:00Z',
    scale: '32mm',
    manufacturer: 'Custom 3D Print',
    timeSpent: 15.5,
    difficulty: 'Advanced',
    displayOrder: 1,
    ...kaladinExtras,
  },
  {
    themeId: 1,
    name: 'Shallan Davar',
    description:
      'Lightweaver scholar with intricate pattern details on her safehand sleeve. Freehand work on the sketchbook pages.',
    completedDate: '2024-02-20T00:00:00Z',
    scale: '32mm',
    manufacturer: 'Custom 3D Print',
    timeSpent: 12,
    difficulty: 'Intermediate',
    displayOrder: 2,
  },
  {
    themeId: 1,
    name: 'Dalinar Kholin',
    description:
      'Blackthorn in full Shardplate armor. Extensive NMM work and battle damage weathering.',
    completedDate: '2023-12-10T00:00:00Z',
    scale: '32mm',
    manufacturer: 'Custom 3D Print',
    timeSpent: 20,
    difficulty: 'Expert',
    displayOrder: 3,
  },
  {
    themeId: 2,
    name: 'Primaris Space Marine Captain',
    description:
      'Ultramarine captain with power sword and plasma pistol. Edge highlighting and battle damage effects.',
    completedDate: '2023-11-05T00:00:00Z',
    scale: '28mm',
    manufacturer: 'Games Workshop',
    timeSpent: 8.5,
    difficulty: 'Intermediate',
    displayOrder: 1,
  },
  {
    themeId: 2,
    name: 'Necron Overlord',
    description: 'Sautekh Dynasty overlord with glowing green energy effects using OSL techniques.',
    completedDate: '2023-10-12T00:00:00Z',
    scale: '28mm',
    manufacturer: 'Games Workshop',
    timeSpent: 10,
    difficulty: 'Advanced',
    displayOrder: 2,
  },
  {
    themeId: 2,
    name: 'Ork Warboss',
    description:
      'Big bad ork with extensive weathering, rust, and dirt effects. Emphasis on skin tone blending.',
    completedDate: '2023-09-20T00:00:00Z',
    scale: '28mm',
    manufacturer: 'Games Workshop',
    timeSpent: 12.5,
    difficulty: 'Intermediate',
    displayOrder: 3,
  },
  {
    themeId: 3,
    name: 'Dwarf Warrior',
    description:
      'Classic dwarf fighter with chainmail armor and battle axe. Practiced TMM (True Metallic Metal) techniques.',
    completedDate: '2023-08-15T00:00:00Z',
    scale: '32mm',
    manufacturer: 'Reaper Miniatures',
    timeSpent: 6,
    difficulty: 'Beginner',
    displayOrder: 1,
  },
  {
    themeId: 3,
    name: 'Elven Mage',
    description:
      'High elf wizard with flowing robes and magical staff. Color modulation on the robes and OSL on the staff crystal.',
    completedDate: '2023-07-22T00:00:00Z',
    scale: '32mm',
    manufacturer: 'Reaper Miniatures',
    timeSpent: 9.5,
    difficulty: 'Advanced',
    displayOrder: 2,
  },
  {
    themeId: 3,
    name: 'Human Paladin',
    description:
      'Noble paladin in shining plate armor with holy symbol shield. Extensive NMM gold work.',
    completedDate: '2023-06-30T00:00:00Z',
    scale: '32mm',
    manufacturer: 'Reaper Miniatures',
    timeSpent: 11,
    difficulty: 'Advanced',
    displayOrder: 3,
  },
  {
    themeId: 4,
    name: 'Cyberpunk Mercenary',
    description:
      'Futuristic soldier with tactical gear and cybernetic enhancements. OSL from visor and weapon.',
    completedDate: '2023-05-18T00:00:00Z',
    scale: '35mm',
    manufacturer: 'Infinity',
    timeSpent: 7.5,
    difficulty: 'Intermediate',
    displayOrder: 1,
  },
  {
    themeId: 4,
    name: 'Alien Xenomorph',
    description: 'Biomechanical alien creature with wet blending for the carapace shine effect.',
    completedDate: '2023-04-25T00:00:00Z',
    scale: '40mm',
    manufacturer: 'Prodos Games',
    timeSpent: 8,
    difficulty: 'Intermediate',
    displayOrder: 2,
  },
  {
    themeId: 5,
    name: 'Roman Centurion',
    description: 'Historically accurate Roman officer with detailed armor and weathered leather.',
    completedDate: '2023-03-12T00:00:00Z',
    scale: '28mm',
    manufacturer: 'Warlord Games',
    timeSpent: 7,
    difficulty: 'Intermediate',
    displayOrder: 1,
  },
  {
    themeId: 5,
    name: 'Medieval Knight',
    description:
      'Late medieval knight in full plate armor. Practiced heraldry freehand on the shield.',
    completedDate: '2023-02-08T00:00:00Z',
    scale: '28mm',
    manufacturer: 'Perry Miniatures',
    timeSpent: 9,
    difficulty: 'Advanced',
    displayOrder: 2,
  },
  {
    themeId: 6,
    name: 'Ruined Temple Base',
    description:
      'Scenic base with crumbling stone pillars and overgrown vegetation. Weathering and pigment work.',
    completedDate: '2023-01-20T00:00:00Z',
    scale: 'Multiple',
    manufacturer: 'Scratch Built',
    timeSpent: 15,
    difficulty: 'Intermediate',
    displayOrder: 1,
  },
  {
    themeId: 6,
    name: 'Sci-Fi Industrial Platform',
    description:
      'Industrial walkway with rusted metal, hazard stripes, and OSL from control panels.',
    completedDate: '2022-12-15T00:00:00Z',
    scale: 'Multiple',
    manufacturer: 'Scratch Built',
    timeSpent: 18,
    difficulty: 'Advanced',
    displayOrder: 2,
  },
])
