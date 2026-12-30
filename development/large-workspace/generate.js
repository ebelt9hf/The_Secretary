/**
 * Makes the files of a workspace that has been used heavily for years: by default ten meetings on
 * every working day for three years, each with a note. All names and texts are invented.
 *
 * The same options always give the same workspace, so measurements can be compared. Only the dates
 * move with `today`.
 */

const FIRST_NAMES = ['Ada', 'Bruno', 'Chiara', 'Dario', 'Elif', 'Freya', 'Goran', 'Hanna', 'Idris', 'Jonas', 'Katya', 'Linus', 'Mara', 'Nils', 'Oksana', 'Pavel', 'Quentin', 'Rosa', 'Selin', 'Tomas'];
const LAST_NAMES = ['Almeida', 'Bergstrom', 'Conti', 'Dvorak', 'Eriksen', 'Fournier', 'Gruber', 'Horvath', 'Ionescu', 'Jansen', 'Kowalski', 'Lindqvist', 'Moreau'];
const TEAMS = ['Platform', 'Mobile', 'Design', 'Data', 'Sales', 'Customer Success', 'Finance', 'Operations'];
const ROLES = ['Engineer', 'Product Manager', 'Designer', 'Analyst', 'Account Manager', 'Team Lead', 'Consultant'];

const WORKSTREAMS = [
  'Mobile Relaunch', 'Billing Migration', 'Data Platform', 'Partner Portal', 'Hiring', 'Security Audit', 'Pricing Review', 'Customer Onboarding',
  'Search Quality', 'Annual Budget', 'Office Move', 'Support Automation', 'Design System', 'Warehouse Rollout', 'Compliance', 'Brand Refresh',
  'Incident Process', 'Market Expansion', 'Analytics Dashboard', 'Vendor Consolidation', 'Training Programme', 'Performance', 'Accessibility', 'Quarterly Planning',
];
const TOPICS = [
  'roadmap', 'budget', 'release', 'testing', 'interviews', 'contracts', 'metrics', 'infrastructure', 'feedback', 'risks', 'timeline', 'research',
  'documentation', 'integration', 'reporting', 'staffing', 'migration', 'legal', 'quality', 'launch', 'support', 'architecture', 'forecast', 'procurement',
];
const MEETINGS = [
  { name: 'Weekly Sync', type: 'sync', minutes: 30, group: 'Team' },
  { name: 'Stand-up', type: 'sync', minutes: 15, group: 'Team' },
  { name: '1:1', type: 'sync', minutes: 30, group: 'People' },
  { name: 'Client Call', type: 'call', minutes: 45, group: 'Clients' },
  { name: 'Steering Committee', type: 'call', minutes: 60, group: 'Management' },
  { name: 'Design Review', type: 'sync', minutes: 45, group: 'Projects' },
  { name: 'Planning', type: 'sync', minutes: 60, group: 'Projects' },
  { name: 'Interview', type: 'call', minutes: 45, group: 'People' },
  { name: 'Retrospective', type: 'sync', minutes: 45, group: 'Team' },
  { name: 'Vendor Call', type: 'call', minutes: 30, group: 'Clients' },
];
const SENTENCES = [
  'The current plan holds, but the second milestone depends on an answer from the supplier.',
  'We compared both options and the cheaper one covers everything that we need this year.',
  'Two customers reported the same problem, so it moves to the top of the list.',
  'The numbers of last month are better than expected, mostly because fewer orders were cancelled.',
  'Nobody had objections, and the draft goes to the management team before Friday.',
  'The test with ten users showed that the first step is still hard to understand.',
  'We need one more person for about six weeks, otherwise the date is at risk.',
  'The contract ends in autumn and has to be cancelled three months before that.',
  'The new process saves time, although the first week was slower than before.',
  'Open questions were collected in the shared list and will be answered in writing.',
  'The export is complete, and the old system can be switched off after the audit.',
  'Costs stay within the budget if the second phase starts after the summer.',
];
const TASKS = ['Send the summary to', 'Prepare the slides for', 'Check the numbers with', 'Write the first draft with', 'Book a follow-up with', 'Review the proposal of', 'Collect feedback from', 'Update the plan with'];
const DECISIONS = ['Start with the smaller scope and extend it after the first release', 'Keep the current supplier for another year', 'Move the launch by two weeks', 'Use one shared list for all open questions', 'Stop the pilot and roll out to everyone', 'Hire one more person for the project'];

