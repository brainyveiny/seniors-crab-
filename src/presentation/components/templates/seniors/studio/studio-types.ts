export type StudioRole = "student" | "teacher" | "admin";

export type StudioPillar = "workspace" | "pathways" | "activities" | "community" | "tools";

export type CanvasBlockKind = "text" | "diagram" | "code" | "media" | "quiz" | "cbl";

export type StudioCategory = "STEM" | "Creativity" | "Labs & AR" | "Frameworks";

export interface CanvasBlock {
  id: string;
  kind: CanvasBlockKind;
  title: string;
  content: string;
  /** Optional metadata per block type */
  meta?: {
    language?: string;
    nodes?: string[];
    options?: string[];
    correctIndex?: number;
    cblStage?: "Big Idea" | "Essential Question" | "Guided Activities" | "Artifact Submission";
    duration?: string;
    points?: number;
  };
}

export interface StudioDocument {
  id: string;
  title: string;
  chapter: string;
  category: StudioCategory;
  updatedAt: string;
  blocks: CanvasBlock[];
}

export interface LearningPathway {
  id: string;
  title: string;
  subtitle: string;
  category: StudioCategory;
  tier: "Foundation" | "Integration" | "Innovator";
  modules: { id: string; title: string; duration: string; completed: boolean }[];
}

export interface AssignedActivity {
  id: string;
  title: string;
  subject: string;
  category: StudioCategory;
  docId: string;
  blockId: string;
  deepLinkUri: string;
  status: "Not Started" | "In Progress" | "Completed";
  timeOnTaskMin: number;
  quizAccuracy: number;
  dueLabel: string;
}

export type ForumCategory =
  | "Teaching & Learning"
  | "Coaching"
  | "Lab & STEM Workflows"
  | "Leadership";

export interface ForumThread {
  id: string;
  title: string;
  author: string;
  roleLabel: string;
  category: ForumCategory;
  replies: number;
  likes: number;
  summary: string;
  forkDocId?: string;
}

export const INITIAL_STUDIO_DOCUMENTS: StudioDocument[] = [
  {
    id: "doc-photosynthesis",
    title: "Light-Dependent Reactions & ATP",
    chapter: "Chapter 4 · Bioenergetics",
    category: "Labs & AR",
    updatedAt: "Today",
    blocks: [
      {
        id: "blk-text-1",
        kind: "text",
        title: "Core Concept: Photon Capture",
        content:
          "Chlorophyll molecules in Photosystem II absorb light energy at 680 nm, exciting electrons that drive proton gradient synthesis across the thylakoid membrane.",
      },
      {
        id: "blk-diag-1",
        kind: "diagram",
        title: "Electron Transport Flow",
        content: "Interactive pathway from photolysis of water to NADPH formation.",
        meta: {
          nodes: ["H₂O Photolysis", "Photosystem II", "Cytochrome b6f", "ATP Synthase", "NADPH"],
        },
      },
      {
        id: "blk-quiz-1",
        kind: "quiz",
        title: "Checkpoint: Proton Gradient",
        content: "Which enzyme directly synthesizes ATP using the thylakoid proton gradient?",
        meta: {
          options: ["RuBisCO", "ATP Synthase", "NADP+ Reductase", "Amylase"],
          correctIndex: 1,
          points: 10,
        },
      },
    ],
  },
  {
    id: "doc-kinematics",
    title: "Projectile Motion & Vector Decomposition",
    chapter: "Chapter 2 · Mechanics",
    category: "STEM",
    updatedAt: "Yesterday",
    blocks: [
      {
        id: "blk-code-1",
        kind: "code",
        title: "Trajectory Simulation Snippet",
        content:
          "const g = 9.81;\nconst v0 = 24, angle = 45 * Math.PI / 180;\nconst range = (v0 ** 2 * Math.sin(2 * angle)) / g;\nconsole.log(`Range: ${range.toFixed(2)} m`);",
        meta: { language: "TypeScript" },
      },
      {
        id: "blk-media-1",
        kind: "media",
        title: "Lab Audio Reflection: Air Resistance",
        content: "2-minute voice memo analyzing why real trajectories fall short of ideal parabolas.",
        meta: { duration: "02:14" },
      },
    ],
  },
  {
    id: "doc-cbl-water",
    title: "CBL: Campus Clean Water Audit",
    chapter: "Challenge Based Learning",
    category: "Creativity",
    updatedAt: "2 days ago",
    blocks: [
      {
        id: "blk-cbl-1",
        kind: "cbl",
        title: "Challenge Framework",
        content:
          "Big Idea: Sustainable Hydration → Essential Question: How can our school reduce single-use plastic bottle waste by 60% this semester? → Guided Activity: Audit refill stations & prototype smart usage trackers.",
        meta: { cblStage: "Guided Activities" },
      },
    ],
  },
];

