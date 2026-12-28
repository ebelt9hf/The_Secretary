/**
 * Isolated virtual demo workspace handle.
 * Replaces legacy `js/app-demo-workspace.js`.
 */

declare const t: ((key: string) => string) | undefined;
declare const mountFolder: ((handle: VirtualDirectoryHandle, opts?: { usesFolderStorage?: boolean }) => Promise<void>) | undefined;
declare const showToast: ((msg: string, isError?: boolean) => void) | undefined;
declare const toast: ((msg: string, isError?: boolean) => void) | undefined;

export interface VirtualFile {
  name: string;
  size: number;
  lastModified: number;
  type: string;
  text: () => Promise<string>;
}

export interface VirtualWritable {
  write: (chunk: unknown) => Promise<void>;
  close: () => Promise<void>;
  abort: () => Promise<void>;
}

export interface VirtualFileHandle {
  name: string;
  kind: 'file';
  getFile: () => Promise<VirtualFile>;
  createWritable: () => Promise<VirtualWritable>;
}

export interface VirtualDirectoryHandle {
  name: string;
  kind: 'directory';
  isVirtual: boolean;
  isDemo?: boolean;
  getDirectoryHandle: (subName: string, options?: Record<string, unknown>) => Promise<VirtualDirectoryHandle>;
  getFileHandle: (fileName: string, options?: { create?: boolean }) => Promise<VirtualFileHandle>;
  removeEntry: (entryName: string) => Promise<void>;
  entries: () => AsyncGenerator<[string, VirtualDirectoryHandle | VirtualFileHandle], void, unknown>;
  values: () => AsyncGenerator<VirtualDirectoryHandle | VirtualFileHandle, void, unknown>;
}

// Demo workspace, kept in memory.

export function createVirtualDirectoryHandle(rootName: string, initialFiles: Record<string, unknown> = {}): VirtualDirectoryHandle {
  const fileStore = new Map<string, string>();
  for (const [filePath, content] of Object.entries(initialFiles)) {
    fileStore.set(filePath.replace(/^\/+/, ''), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }

  function makeFileHandle(fullPath: string, fileName: string): VirtualFileHandle {
    return {
      name: fileName,
      kind: 'file',
      async getFile(): Promise<VirtualFile> {
        const content = fileStore.get(fullPath) || '';
        return {
          name: fileName,
          size: content.length,
          lastModified: Date.now(),
          type: fileName.endsWith('.json') ? 'application/json' : 'text/html',
          async text(): Promise<string> {
            return fileStore.get(fullPath) || '';
          }
        };
      },
      async createWritable(): Promise<VirtualWritable> {
        let buffer = '';
        return {
          async write(chunk: unknown): Promise<void> {
            if (typeof chunk === 'string') {
              buffer += chunk;
            } else if (chunk && typeof (chunk as { text?: unknown }).text === 'function') {
              buffer += await (chunk as { text: () => Promise<string> }).text();
            } else {
              buffer += String(chunk || '');
            }
          },
          async close(): Promise<void> {
            fileStore.set(fullPath, buffer);
          },
          async abort(): Promise<void> {}
        };
      }
    };
  }

  function makeDirHandle(dirPath: string, dirName: string): VirtualDirectoryHandle {
    const prefix = dirPath ? `${dirPath}/` : '';
    return {
      name: dirName,
      kind: 'directory',
      isVirtual: true,
      async getDirectoryHandle(subName: string, _options: Record<string, unknown> = {}): Promise<VirtualDirectoryHandle> {
        const subPath = prefix ? `${prefix}${subName}` : subName;
        return makeDirHandle(subPath, subName);
      },
      async getFileHandle(fileName: string, options: { create?: boolean } = {}): Promise<VirtualFileHandle> {
        const fullPath = prefix ? `${prefix}${fileName}` : fileName;
        if (!options.create && !fileStore.has(fullPath)) {
          const err = new Error(`File not found: ${fullPath}`);
          err.name = 'NotFoundError';
          throw err;
        }
        if (options.create && !fileStore.has(fullPath)) {
          fileStore.set(fullPath, '');
        }
        return makeFileHandle(fullPath, fileName);
      },
      async removeEntry(entryName: string): Promise<void> {
        const targetPath = prefix ? `${prefix}${entryName}` : entryName;
        fileStore.delete(targetPath);
        for (const k of Array.from(fileStore.keys())) {
          if (k.startsWith(`${targetPath}/`)) {
            fileStore.delete(k);
          }
        }
      },
      async *entries(): AsyncGenerator<[string, VirtualDirectoryHandle | VirtualFileHandle], void, unknown> {
        const seen = new Set<string>();
        for (const k of fileStore.keys()) {
          if (prefix && !k.startsWith(prefix)) continue;
          const rest = prefix ? k.slice(prefix.length) : k;
          const parts = rest.split('/');
          const childName = parts[0];
          if (!seen.has(childName)) {
            seen.add(childName);
            if (parts.length > 1) {
              yield [childName, makeDirHandle(prefix ? `${prefix}${childName}` : childName, childName)];
            } else {
              yield [childName, makeFileHandle(k, childName)];
            }
          }
        }
      },
      async *values(): AsyncGenerator<VirtualDirectoryHandle | VirtualFileHandle, void, unknown> {
        for await (const [, handle] of this.entries()) {
          yield handle;
        }
      }
    };
  }

  return makeDirHandle('', rootName);
}
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).createVirtualDirectoryHandle = createVirtualDirectoryHandle;
}

