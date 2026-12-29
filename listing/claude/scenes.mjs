// Sample data for the Claude directory carousel screenshots. Each scene feeds
// one of DreamLake's real MCP App views (from dreamlake-mcp) the result its
// tool would return. Every name and value here is made up, and all of it is
// English. Times are relative to when the screenshots are rendered.

const NS = 'acme-robotics'
const ago = (hours) => new Date(Date.now() - hours * 3600e3).toISOString()
const id = (n) => '6a1f' + String(n).padStart(20, '0')

const CALIBRATION_BODY = `Calibrated both parallel-jaw grippers on the bimanual rig against the new force gauge.

## Force offsets

| Gripper | Offset at full close | Status |
|---|---|---|
| Left | 0.4 N | Needs adjustment |
| Right | 0.1 N | Within tolerance |

## Procedure

1. Home both arms and zero the force-torque sensors.
2. Close each gripper on the gauge five times.
3. Compare the mean reading with the spec of **±0.2 N**.

## Next steps

- [x] Log the offsets in the calibration dataset
- [ ] Lower the left gripper's closing current
- [ ] Re-run after the firmware 2.3 update`

const memos = [
  {
    n: 1, name: 'Gripper calibration notes', hours: 2, size: 2140, projects: ['Bimanual Grasping'],
    preview: [
      { t: 'h', text: 'Force offsets' },
      { t: 'li', text: 'Left gripper: 0.4 N at full close' },
      { t: 'li', text: 'Right gripper: within tolerance' },
    ],
  },
  {
    n: 2, name: 'Experiment review: sim-to-real transfer', hours: 5, size: 4810, projects: ['Sim-to-Real'],
    preview: [
      { t: 'h', text: 'Results' },
      { t: 'p', text: 'Policy v12 succeeds on 87% of real-arm trials, up from 71% for v11.' },
      { t: 'li', text: 'Lighting randomization helped most' },
    ],
  },
  {
    n: 3, name: 'Camera sync checklist', hours: 26, size: 1320, projects: ['Teleoperation Data'], link: true,
    preview: [
      { t: 'li', text: 'Hardware trigger on all four cameras' },
      { t: 'li', text: 'Timestamps within 2 ms' },
      { t: 'li', text: 'Exposure locked before each session' },
    ],
  },
  {
    n: 4, name: 'Weekly research update', hours: 50, size: 6230, projects: ['Bimanual Grasping', 'Sim-to-Real'], visibility: 'public',
    preview: [
      { t: 'h', text: 'This week' },
      { t: 'li', text: 'Recorded 340 new demos' },
      { t: 'li', text: 'Started the drawer benchmark' },
    ],
  },
  {
    n: 5, name: 'Teleoperation dataset plan', hours: 74, size: 3050, projects: ['Teleoperation Data'],
    preview: [
      { t: 'p', text: 'Goal: 2,000 demonstrations across 12 household tasks by March.' },
      { t: 'li', text: 'VR headset with hand tracking' },
      { t: 'li', text: 'Two operators per session' },
    ],
  },
  {
    n: 6, name: 'Failure cases: drawer opening', hours: 98, size: 2580, projects: ['Bimanual Grasping'],
    preview: [
      { t: 'h', text: 'Grasp slips' },
      { t: 'p', text: 'The handle slips when the gripper closes below 15 N.' },
      { t: 'li', text: 'Most often on metal handles' },
    ],
  },
]

const memosList = {
  structuredContent: {
    total: 24,
    notes: memos.map((m) => ({
      id: id(m.n),
      name: m.name,
      namespaceSlug: NS,
      visibility: m.visibility || (m.link ? 'unlisted' : 'private'),
      viewerOwned: true,
      shareEnabled: Boolean(m.link),
      projects: m.projects.map((name) => ({ name })),
      contentUpdatedAt: ago(m.hours),
      sizeBytes: m.size,
    })),
  },
  _meta: { 'dreamlake/memoPreviews': Object.fromEntries(memos.map((m) => [id(m.n), m.preview])) },
}

const hits = [
  { n: 1, name: 'Gripper calibration notes', section: 'Force offsets', lines: [3, 9], relevance: 'high',
    preview: [
      { t: 'h', text: 'Force offsets' },
      { t: 'p', text: 'Left gripper: 0.4 N at full close (needs adjustment).' },
      { t: 'p', text: 'Right gripper: 0.1 N (within tolerance).' },
    ] },
  { n: 4, name: 'Weekly research update', section: 'Blockers', lines: [21, 26], relevance: 'medium',
    preview: [
      { t: 'h', text: 'Blockers' },
      { t: 'p', text: 'Left gripper needs recalibration before the next grasping run.' },
    ] },
  { n: 6, name: 'Failure cases: drawer opening', section: 'Grasp slips', lines: [8, 19], relevance: 'medium',
    preview: [
      { t: 'h', text: 'Grasp slips' },
      { t: 'p', text: 'The handle slips when the gripper closes below 15 N.' },
    ] },
]