export const INITIAL_PATHWAYS: LearningPathway[] = [
  {
    id: "path-visual-stem",
    title: "Visualizing STEM with 3D & Diagrams",
    subtitle: "Build interactive molecular & spatial models for deeper conceptual recall.",
    category: "Labs & AR",
    tier: "Foundation",
    modules: [
      { id: "m1", title: "Spatial Thinking in 3D", duration: "8 min", completed: true },
      { id: "m2", title: "Annotating Textbook Diagrams", duration: "12 min", completed: true },
      { id: "m3", title: "Publishing Interactive Checkpoints", duration: "10 min", completed: false },
    ],
  },
  {
    id: "path-cbl",
    title: "Challenge-Based Learning Studio",
    subtitle: "Guide students from Big Ideas to real-world artifacts and reflections.",
    category: "Creativity",
    tier: "Integration",
    modules: [
      { id: "m4", title: "Framing the Essential Question", duration: "6 min", completed: true },
      { id: "m5", title: "Audio & Sketch Reflections", duration: "14 min", completed: false },
      { id: "m6", title: "Peer Critique & Showcase", duration: "15 min", completed: false },
    ],
  },
  {
    id: "path-sim-code",
    title: "Computational Thinking & Playgrounds",
    subtitle: "Use lightweight code blocks to model physics, math, and data.",
    category: "STEM",
    tier: "Innovator",
    modules: [
      { id: "m7", title: "Vector & Trajectory Modeling", duration: "11 min", completed: true },
      { id: "m8", title: "Data Fitting & Error Bounds", duration: "13 min", completed: false },
    ],
  },
];

export const INITIAL_ACTIVITIES: AssignedActivity[] = [
  {
    id: "act-1",
    title: "Complete ATP Synthase Checkpoint",
    subject: "Biology · Grade 11",
    category: "Labs & AR",
    docId: "doc-photosynthesis",
    blockId: "blk-quiz-1",
    deepLinkUri: "seniors://studio/doc-photosynthesis#blk-quiz-1",
    status: "In Progress",
    timeOnTaskMin: 14,
    quizAccuracy: 85,
    dueLabel: "Due Tomorrow",
  },
  {
    id: "act-2",
    title: "Inspect Projectile Range Simulation",
    subject: "Physics · Grade 11",
    category: "STEM",
    docId: "doc-kinematics",
    blockId: "blk-code-1",
    deepLinkUri: "seniors://studio/doc-kinematics#blk-code-1",
    status: "Completed",
    timeOnTaskMin: 22,
    quizAccuracy: 94,
    dueLabel: "Submitted",
  },
  {
    id: "act-3",
    title: "Draft Clean Water CBL Artifact",
    subject: "Interdisciplinary",
    category: "Creativity",
    docId: "doc-cbl-water",
    blockId: "blk-cbl-1",
    deepLinkUri: "seniors://studio/doc-cbl-water#blk-cbl-1",
    status: "Not Started",
    timeOnTaskMin: 0,
    quizAccuracy: 0,
    dueLabel: "Due Fri",
  },
];

export const INITIAL_FORUM_THREADS: ForumThread[] = [
  {
    id: "th-1",
    title: "Using 3D Molecular Presets before Wet-Lab Titration",
    author: "Dr. Meera Nair",
    roleLabel: "Chemistry Lead",
    category: "Lab & STEM Workflows",
    replies: 14,
    likes: 38,
    summary: "Having students inspect tetrahedral bond angles in 3D Lab cut pre-lab confusion in half.",
    forkDocId: "doc-photosynthesis",
  },
  {
    id: "th-2",
    title: "CBL Template: 45-Minute Sustainability Sprint",
    author: "Arjun Rao",
    roleLabel: "Academic Coach",
    category: "Teaching & Learning",
    replies: 9,
    likes: 27,
    summary: "A lightweight Challenge-Based Learning canvas students can finish in a single double period.",
    forkDocId: "doc-cbl-water",
  },
  {
    id: "th-3",
    title: "Rolling Out Deep-Linked ClassKit Activities Across Grade 11",
    author: "Kavita Sharma",
    roleLabel: "Curriculum Director",
    category: "Leadership",
    replies: 6,
    likes: 19,
    summary: "How we standardized deep-link URIs so students resume exact canvas blocks on shared tablets.",
  },
];