export function createDemoVirtualDirectoryHandle(): VirtualDirectoryHandle {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0 is Sunday, 1 is Monday, ..., 6 is Saturday
  const diffToMonday = (dayOfWeek === 0 ? -6 : 1 - dayOfWeek);
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);

  const getWeekDateStr = (offsetDays: number): string => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offsetDays);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getWeekDateTimestamp = (offsetDays: number, hour = 9, minute = 0): number => {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offsetDays, hour, minute, 0);
    return d.getTime();
  };

  // As stored by the app: an ISO time, and never later than now.
  const demoTime = (offsetDays: number, hour: number, minute: number): string =>
    new Date(Math.min(getWeekDateTimestamp(offsetDays, hour, minute), now.getTime())).toISOString();
  const demoText = (key: string, fallback: string): string => (typeof t === 'function' && t(key)) || fallback;

  const dateMon = getWeekDateStr(0);
  const dateTue = getWeekDateStr(1);
  const dateWed = getWeekDateStr(2);
  const dateThu = getWeekDateStr(3);
  const dateFri = getWeekDateStr(4);

  const demoSettingsObj = {
    version: 1,
    storageEngine: 'filesystem',
    username: 'Alex Demo',
    theme: 'system',
    ui: {
      workStartTime: '08:30',
      workEndTime: '18:30',
      workingDays: [1, 2, 3, 4, 5],
      defaultPlannerDuration: 30,
      laneSort: 'date',
      weekCutoffWeeks: 8
    },
    collaborators: [
      { id: 'collab-1', name: 'Etienne Beltzung', role: 'Lead Architect', color: '#4f46e5' },
      { id: 'collab-2', name: 'Sarah Connor', role: 'Security Engineer', color: '#059669' },
      { id: 'collab-3', name: 'Alex Martin', role: 'Product Designer', color: '#d97706' }
    ],
    workstreams: [
      { id: 'ws-1', name: 'Product Launch', color: '#4f46e5', status: 'active' },
      { id: 'ws-2', name: 'Architecture & Security', color: '#059669', status: 'active' },
      { id: 'ws-3', name: 'Quality & Bug Fixes', color: '#ef4444', status: 'active' },
      { id: 'ws-4', name: 'Personal / Strategy', color: '#d97706', status: 'active' }
    ],
    firstRunSetupDone: true,
    folderInitialized: true
  };

  const initialFiles = {
    'settings.json': demoSettingsObj,
    'secretary-settings.json': demoSettingsObj,
    '.secretary/settings.json': demoSettingsObj,
    'notes/manifest.json': [
      {
        id: 'welcome-demo-note',
        path: 'notes/welcome-demo-note.html',
        title: typeof t === 'function' ? t('demo.welcomeNoteTitle') : 'Welcome to Secretary',
        date: dateMon,
        updatedAt: getWeekDateTimestamp(0, 9, 30),
        tags: ['welcome', 'onboarding', 'productivity'],
        workstream: 'Product Launch',
        pinned: true,
        favorite: true
      },
      {
        id: 'strategy-roadmap-note',
        path: 'notes/strategy-roadmap-note.html',
        title: typeof t === 'function' ? t('demo.strategyNoteTitle') : '2026 Product Strategy & Roadmap',
        date: dateMon,
        updatedAt: getWeekDateTimestamp(0, 11, 0),
        tags: ['strategy', 'roadmap', 'features'],
        workstream: 'Product Launch',
        pinned: true,
        favorite: true
      },
      {
        id: 'bug-tracking-note',
        path: 'notes/bug-tracking-note.html',
        title: typeof t === 'function' ? t('demo.bugTrackingNoteTitle') : 'Active Bug Tracker & Resolution Log',
        date: dateTue,
        updatedAt: getWeekDateTimestamp(1, 14, 15),
        tags: ['bugs', 'quality', 'triage'],
        workstream: 'Quality & Bug Fixes',
        pinned: false,
        favorite: true
      },
      {
        id: 'weekly-sync-notes',
        path: 'notes/weekly-sync-notes.html',
        title: typeof t === 'function' ? t('demo.syncNoteTitle') : 'Weekly Team Synchronization',
        date: dateWed,
        updatedAt: getWeekDateTimestamp(2, 10, 0),
        tags: ['team', 'meeting', 'sync'],
        workstream: 'Architecture & Security',
        pinned: false,
        favorite: false
      },
      {
        id: 'security-zero-knowledge',
        path: 'notes/security-zero-knowledge.html',
        title: typeof t === 'function' ? t('demo.securityNoteTitle') : 'Zero-Knowledge Encryption Architecture',
        date: dateThu,
        updatedAt: getWeekDateTimestamp(3, 16, 45),
        tags: ['security', 'crypto', 'e2ee'],
        workstream: 'Architecture & Security',
        pinned: false,
        favorite: false
      }
    ],
    'notes/welcome-demo-note.html': `<h1>Welcome to Secretary</h1><p>Secretary is your <strong>private, local-first personal productivity workspace</strong>. It seamlessly brings together note taking, task management (Kanban), weekly planning, retrospective summaries, and team collaboration.</p><h2>Key Features</h2><ul><li><strong>100% Private & Local-First:</strong> Direct file reading and writing on your machine with zero tracking.</li><li><strong>Zero-Knowledge E2EE Cloud Sync:</strong> Optional end-to-end encrypted backup and cross-device synchronization with AES-256-GCM.</li><li><strong>Integrated Planner & Daily Review:</strong> Schedule work blocks, track focus, and maintain clean daily momentum.</li></ul>`,
    'notes/strategy-roadmap-note.html': `<h1>2026 Product Strategy & Roadmap</h1><p>Objectives and key initiatives for Secretary core development and ecosystem expansions.</p><h2>Upcoming Milestones & Roadmap</h2><ul><li><input type="checkbox" checked style="margin-right:6px;vertical-align:middle"> <strong>Client-side AES-256-GCM Zero-Knowledge Sync:</strong> End-to-end encrypted vault with PBKDF2 key derivation.</li><li><input type="checkbox" checked style="margin-right:6px;vertical-align:middle"> <strong>Multi-Platform Compatibility:</strong> Unified experience across Web, Desktop (Electron), and Chrome extension environments.</li><li><input type="checkbox" checked style="margin-right:6px;vertical-align:middle"> <strong>Dynamic Startup Flow:</strong> Dedicated 3-option storage onboarding (Local Folder, Own Firebase Spark Tier, Managed Cloud Vault).</li><li><input type="checkbox" style="margin-right:6px;vertical-align:middle"> <strong>Local LLM & Context Engine:</strong> Private on-device embeddings and context retrieval for interactive note synthesis.</li><li><input type="checkbox" style="margin-right:6px;vertical-align:middle"> <strong>Multi-Device Conflict-Free CRDTs:</strong> Real-time peer-to-peer sync with automated field-level conflict resolution.</li></ul>`,
    'notes/bug-tracking-note.html': `<h1>Active Bug Tracker & Resolution Log</h1><p>Continuous quality monitoring and resolved bug reports across Secretary releases.</p><h2>Resolved Bugs & Regressions</h2><ul><li><input type="checkbox" checked style="margin-right:6px;vertical-align:middle"> <strong>Fixed: Startup Cloud Vault Button:</strong> Fixed unclickable connection trigger on web environments by binding explicit modal opening handlers.</li><li><input type="checkbox" checked style="margin-right:6px;vertical-align:middle"> <strong>Fixed: Modal Viewport Overflow:</strong> Added dynamic max-height and custom scrollbars to prevent action buttons from clipping on laptop screens.</li><li><input type="checkbox" checked style="margin-right:6px;vertical-align:middle"> <strong>Fixed: Planner Week Parity:</strong> Implemented dynamic current-week date calculations so the planner is always pre-populated for active week dates.</li><li><input type="checkbox" checked style="margin-right:6px;vertical-align:middle"> <strong>Fixed: 15-Language Key Parity:</strong> Validated 100% key completeness and zero missing strings across all European languages.</li></ul><h2>Quality Metrics</h2><p>Target: 0 unhandled exceptions, \u226599% unit test coverage across all storage and planner engines.</p>`,
    'notes/weekly-sync-notes.html': `<h1>Weekly Team Synchronization</h1><p><strong>Attendees:</strong> Alex Martin, Etienne Beltzung, Sarah Connor</p><h2>Discussion Points</h2><ul><li>Reviewed UX improvements on the startup storage selection screen.</li><li>Verified that modal scrollbars and dialog action buttons remain responsive across all screen dimensions.</li><li>Confirmed full internationalization parity across all 15 supported European languages.</li></ul>`,
    'notes/security-zero-knowledge.html': `<h1>Zero-Knowledge Encryption Architecture</h1><p>Every note and metadata attribute is encrypted locally on your device with your master passphrase using AES-256-GCM and PBKDF2 before ever touching the cloud.</p><p>Neither Secretary nor any cloud provider has access to your plaintext data or encryption keys.</p>`,
    'collaborators.json': [
      { id: 'collab-1', name: 'Etienne Beltzung', role: 'Lead Architect', color: '#4f46e5' },
      { id: 'collab-2', name: 'Sarah Connor', role: 'Security Engineer', color: '#059669' },
      { id: 'collab-3', name: 'Alex Martin', role: 'Product Designer', color: '#d97706' }
    ],
    'workstreams.json': [
      { id: 'ws-1', name: 'Product Launch', color: '#4f46e5', status: 'active' },
      { id: 'ws-2', name: 'Architecture & Security', color: '#059669', status: 'active' },
      { id: 'ws-3', name: 'Quality & Bug Fixes', color: '#ef4444', status: 'active' },
      { id: 'ws-4', name: 'Personal / Strategy', color: '#d97706', status: 'active' }
    ],
    'decisions.json': [
      { id: 'dec-1', title: typeof t === 'function' ? t('demo.decEncryptionTitle') : 'Zero-Knowledge Encryption as Core Cloud Sync Engine', date: dateMon, status: 'decided', workstream: 'Architecture & Security' },
      { id: 'dec-2', title: typeof t === 'function' ? t('demo.decLanguageTitle') : '15 European Language Parity Guarantee', date: dateTue, status: 'decided', workstream: 'Product Launch' },
      { id: 'dec-3', title: typeof t === 'function' ? t('demo.decBugResolutionTitle') : 'Zero Unhandled Exceptions Policy & Strict Regression Testing', date: dateWed, status: 'decided', workstream: 'Quality & Bug Fixes' }
    ],
    'todos/manifest.json': [
      { id: 'todo-1', title: demoText('demo.todoReviewEncryption', 'Review encryption spec and key rotation tests'), priority: 'High', eisenhowerQuadrant: 'Q1', isHighPriority: true, workstream: 'Architecture & Security', created: demoTime(0, 8, 30), dueDate: dateWed },
      { id: 'todo-2', title: demoText('demo.todoFixModalScroll', 'Fix modal overflow on small laptop screens'), priority: 'Done', originalPriority: 'High', eisenhowerQuadrant: 'Q1', workstream: 'Quality & Bug Fixes', created: demoTime(0, 9, 0), completedAt: demoTime(1, 16, 0) },
      { id: 'todo-3', title: demoText('demo.todoVerifyVaultButton', 'Verify cloud vault button at startup'), priority: 'Done', originalPriority: 'High', eisenhowerQuadrant: 'Q1', workstream: 'Quality & Bug Fixes', created: demoTime(0, 10, 30), completedAt: demoTime(1, 17, 0) },
      { id: 'todo-4', title: demoText('demo.todoRoadmapSlides', 'Finalize Q4 roadmap slides for team sync'), priority: 'Medium', status: 'WIP', eisenhowerQuadrant: 'Q2', workstream: 'Product Launch', created: demoTime(0, 9, 15), dueDate: dateFri },
      { id: 'todo-5', title: demoText('demo.todoBenchmarkLlm', 'Benchmark local AI response time'), priority: 'Medium', eisenhowerQuadrant: 'Q2', workstream: 'Product Launch', created: demoTime(0, 11, 0) },
      { id: 'todo-6', title: demoText('demo.todoTestBrowsers', 'Test the demo in several browsers'), priority: 'Low', eisenhowerQuadrant: 'Q3', workstream: 'Personal / Strategy', created: demoTime(0, 14, 0) }
    ],
    'planner.json': {
      events: [
        { id: 'plan-1', title: typeof t === 'function' ? t('demo.planSyncTitle') : 'Team Synchronization', date: dateMon, startTime: '09:00', endTime: '10:00', duration: 60, type: 'sync', workstream: 'Architecture & Security', collaborator: 'collab-1' },
        { id: 'plan-2', title: typeof t === 'function' ? t('demo.planWorkTitle') : 'Deep Work - Architecture', date: dateMon, startTime: '10:30', endTime: '12:00', duration: 90, type: 'work', workstream: 'Architecture & Security' },
        { id: 'plan-3', title: typeof t === 'function' ? t('demo.planPersonalTitle') : 'Lunch & Walk', date: dateMon, startTime: '12:30', endTime: '13:30', duration: 60, type: 'personal' },
        { id: 'plan-4', title: typeof t === 'function' ? t('demo.planBugTriageTitle') : 'Bug Triage & Quality Review', date: dateTue, startTime: '09:30', endTime: '10:30', duration: 60, type: 'work', workstream: 'Quality & Bug Fixes', collaborator: 'collab-2' },
        { id: 'plan-5', title: typeof t === 'function' ? t('demo.planCallTitle') : 'Product Review Call', date: dateTue, startTime: '14:00', endTime: '15:00', duration: 60, type: 'call', workstream: 'Product Launch', collaborator: 'collab-3' },
        { id: 'plan-6', title: typeof t === 'function' ? t('demo.planRoadmapWorkTitle') : 'Roadmap Planning & Milestones', date: dateWed, startTime: '10:00', endTime: '11:30', duration: 90, type: 'work', workstream: 'Product Launch' },
        { id: 'plan-7', title: typeof t === 'function' ? t('demo.planTodoSessionTitle') : 'Todo Focus - Bug Fixes Verification', date: dateWed, startTime: '15:00', endTime: '16:00', duration: 60, type: 'todo', workstream: 'Quality & Bug Fixes' },
        { id: 'plan-8', title: typeof t === 'function' ? t('demo.planSecurityAuditTitle') : 'Security & Zero-Knowledge Audit', date: dateThu, startTime: '09:30', endTime: '11:00', duration: 90, type: 'work', workstream: 'Architecture & Security', collaborator: 'collab-2' },
        { id: 'plan-9', title: typeof t === 'function' ? t('demo.planCollabCheckinTitle') : 'Collaborator 1-on-1 Check-in', date: dateThu, startTime: '14:30', endTime: '15:15', duration: 45, type: 'sync', collaborator: 'collab-3' },
        { id: 'plan-10', title: typeof t === 'function' ? t('demo.planPrepTitle') : 'Sprint Retrospective Prep', date: dateFri, startTime: '11:00', endTime: '12:00', duration: 60, type: 'prep', workstream: 'Product Launch' },
        { id: 'plan-11', title: typeof t === 'function' ? t('demo.planWeeklyRetroTitle') : 'Weekly Retrospective & Review', date: dateFri, startTime: '15:30', endTime: '16:30', duration: 60, type: 'sync', collaborator: 'collab-1' }
      ]
    },
    'raw/topic-memories/index.json': {
      topics: [
        {
          key: 'product_launch',
          topicName: 'Product Launch',
          summary: 'Core product milestones, roadmap planning, and go-to-market alignment.',
          status: 'active',
          pinned: true,
          lastUpdated: new Date().toISOString(),
          mappedTags: { major_topic_tags: ['Product Launch'], group_tags: ['strategy', 'roadmap'], topic_tags: ['features'] },
          factsCount: 3,
          decisionsCount: 1,
          associatedNotesCount: 2
        },
        {
          key: 'architecture_security',
          topicName: 'Architecture & Security',
          summary: 'Zero-knowledge end-to-end encryption and modular client architecture.',
          status: 'active',
          pinned: true,
          lastUpdated: new Date().toISOString(),
          mappedTags: { major_topic_tags: ['Architecture & Security'], group_tags: ['security', 'crypto'], topic_tags: ['e2ee'] },
          factsCount: 3,
          decisionsCount: 1,
          associatedNotesCount: 2
        },
        {
          key: 'quality_bug_fixes',
          topicName: 'Quality & Bug Fixes',
          summary: 'Strict automated test suites, cross-platform stability, and regression triage.',
          status: 'active',
          pinned: false,
          lastUpdated: new Date().toISOString(),
          mappedTags: { major_topic_tags: ['Quality & Bug Fixes'], group_tags: ['bugs', 'quality'], topic_tags: ['triage'] },
          factsCount: 2,
          decisionsCount: 1,
          associatedNotesCount: 1
        },
        {
          key: 'personal_strategy',
          topicName: 'Personal / Strategy',
          summary: 'High-level personal productivity strategy, retrospectives, and deep work focus blocks.',
          status: 'active',
          pinned: false,
          lastUpdated: new Date().toISOString(),
          mappedTags: { major_topic_tags: ['Personal / Strategy'], group_tags: ['productivity'], topic_tags: ['habits'] },
          factsCount: 1,
          decisionsCount: 0,
          associatedNotesCount: 0
        }
      ]
    },
    'raw/topic-memories/product_launch.json': {
      key: 'product_launch',
      topicName: 'Product Launch',
      summary: 'Core product milestones, roadmap planning, and go-to-market alignment.',
      status: 'active',
      pinned: true,
      lastUpdated: new Date().toISOString(),
      mappedTags: { major_topic_tags: ['Product Launch'], group_tags: ['strategy', 'roadmap'], topic_tags: ['features'] },
      keyFacts: ['Private local-first personal productivity workspace', 'Multi-platform support across web, electron desktop, and chrome extension', 'Zero-knowledge end-to-end encryption with AES-256-GCM'],
      activeMilestones: ['15 European language parity guarantee', 'Seamless demo sandbox for instant browser exploration'],
      decisions: ['15 European Language Parity Guarantee'],
      openThreads: ['Evaluate on-device local LLM execution latency'],
      participants: ['Etienne Beltzung', 'Sarah Connor', 'Alex Martin'],
      associatedNotes: ['notes/strategy-roadmap-note.html', 'notes/welcome-demo-note.html']
    },
    'raw/topic-memories/architecture_security.json': {
      key: 'architecture_security',
      topicName: 'Architecture & Security',
      summary: 'Zero-knowledge end-to-end encryption and modular client architecture.',
      status: 'active',
      pinned: true,
      lastUpdated: new Date().toISOString(),
      mappedTags: { major_topic_tags: ['Architecture & Security'], group_tags: ['security', 'crypto'], topic_tags: ['e2ee'] },
      keyFacts: ['Client-side PBKDF2 key derivation from user passphrase', 'Local Write-Ahead Log (WAL) ensures zero data loss on crash', 'Direct File System Access with IndexedDB fallback'],
      activeMilestones: ['Finalize multi-window broadcast sync channel'],
      decisions: ['Zero-Knowledge Encryption as Core Cloud Sync Engine'],
      openThreads: ['Audit WebCrypto subtle key export restrictions'],
      participants: ['Etienne Beltzung', 'Sarah Connor'],
      associatedNotes: ['notes/security-zero-knowledge.html', 'notes/weekly-sync-notes.html']
    },
    'raw/topic-memories/quality_bug_fixes.json': {
      key: 'quality_bug_fixes',
      topicName: 'Quality & Bug Fixes',
      summary: 'Strict automated test suites, cross-platform stability, and regression triage.',
      status: 'active',
      pinned: false,
      lastUpdated: new Date().toISOString(),
      mappedTags: { major_topic_tags: ['Quality & Bug Fixes'], group_tags: ['bugs', 'quality'], topic_tags: ['triage'] },
      keyFacts: ['Automated test suite with over 1200 unit tests', 'Translation validator ensuring 100% key parity across 15 languages'],
      activeMilestones: ['Zero unhandled exceptions policy'],
      decisions: ['Zero Unhandled Exceptions Policy & Strict Regression Testing'],
      openThreads: ['Continuous integration verification across all operating systems'],
      participants: ['Sarah Connor', 'Etienne Beltzung'],
      associatedNotes: ['notes/bug-tracking-note.html']
    },
    'raw/topic-memories/personal_strategy.json': {
      key: 'personal_strategy',
      topicName: 'Personal / Strategy',
      summary: 'High-level personal productivity strategy, retrospectives, and deep work focus blocks.',
      status: 'active',
      pinned: false,
      lastUpdated: new Date().toISOString(),
      mappedTags: { major_topic_tags: ['Personal / Strategy'], group_tags: ['productivity'], topic_tags: ['habits'] },
      keyFacts: ['Daily and weekly retrospectives for continuous improvement'],
      activeMilestones: ['Maintain structured deep work blocks on Mondays and Wednesdays'],
      decisions: [],
      openThreads: ['Review weekly planner balance every Friday afternoon'],
      participants: ['Etienne Beltzung'],
      associatedNotes: []
    }
  };

  const handle = createVirtualDirectoryHandle('Demo Workspace (Sandbox)', initialFiles);
  handle.isVirtual = true;
  handle.isDemo = true;
  return handle;
}
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).createDemoVirtualDirectoryHandle = createDemoVirtualDirectoryHandle;
}