const semanticSearch = {
  structuredContent: {
    namespace: NS,
    scope: { kind: 'namespace', namespace: NS, memos: 24, indexed: 24 },
    results: hits.map((h) => ({
      memoId: id(h.n),
      name: h.name,
      namespace: NS,
      section: h.name + ' > ' + h.section,
      lineStart: h.lines[0],
      lineEnd: h.lines[1],
      relevance: h.relevance,
    })),
  },
  _meta: { 'dreamlake/memoPreviews': Object.fromEntries(hits.map((h) => [id(h.n) + ':' + h.lines[0], h.preview])) },
}

const memoOpen = {
  structuredContent: {
    memo: {
      id: id(1),
      name: 'Gripper calibration notes',
      namespace: NS,
      visibility: 'private',
      contentUpdatedAt: ago(2),
      sizeBytes: 2140,
      projects: [{ name: 'Bimanual Grasping' }],
    },
  },
  _meta: { 'dreamlake/memoBody': CALIBRATION_BODY },
}

const projectsList = {
  structuredContent: {
    namespace: NS,
    total: 3,
    projects: [
      { slug: 'bimanual-grasping', name: 'Bimanual Grasping', description: 'Two-arm grasping policies for cluttered bins.',
        tags: ['manipulation', 'real robot'], bindrCount: 3, datasetCount: 5, pipelineCount: 2, activeJobCount: 1, hours: 3 },
      { slug: 'sim-to-real', name: 'Sim-to-Real', description: 'Transfer manipulation policies from simulation to the real arm.',
        tags: ['simulation'], bindrCount: 2, datasetCount: 8, pipelineCount: 4, activeJobCount: 2, hours: 6 },
      { slug: 'teleoperation-data', name: 'Teleoperation Data', description: 'Demonstrations recorded with VR teleoperation.',
        tags: ['datasets', 'VR'], bindrCount: 1, datasetCount: 12, pipelineCount: 1, activeJobCount: 0, hours: 27 },
    ].map((p, i) => ({
      id: id(100 + i),
      slug: p.slug,
      name: p.name,
      description: p.description,
      visibility: p.visibility || 'private',
      permissions: { role: 'OWNER' },
      tags: p.tags,
      bindrCount: p.bindrCount,
      datasetCount: p.datasetCount,
      pipelineCount: p.pipelineCount,
      activeJobCount: p.activeJobCount,
      updatedAt: ago(p.hours),
    })),
  },
}

const hostsList = {
  structuredContent: {
    namespace: NS,
    total: 3,
    hosts: [
      { name: 'training-node', state: 'online', minutes: 2, hostname: 'train-a100-03', user: 'lab',
        system: { os: 'Ubuntu 22.04', cpuModel: 'AMD EPYC 7763 64-Core Processor', cpuCores: 128, arch: 'x86_64' } },
      { name: 'arm-controller', state: 'online', minutes: 1, hostname: 'arm-ctrl', user: 'robot',
        system: { os: 'Ubuntu 22.04', cpuModel: 'Intel(R) Core(TM) i7-12700', cpuCores: 20, arch: 'x86_64' } },
      { name: 'field-laptop', state: 'offline', minutes: 1500, hostname: 'field-mbp', user: 'lab',
        system: { os: 'macOS 15', cpuModel: 'Apple M3 Max', cpuCores: 16, arch: 'arm64' } },
    ].map((h, i) => ({
      id: id(200 + i),
      name: h.name,
      visibility: 'private',
      access: { kind: 'owner' },
      enrollments: [{
        state: h.state,
        lastSeenAt: new Date(Date.now() - h.minutes * 60e3).toISOString(),
        hostname: h.hostname,
        unixUser: h.user,
        system: h.system,
      }],
    })),
  },
}

// file: the PNG name; prompt: the text Claude's portal pairs with it.
export const scenes = [
  { file: '01-memos.png', widget: 'memos-list', views: ['memo-viewer'], prompt: 'Show my latest memos', result: memosList },
  { file: '02-semantic-search.png', widget: 'memos-semantic', views: ['memo-viewer'], prompt: 'Find my memos about gripper calibration', result: semanticSearch },
  { file: '03-memo.png', widget: 'memo-viewer', views: [], prompt: 'Open my gripper calibration notes', result: memoOpen },
  { file: '04-projects.png', widget: 'projects-list', views: ['project-viewer'], prompt: 'List my projects', result: projectsList },
  { file: '05-hosts.png', widget: 'hosts-list', views: ['host-viewer'], prompt: 'Which of my machines are online?', result: hostsList },
]