/** A small random number generator, so that every run gives the same result. */
function createRandom(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const int = (max) => Math.floor(next() * max);
  return {
    int,
    chance: (probability) => next() < probability,
    pick: (list) => list[int(list.length)],
    sample(list, count) {
      const found = new Set();
      while (found.size < Math.min(count, list.length)) found.add(list[int(list.length)]);
      return [...found];
    },
  };
}

const pad = (value) => String(value).padStart(2, '0');
const dateKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const clock = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const topicKey = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_');

function noteFile({ id, title, date, group_tags, major_topic_tags, topic_tags, workstream, mainHTML, summary }) {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8">
<meta name="note-id" content="${id}">
<link rel="icon" type="image/svg+xml" href="../icon.svg">
<meta name="date" content="${date}">
<meta name="group-tags" content="${group_tags.join(', ')}">
<meta name="major-topic-tags" content="${major_topic_tags.join(', ')}">
<meta name="topic-tags" content="${topic_tags.join(', ')}">
<meta name="extra-tags" content="">
<meta name="workstream" content="${workstream}">
<title>${title}</title>
</head>
<body>
<header><h1>${title}</h1><div class="meta"><span class="date">${date}</span></div></header>
<main>
${mainHTML}
</main>
${summary ? `<section id="note-summary" aria-label="Summary"><p>${summary}</p></section>` : ''}
</body>
</html>`;
}

/**
 * @returns {{ files: Record<string, string>, counts: Record<string, number> }} the content of every
 * file by its path in the workspace folder
 */
export function generateLargeWorkspace({ years = 3, meetingsPerDay = 10, seed = 1, today = new Date() } = {}) {
  const random = createRandom(seed);
  const files = {};
  const notes = [];
  const todos = [];
  const events = [];
  const decisions = [];

  const teams = TEAMS.map((name, index) => ({ id: `team-${index + 1}`, name, order: index }));
  const people = Array.from({ length: 80 }, (_, index) => ({
    id: `person-${index + 1}`,
    label: `${FIRST_NAMES[index % FIRST_NAMES.length]} ${LAST_NAMES[(index * 7 + Math.floor(index / FIRST_NAMES.length)) % LAST_NAMES.length]}`,
    role: ROLES[index % ROLES.length],
    teamId: teams[index % teams.length].id,
    isManager: index < teams.length,
  }));

  const now = new Date(today);
  const firstDay = new Date(now.getFullYear() - years, now.getMonth(), now.getDate());
  const lastPlannedDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 28);
  const todayKey = dateKey(now);

  const addNote = ({ id, title, date, minutes, group, workstream, topics, mainHTML, summary, stats, noteDecisions }) => {
    const [year, month, day] = date.split('-').map(Number);
    const entry = {
      id,
      title,
      path: `notes/${id}.html`,
      workstream,
      workstreams: workstream ? [workstream] : [],
      group_tags: [group],
      major_topic_tags: workstream ? [workstream] : [],
      topic_tags: topics,
      extra_tags: [],
      date,
      modified: new Date(year, month - 1, day, 0, minutes).toISOString(),
      preview: mainHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 319),
      summary,
      decisionsReady: true,
      decisions: noteDecisions,
      stats,
      reviewed: true,
    };
    notes.push(entry);
    files[entry.path] = noteFile({ ...entry, mainHTML });
    return entry;
  };

  for (let day = new Date(firstDay); day <= lastPlannedDay; day.setDate(day.getDate() + 1)) {
    if (day.getDay() === 0 || day.getDay() === 6) continue;
    const date = dateKey(day);
    const isPast = date < todayKey;
    const notesOfDay = [];
    let start = 8 * 60 + 30;

    for (let index = 0; index < meetingsPerDay; index++) {
      const meeting = MEETINGS[(index + day.getDay()) % MEETINGS.length];
      const workstream = random.pick(WORKSTREAMS);
      const attendees = random.sample(people, meeting.name === '1:1' || meeting.name === 'Interview' ? 1 : 2 + random.int(4));
      const title = attendees.length === 1 ? `${meeting.name} ${attendees[0].label}` : `${workstream} ${meeting.name}`;
      const id = `note-${date.replace(/-/g, '')}-${pad(index + 1)}`;
      const event = {
        id: `event-${date.replace(/-/g, '')}-${pad(index + 1)}`,
        title,
        date,
        startTime: clock(start),
        endTime: clock(start + meeting.minutes),
        duration: meeting.minutes,
        type: meeting.type,
        workstream,
        collaboratorIds: attendees.map((person) => person.id),
        collaborators: attendees.map((person) => person.label),
        noteId: isPast ? id : '',
        linkedNoteIds: isPast ? [id] : [],
      };
      events.push(event);
      start += meeting.minutes + (index === 4 ? 45 : 5);
      if (!isPast) continue;

      const parts = [`<h2>Attendees</h2><p>${attendees.map((person) => `<span class="pill-mention" data-colleague-id="${person.id}" contenteditable="false">@${person.label}</span>`).join(' ')}</p>`];
      for (const topic of random.sample(TOPICS, 2 + random.int(3))) {
        parts.push(`<h2>${topic[0].toUpperCase()}${topic.slice(1)}</h2><p>${random.sample(SENTENCES, 2 + random.int(3)).join(' ')}</p>`);
        parts.push(`<ul>${random.sample(SENTENCES, 2 + random.int(4)).map((sentence) => `<li>${sentence}</li>`).join('')}</ul>`);
      }

      const noteDecisions = [];
      if (random.chance(0.25)) {
        const text = `${random.pick(DECISIONS)} (${workstream}, ${date})`;
        noteDecisions.push({ text, status: 'active', isLinked: false, major_topic_tags: [workstream], authority: '', impact: '', rationale: '', context: '' });
        decisions.push(text);
        parts.push(`<p><span class="note-decision-wrapper" data-decision-status="active" data-decision-major="${workstream}"><span class="note-decision-text">${text}</span></span></p>`);
      }

      let todoMarkers = 0;
      if (random.chance(0.35)) {
        const owner = random.pick(attendees);
        const priority = random.pick(['High', 'Medium', 'Medium', 'Low']);
        const ageInDays = (now - day) / 86400000;
        const isDone = ageInDays > 60 ? random.chance(0.98) : random.chance(0.6);
        const created = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, start).toISOString();
        const todo = {
          id: `todo-${date.replace(/-/g, '')}-${pad(index + 1)}`,
          title: `${random.pick(TASKS)} ${owner.label}: ${workstream}`,
          priority: isDone ? 'Done' : priority,
          originalPriority: priority,
          eisenhowerQuadrant: { High: 'Q1', Medium: 'Q2', Low: 'Q3' }[priority],
          isHighPriority: priority === 'High',
          workstream,
          major_topic_tags: [workstream],
          noteId: id,
          created,
          depends_on: [],
          ownerId: 'me',
          owner: 'Test User',
          assignmentStatus: 'unassigned',
        };
        if (random.chance(0.3)) Object.assign(todo, { ownerId: owner.id, owner: owner.label, assignmentStatus: 'communicated' });
        if (isDone) {
          const completedAt = Math.min(now.getTime(), new Date(created).getTime() + (1 + random.int(9)) * 86400000);
          todo.completedAt = new Date(completedAt).toISOString();
        } else if (random.chance(0.5)) {
          todo.dueDate = dateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + random.int(21) - 5));
        }
        todos.push(todo);
        todoMarkers = 1;
        parts.push(`<h2>Next steps</h2><p><span class="note-todo" data-todo-id="${todo.id}" data-todo-priority="${priority}" contenteditable="false"><span class="note-todo-text">${todo.title}</span></span></p>`);
      }

      // Notes refer to earlier ones, which fills the graph and the lists of links.
      if (notes.length > 20 && random.chance(0.4)) {
        const other = notes[notes.length - 1 - random.int(Math.min(notes.length, 600))];
        parts.push(`<p>See also <a href="#" class="note-link wiki-link" data-note-id="${other.id}" data-note-path="${other.path}">${other.title}</a></p>`);
      }

      const note = addNote({
        id, title, date, minutes: start, group: meeting.group, workstream,
        topics: random.sample(TOPICS, 1 + random.int(3)),
        mainHTML: parts.join('\n'),
        summary: random.chance(0.6) ? random.sample(SENTENCES, 2).join(' ') : '',
        stats: { todoMarkers, mentions: attendees.length, decisions: noteDecisions.length },
        noteDecisions,
      });
      notesOfDay.push(note);
      // The app gives an event the tags of its note
      for (const kind of ['group_tags', 'major_topic_tags', 'topic_tags']) event[kind] = [...note[kind]];
      event.tags = [...new Set([...note.group_tags, ...note.major_topic_tags, ...note.topic_tags])];
    }

    if (isPast) {
      addNote({
        id: `note-${date.replace(/-/g, '')}-daily`,
        title: `Daily Summary ${date}`,
        date, minutes: 18 * 60, group: 'Daily Summary', workstream: '', topics: [],
        mainHTML: `<h2>Meetings</h2><ul>${notesOfDay.map((note) => `<li><a href="#" class="note-link wiki-link" data-note-id="${note.id}" data-note-path="${note.path}">${note.title}</a>: ${random.pick(SENTENCES)}</li>`).join('')}</ul>`,
        summary: '', stats: { todoMarkers: 0, mentions: 0, decisions: 0 }, noteDecisions: [],
      });
    }
  }

  const settings = {
    version: 1,
    storageEngine: 'filesystem',
    username: 'Test User',
    theme: 'system',
    ui: { workStartTime: '08:30', workEndTime: '18:30', workingDays: [1, 2, 3, 4, 5], defaultPlannerDuration: 30, laneSort: 'date', weekCutoffWeeks: 8 },
    firstRunSetupDone: true,
    folderInitialized: true,
    disableCloudSyncPrompt: true,
  };
  const topicMemories = WORKSTREAMS.map((name) => {
    const own = notes.filter((note) => note.workstream === name);
    return {
      key: topicKey(name),
      topicName: name,
      summary: `Everything about ${name}.`,
      status: 'active',
      pinned: false,
      lastUpdated: now.toISOString(),
      mappedTags: { major_topic_tags: [name], group_tags: [], topic_tags: [] },
      keyFacts: SENTENCES.slice(0, 6),
      activeMilestones: SENTENCES.slice(6, 8),
      decisions: own.flatMap((note) => note.decisions.map((decision) => decision.text)).slice(-20),
      openThreads: SENTENCES.slice(8, 10),
      participants: people.slice(0, 8).map((person) => person.label),
      associatedNotes: own.map((note) => note.path),
    };
  });

  const documents = {
    'secretary-settings.json': settings,
    'notes/manifest.json': notes,
    'notes/metadata-buffer.json': { version: 1, updatedAt: now.toISOString(), items: notes },
    'todos/manifest.json': todos,
    'planner.json': { events },
    'colleagues.json': { version: 1, me: { id: 'me', label: 'Test User' }, colleagues: people, teams },
    '.secretary/colleagues-migration-v1.done': { version: 1, doneAt: firstDay.toISOString() },
    'raw/topic-memories/index.json': {
      topics: topicMemories.map(({ keyFacts, decisions: texts, associatedNotes, activeMilestones, openThreads, participants, ...topic }) => ({
        ...topic, factsCount: keyFacts.length, decisionsCount: texts.length, associatedNotesCount: associatedNotes.length,
      })),
    },
  };
  for (const memory of topicMemories) documents[`raw/topic-memories/${memory.key}.json`] = memory;
  for (const [path, data] of Object.entries(documents)) files[path] = JSON.stringify(data);

  return {
    files,
    counts: { notes: notes.length, events: events.length, todos: todos.length, openTodos: todos.filter((todo) => todo.priority !== 'Done').length, decisions: decisions.length, people: people.length, workstreams: WORKSTREAMS.length },
  };
}