window.startDemoWorkspaceFromLanding = async function() {
  try {
    const demoHandle = createDemoVirtualDirectoryHandle();
    if (typeof mountFolder === 'function') {
      await mountFolder(demoHandle, { usesFolderStorage: true });
    }
    const msg = typeof t === 'function' ? t('landing.demoWorkspaceToast') : 'Demo workspace loaded! Explore sample notes, tasks, and planner.';
    if (typeof showToast === 'function') {
      showToast(msg);
    } else if (typeof toast === 'function') {
      toast(msg);
    }
  } catch (err) {
    console.error('Failed to launch demo workspace:', err);
    if (typeof toast === 'function') toast(typeof t === 'function' ? t('demo.launchFailed') : 'The demo workspace could not be opened.', true);
  }
};


export function installDemoWorkspaceModule(): void {
  const g = (typeof window !== "undefined" ? window : globalThis) as unknown as Record<string, unknown>;
  const exportsObj: Record<string, unknown> = {
    createVirtualDirectoryHandle,
    createDemoVirtualDirectoryHandle
  };
  for (const [k, v] of Object.entries(exportsObj)) {
    if (typeof v !== "undefined") {
      g[k] = v;
      if (typeof globalThis !== "undefined") {
        (globalThis as unknown as Record<string, unknown>)[k] = v;
      }
    }
  }
}
