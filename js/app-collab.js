// ── Secretary: Collaborative & Backlinks Features ──

let collaborativeDataCache = {}; // path -> { modified, decisions: [], mentions: [], delegations: [] }
let collaboratorsMap = {};       // name -> { agenda: [], delegations: [] }
let decisionsList = [];          // list of { text, noteId, noteTitle, notePath, date }
let activeCollabSubTab = 'registry'; // 'registry', 'waiting', or 'collaborator:[name]'
let collabSearchQuery = '';
let activeCollabView = 'org';
let selectedRegistryProject = '';
let expandedCollaborators = new Set();
let collabManagerSelection = new Set();
let teamManagerPaneOpen = true;
let decisionProjectsPaneOpen = true;
let _teamTodosLoadingRefreshTimer = null;
let activeTeamGroupTab = '__all__';
let activeTeamManagerTab = 'collaborators';
let teamPlannerPaneOpen = true;
let teamGroupInputMode = null; // null | 'create' | `rename:<groupId>`
let teamGroupInputValue = '';
let teamTabDragGroupId = null;
let teamGroupManagerDragId = null;
const REGISTRY_ALL_PROJECTS_KEY = '__all__';

const COLLEAGUES_DB_PATH = 'colleagues.json';
const COLLEAGUES_MIGRATION_MARKER_PATH = '.secretary/colleagues-migration-v1.done';
let _colleaguesSaveTimer = null;

try { teamManagerPaneOpen = (localStorage.getItem('secretaryTeamManagerPaneOpen') || '1') === '1'; } catch(e) {}
try { decisionProjectsPaneOpen = (localStorage.getItem('secretaryDecisionProjectsPaneOpen') || '1') === '1'; } catch(e) {}
try { teamPlannerPaneOpen = (localStorage.getItem('secretaryTeamPlannerPaneOpen') || '1') === '1'; } catch(e) {}

function refreshDecisionListFromMetadataIfAvailable() {
  if (typeof hasMetadataDecisionCoverage !== 'function' || typeof getAllMetadataDecisionEntries !== 'function') return false;
  if (!hasMetadataDecisionCoverage()) return false;
  decisionsList = getAllMetadataDecisionEntries();
  return true;
}

function toggleTeamManagerPane() {
  teamManagerPaneOpen = !teamManagerPaneOpen;
  try { localStorage.setItem('secretaryTeamManagerPaneOpen', teamManagerPaneOpen ? '1' : '0'); } catch(e) {}
  renderTeamPanel();
}

function toggleDecisionProjectsPane() {
  decisionProjectsPaneOpen = !decisionProjectsPaneOpen;
  try { localStorage.setItem('secretaryDecisionProjectsPaneOpen', decisionProjectsPaneOpen ? '1' : '0'); } catch(e) {}
  renderTeamPanel();
}

function toggleTeamPlannerPane() {
  teamPlannerPaneOpen = !teamPlannerPaneOpen;
  try { localStorage.setItem('secretaryTeamPlannerPaneOpen', teamPlannerPaneOpen ? '1' : '0'); } catch(e) {}
  renderTeamPanel();
}

function isTodoDataStillHydrating() {
  return todosLoadState === 'loading' || todosLoadState === 'partial';
}

function scheduleTeamTodosLoadingRefresh() {
  if (_teamTodosLoadingRefreshTimer) return;
  if (activeTab !== 'team') return;
  if (!isTodoDataStillHydrating()) return;
  _teamTodosLoadingRefreshTimer = setTimeout(() => {
    _teamTodosLoadingRefreshTimer = null;
    if (activeTab === 'team' && isTodoDataStillHydrating()) {
      renderTeamPanel();
    }
  }, 700);
}

function normalizeCollaboratorKey(name) {
  return (name || '').trim().toLowerCase();
}

function getDefaultMeLabel() {
  const username = (settings && typeof settings.username === 'string') ? settings.username.trim() : '';
  return username || 'Me';
}

function normalizeColleagueLabel(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function toColleagueSlug(value) {
  const base = normalizeColleagueLabel(value).toLowerCase();
  const cleaned = base
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'colleague';
}

function generateColleagueId(label = '') {
  const slug = toColleagueSlug(label);
  return `col-${slug}-${Math.random().toString(36).slice(2, 7)}`;
}

function looksLikeSyntheticColleagueToken(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  if (/^col-[a-z0-9-]+$/i.test(raw)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw)) return true;
  if (/^\d+$/.test(raw)) return true;
  return false;
}

function _colleagueLabelScore(label) {
  const text = String(label || '').trim();
  if (!text) return -1000;
  let score = 0;
  if (!looksLikeSyntheticColleagueToken(text)) score += 100;
  if (/[A-Z]/.test(text)) score += 10;
  if (/\s/.test(text)) score += 2;
  score -= Math.max(0, text.length - 24) * 0.2;
  return score;
}

function pickPreferredColleagueLabel(existing, candidate) {
  const a = normalizeColleagueLabel(existing);
  const b = normalizeColleagueLabel(candidate);
  if (!a) return b;
  if (!b) return a;
  const sa = _colleagueLabelScore(a);
  const sb = _colleagueLabelScore(b);
  if (sb > sa) return b;
  if (sa > sb) return a;
  return b.length < a.length ? b : a;
}

function scheduleColleaguesDbSave() {
  const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!isStorageReady) return;
  if (_colleaguesSaveTimer) return;
  _colleaguesSaveTimer = setTimeout(async () => {
    _colleaguesSaveTimer = null;
    try {
      await saveColleaguesDb();
    } catch (e) {
      console.warn('Could not persist colleagues DB', e);
    }
  }, 120);
}

function ensureColleaguesDbShape(raw) {
  const meLabel = getDefaultMeLabel();
  const base = (raw && typeof raw === 'object') ? raw : {};
  const next = {
    version: 1,
    me: {
      id: 'me',
      label: normalizeColleagueLabel(base.me && base.me.label ? base.me.label : meLabel) || meLabel,
      teamId: base.me && base.me.teamId ? String(base.me.teamId).trim() : 'team-my-own-team',
    },
    colleagues: [],
    teams: Array.isArray(base.teams) ? base.teams.map(t => ({
      id: String(t.id).trim(),
      name: String(t.name).trim(),
      managerId: String(t.managerId || '').trim()
    })) : []
  };

  const seen = new Set(['me']);
  const incoming = Array.isArray(base.colleagues) ? base.colleagues : [];
  incoming.forEach(item => {
    if (!item || typeof item !== 'object') return;
    let id = String(item.id || '').trim();
    const label = normalizeColleagueLabel(item.label || item.name || '');
    if (!label) return;
    if (!id || id === 'me') id = generateColleagueId(label);
    if (seen.has(id)) return;
    seen.add(id);
    next.colleagues.push({
      id,
      label,
      teamId: item.teamId ? String(item.teamId).trim() : 'team-other-bucket'
    });
  });

  // Ensure default teams
  if (!next.teams.some(t => t.id === 'team-my-team')) {
    next.teams.push({ id: 'team-my-team', name: 'My Directs', managerId: 'me' });
  }
  if (!next.teams.some(t => t.id === 'team-my-own-team')) {
    next.teams.push({ id: 'team-my-own-team', name: 'My Peers', managerId: '' });
  }
  if (!next.teams.some(t => t.id === 'team-other-bucket')) {
    next.teams.push({ id: 'team-other-bucket', name: 'Other colleagues', managerId: '' });
  }

  // Force other bucket to never have a manager
  next.teams.forEach(t => {
    if (t.id === 'team-other-bucket') {
      t.managerId = '';
    }
  });

  // Force all colleagues to have a teamId, falling back to 'team-other-bucket'
  next.colleagues.forEach(c => {
    if (!c.teamId || !next.teams.some(t => t.id === c.teamId)) {
      c.teamId = 'team-other-bucket';
    }
  });

  next.colleagues.sort((a, b) => a.label.localeCompare(b.label));
  return next;
}

function getTeamDisplayName(teamOrId) {
  if (!teamOrId) return '';
  if (!colleaguesDb || !Array.isArray(colleaguesDb.teams)) {
    return typeof teamOrId === 'string' ? teamOrId : (teamOrId.name || '');
  }
  const team = typeof teamOrId === 'string' ? colleaguesDb.teams.find(t => t.id === teamOrId) : teamOrId;
  if (!team) return typeof teamOrId === 'string' ? teamOrId : '';
  
  const name = team.name || '';
  const nameLower = name.trim().toLowerCase();
  
  if (team.id === 'team-my-team' && (nameLower === 'my directs' || nameLower === 'my team' || nameLower === 'mon équipe' || nameLower === 'mes directs')) {
    return t('team.myDirects') || name;
  }
  if (team.id === 'team-my-own-team' && (nameLower === 'my peers' || nameLower === 'my own team' || nameLower === 'mes pairs' || nameLower === 'mes collègues')) {
    return t('team.myPeers') || name;
  }
  if (team.id === 'team-other-bucket' && (nameLower === 'other colleagues' || nameLower === 'other' || nameLower === 'autres collègues' || nameLower === 'autre')) {
    return t('team.otherColleagues') || name;
  }
  return name;
}

function reindexColleaguesDb() {
  if (!colleaguesDb || typeof colleaguesDb !== 'object') {
    colleaguesDb = ensureColleaguesDbShape(null);
  }
  colleaguesById = new Map();
  colleaguesByNormLabel = new Map();

  // Ensure default teams exist on colleaguesDb.teams
  if (!colleaguesDb.teams) colleaguesDb.teams = [];
  if (!colleaguesDb.teams.some(t => t.id === 'team-my-team')) {
    colleaguesDb.teams.push({ id: 'team-my-team', name: 'My Directs', managerId: 'me' });
  }
  if (!colleaguesDb.teams.some(t => t.id === 'team-my-own-team')) {
    colleaguesDb.teams.push({ id: 'team-my-own-team', name: 'My Peers', managerId: '' });
  }
  if (!colleaguesDb.teams.some(t => t.id === 'team-other-bucket')) {
    colleaguesDb.teams.push({ id: 'team-other-bucket', name: 'Other colleagues', managerId: '' });
  }

  // Force other bucket to never have a manager
  colleaguesDb.teams.forEach(t => {
    if (t.id === 'team-other-bucket') {
      t.managerId = '';
    }
  });

  const meRecord = {
    id: 'me',
    label: normalizeColleagueLabel(colleaguesDb.me && colleaguesDb.me.label ? colleaguesDb.me.label : getDefaultMeLabel()) || getDefaultMeLabel(),
    teamId: colleaguesDb.me && colleaguesDb.me.teamId ? String(colleaguesDb.me.teamId).trim() : 'team-my-own-team',
    role: colleaguesDb.me && colleaguesDb.me.role ? String(colleaguesDb.me.role).trim() : '',
    managerId: colleaguesDb.me && colleaguesDb.me.managerId ? String(colleaguesDb.me.managerId).trim() : '',
    reportsTo: colleaguesDb.me && colleaguesDb.me.reportsTo ? String(colleaguesDb.me.reportsTo).trim() : '',
    isManager: colleaguesDb.me && colleaguesDb.me.isManager !== undefined ? !!colleaguesDb.me.isManager : false
  };
  colleaguesDb.me = meRecord;
  colleaguesById.set('me', meRecord);
  colleaguesByNormLabel.set(normalizeCollaboratorKey(meRecord.label), meRecord);
  colleaguesByNormLabel.set('me', meRecord);

  const clean = [];
  const seen = new Set(['me']);
  (Array.isArray(colleaguesDb.colleagues) ? colleaguesDb.colleagues : []).forEach(item => {
    if (!item || typeof item !== 'object') return;
    const id = String(item.id || '').trim();
    const label = normalizeColleagueLabel(item.label || '');
    if (!id || !label || seen.has(id)) return;
    seen.add(id);
    const rec = {
      id,
      label,
      teamId: item.teamId ? String(item.teamId).trim() : 'team-other-bucket',
      role: item.role ? String(item.role).trim() : '',
      managerId: item.managerId ? String(item.managerId).trim() : '',
      reportsTo: item.reportsTo ? String(item.reportsTo).trim() : '',
      isManager: item.isManager !== undefined ? !!item.isManager : false
    };
    clean.push(rec);
    colleaguesById.set(id, rec);
    colleaguesByNormLabel.set(normalizeCollaboratorKey(label), rec);
  });
  clean.sort((a, b) => a.label.localeCompare(b.label));
  colleaguesDb.colleagues = clean;
}

// ── Hierarchy Helper Functions ──
function getColleagueManagerId(colleagueId) {
  if (!colleaguesDb) return '';
  const id = colleagueId || 'me';
  const rec = colleaguesById.get(id);
  if (!rec) return '';
  
  // 1. Explicit managerId / reportsTo directly on the colleague record
  if (rec.managerId && rec.managerId !== id) return rec.managerId;
  if (rec.reportsTo) {
    const resolvedId = resolveColleagueId(rec.reportsTo, { allowCreate: false, allowMe: true });
    if (resolvedId && resolvedId !== id) return resolvedId;
  }
  
  // 2. Fallback to team manager (excluding reporting to oneself)
  if (!rec.teamId) return '';
  const team = colleaguesDb.teams.find(t => t.id === rec.teamId);
  if (team) {
    if (team.managerId && team.managerId !== id) return team.managerId;
    if (team.managerId === id) return '';
    if (team.id === 'team-other-bucket') return '';
    return 'virtual-manager-' + team.id;
  }
  return '';
}

function getColleagueManagerChain(colleagueId) {
  const chain = [];
  const visited = new Set();
  let current = colleagueId || 'me';
  while (current) {
    visited.add(current);
    const mgrId = getColleagueManagerId(current);
    if (!mgrId || visited.has(mgrId)) {
      break;
    }
    if (!mgrId.startsWith('virtual-manager-')) {
      chain.push(mgrId);
    }
    current = mgrId;
  }
  return chain;
}

function getColleaguePeers(colleagueId) {
  if (!colleaguesDb) return [];
  const id = colleagueId || 'me';
  const rec = colleaguesById.get(id);
  if (!rec || !rec.teamId) return [];
  const teamId = rec.teamId;
  
  const allMembers = [];
  if (colleaguesDb.me.teamId === teamId) allMembers.push(colleaguesDb.me);
  colleaguesDb.colleagues.forEach(c => {
    if (c.teamId === teamId) allMembers.push(c);
  });
  
  return allMembers.filter(m => m.id !== id);
}

function getColleagueDirects(colleagueId) {
  if (!colleaguesDb) return [];
  const id = colleagueId || 'me';
  
  if (typeof id === 'string' && id.startsWith('virtual-manager-')) {
    const teamId = id.substring('virtual-manager-'.length);
    const directs = [];
    if (colleaguesDb.me.teamId === teamId && colleaguesDb.me.id !== id) {
      if (getColleagueManagerId('me') === id) directs.push(colleaguesDb.me);
    }
    colleaguesDb.colleagues.forEach(c => {
      if (c.teamId === teamId && c.id !== id) {
        if (getColleagueManagerId(c.id) === id) directs.push(c);
      }
    });
    return directs;
  }
  
  const directs = [];
  if (id !== 'me' && getColleagueManagerId('me') === id) {
    directs.push(colleaguesDb.me);
  }
  colleaguesDb.colleagues.forEach(c => {
    if (c.id !== id && getColleagueManagerId(c.id) === id) {
      directs.push(c);
    }
  });
  return directs;
}

function isColleagueImportant(colleagueId) {
  if (!colleagueId) return false;
  const rec = colleaguesById.get(colleagueId);
  const name = rec ? rec.label : colleagueId;
  
  // 1. Check if tagged with "VIP" or "Important" (case-insensitive)
  const labels = typeof getCollaboratorLabels === 'function' ? getCollaboratorLabels(name) : [];
  const hasVipTag = labels.some(l => {
    const cleanL = String(l || '').trim().toLowerCase();
    return cleanL === 'vip' || cleanL === 'important';
  });
  if (hasVipTag) return true;
  
  // 2. Check if in direct manager chain of the user "me"
  const chain = getColleagueManagerChain('me');
  if (chain.includes(colleagueId)) return true;
  
  return false;
}

function getUltimateManagerId(colleagueId) {
  const id = colleagueId || 'me';
  const chain = getColleagueManagerChain(id);
  if (chain.length === 0) {
    const mgrId = getColleagueManagerId(id);
    if (mgrId && mgrId.startsWith('virtual-manager-')) {
      return mgrId;
    }
    return id;
  }
  return chain[chain.length - 1];
}

function getAllColleagueRecords(options = {}) {
  const includeMe = options.includeMe !== false;
  const includeHidden = options.includeHidden === true;
  if (!colleaguesDb) {
    colleaguesDb = ensureColleaguesDbShape(null);
    reindexColleaguesDb();
  }
  const out = [];
  if (includeMe) out.push({ id: 'me', label: colleaguesDb.me.label });
  colleaguesDb.colleagues.forEach(rec => out.push({ id: rec.id, label: rec.label }));
  if (!includeHidden && typeof isCollaboratorHidden === 'function') {
    return out.filter(rec => rec.id === 'me' || !isCollaboratorHidden(rec.label));
  }
  return out;
}

function normalizePlannerCollaboratorIds(values, options = {}) {
  const allowCreate = options.allowCreate === true;
  const source = Array.isArray(values) ? values : [];
  return Array.from(new Set(source
    .map(value => resolveColleagueId(value, { allowCreate, allowMe: false }))
    .filter(Boolean)
    .filter(id => id !== 'me')));
}

function pruneUnusedAutoCreatedColleagues() {
  if (!colleaguesDb || !Array.isArray(colleaguesDb.colleagues)) return false;

  const usedIds = new Set();
  const usedLabels = new Set();

  // 1. Planner events
  if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
    plannerEvents.forEach(e => {
      (Array.isArray(e.collaboratorIds) ? e.collaboratorIds : []).forEach(id => {
        if (id) usedIds.add(String(id).trim());
      });
      (Array.isArray(e.collaborators) ? e.collaborators : []).forEach(c => {
        if (c) usedLabels.add(String(c).trim().toLowerCase());
      });
    });
  }

  // 2. Manifest notes
  if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
    manifest.forEach(n => {
      (Array.isArray(n.topic_tags) ? n.topic_tags : []).forEach(t => {
        if (t) {
          usedIds.add(String(t).trim());
          usedLabels.add(String(t).trim().toLowerCase());
        }
      });
    });
  }

  // 3. Todos
  if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
    todosManifest.forEach(t => {
      if (t.assignee) {
        usedIds.add(String(t.assignee).trim());
        usedLabels.add(String(t.assignee).trim().toLowerCase());
      }
      if (t.delegatedTo) {
        usedIds.add(String(t.delegatedTo).trim());
        usedLabels.add(String(t.delegatedTo).trim().toLowerCase());
      }
    });
  }

  // 4. Teams & managers
  if (Array.isArray(colleaguesDb.teams)) {
    colleaguesDb.teams.forEach(team => {
      if (team.managerId) usedIds.add(String(team.managerId).trim());
    });
  }

  let modified = false;
  colleaguesDb.colleagues = colleaguesDb.colleagues.filter(col => {
    if (!col || !col.id) return false;
    // Preserve any colleague who has custom configured metadata (role, custom team, bio, email, avatar, etc.)
    const hasCustomMetadata = Boolean(
      (col.role && String(col.role).trim()) ||
      (col.teamId && String(col.teamId).trim() && col.teamId !== 'team-my-own-team') ||
      (col.email && String(col.email).trim()) ||
      (col.bio && String(col.bio).trim()) ||
      (col.managerId && String(col.managerId).trim()) ||
      (col.avatar && String(col.avatar).trim())
    );
    if (hasCustomMetadata) return true;

    const id = String(col.id).trim();
    const label = String(col.label || '').trim().toLowerCase();
    const isUsed = usedIds.has(id) || (label && usedLabels.has(label));
    if (!isUsed) {
      modified = true;
      return false;
    }
    return true;
  });

  if (modified) {
    reindexColleaguesDb();
    scheduleColleaguesDbSave();
  }
  return modified;
}
window.pruneUnusedAutoCreatedColleagues = pruneUnusedAutoCreatedColleagues;

function getPlannerCollaboratorLabelsByIds(ids) {
  return normalizePlannerCollaboratorIds(ids, { allowCreate: false })
    .map(id => getColleagueLabelById(id, ''))
    .filter(Boolean);
}

function getColleagueLabelById(id, fallback = '') {
  const cleanId = String(id || '').trim();
  if (!cleanId) return fallback;
  if (!colleaguesById || !(colleaguesById instanceof Map) || colleaguesById.size === 0) {
    reindexColleaguesDb();
  }
  return (colleaguesById.get(cleanId) || {}).label || fallback;
}

function resolveColleagueId(value, options = {}) {
  const allowCreate = options.allowCreate === true;
  const allowMe = options.allowMe !== false;
  const raw = String(value || '').trim();
  if (!raw) return allowMe ? 'me' : '';

  if (!colleaguesDb) {
    colleaguesDb = ensureColleaguesDbShape(null);
    reindexColleaguesDb();
  }

  if (raw === 'me') return allowMe ? 'me' : '';
  if (colleaguesById && colleaguesById.has(raw)) return raw;

  const key = raw.toLowerCase();
  const byLabel = colleaguesByNormLabel && colleaguesByNormLabel.get(key);
  if (byLabel) {
    if (byLabel.id === 'me' && !allowMe) return '';
    return byLabel.id;
  }

  // Legacy alias fallback: map historical names to canonical colleague labels.
  if (typeof getCollaboratorAliasMap === 'function') {
    const aliases = getCollaboratorAliasMap();
    const aliasTarget = normalizeColleagueLabel((aliases && aliases[key]) || '');
    if (aliasTarget) {
      const aliasRec = colleaguesByNormLabel && colleaguesByNormLabel.get(aliasTarget.toLowerCase());
      if (aliasRec) {
        if (aliasRec.id === 'me' && !allowMe) return '';
        return aliasRec.id;
      }
    }
  }

  if (allowMe && isUserCollaborator(raw)) return 'me';
  if (!allowCreate) return '';

  const label = normalizeColleagueLabel(raw);
  if (!label) return allowMe ? 'me' : '';
  const id = generateColleagueId(label);
  colleaguesDb.colleagues.push({ id, label });
  colleaguesDb.colleagues.sort((a, b) => a.label.localeCompare(b.label));
  reindexColleaguesDb();
  scheduleColleaguesDbSave();
  return id;
}

function buildCanonicalColleagueSet() {
  const canonicalByKey = new Map();
  const idRemap = new Map();
  const canonical = [];

  (Array.isArray(colleaguesDb?.colleagues) ? colleaguesDb.colleagues : []).forEach(item => {
    if (!item || typeof item !== 'object') return;
    const id = String(item.id || '').trim();
    const label = normalizeColleagueLabel(item.label || '');
    if (!id || !label || id === 'me') return;

    const key = normalizeCollaboratorKey(label);
    if (!key || key === 'me') {
      idRemap.set(id, 'me');
      return;
    }

    const existing = canonicalByKey.get(key);
    if (!existing) {
      const rec = { 
        id, 
        label, 
        teamId: item.teamId ? String(item.teamId).trim() : 'team-other-bucket' 
      };
      canonicalByKey.set(key, rec);
      canonical.push(rec);
      idRemap.set(id, id);
      return;
    }

    existing.label = pickPreferredColleagueLabel(existing.label, label);
    if (item.teamId && item.teamId !== 'team-other-bucket') {
      existing.teamId = String(item.teamId).trim();
    }
    idRemap.set(id, existing.id);
  });

  canonical.sort((a, b) => a.label.localeCompare(b.label));
  return { canonical, idRemap };
}

async function dedupeColleaguesWorkspaceData(options = {}) {
  const persist = options.persist !== false;
  if (!colleaguesDb || typeof colleaguesDb !== 'object') return false;

  const { canonical, idRemap } = buildCanonicalColleagueSet();
  const prevColleagues = Array.isArray(colleaguesDb.colleagues) ? colleaguesDb.colleagues : [];
  const dbChanged = prevColleagues.length !== canonical.length
    || prevColleagues.some((rec, idx) => !canonical[idx] || rec.id !== canonical[idx].id || rec.label !== canonical[idx].label || rec.teamId !== canonical[idx].teamId);

  colleaguesDb.colleagues = canonical;
  reindexColleaguesDb();

  let todosChanged = false;
  if (Array.isArray(todosManifest)) {
    todosManifest.forEach(todo => {
      if (!todo || typeof todo !== 'object') return;
      const currentOwnerId = resolveColleagueId(todo.ownerId || todo.owner || 'me', { allowCreate: false, allowMe: true }) || 'me';
      const mappedOwnerId = idRemap.get(currentOwnerId) || currentOwnerId || 'me';
      const ownerLabel = getColleagueLabelById(mappedOwnerId, mappedOwnerId === 'me' ? getDefaultMeLabel() : String(todo.owner || '').trim());
      if (todo.ownerId !== mappedOwnerId) {
        todo.ownerId = mappedOwnerId;
        todosChanged = true;
      }
      if (todo.owner !== ownerLabel) {
        todo.owner = ownerLabel;
        todosChanged = true;
      }
    });
  }

  let plannerChanged = false;
  if (Array.isArray(plannerEvents)) {
    plannerEvents.forEach(event => {
      if (!event || typeof event !== 'object') return;
      const sourceIds = [];
      if (Array.isArray(event.collaboratorIds)) sourceIds.push(...event.collaboratorIds);
      if (Array.isArray(event.collaborators)) {
        event.collaborators.forEach(name => {
          const id = resolveColleagueId(name, { allowCreate: false, allowMe: false });
          if (id) sourceIds.push(id);
        });
      }

      const nextIds = Array.from(new Set(sourceIds
        .map(id => String(id || '').trim())
        .filter(Boolean)
        .map(id => idRemap.get(id) || id)
        .filter(id => id !== 'me' && !!getColleagueLabelById(id, ''))));
      const nextNames = nextIds
        .map(id => getColleagueLabelById(id, ''))
        .filter(Boolean);

      const prevIds = Array.isArray(event.collaboratorIds) ? event.collaboratorIds : [];
      const prevNames = Array.isArray(event.collaborators) ? event.collaborators : [];
      if (prevIds.length !== nextIds.length || prevIds.some((id, idx) => id !== nextIds[idx])) {
        event.collaboratorIds = nextIds;
        plannerChanged = true;
      }
      if (prevNames.length !== nextNames.length || prevNames.some((name, idx) => name !== nextNames[idx])) {
        event.collaborators = nextNames;
        plannerChanged = true;
      }
    });
  }

  if (!persist) return dbChanged || todosChanged || plannerChanged;

  if (dbChanged || todosChanged || plannerChanged) {
    await saveColleaguesDb();
  }
  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }
  return dbChanged || todosChanged || plannerChanged;
}

async function saveColleaguesDb() {
  const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!isStorageReady) return;
  if (!colleaguesDb) {
    colleaguesDb = ensureColleaguesDbShape(null);
  }
  reindexColleaguesDb();
  await StorageAPI.writeColleagues(colleaguesDb);
  if (typeof broadcastSync === 'function') {
    broadcastSync({ type: 'COLLEAGUES_UPDATED' });
  }
}

function mergeLegacyCollaboratorsIntoDb() {
  return false;
}

async function loadColleaguesDb() {
  colleaguesLoadState = 'loading';
  const meLabel = getDefaultMeLabel();
  const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));

  if (!isStorageReady) {
    colleaguesDb = ensureColleaguesDbShape({ me: { id: 'me', label: meLabel } });
    reindexColleaguesDb();
    colleaguesLoadState = 'ready';
    return colleaguesDb;
  }

  let raw = null;
  try {
    if (await StorageAPI.hasColleagues()) {
      raw = await StorageAPI.readColleagues();
    }
  } catch (e) {
    console.warn('Could not read colleagues DB, rebuilding', e);
  }

  colleaguesDb = ensureColleaguesDbShape(raw);
  if (settings && typeof settings.username === 'string') {
    colleaguesDb.me.label = meLabel;
  }
  reindexColleaguesDb();
  const changed = mergeLegacyCollaboratorsIntoDb();
  if (!raw || changed) {
    await saveColleaguesDb();
  }
  colleaguesLoadState = 'ready';
  return colleaguesDb;
}

async function migrateCollaboratorReferencesToIds() {
  let todosChanged = false;
  let plannerChanged = false;

  if (Array.isArray(todosManifest)) {
    todosManifest.forEach(todo => {
      if (!todo || typeof todo !== 'object') return;
      const nextOwnerId = resolveColleagueId(todo.ownerId || todo.owner || 'me', { allowCreate: false, allowMe: true }) || 'me';
      const nextOwner = getColleagueLabelById(nextOwnerId, nextOwnerId === 'me' ? getDefaultMeLabel() : (todo.owner || ''));
      if (todo.ownerId !== nextOwnerId) {
        todo.ownerId = nextOwnerId;
        todosChanged = true;
      }
      if (todo.owner !== nextOwner) {
        todo.owner = nextOwner;
        todosChanged = true;
      }
    });
  }

  if (Array.isArray(plannerEvents)) {
    plannerEvents.forEach(event => {
      if (!event || typeof event !== 'object') return;
      const source = [];
      if (Array.isArray(event.collaboratorIds)) source.push(...event.collaboratorIds);
      if (Array.isArray(event.collaborators)) source.push(...event.collaborators);
      const nextIds = Array.from(new Set(source
        .map(value => resolveColleagueId(value, { allowCreate: false, allowMe: false }))
        .filter(Boolean)));
      const nextNames = nextIds
        .map(id => getColleagueLabelById(id, ''))
        .filter(Boolean);
      const prevIds = Array.isArray(event.collaboratorIds) ? event.collaboratorIds : [];
      const prevNames = Array.isArray(event.collaborators) ? event.collaborators : [];
      if (prevIds.length !== nextIds.length || prevIds.some((id, i) => id !== nextIds[i])) {
        event.collaboratorIds = nextIds;
        plannerChanged = true;
      }
      if (prevNames.length !== nextNames.length || prevNames.some((name, i) => name !== nextNames[i])) {
        event.collaborators = nextNames;
        plannerChanged = true;
      }
    });
  }

  if (todosChanged && typeof saveTodosManifest === 'function') {
    await saveTodosManifest();
  }
  if (plannerChanged && typeof savePlanner === 'function') {
    await savePlanner();
  }
  if (todosChanged || plannerChanged) {
    await saveColleaguesDb();
  }
}

async function ensureColleaguesWorkspaceReady() {
  await loadColleaguesDb();
  await dedupeColleaguesWorkspaceData();

  const isStorageReady = Boolean((typeof rootHandle !== 'undefined' && rootHandle) || (typeof StorageAPI !== 'undefined' && typeof StorageAPI.getStorageEngine === 'function' && StorageAPI.getStorageEngine() === 'firebase'));
  if (!isStorageReady) return;
  let hasMarker = false;
  try {
    hasMarker = await StorageAPI.hasColleaguesMigration();
  } catch (e) {
    hasMarker = false;
  }

  if (!hasMarker) {
    await migrateCollaboratorReferencesToIds();
    await dedupeColleaguesWorkspaceData();
    try {
      await StorageAPI.writeColleaguesMigration({ version: 1, doneAt: new Date().toISOString() });
    } catch (e) {
      console.warn('Could not persist colleagues migration marker', e);
    }
  }
}

function getAppSettingsRef() {
  let base = null;
  try {
    if (typeof settings !== 'undefined' && settings && typeof settings === 'object') {
      base = settings;
    }
  } catch (e) {
    // Ignore and fallback to window settings.
  }
  if (!base) {
    if (!window.settings || typeof window.settings !== 'object') window.settings = {};
    base = window.settings;
  }
  window.settings = base;
  return base;
}

function extractPlannerCollaborators(event) {
  if (!event || typeof event !== 'object') return [];
  const names = new Set();

  const addName = (value) => {
    if (!value) return;
    const clean = String(value).trim();
    if (!clean || isUserCollaborator(clean)) return;
    names.add(getCollaboratorDisplayName(clean));
  };

  if (Array.isArray(event.collaborators)) {
    event.collaborators.forEach(addName);
  } else if (typeof event.collaborators === 'string') {
    event.collaborators
      .split(/[;,/|]/)
      .map(x => x.trim())
      .forEach(addName);
  }

  if (names.size === 0 && event.type === 'sync' && typeof event.title === 'string' && /[;,/|]/.test(event.title)) {
    event.title
      .split(/[;,/|]/)
      .map(x => x.trim())
      .forEach(addName);
  }

  if (names.size === 0 && event.noteId && Array.isArray(manifest)) {
    const linkedNote = manifest.find(n => n && n.id === event.noteId);
    const isSyncNote = linkedNote && Array.isArray(linkedNote.group_tags)
      ? linkedNote.group_tags.some(g => (g || '').toLowerCase() === 'sync')
      : false;
    if (isSyncNote && Array.isArray(linkedNote.topic_tags)) {
      linkedNote.topic_tags.forEach(addName);
    }
  }

  return Array.from(names);
}

function comparePlannerEventsByStart(a, b) {
  return (a.date || '').localeCompare(b.date || '') || (a.startTime || '').localeCompare(b.startTime || '');
}

function getUpcomingCollaboratorPlannerEvents(name, options = {}) {
  const key = normalizeCollaboratorKey(name);
  if (!key) return [];
  const syncOnly = options.syncOnly === true;
  const todayStr = options.fromDate || formatLocalDateValue(new Date());
  if (!Array.isArray(plannerEvents)) return [];

  return plannerEvents
    .filter(e => {
      if (!e || !e.date || e.date < todayStr) return false;
      const isCollab = extractPlannerCollaborators(e).some(c => normalizeCollaboratorKey(c) === key);
      if (!isCollab) return false;
      if (syncOnly) return (e.type || '').toLowerCase() === 'sync';
      return true;
    })
    .sort(comparePlannerEventsByStart);
}

function getPlannerSeriesInfo(event) {
  if (!event || !event.recurrenceId || !Array.isArray(plannerEvents)) return null;
  const all = plannerEvents
    .filter(e => e && e.recurrenceId === event.recurrenceId)
    .sort(comparePlannerEventsByStart);
  if (all.length === 0) return null;

  const todayStr = formatLocalDateValue(new Date());
  const upcoming = all.filter(e => e.date >= todayStr);

  let cadence = '';
  if (all.length >= 2) {
    const d1 = new Date(`${all[0].date}T00:00:00`);
    const d2 = new Date(`${all[1].date}T00:00:00`);
    const dayDiff = Math.round((d2.getTime() - d1.getTime()) / (24 * 60 * 60 * 1000));
    if (dayDiff === 7) cadence = t('team.cadenceEveryWeek');
    else if (dayDiff === 14) cadence = t('team.cadenceEvery2Weeks');
    else if (dayDiff === 1) cadence = t('team.cadenceEveryDay');
    else if (dayDiff > 1) cadence = t('team.cadenceEveryNDays', { count: dayDiff });
  }

  return {
    upcomingCount: upcoming.length,
    totalCount: all.length,
    cadence
  };
}

function getPlannerEventLinkedNote(event) {
  if (!event || (typeof manifest === 'undefined' || !Array.isArray(manifest))) return null;
  if (typeof getPlannerEventLinkedNoteIds === 'function') {
    const ids = getPlannerEventLinkedNoteIds(event);
    if (!ids.length) return null;
    return manifest.find(n => n && ids.includes(n.id)) || null;
  }
  return manifest.find(n => n && n.id === event.noteId) || null;
}

function openNoteFromCollaborator(path, collaboratorName = '') {
  if (!path) return;
  window._collabReturnContext = {
    restore: true,
    collaboratorName: collaboratorName || '',
    collabView: activeCollabView || 'team'
  };
  openNoteOverlay(path);
}

function assignTaskToCollaborator(name, options = {}) {
  if (options.closeModalFirst) closeModal('modal-collab-details');
  if (typeof window.openNewTodoForOwner === 'function') {
    window.openNewTodoForOwner(name, { priority: 'Q1', focusTitle: true });
    return;
  }
  if (typeof showNewTodo === 'function') showNewTodo();
}

function getCollaboratorAliasMap() {
  const settingsRef = getAppSettingsRef();
  if (!settingsRef.collaboratorAliases || typeof settingsRef.collaboratorAliases !== 'object') {
    settingsRef.collaboratorAliases = {};
  }
  return settingsRef.collaboratorAliases;
}

function getCollaboratorLabelsMap() {
  const settingsRef = getAppSettingsRef();
  if (!settingsRef.collaboratorLabels || typeof settingsRef.collaboratorLabels !== 'object') {
    settingsRef.collaboratorLabels = {};
  }
  const labelsMap = settingsRef.collaboratorLabels;
  Object.keys(labelsMap).forEach(key => {
    if (!Array.isArray(labelsMap[key])) labelsMap[key] = [];
    labelsMap[key] = Array.from(new Set(labelsMap[key].map(v => String(v || '').trim()).filter(Boolean)));
  });
  return labelsMap;
}

function getCollaboratorLabels(name) {
  const key = normalizeCollaboratorKey(name);
  if (!key) return [];
  const labelsMap = getCollaboratorLabelsMap();
  return Array.isArray(labelsMap[key]) ? [...labelsMap[key]] : [];
}

function setCollaboratorLabels(name, labels) {
  const key = normalizeCollaboratorKey(name);
  if (!key) return false;
  const labelsMap = getCollaboratorLabelsMap();
  const clean = Array.from(new Set((Array.isArray(labels) ? labels : []).map(v => String(v || '').trim()).filter(Boolean)));
  const prev = Array.isArray(labelsMap[key]) ? labelsMap[key] : [];
  const changed = clean.length !== prev.length || clean.some((v, idx) => v !== prev[idx]);
  if (!changed) return false;
  labelsMap[key] = clean;
  saveCollaboratorSettings();
  return true;
}

function addCollaboratorLabel(name, label) {
  const next = getCollaboratorLabels(name);
  const clean = String(label || '').trim();
  if (!clean || next.includes(clean)) return false;
  next.push(clean);
  return setCollaboratorLabels(name, next);
}

function removeCollaboratorLabel(name, label) {
  const clean = String(label || '').trim();
  if (!clean) return false;
  const next = getCollaboratorLabels(name).filter(v => v !== clean);
  return setCollaboratorLabels(name, next);
}

function renameCollaboratorLabel(name, oldLabel, newLabel) {
  const oldClean = String(oldLabel || '').trim();
  const newClean = String(newLabel || '').trim();
  if (!oldClean || !newClean || oldClean === newClean) return false;
  const next = getCollaboratorLabels(name);
  const idx = next.indexOf(oldClean);
  if (idx === -1) return false;
  next[idx] = newClean;
  return setCollaboratorLabels(name, next);
}

function getCollaboratorRegistryState() {
  const settingsRef = getAppSettingsRef();
  const current = settingsRef.collaboratorRegistry;
  let touched = false;
  if (!current || typeof current !== 'object') {
    settingsRef.collaboratorRegistry = { keys: [], initialized: false };
    touched = true;
  }

  const registry = settingsRef.collaboratorRegistry;
  if (!Array.isArray(registry.keys)) {
    registry.keys = [];
    touched = true;
  }
  if (typeof registry.initialized !== 'boolean') {
    registry.initialized = false;
    touched = true;
  }

  const cleaned = Array.from(new Set(
    registry.keys
      .map(normalizeCollaboratorKey)
      .filter(key => key && !isUserCollaborator(key))
  ));
  if (cleaned.length !== registry.keys.length || cleaned.some((k, idx) => k !== registry.keys[idx])) {
    registry.keys = cleaned;
    touched = true;
  }

  if (touched) saveCollaboratorSettings();
  return registry;
}

function getCollaboratorRegistryKeySet() {
  return new Set(getCollaboratorRegistryState().keys);
}

function setCollaboratorRegistryKeys(keys, options = {}) {
  const persist = options.persist !== false;
  const registry = getCollaboratorRegistryState();
  const cleaned = Array.from(new Set(
    (Array.isArray(keys) ? keys : [])
      .map(normalizeCollaboratorKey)
      .filter(key => key && !isUserCollaborator(key))
  ));
  const changed = cleaned.length !== registry.keys.length || cleaned.some((k, idx) => k !== registry.keys[idx]);
  if (!changed) return false;
  registry.keys = cleaned;
  if (persist) saveCollaboratorSettings();
  return true;
}

function markCollaboratorRegistryInitialized(options = {}) {
  const persist = options.persist !== false;
  const registry = getCollaboratorRegistryState();
  if (registry.initialized) return false;
  registry.initialized = true;
  if (persist) saveCollaboratorSettings();
  return true;
}

function addCollaboratorsToRegistry(names, options = {}) {
  const persist = options.persist !== false;
  const registry = getCollaboratorRegistryState();
  const next = new Set(registry.keys);
  let changed = false;
  (Array.isArray(names) ? names : []).forEach(name => {
    const key = normalizeCollaboratorKey(name);
    if (!key || isUserCollaborator(key) || next.has(key)) return;
    next.add(key);
    changed = true;
  });
  if (!changed) return false;
  registry.keys = Array.from(next);
  if (persist) saveCollaboratorSettings();
  return true;
}

function collectCollaboratorBootstrapCandidates() {
  return [];
}

function ensureCollaboratorRegistryBootstrapped() {
  const registry = getCollaboratorRegistryState();
  if (registry.initialized && registry.keys.length > 0) {
    return registry;
  }

  const candidates = collectCollaboratorBootstrapCandidates();
  const merged = new Set(registry.keys);
  candidates.forEach(name => {
    const key = normalizeCollaboratorKey(name);
    if (!key || isUserCollaborator(key)) return;
    merged.add(key);
  });

  const changedKeys = setCollaboratorRegistryKeys(Array.from(merged), { persist: false });
  const changedInit = markCollaboratorRegistryInitialized({ persist: false });
  if (changedKeys || changedInit) saveCollaboratorSettings();
  return getCollaboratorRegistryState();
}

function normalizeCollaboratorHiddenAgainstRegistry(options = {}) {
  const persist = options.persist !== false;
  const registry = ensureCollaboratorRegistryBootstrapped();
  const allowed = new Set(registry.keys);
  const settingsRef = getAppSettingsRef();
  if (!Array.isArray(settingsRef.hiddenCollaborators)) {
    settingsRef.hiddenCollaborators = [];
    if (persist) saveCollaboratorSettings();
    return;
  }
  const clean = Array.from(new Set(
    settingsRef.hiddenCollaborators
      .map(normalizeCollaboratorKey)
      .filter(key => key && allowed.has(key))
  ));
  const changed = clean.length !== settingsRef.hiddenCollaborators.length
    || clean.some((k, idx) => k !== settingsRef.hiddenCollaborators[idx]);
  if (!changed) return;
  settingsRef.hiddenCollaborators = clean;
  if (persist) saveCollaboratorSettings();
}

function getCollaboratorHiddenSet() {
  normalizeCollaboratorHiddenAgainstRegistry({ persist: false });
  const settingsRef = getAppSettingsRef();
  if (!Array.isArray(settingsRef.hiddenCollaborators)) {
    settingsRef.hiddenCollaborators = [];
  }
  const clean = settingsRef.hiddenCollaborators
    .map(x => normalizeCollaboratorKey(x))
    .filter(Boolean);
  settingsRef.hiddenCollaborators = Array.from(new Set(clean));
  return new Set(settingsRef.hiddenCollaborators);
}

function saveCollaboratorSettings() {
  if (typeof saveLocalSettings === 'function') {
    saveLocalSettings();
  }
}

function getCollaboratorDisplayName(name) {
  const key = normalizeCollaboratorKey(name);
  if (!key) return '';
  const aliases = getCollaboratorAliasMap();
  if (aliases[key] && aliases[key].trim()) return aliases[key].trim();
  const raw = (name || '').trim();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function getAllKnownCollaboratorNames() {
  if (colleaguesDb && Array.isArray(colleaguesDb.colleagues)) {
    return colleaguesDb.colleagues
      .map(c => c.label)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  }
  const registry = ensureCollaboratorRegistryBootstrapped();
  return registry.keys
    .map(getCollaboratorDisplayName)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}

function isCollaboratorHidden(name) {
  return getCollaboratorHiddenSet().has(normalizeCollaboratorKey(name));
}

function setCollaboratorsHidden(names, hidden) {
  addCollaboratorsToRegistry(names, { persist: false });
  const hiddenSet = getCollaboratorHiddenSet();
  names.forEach(name => {
    const key = normalizeCollaboratorKey(name);
    if (!key || isUserCollaborator(name)) return;
    if (hidden) hiddenSet.add(key);
    else hiddenSet.delete(key);
  });
  const settingsRef = getAppSettingsRef();
  settingsRef.hiddenCollaborators = Array.from(hiddenSet).sort();
  saveCollaboratorSettings();
}

function getVisibleCollaboratorNames() {
  return getAllKnownCollaboratorNames().filter(name => !isCollaboratorHidden(name));
}

function hideCollaborator(name) {
  setCollaboratorsHidden([name], true);
}

function unhideCollaborator(name) {
  setCollaboratorsHidden([name], false);
}

function getTeamGroupsState() {
  const settingsRef = getAppSettingsRef();
  if (!settingsRef.teamGroups || typeof settingsRef.teamGroups !== 'object') {
    settingsRef.teamGroups = { groups: [] };
  }
  if (!Array.isArray(settingsRef.teamGroups.groups)) {
    settingsRef.teamGroups.groups = [];
  }

  const seenIds = new Set();
  const normalizedGroups = [];
  settingsRef.teamGroups.groups.forEach((raw, idx) => {
    const name = String(raw?.name || '').trim();
    if (!name) return;
    let id = String(raw?.id || '').trim();
    if (!id || seenIds.has(id)) {
      id = `team-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
    }
    seenIds.add(id);
    const members = Array.isArray(raw?.members)
      ? Array.from(new Set(raw.members.map(normalizeCollaboratorKey).filter(Boolean)))
      : [];
    normalizedGroups.push({
      id,
      name,
      hidden: !!raw?.hidden,
      members
    });
  });
  settingsRef.teamGroups.groups = normalizedGroups;
  return settingsRef.teamGroups;
}

function saveTeamGroupsState() {
  saveCollaboratorSettings();
}

function getTeamGroupById(groupId) {
  if (!groupId || groupId === '__all__') return null;
  const state = getTeamGroupsState();
  return state.groups.find(g => g.id === groupId) || null;
}

function normalizeTeamGroupsUiState() {
  const state = getTeamGroupsState();
  const exists = state.groups.some(g => g.id === activeTeamGroupTab && !g.hidden);
  if (activeTeamGroupTab !== '__all__' && !exists) {
    activeTeamGroupTab = '__all__';
  }
}

function createTeamGroup(name) {
  const cleanName = String(name || '').trim();
  if (!cleanName) return { ok: false, reason: 'empty' };
  const state = getTeamGroupsState();
  const key = cleanName.toLowerCase();
  const exists = state.groups.some(g => g.name.trim().toLowerCase() === key);
  if (exists) return { ok: false, reason: 'duplicate' };

  state.groups.push({
    id: `team-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: cleanName,
    hidden: false,
    members: []
  });
  saveTeamGroupsState();
  return { ok: true };
}

function renameTeamGroup(groupId, nextName) {
  const group = getTeamGroupById(groupId);
  if (!group) return { ok: false, reason: 'missing' };
  const cleanName = String(nextName || '').trim();
  if (!cleanName) return { ok: false, reason: 'empty' };
  const state = getTeamGroupsState();
  const key = cleanName.toLowerCase();
  const exists = state.groups.some(g => g.id !== groupId && g.name.trim().toLowerCase() === key);
  if (exists) return { ok: false, reason: 'duplicate' };
  group.name = cleanName;
  saveTeamGroupsState();
  return { ok: true };
}

function setTeamGroupHidden(groupId, hidden) {
  const group = getTeamGroupById(groupId);
  if (!group) return;
  group.hidden = !!hidden;
  saveTeamGroupsState();
  normalizeTeamGroupsUiState();
}

function deleteTeamGroup(groupId) {
  const state = getTeamGroupsState();
  const idx = state.groups.findIndex(g => g.id === groupId);
  if (idx === -1) return;
  state.groups.splice(idx, 1);
  saveTeamGroupsState();
  normalizeTeamGroupsUiState();
}

function moveTeamGroupBefore(sourceId, targetId) {
  if (!sourceId || !targetId || sourceId === targetId) return;
  const state = getTeamGroupsState();
  const sourceIdx = state.groups.findIndex(g => g.id === sourceId);
  const targetIdx = state.groups.findIndex(g => g.id === targetId);
  if (sourceIdx === -1 || targetIdx === -1) return;
  const [moved] = state.groups.splice(sourceIdx, 1);
  const nextTargetIdx = state.groups.findIndex(g => g.id === targetId);
  state.groups.splice(nextTargetIdx, 0, moved);
  saveTeamGroupsState();
}

function getCollaboratorGroupIds(name) {
  const state = getTeamGroupsState();
  const key = normalizeCollaboratorKey(name);
  if (!key) return [];
  return state.groups.filter(g => g.members.includes(key)).map(g => g.id);
}

function isCollaboratorInGroup(name, groupId) {
  const group = getTeamGroupById(groupId);
  if (!group) return false;
  return group.members.includes(normalizeCollaboratorKey(name));
}

function addCollaboratorToGroup(name, groupId) {
  const group = getTeamGroupById(groupId);
  if (!group) return false;
  const key = normalizeCollaboratorKey(name);
  if (!key) return false;
  addCollaboratorsToRegistry([name], { persist: false });
  if (group.members.includes(key)) return false;
  group.members.push(key);
  saveTeamGroupsState();
  return true;
}

function removeCollaboratorFromGroup(name, groupId) {
  const group = getTeamGroupById(groupId);
  if (!group) return false;
  const key = normalizeCollaboratorKey(name);
  const before = group.members.length;
  group.members = group.members.filter(k => k !== key);
  if (group.members.length === before) return false;
  saveTeamGroupsState();
  return true;
}

function removeCollaboratorFromAllGroups(name) {
  const key = normalizeCollaboratorKey(name);
  if (!key) return false;
  const state = getTeamGroupsState();
  let changed = false;
  state.groups.forEach(group => {
    const before = group.members.length;
    group.members = group.members.filter(k => k !== key);
    if (group.members.length !== before) changed = true;
  });
  if (changed) saveTeamGroupsState();
  return changed;
}

function getVisibleTeamGroups() {
  return getTeamGroupsState().groups.filter(g => !g.hidden);
}

function getCollaboratorsForActiveTeamGroup(sortedVisibleCollaborators) {
  if (activeTeamGroupTab === '__all__') return sortedVisibleCollaborators;
  const group = getTeamGroupById(activeTeamGroupTab);
  if (!group) return [];
  const set = new Set(group.members);
  return sortedVisibleCollaborators.filter(name => set.has(normalizeCollaboratorKey(name)));
}

let _activeContextMenuCloser = null;
function registerContextMenuCloser(closer) {
  if (_activeContextMenuCloser) {
    document.removeEventListener('click', _activeContextMenuCloser);
  }
  _activeContextMenuCloser = closer;
  if (closer) {
    document.addEventListener('click', closer);
  }
}

function onTeamGroupTabContextMenu(e, groupId) {
  e.preventDefault();
  const group = getTeamGroupById(groupId);
  if (!group) return;

  document.querySelectorAll('.note-card-context-menu, .label-nav-context-menu, .collab-card-context-menu').forEach(el => {
    if (el.id !== 'collab-card-context-menu') el.remove();
  });

  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.openContextMenu === 'function') {
    overlaysBridge.openContextMenu({
      anchorX: e.clientX ?? e.pageX ?? 0,
      anchorY: e.clientY ?? e.pageY ?? 0,
      items: [
        {
          kind: 'action',
          id: 'group-rename',
          label: t('team.renameGroup'),
          tooltip: t('team.renameGroup'),
          onSelect: () => {
            teamGroupInputMode = `rename:${group.id}`;
            teamGroupInputValue = group.name;
            renderTeamPanel();
          },
        },
        {
          kind: 'action',
          id: 'group-hide',
          label: t('team.hideGroup'),
          tooltip: t('team.hideGroup'),
          onSelect: () => {
            setTeamGroupHidden(group.id, true);
            renderTeamPanel();
          },
        },
        {
          kind: 'action',
          id: 'group-delete',
          label: t('team.deleteGroup'),
          tooltip: t('team.confirmDeleteGroup', { name: group.name }) || t('team.deleteGroup'),
          danger: true,
          onSelect: async () => {
            if (!await showConfirmDialog(t('team.confirmDeleteGroup', { name: group.name }), { isDanger: true })) return;
            deleteTeamGroup(group.id);
            renderTeamPanel();
          },
        },
      ],
    });
  }
}

function highlightTextMatch(text, query) {
  if (!text) return '';
  if (!query) return escH(text);
  const cleanQ = String(query).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!cleanQ) return escH(text);
  const regex = new RegExp(`(${cleanQ})`, 'gi');
  return escH(text).replace(regex, '<strong style="font-weight:700; color:var(--accent, #3b82f6); text-decoration:underline;">$1</strong>');
}

function getTeamBossInfo(team) {
  if (!team || !team.managerId) {
    return { id: '', label: '', hasBoss: false };
  }
  const managerId = team.managerId;
  if (managerId === 'me') {
    const meLabel = (colleaguesDb && colleaguesDb.me && colleaguesDb.me.label) ? colleaguesDb.me.label : 'Me';
    return { id: 'me', label: meLabel + ' (Me)', hasBoss: true };
  }
  const rec = colleaguesById ? colleaguesById.get(managerId) : null;
  const label = rec ? rec.label : managerId;
  return { id: managerId, label, hasBoss: true };
}

function createTeamCombobox(options = {}) {
  const currentTeamId = options.currentTeamId || 'team-other-bucket';
  const onSelect = typeof options.onSelect === 'function' ? options.onSelect : () => {};
  const allowCreate = options.allowCreate !== false;
  const onCreateTeam = typeof options.onCreateTeam === 'function' ? options.onCreateTeam : null;
  const inputId = options.inputId || ('team-combo-' + Math.random().toString(36).slice(2, 9));
  const placeholder = options.placeholder || t('team.selectTeamPlaceholder') || 'Select or search a team...';

  let selectedId = currentTeamId;
  let isOpen = false;
  let activeIndex = -1;

  const container = document.createElement('div');
  container.className = 'team-combobox-wrap';
  container.style.cssText = 'position:relative; width:100%; display:flex; flex-direction:column;';

  const inputRow = document.createElement('div');
  inputRow.style.cssText = 'display:flex; align-items:center; gap:6px; position:relative; width:100%;';

  const inputWrap = document.createElement('div');
  inputWrap.style.cssText = 'position:relative; flex:1; display:flex; align-items:center;';

  const teamIcon = document.createElement('span');
  teamIcon.style.cssText = 'position:absolute; left:10px; color:var(--text-muted); font-size:0.9rem; pointer-events:none; z-index:2;';
  teamIcon.textContent = '👥';
  inputWrap.appendChild(teamIcon);

  const input = document.createElement('input');
  input.type = 'text';
  input.id = inputId;
  input.className = 'dialog-input team-combobox-input';
  input.placeholder = placeholder;
  input.title = t('team.selectTeamTooltip') || 'Select a team for this colleague';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.style.cssText = 'width:100%; box-sizing:border-box; padding:8px 32px 8px 32px; background:var(--card-bg); color:var(--text); border:1px solid var(--card-border); border-radius:6px; font-size:0.88rem; outline:none; transition:border-color 0.15s ease, box-shadow 0.15s ease;';

  const getTeamName = (id) => {
    const tRec = (colleaguesDb && colleaguesDb.teams) ? colleaguesDb.teams.find(t => t.id === id) : null;
    return tRec ? getTeamDisplayName(tRec) : '';
  };

  input.value = getTeamName(selectedId);
  inputWrap.appendChild(input);

  const chevron = document.createElement('span');
  chevron.style.cssText = 'position:absolute; right:10px; color:var(--text-muted); font-size:0.75rem; cursor:pointer; user-select:none; z-index:2;';
  chevron.textContent = '▾';
  chevron.title = t('team.selectTeamTooltip') || 'Select team';
  chevron.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isOpen) closeDropdown();
    else { openDropdown(); input.focus(); }
  });
  inputWrap.appendChild(chevron);
  inputRow.appendChild(inputWrap);

  if (allowCreate && onCreateTeam) {
    const createBtn = document.createElement('button');
    createBtn.type = 'button';
    createBtn.className = 'btn btn-secondary';
    createBtn.textContent = '+';
    createBtn.style.cssText = 'padding:2px 10px; font-size:0.95rem; font-weight:bold; height:34px;';
    createBtn.title = t('team.createNewTeamTooltip') || t('team.newTeamNamePrompt') || 'Create new team';
    createBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      await onCreateTeam();
    });
    inputRow.appendChild(createBtn);
  }

  container.appendChild(inputRow);

  // Dropdown
  const dropdown = document.createElement('div');
  dropdown.className = 'team-combobox-dropdown';
  dropdown.style.cssText = 'position:absolute; top:calc(100% + 4px); left:0; right:0; max-height:220px; overflow-y:auto; background:var(--card-bg); border:1px solid var(--card-border); border-radius:8px; box-shadow:0 8px 24px rgba(0,0,0,0.18); z-index:3200; display:none; padding:4px 0;';
  container.appendChild(dropdown);

  let filteredTeams = [];

  function renderList(query = '') {
    dropdown.innerHTML = '';
    const cleanQ = query.trim().toLowerCase();
    const teams = (colleaguesDb && Array.isArray(colleaguesDb.teams)) ? colleaguesDb.teams : [];

    filteredTeams = teams.filter(t => {
      if (!cleanQ) return true;
      const tName = getTeamDisplayName(t).toLowerCase();
      const boss = getTeamBossInfo(t);
      const bName = boss.label.toLowerCase();
      return tName.includes(cleanQ) || bName.includes(cleanQ);
    });

    if (filteredTeams.length === 0) {
      const emptyItem = document.createElement('div');
      emptyItem.style.cssText = 'padding:12px; font-size:0.82rem; color:var(--text-muted); text-align:center; font-style:italic;';
      emptyItem.textContent = t('team.noMatchingTeams') || 'No matching teams found';
      dropdown.appendChild(emptyItem);
      return;
    }

    filteredTeams.forEach((tRec, idx) => {
      const itemEl = document.createElement('div');
      itemEl.className = 'team-combobox-item' + (tRec.id === selectedId ? ' selected' : '') + (idx === activeIndex ? ' active' : '');
      itemEl.style.cssText = `padding:8px 12px; cursor:pointer; display:flex; align-items:center; justify-content:space-between; gap:8px; border-bottom:1px solid rgba(0,0,0,0.04); ${tRec.id === selectedId ? 'background:rgba(var(--accent-rgb, 59, 130, 246), 0.1);' : ''}`;
      
      const leftCol = document.createElement('div');
      leftCol.style.cssText = 'display:flex; flex-direction:column; gap:2px; flex:1; min-width:0;';

      const nameRow = document.createElement('div');
      nameRow.style.cssText = 'display:flex; align-items:center; gap:6px;';
      
      const teamDisplayName = getTeamDisplayName(tRec);
      nameRow.innerHTML = `<span style="font-weight:600; font-size:0.85rem; color:var(--text);">${highlightTextMatch(teamDisplayName, cleanQ)}</span>`;
      leftCol.appendChild(nameRow);

      const boss = getTeamBossInfo(tRec);
      const bossRow = document.createElement('div');
      bossRow.style.cssText = 'font-size:0.75rem; color:var(--text-muted); display:flex; align-items:center; gap:4px;';
      if (boss.hasBoss) {
        bossRow.innerHTML = `<span>👑</span> <span>${escH(t('team.bossPrefix', { name: '' }) || 'Boss: ')}${highlightTextMatch(boss.label, cleanQ)}</span>`;
      } else {
        bossRow.innerHTML = `<span style="opacity:0.65; font-style:italic;">${escH(t('team.noLeaderAssigned') || 'No leader assigned')}</span>`;
      }
      leftCol.appendChild(bossRow);
      itemEl.appendChild(leftCol);

      if (tRec.id === selectedId) {
        const check = document.createElement('span');
        check.style.cssText = 'color:var(--accent, #3b82f6); font-weight:bold; font-size:0.9rem;';
        check.textContent = '✓';
        itemEl.appendChild(check);
      }

      itemEl.title = `${teamDisplayName} (${boss.hasBoss ? boss.label : (t('team.noLeaderAssigned') || 'No leader')})`;

      itemEl.addEventListener('mouseenter', () => {
        itemEl.style.background = 'var(--card-bg-alt, rgba(0,0,0,0.05))';
        activeIndex = idx;
      });
      itemEl.addEventListener('mouseleave', () => {
        itemEl.style.background = tRec.id === selectedId ? 'rgba(var(--accent-rgb, 59, 130, 246), 0.1)' : 'transparent';
      });

      itemEl.addEventListener('mousedown', (e) => {
        e.preventDefault();
        selectTeam(tRec);
      });

      dropdown.appendChild(itemEl);
    });
  }

  function selectTeam(tRec) {
    selectedId = tRec.id;
    input.value = getTeamDisplayName(tRec);
    closeDropdown();
    onSelect(tRec.id, tRec);
  }

  function openDropdown() {
    isOpen = true;
    activeIndex = -1;
    renderList(input.value);
    dropdown.style.display = 'block';
    chevron.textContent = '▴';
  }

  function closeDropdown() {
    isOpen = false;
    dropdown.style.display = 'none';
    chevron.textContent = '▾';
    input.value = getTeamName(selectedId);
  }

  input.addEventListener('focus', () => {
    openDropdown();
    input.select();
  });

  input.addEventListener('input', () => {
    if (!isOpen) {
      isOpen = true;
      dropdown.style.display = 'block';
      chevron.textContent = '▴';
    }
    activeIndex = 0;
    renderList(input.value);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) { openDropdown(); return; }
      activeIndex = Math.min(activeIndex + 1, filteredTeams.length - 1);
      updateActiveVisual();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) { openDropdown(); return; }
      activeIndex = Math.max(activeIndex - 1, 0);
      updateActiveVisual();
    } else if (e.key === 'Enter') {
      if (isOpen && activeIndex >= 0 && activeIndex < filteredTeams.length) {
        e.preventDefault();
        selectTeam(filteredTeams[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  });

  function updateActiveVisual() {
    const items = dropdown.querySelectorAll('.team-combobox-item');
    items.forEach((it, i) => {
      if (i === activeIndex) {
        it.style.background = 'var(--card-bg-alt, rgba(0,0,0,0.05))';
        it.scrollIntoView({ block: 'nearest' });
      } else {
        const isSel = filteredTeams[i] && filteredTeams[i].id === selectedId;
        it.style.background = isSel ? 'rgba(var(--accent-rgb, 59, 130, 246), 0.1)' : 'transparent';
      }
    });
  }

  const onDocClick = (e) => {
    if (!container.contains(e.target)) {
      if (isOpen) closeDropdown();
    }
  };
  document.addEventListener('pointerdown', onDocClick);

  container.setValue = (id) => {
    selectedId = id;
    input.value = getTeamName(id);
  };
  container.getValue = () => selectedId;
  container.destroy = () => {
    document.removeEventListener('pointerdown', onDocClick);
  };

  return container;
}
window.createTeamCombobox = createTeamCombobox;

function _getTeamAssignPreviewInfo(teamId) {
  const team = colleaguesDb.teams.find(t => t.id === teamId);
  const teamName = team ? getTeamDisplayName(team) : '';
  const boss = getTeamBossInfo(team);
  const memberCount = (teamId === 'team-other-bucket' || !teamId)
    ? colleaguesDb.colleagues.filter(c => c.teamId === 'team-other-bucket' || !c.teamId).length
    : (colleaguesDb.colleagues.filter(c => c.teamId === teamId).length + (colleaguesDb.me.teamId === teamId ? 1 : 0));
  return { teamName, memberCount, bossLabel: boss.label, hasBoss: !!boss.hasBoss };
}

async function _applyTeamAssignment(targetId, newTeamId) {
  if (targetId === 'me') {
    colleaguesDb.me.teamId = newTeamId;
  } else {
    const colRecord = colleaguesDb.colleagues.find(c => c.id === targetId);
    if (colRecord) colRecord.teamId = newTeamId;
  }

  if (newTeamId === 'team-other-bucket') {
    colleaguesDb.teams.forEach(t => {
      if (t.managerId === targetId) t.managerId = '';
    });
  }

  await saveColleaguesDb();
  reindexColleaguesDb();
  if (typeof renderTeamPanel === 'function') renderTeamPanel();
  if (typeof renderBoard === 'function') renderBoard();
}

function _mountTeamAssignCombobox(mountEl, currentTeamId, onTeamSelected) {
  const combobox = createTeamCombobox({
    currentTeamId,
    allowCreate: true,
    onCreateTeam: async () => {
      const teamName = await showPromptDialog(t('team.newTeamNamePrompt') || "Nom de la nouvelle équipe / New team name:");
      if (!teamName || !teamName.trim()) return;

      const newTeam = { id: 'team-' + Date.now(), name: teamName.trim(), managerId: '' };
      colleaguesDb.teams.push(newTeam);
      await saveColleaguesDb();
      reindexColleaguesDb();
      combobox.setValue(newTeam.id);
      if (typeof onTeamSelected === 'function') onTeamSelected(newTeam.id);
    },
    onSelect: (newId) => {
      if (typeof onTeamSelected === 'function') onTeamSelected(newId);
    }
  });
  if (mountEl) {
    mountEl.innerHTML = '';
    mountEl.appendChild(combobox);
  }
  return combobox;
}

function showTeamAssignDialog(colleagueName) {
  return new Promise(async (resolve) => {
    const cleanName = colleagueName.trim();
    if (!colleaguesDb) {
      colleaguesDb = ensureColleaguesDbShape(null);
      reindexColleaguesDb();
    }
    const targetId = (cleanName.toLowerCase() === (colleaguesDb.me.label || '').toLowerCase() || cleanName.toLowerCase() === 'me') 
      ? 'me' 
      : (colleaguesDb.colleagues.find(c => c.label.toLowerCase() === cleanName.toLowerCase())?.id || '');
    if (!targetId) {
      resolve(false);
      return;
    }
    const rec = colleaguesById.get(targetId);
    let currentTeamId = rec ? rec.teamId : (targetId === 'me' ? (colleaguesDb.me.teamId || 'team-my-own-team') : 'team-other-bucket');
    const color = colorForGroup(cleanName);

    const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
    if (overlaysBridge && typeof overlaysBridge.openTeamAssignModal === 'function') {
      let settled = false;
      const settle = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      overlaysBridge.openTeamAssignModal({
        cleanName,
        initials: cleanName.slice(0, 2).toUpperCase(),
        colorBg: color.bg,
        colorText: color.text,
        currentTeamName: getTeamDisplayName(currentTeamId) || t('team.otherColleagues') || 'Other',
        initialTeamId: currentTeamId,
        getPreview: (teamId) => _getTeamAssignPreviewInfo(teamId),
        onMountCombobox: (el, onTeamSelected) => {
          const combo = _mountTeamAssignCombobox(el, currentTeamId, onTeamSelected);
          return () => combo.destroy();
        },
        onSave: async (selectedTeamId) => {
          await _applyTeamAssignment(targetId, selectedTeamId);
          settle(true);
          return true;
        },
        onCancel: () => settle(false),
      });
      return;
    }
    resolve(false);
  });
}

function _buildCollaboratorCardContextActions(name) {
  const visibleGroups = getVisibleTeamGroups();
  const deleteViewOnlyAction = async () => {
    const targetId = resolveColleagueId(name, { allowCreate: false, allowMe: false });
    const rec = targetId ? colleaguesById.get(targetId) : null;

    removeCollaboratorFromAllGroups(name);
    hideCollaborator(name);

    if (rec && rec.teamId && rec.teamId !== 'team-other-bucket') {
      rec.teamId = 'team-other-bucket';
      await saveColleaguesDb();
      reindexColleaguesDb();
      renderTeamPanel();
      if (typeof renderBoard === 'function') renderBoard();
      toast(t('team.removedFromTeamsToast', { name }) || `Removed ${name} from teams.`);
    } else {
      await window.deleteColleagueEntirelyGlobal(name);
    }
  };

  return { visibleGroups, deleteViewOnlyAction };
}

function onCollaboratorCardContextMenu(e, name) {
  try {
    e.preventDefault();
    document.querySelectorAll('.note-card-context-menu, .label-nav-context-menu, .collab-card-context-menu').forEach(el => {
      if (el.id !== 'collab-card-context-menu') el.remove();
    });

    const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
    if (!overlaysBridge || typeof overlaysBridge.openContextMenu !== 'function') return;

    const { visibleGroups, deleteViewOnlyAction } = _buildCollaboratorCardContextActions(name);

    const items = [
      {
        kind: 'action',
        id: 'collab-rename',
        label: t('team.renameCollaborator'),
        tooltip: t('team.renameCollaboratorPrompt', { name }) || t('team.renameCollaborator'),
        onSelect: async () => { await window.renameCollaboratorGlobal(name); },
      },
      {
        kind: 'action',
        id: 'collab-merge',
        label: t('team.mergeColleague') || 'Merge colleague...',
        tooltip: t('team.mergeColleagueTooltip') || t('team.mergeColleague') || 'Merge colleague',
        onSelect: async () => { await window.mergeColleagueGlobal(name); },
      },
      {
        kind: 'action',
        id: 'collab-assign-team',
        label: t('team.assignToTeamAction') || 'Assign to team...',
        tooltip: t('team.assignToTeamTitle', { name }) || t('team.assignToTeamAction') || 'Assign to team',
        onSelect: async () => { await showTeamAssignDialog(name); },
      },
      isCollaboratorHidden(name)
        ? {
            kind: 'action',
            id: 'collab-unhide',
            label: t('team.unhideCollaborator'),
            tooltip: t('team.unhideCollaborator'),
            onSelect: () => {
              unhideCollaborator(name);
              renderTeamPanel();
            },
          }
        : {
            kind: 'action',
            id: 'collab-hide',
            label: t('team.hideCollaborator'),
            tooltip: t('team.hideCollaborator'),
            onSelect: () => {
              hideCollaborator(name);
              toast(t('team.hiddenCollaboratorToast', { name }));
              renderTeamPanel();
            },
          },
      {
        kind: 'action',
        id: 'collab-remove-view',
        label: t('team.deleteCollaboratorViewOnly'),
        tooltip: t('team.confirmDeleteCollaboratorsViewOnly') || t('team.deleteCollaboratorViewOnly'),
        danger: true,
        onSelect: deleteViewOnlyAction,
      },
      {
        kind: 'action',
        id: 'collab-delete-entirely',
        label: t('team.deleteColleagueEntirely') || 'Delete colleague entirely',
        tooltip: t('team.deleteColleagueEntirelyConfirm', { name }) || t('team.deleteColleagueEntirely'),
        danger: true,
        onSelect: async () => {
          await window.deleteColleagueEntirelyGlobal(name);
        },
      },
    ];

    if (visibleGroups.length > 0) {
      items.push({ kind: 'separator', id: 'collab-groups-sep' });
      items.push({ kind: 'label', id: 'collab-groups-label', text: t('team.addToGroup') });
      visibleGroups.forEach(group => {
        const inGroup = isCollaboratorInGroup(name, group.id);
        items.push({
          kind: 'action',
          id: `collab-group-${group.id}`,
          label: group.name,
          tooltip: t('team.addToGroup'),
          checked: inGroup,
          onSelect: () => {
            if (!inGroup) addCollaboratorToGroup(name, group.id);
            renderTeamPanel();
          },
        });
      });
    }

    if (activeTeamGroupTab !== '__all__' && isCollaboratorInGroup(name, activeTeamGroupTab)) {
      items.push({
        kind: 'action',
        id: 'collab-remove-current-group',
        label: t('team.removeFromCurrentGroup'),
        tooltip: t('team.removeFromCurrentGroup'),
        onSelect: () => {
          removeCollaboratorFromGroup(name, activeTeamGroupTab);
          renderTeamPanel();
        },
      });
    }

    overlaysBridge.openContextMenu({
      anchorX: e.clientX ?? e.pageX ?? 0,
      anchorY: e.clientY ?? e.pageY ?? 0,
      items,
    });
  } catch (err) {
    console.warn('Collaborator context menu failed', err);
  }
}

// Re-index all notes when mounting a folder, using cached results where possible
async function indexCollaborativeData({ maxAgeDays = null } = {}) {
  const currentPaths = new Set(manifest.map(n => n.path));
  
  // Clean cache of deleted files
  for (const path in collaborativeDataCache) {
    if (!currentPaths.has(path)) {
      delete collaborativeDataCache[path];
    }
  }

  const cutoffMs = maxAgeDays && Number(maxAgeDays) > 0
    ? Date.now() - Number(maxAgeDays) * 24 * 60 * 60 * 1000
    : null;
  
  // Filter entries that actually need indexing
  const entriesToProcess = manifest.filter(entry => {
    if (!entry.path) return false;
    if (cutoffMs !== null) {
      const tsVal = entry.updatedAt || entry.modified || entry.date || entry.created;
      const ms = tsVal ? (typeof tsVal === 'number' ? tsVal : Date.parse(String(tsVal))) : NaN;
      if (!Number.isNaN(ms) && ms < cutoffMs) return false;
    }
    const cached = collaborativeDataCache[entry.path];
    if (cached && cached.modified === entry.modified) {
      return false;
    }
    return true;
  });

  // Concurrent batches of 50
  const batchSize = 50;
  for (let i = 0; i < entriesToProcess.length; i += batchSize) {
    const batch = entriesToProcess.slice(i, i + batchSize);
    await Promise.all(batch.map(async (entry) => {
      try {
        if (await StorageAPI.hasNoteContent(entry.path)) {
          const html = await StorageAPI.readNoteContent(entry.path);
          const parsed = parseNoteContentForCollab(html, entry.path);
          collaborativeDataCache[entry.path] = {
            modified: entry.modified || '',
            ...parsed
          };
        }
      } catch (e) {
        if (e?.name !== 'NotFoundError') {
          console.warn('Could not index collaborative data for', entry.path, e);
        }
      }
    }));
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  
  rebuildCollaborativeAggregates();
}

// Re-index a single note when saved/modified
async function updateNoteInCollabIndex(notePath) {
  try {
    const entry = getNoteByPath(notePath);
    if (!entry) return;
    
    if (await StorageAPI.hasNoteContent(notePath)) {
      const html = await StorageAPI.readNoteContent(notePath);
      const parsed = parseNoteContentForCollab(html, notePath);
      collaborativeDataCache[notePath] = {
        modified: entry.modified || new Date().toISOString(),
        ...parsed
      };
      
      rebuildCollaborativeAggregates();
      
      if (activeTab === 'team') {
        renderTeamPanel();
      }
    }
  } catch (e) {
    console.warn('Failed to update note in collab index', notePath, e);
  }
}

// Parse helper to extract @mentions, !decisions and To-do -> @delegations
function normalizeDecisionText(rawText) {
  if (!rawText) return '';
  let text = String(rawText);

  text = text.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  text = text.replace(/\((?:reference|r[ée]f[ée]rence|supersedes|remplace)\s*:\s*"[^"]*"\)\s*$/i, '');

  text = text
    .replace(/^[\s*\-\+\d\.)\]]+/, '')
    .replace(/^"+|"+$/g, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

function isMeaningfulDecisionText(text) {
  if (!text) return false;
  if (text.length < 4) return false;
  if (!/[A-Za-zÀ-ÿ0-9]/.test(text)) return false;
  const punctuationNoise = text.replace(/[A-Za-zÀ-ÿ0-9\s]/g, '');
  if (punctuationNoise.length > 0 && punctuationNoise.length >= text.length * 0.6) return false;
  return true;
}

function isValidMentionPrefix(line, atIndex) {
  if (atIndex <= 0) return true;
  const prev = line[atIndex - 1] || '';
  return /\s|[\(\[\{<>'"`]/.test(prev) || prev === '>';
}

function parseMentionAt(line, atIndex) {
  if (!line || atIndex < 0 || atIndex >= line.length || line[atIndex] !== '@') return null;
  if (!isValidMentionPrefix(line, atIndex)) return null;

  const tail = line.slice(atIndex + 1);
  if (tail.startsWith('"')) {
    const closeIdx = tail.indexOf('"', 1);
    if (closeIdx <= 1) return null;
    const quoted = tail.slice(1, closeIdx).trim();
    if (!quoted) return null;
    const nextChar = tail[closeIdx + 1] || '';
    if (nextChar && !/[\s,;:!?\)\]\}]/.test(nextChar)) return null;
    return {
      collaborator: quoted,
      start: atIndex,
      end: atIndex + 1 + closeIdx + 1
    };
  }

  const basic = tail.match(/^([a-zA-ZÀ-ÿ0-9_-]+)/);
  if (!basic) return null;
  const nextChar = tail[basic[1].length] || '';
  if (nextChar && !/[\s,;:!?\)\]\}]/.test(nextChar)) return null;
  if (nextChar === '.' && /[a-zA-Z0-9]/.test(tail[basic[1].length + 1] || '')) return null;
  return {
    collaborator: basic[1],
    start: atIndex,
    end: atIndex + 1 + basic[1].length
  };
}

function extractCollaboratorsFromEditorMarkdown(markdown) {
  const text = String(markdown || '');
  const names = [];
  let scanIdx = 0;
  while (scanIdx < text.length) {
    const atIdx = text.indexOf('@', scanIdx);
    if (atIdx === -1) break;
    const mention = parseMentionAt(text, atIdx);
    if (!mention) {
      scanIdx = atIdx + 1;
      continue;
    }
    scanIdx = mention.end;
    names.push(mention.collaborator);
  }
  return Array.from(new Set(names.map(normalizeCollaboratorKey).filter(Boolean))).map(getCollaboratorDisplayName);
}

window.registerCollaboratorsFromNoteHTML = function(html) {
  return false;
};

// Legacy alias (kept for any remaining callers)
window.registerCollaboratorsFromEditedMarkdown = function(markdown) {
  return false;
};

function parseNoteContentForCollab(html, path) {
  const parsed = parseNoteHTML(html);
  const doc = new DOMParser().parseFromString(`<div>${parsed.mainHTML || ''}</div>`, 'text/html');

  const decisions = [];
  const mentions = [];
  const delegations = [];

  // 1. Decisions
  doc.querySelectorAll('.note-decision-wrapper').forEach(el => {
    const status = (el.getAttribute('data-decision-status') || 'active').trim().toLowerCase();
    const textEl = el.querySelector('.note-decision-text');
    const rawText = (textEl ? textEl.textContent : (el.getAttribute('data-decision-text') || el.textContent || '')).trim();
    const text = normalizeDecisionText(rawText);
    if (isMeaningfulDecisionText(text)) {
      decisions.push({ text, status, isLinked: false });
    }
  });

  // 2. Delegations
  doc.querySelectorAll('.pill-delegation').forEach(el => {
    const colId = el.getAttribute('data-colleague-id') || '';
    let col = '';
    if (colId && typeof getColleagueLabelById === 'function') {
      col = getColleagueLabelById(colId);
    }
    if (!col) {
      const rawCol = el.getAttribute('data-owner') || el.getAttribute('data-colleague-label') || el.textContent.replace(/^⏳\s*Delegated to\s*/i, '').trim();
      const cleanCol = String(rawCol || '').replace(/^@/, '').trim();
      if (cleanCol && typeof resolveColleagueId === 'function') {
        const resolvedId = resolveColleagueId(cleanCol, { allowCreate: false, allowMe: false });
        if (resolvedId && typeof getColleagueLabelById === 'function') {
          col = getColleagueLabelById(resolvedId);
        }
      }
      if (!col) col = cleanCol;
    }
    if (!col) return;
    const parentText = (el.parentElement?.textContent || '').replace(el.textContent, '').trim();
    const isDone = el.closest('.note-todo-done') != null;
    const isWip = el.closest('[data-todo-status="WIP"]') != null;
    const status = isDone ? 'Done' : (isWip ? 'WIP' : 'Pending');
    delegations.push({ collaborator: col, colleagueId: colId, text: parentText || (typeof t === 'function' ? t('team.taskFallback') : 'Task'), status });
  });

  // 3. Mentions (excluding already-captured delegations)
  const delegationEls = new Set(doc.querySelectorAll('.pill-delegation'));
  doc.querySelectorAll('.pill-mention').forEach(el => {
    if (delegationEls.has(el)) return;
    const colId = el.getAttribute('data-colleague-id') || '';
    let col = '';
    if (colId && typeof getColleagueLabelById === 'function') {
      col = getColleagueLabelById(colId);
    }
    if (!col) {
      const rawCol = el.getAttribute('data-colleague-label') || el.textContent.replace(/^@/, '').trim();
      const cleanCol = String(rawCol || '').replace(/^@/, '').trim();
      if (cleanCol && typeof resolveColleagueId === 'function') {
        const resolvedId = resolveColleagueId(cleanCol, { allowCreate: false, allowMe: false });
        if (resolvedId && typeof getColleagueLabelById === 'function') {
          col = getColleagueLabelById(resolvedId);
        }
      }
      if (!col) col = cleanCol;
    }
    if (!col) return;
    const text = (el.parentElement?.textContent || '').replace(el.textContent, '').trim();
    if (text) mentions.push({ collaborator: col, colleagueId: colId, text });
  });

  return { decisions, mentions, delegations };
}

// Rebuild aggregates after changes
function rebuildCollaborativeAggregates() {
  collaboratorsMap = {};
  decisionsList = [];
  const discoveredCollaborators = new Set();

  const trackDiscoveredCollaborator = (name) => {
    const key = normalizeCollaboratorKey(name);
    if (!key || isUserCollaborator(key)) return;
    discoveredCollaborators.add(key);
  };

  const metadataDecisionCoverage = (typeof hasMetadataDecisionCoverage === 'function')
    ? hasMetadataDecisionCoverage()
    : false;
  if (metadataDecisionCoverage && typeof getAllMetadataDecisionEntries === 'function') {
    decisionsList = getAllMetadataDecisionEntries();
  }
  
  // Helper to get or create collaborator
  const getCol = name => {
    const cleanName = getCollaboratorDisplayName(name);
    if (!collaboratorsMap[cleanName]) {
      collaboratorsMap[cleanName] = { agenda: [], delegations: [] };
    }
    return collaboratorsMap[cleanName];
  };

  for (const [path, entry] of Object.entries(collaborativeDataCache)) {
    const note = getNoteByPath(path);
    if (!note) continue;
    
    const noteId = note.id || '';
    const noteTitle = note.title || path.split('/').pop().replace('.html', '');
    const noteDate = note.date || '';
    
    // Process Decisions (fallback path when metadata decisions are not ready yet)
    if (!metadataDecisionCoverage) {
      for (const d of entry.decisions || []) {
        decisionsList.push({
          text: d.text,
          status: d.status || 'active',
          isLinked: !!d.isLinked,
          noteId,
          noteTitle,
          notePath: path,
          date: noteDate,
          major_topic_tags: note.major_topic_tags || [],
          topic_tags: note.topic_tags || []
        });
      }
    }
    
    // Process Mentions (Agenda items)
    for (const m of entry.mentions || []) {
      if (isUserCollaborator(m.collaborator)) continue;
      const col = getCol(m.collaborator);
      col.agenda.push({
        text: m.text,
        noteId,
        noteTitle,
        notePath: path
      });
    }
    
    // Process Delegations
    for (const d of entry.delegations || []) {
      if (isUserCollaborator(d.collaborator)) continue;
      const col = getCol(d.collaborator);
      
      const matchedTodo = (typeof todosManifest !== 'undefined') ? todosManifest.find(t => 
        (t.title || '').trim().toLowerCase() === d.text.trim().toLowerCase() &&
        isSameCollaborator(t.owner, d.collaborator)
      ) : null;

      col.delegations.push({
        text: d.text,
        status: d.status,
        noteId,
        noteTitle,
        notePath: path,
        todoId: matchedTodo ? matchedTodo.id : ''
      });
    }
  }

  // Process global todosManifest for delegations
  if (typeof todosManifest !== 'undefined') {
    for (const todo of todosManifest) {
      if (!todo.owner) continue;
      const ownerClean = todo.owner.trim();
      if (isUserCollaborator(ownerClean)) continue;
      trackDiscoveredCollaborator(ownerClean);
      
      const col = getCol(ownerClean);
      const status = (todo.priority === 'Done') ? 'Done' : (isTodoWip(todo) ? 'WIP' : 'Pending');
      
      const existing = col.delegations.find(d => d.text.trim().toLowerCase() === (todo.title || '').trim().toLowerCase());
      if (existing) {
        if (!existing.todoId) existing.todoId = todo.id;
      } else {
        const linkedNote = todo.noteId ? getNoteById(todo.noteId) : null;
        col.delegations.push({
          text: todo.title || t('team.taskFallback'),
          status: status,
          noteId: todo.noteId || '',
          noteTitle: linkedNote ? linkedNote.title : (todo.noteId ? todo.noteId : t('team.boardTaskLabel')),
          notePath: linkedNote ? linkedNote.path : '',
          todoId: todo.id
        });
      }
    }
  }

  if (Array.isArray(plannerEvents)) {
    plannerEvents.forEach(event => {
      extractPlannerCollaborators(event).forEach(trackDiscoveredCollaborator);
    });
  }

  ensureCollaboratorRegistryBootstrapped();
}

// ─── Team Tab UI Renderers ──────────────────────────────────────────────────

/**
 * Evaluates whether a given note meets the selection of tags (mapped tags & rules) for a workstream.
 * @param {Object} note - The note object or metadata snippet containing tags & title.
 * @param {string} [topicName] - Target workstream topic name. Defaults to selectedRegistryProject.
 * @returns {boolean} True if the note matches the selection of tags for the workstream.
 */
function doesNoteMatchWorkstreamTags(note, topicName) {
  if (!note || typeof note !== 'object') return false;

  const targetTopic = topicName || (typeof selectedRegistryProject !== 'undefined' ? selectedRegistryProject : '');

  // If viewing all projects or no specific workstream context exists, default to true
  if (!targetTopic || (typeof REGISTRY_ALL_PROJECTS_KEY !== 'undefined' && targetTopic === REGISTRY_ALL_PROJECTS_KEY)) {
    return true;
  }

  const clean = s => String(s || '').trim().toLowerCase();
  const cleanTopicName = clean(targetTopic);

  const noteMajors = (note.major_topic_tags || []).map(clean).filter(Boolean);
  const noteGroups = (note.group_tags || []).map(clean).filter(Boolean);
  const noteTopics = (note.topic_tags || []).map(clean).filter(Boolean);
  const noteExtras = (note.extra_tags || []).map(clean).filter(Boolean);
  const noteTitle = clean(note.title);

  let memory = null;
  if (typeof getMajorTopicMemorySync === 'function') {
    memory = getMajorTopicMemorySync(targetTopic);
  }

  const mapped = memory?.mappedTags || {
    major_topic_tags: [targetTopic],
    group_tags: [],
    topic_tags: [],
    tagGroups: []
  };

  const assignedMajors = Array.from(new Set([cleanTopicName, ...(mapped.major_topic_tags || []).map(clean)])).filter(Boolean);
  const assignedGroups = (mapped.group_tags || []).map(clean).filter(Boolean);
  const assignedTopics = (mapped.topic_tags || []).map(clean).filter(Boolean);
  const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];

  // 1. Check tagGroups rule matches
  if (typeof matchTagsToWorkstreamSelectionGroups === 'function') {
    const matchRes = matchTagsToWorkstreamSelectionGroups({ group_tags: noteGroups, major_topic_tags: noteMajors, topic_tags: noteTopics }, tagGroups);
    if (matchRes.matched) return true;
  } else if (tagGroups.length > 0) {
    const hasTagGroupMatch = tagGroups.some(tg => {
      if (!tg) return false;
      const g = clean(tg.group);
      const m = clean(tg.major);
      const t = clean(tg.topic);
      if (!g && !m && !t) return false;
      const matchG = !g || g === '*' || noteGroups.includes(g);
      const matchM = !m || m === '*' || noteMajors.includes(m);
      const matchT = !t || t === '*' || noteTopics.includes(t);
      return matchG && matchM && matchT;
    });
    if (hasTagGroupMatch) return true;
  }

  // 2. Check direct tag overlaps
  if (noteMajors.some(m => assignedMajors.includes(m))) return true;
  if (noteGroups.some(g => assignedGroups.includes(g))) return true;
  if (noteTopics.some(t => assignedTopics.includes(t))) return true;

  // 3. Check note title match
  if (cleanTopicName && noteTitle.includes(cleanTopicName)) return true;

  return false;
}
window.doesNoteMatchWorkstreamTags = doesNoteMatchWorkstreamTags;

/**
 * Formats a tag selection rule/group into a concise human-readable string.
 * @param {Object} rule - { group, major, topic }
 * @returns {string} e.g. "Calls / Leo", "Calls", or "All matching"
 */
function formatTagGroupSummary(rule) {
  if (!rule || typeof rule !== 'object') return '';
  const parts = [];
  if (rule.group && rule.group !== '*') parts.push(String(rule.group).trim());
  if (rule.major && rule.major !== '*') parts.push(String(rule.major).trim());
  if (rule.topic && rule.topic !== '*') parts.push(String(rule.topic).trim());
  if (parts.length === 0) {
    return (typeof t === 'function' && t('workstream.allMatching')) || 'All matching';
  }
  return parts.join(' / ');
}
window.formatTagGroupSummary = formatTagGroupSummary;

/**
 * Detects relationships (part_of, contains, matches) between a tag group rule and other workstreams.
 * @param {Object} rule - { group, major, topic }
 * @param {string} [currentWorkstreamName] - Current workstream name to avoid comparing against self.
 * @returns {Array<{ type: string, workstream: string, otherRule: Object, summary: string }>}
 */
function detectTagGroupHierarchy(rule, currentWorkstreamName = '') {
  if (!rule || typeof rule !== 'object') return [];
  const clean = s => String(s || '').trim().toLowerCase();
  const curG = clean(rule.group);
  const curM = clean(rule.major);
  const curT = clean(rule.topic);

  // If rule is unconfigured/empty, do not compute hierarchy
  if (!curG && !curM && !curT) return [];

  const curTopicName = clean(currentWorkstreamName);

  // Gather list of workstream topics from cache, index, or catalog
  const topicsList = [];
  if (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache && Array.isArray(_topicMemoriesIndexCache.topics)) {
    _topicMemoriesIndexCache.topics.forEach(t => topicsList.push(t));
  } else if (typeof _topicMemoryFileCache !== 'undefined' && _topicMemoryFileCache instanceof Map) {
    _topicMemoryFileCache.forEach(v => topicsList.push(v));
  }

  const results = [];
  const seenWorkstreams = new Set();

  for (const topicMeta of topicsList) {
    if (!topicMeta) continue;
    const wsName = topicMeta.topicName || topicMeta.key;
    if (!wsName || clean(wsName) === curTopicName) continue;
    if (seenWorkstreams.has(clean(wsName))) continue;

    let mem = null;
    if (typeof getMajorTopicMemorySync === 'function') {
      mem = getMajorTopicMemorySync(wsName);
    }
    const mapped = mem?.mappedTags || topicMeta.mappedTags || { major_topic_tags: [], group_tags: [], topic_tags: [], tagGroups: [] };
    let otherGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];
    if (otherGroups.length === 0) {
      const g = (mapped.group_tags || [])[0] || '';
      const m = (mapped.major_topic_tags || [])[0] || '';
      const t = (mapped.topic_tags || [])[0] || '';
      if (g || m || t) {
        otherGroups = [{ group: g, major: m, topic: t }];
      }
    }

    for (const otherG of otherGroups) {
      if (!otherG) continue;
      const othG = clean(otherG.group);
      const othM = clean(otherG.major);
      const othT = clean(otherG.topic);

      const matchesField = (valSpecific, valBroad) => {
        if (!valBroad || valBroad === '*') return true;
        return valSpecific === valBroad;
      };

      // Exact match
      const isExact = (curG === othG) && (curM === othM) && (curT === othT);
      if (isExact) {
        seenWorkstreams.add(clean(wsName));
        results.push({
          type: 'matches',
          workstream: wsName,
          otherRule: otherG,
          summary: `${wsName}: ${formatTagGroupSummary(otherG)}`
        });
        break;
      }

      // Current rule is a subset of other (current is MORE SPECIFIC than other)
      const currentSatisfiesOther = matchesField(curG, othG) && matchesField(curM, othM) && matchesField(curT, othT);
      const isCurrentStrictSubset = currentSatisfiesOther && (
        (!othG && curG) || (!othM && curM) || (!othT && curT) ||
        (othG === '*' && curG !== '*') || (othM === '*' && curM !== '*') || (othT === '*' && curT !== '*')
      );

      if (isCurrentStrictSubset) {
        seenWorkstreams.add(clean(wsName));
        results.push({
          type: 'part_of',
          workstream: wsName,
          otherRule: otherG,
          summary: `${wsName}: ${formatTagGroupSummary(otherG)}`
        });
        break;
      }

      // Other rule is a subset of current (current is BROADER than other)
      const otherSatisfiesCurrent = matchesField(othG, curG) && matchesField(othM, curM) && matchesField(othT, curT);
      const isOtherStrictSubset = otherSatisfiesCurrent && (
        (!curG && othG) || (!curM && othM) || (!curT && othT) ||
        (curG === '*' && othG !== '*') || (curM === '*' && othM !== '*') || (curT === '*' && othT !== '*')
      );

      if (isOtherStrictSubset) {
        seenWorkstreams.add(clean(wsName));
        results.push({
          type: 'contains',
          workstream: wsName,
          otherRule: otherG,
          summary: `${wsName}: ${formatTagGroupSummary(otherG)}`
        });
        break;
      }
    }
  }

  return results;
}
window.detectTagGroupHierarchy = detectTagGroupHierarchy;

function renderTeamPanel() {
  refreshDecisionListFromMetadataIfAvailable();
  if (isTodoDataStillHydrating()) scheduleTeamTodosLoadingRefresh();

  const panel = document.getElementById('team-panel');
  if (!panel) return;

  if (window.__secretaryCollabBridge && typeof window.__secretaryCollabBridge.syncView === 'function') {
    const container = window.__secretaryCollabBridge.syncView(activeCollabView);
    if (container) {
      if (activeCollabView === 'org') {
        renderOrgView(container);
      } else if (activeCollabView === 'me') {
        renderMeView(container);
      } else {
        renderRegisterView(container);
      }
    }
  }
}
window.renderTeamPanel = renderTeamPanel;

let orgZoomLevel = 1.0;
try {
  const savedZoom = localStorage.getItem('secretaryOrgZoomLevel');
  if (savedZoom) orgZoomLevel = parseFloat(savedZoom);
} catch(e) {}

let orgScrollLeft = 0;
let orgScrollTop = 0;
let orgHasStoredScrollPosition = false;
let isRestoringScroll = false;
try {
  const savedLeft = localStorage.getItem('secretaryOrgScrollLeft');
  const savedTop = localStorage.getItem('secretaryOrgScrollTop');
  if (savedLeft !== null && savedTop !== null) {
    orgScrollLeft = parseFloat(savedLeft);
    orgScrollTop = parseFloat(savedTop);
    orgHasStoredScrollPosition = true;
  }
} catch(e) {}

function saveOrgState() {
  try {
    localStorage.setItem('secretaryOrgZoomLevel', orgZoomLevel);
    localStorage.setItem('secretaryOrgScrollLeft', orgScrollLeft);
    localStorage.setItem('secretaryOrgScrollTop', orgScrollTop);
  } catch(e) {}
}

let orgSearchQuery = '';
let orgCollapsedNodes = new Set();

function _buildOrgNodeCardData(nodeId) {
  const isMe = nodeId === 'me';
  const isVirtualManager = typeof nodeId === 'string' && nodeId.startsWith('virtual-manager-');
  if (isVirtualManager) {
    const teamId = nodeId.substring('virtual-manager-'.length);
    const team = colleaguesDb.teams.find(t => t.id === teamId);
    const teamName = getTeamDisplayName(team);
    return {
      id: nodeId,
      isMe: false,
      isVirtualManager: true,
      virtualTeamId: teamId,
      virtualTeamName: teamName,
      label: teamName,
      avatarBg: 'var(--card-border)',
      avatarText: 'var(--text-muted)',
      tags: [],
      badgeKind: null,
      displayTeamName: '',
    };
  }

  const rec = colleaguesById.get(nodeId);
  const label = isMe ? colleaguesDb.me.label : (rec ? rec.label : nodeId);
  const color = colorForGroup(label);
  const teamId = isMe ? colleaguesDb.me.teamId : (rec ? rec.teamId : '');
  const team = colleaguesDb.teams.find(t => t.id === teamId);
  const displayTeamName = getTeamDisplayName(team);
  const tags = typeof getCollaboratorLabels === 'function' ? getCollaboratorLabels(label) : [];

  const managerChain = getColleagueManagerChain('me');
  const chainIndex = managerChain.indexOf(nodeId);
  const manages = colleaguesDb.teams.filter(t => t.managerId === nodeId);
  const isTopBoss = manages.length > 0 && getColleagueManagerId(nodeId) === '';

  let badgeKind = null;
  let directorLevel;
  if (isTopBoss) {
    badgeKind = 'topBoss';
  } else if (chainIndex === 0) {
    badgeKind = 'manager';
  } else if (chainIndex > 0) {
    badgeKind = 'director';
    directorLevel = chainIndex + 1;
  } else if (manages.length > 0) {
    badgeKind = 'otherManager';
  }

  return {
    id: nodeId,
    isMe,
    isVirtualManager: false,
    label,
    avatarBg: color.bg,
    avatarText: color.text,
    tags,
    badgeKind,
    directorLevel,
    displayTeamName,
  };
}

function _buildOrgTreeNodeData(nodeId, visited = new Set(), globalRendered = null) {
  if (!nodeId || visited.has(nodeId)) return null;
  if (globalRendered && globalRendered.has(nodeId)) return null;
  visited.add(nodeId);
  if (globalRendered) globalRendered.add(nodeId);

  const isMe = nodeId === 'me';
  const isVirtualManager = typeof nodeId === 'string' && nodeId.startsWith('virtual-manager-');
  const rec = colleaguesById.get(nodeId);
  if (!rec && !isMe && !isVirtualManager) return null;

  const managedTeamRaw = getTeamManagedBy(nodeId);
  const managedTeam = managedTeamRaw
    ? {
        id: managedTeamRaw.id,
        displayName: getTeamDisplayName(managedTeamRaw),
        leaderLabel: isMe ? (colleaguesDb.me.label || (t('team.meTab') || 'Me')) : (rec ? rec.label : ''),
      }
    : null;

  const directs = getColleagueDirects(nodeId);
  const isCollapsed = orgCollapsedNodes.has(nodeId);
  const children = [];

  if (!isCollapsed && directs.length > 0) {
    directs.forEach(child => {
      if (visited.has(child.id) || (globalRendered && globalRendered.has(child.id))) return;
      const childTree = _buildOrgTreeNodeData(child.id, visited, globalRendered);
      if (childTree) children.push(childTree);
    });
  }

  return {
    nodeId,
    card: _buildOrgNodeCardData(nodeId),
    managedTeam,
    hasDirects: directs.length > 0,
    isCollapsed,
    children,
  };
}

function _buildOrgViewState(container) {
  const cleanMeName = (colleaguesDb && colleaguesDb.me) ? (colleaguesDb.me.label || (t('team.meTab') || 'Me')) : (t('team.meTab') || 'Me');
  const globalRenderedIds = new Set();
  const mainRootId = getUltimateManagerId('me');

  const allRoots = new Set();
  if (mainRootId) allRoots.add(mainRootId);

  colleaguesDb.teams.forEach(t => {
    if (t.id === 'team-other-bucket') return;
    const managerId = t.managerId || ('virtual-manager-' + t.id);
    const rootId = getUltimateManagerId(managerId);
    if (rootId) {
      allRoots.add(rootId);
    }
  });

  const rootList = Array.from(allRoots);
  rootList.sort((a, b) => {
    if (a === mainRootId) return -1;
    if (b === mainRootId) return 1;
    const aDirects = getColleagueDirects(a).length;
    const bDirects = getColleagueDirects(b).length;
    return bDirects - aDirects;
  });

  const roots = [];
  rootList.forEach(rootId => {
    if (globalRenderedIds.has(rootId)) return;
    const treeNode = _buildOrgTreeNodeData(rootId, new Set(), globalRenderedIds);
    if (treeNode) roots.push(treeNode);
  });

  const unassignedColleagues = colleaguesDb.colleagues.filter(c => c.teamId === 'team-other-bucket' || !c.teamId);
  const unassigned = unassignedColleagues.length > 0
    ? {
        count: unassignedColleagues.length,
        isCollapsed: orgCollapsedNodes.has('__unassigned__'),
        colleagues: unassignedColleagues.map(c => _buildOrgNodeCardData(c.id)),
      }
    : null;

  return {
    cleanMeName,
    searchQuery: orgSearchQuery,
    zoomLevel: orgZoomLevel,
    scrollLeft: orgScrollLeft,
    scrollTop: orgScrollTop,
    hasStoredScrollPosition: orgHasStoredScrollPosition,
    roots,
    unassigned,
    onSearchChange: (q) => {
      orgSearchQuery = q;
    },
    onZoomChange: (nextZoom) => {
      orgZoomLevel = nextZoom;
      saveOrgState();
    },
    onScrollChange: (left, top) => {
      orgScrollLeft = left;
      orgScrollTop = top;
      orgHasStoredScrollPosition = true;
      saveOrgState();
    },
    onAddColleague: async () => {
      const name = await showPromptDialog(t('team.enterColleagueName') || 'Enter the name of the new colleague:');
      if (!name) return;
      const cleanName = name.trim();
      if (!cleanName) return;

      const normName = cleanName.toLowerCase();
      if (colleaguesByNormLabel && colleaguesByNormLabel.has(normName)) {
        toast(t('team.colleagueAlreadyExists', { name: cleanName }) || `${cleanName} already exists`, true);
        return;
      }

      const id = resolveColleagueId(cleanName, { allowCreate: true });
      if (id) {
        toast(t('team.colleagueCreated', { name: cleanName }) || `Colleague ${cleanName} created!`);
        renderTeamPanel();
      }
    },
    onToggleCollapse: (nodeId) => {
      if (orgCollapsedNodes.has(nodeId)) orgCollapsedNodes.delete(nodeId);
      else orgCollapsedNodes.add(nodeId);
      if (nodeId === '__unassigned__') renderOrgView(container);
      else renderTeamPanel();
    },
    onOpenTeamSettings: (teamId) => {
      showTeamSettingsModal(teamId);
    },
    onOpenCollaborator: (modalName) => {
      showCollaboratorModal(modalName);
    },
    onContextMenu: (e, label) => {
      if (typeof onCollaboratorCardContextMenu === 'function') {
        onCollaboratorCardContextMenu(e, label);
      }
    },
  };
}

function renderOrgView(container) {
  if (
    window.__secretaryCollabBridge &&
    typeof window.__secretaryCollabBridge.syncOrgView === 'function' &&
    container &&
    container.id === 'collab-team-layout-host'
  ) {
    window.__secretaryCollabBridge.syncOrgView(_buildOrgViewState(container));
  }
}

function getTeamManagedBy(nodeId) {
  if (!colleaguesDb) return null;
  if (typeof nodeId === 'string' && nodeId.startsWith('virtual-manager-')) {
    const teamId = nodeId.substring('virtual-manager-'.length);
    return colleaguesDb.teams.find(t => t.id === teamId) || null;
  }
  const managedTeam = colleaguesDb.teams.find(t => t.managerId === nodeId);
  if (managedTeam) return managedTeam;
  if (nodeId === 'me') {
    const myTeam = colleaguesDb.teams.find(t => t.id === 'team-my-team');
    if (myTeam && myTeam.managerId === 'me') return myTeam;
  }
  return null;
}

function _getTeamSettingsLeaderOptions() {
  const meTag = t('team.meTab') || 'Me';
  const options = [
    { value: '', label: t('team.notDefined') || 'Not set' },
    { value: 'me', label: `${colleaguesDb.me.label || meTag} (${meTag})` },
  ];
  colleaguesDb.colleagues.forEach(c => {
    options.push({ value: c.id, label: c.label });
  });
  return options;
}

async function _createColleagueQuickForTeam() {
  const name = await showPromptDialog(t('team.enterColleagueName') || 'Enter the name of the new colleague:');
  if (!name) return null;
  const cleanName = name.trim();
  if (!cleanName) return null;

  const normName = cleanName.toLowerCase();
  if (colleaguesByNormLabel && colleaguesByNormLabel.has(normName)) {
    toast(t('team.colleagueAlreadyExists', { name: cleanName }) || `${cleanName} already exists`, true);
    return null;
  }

  const id = resolveColleagueId(cleanName, { allowCreate: true });
  if (!id) return null;
  toast(t('team.colleagueCreated', { name: cleanName }) || `Colleague ${cleanName} created!`);
  return { newId: id, leaderOptions: _getTeamSettingsLeaderOptions() };
}

async function _saveTeamSettingsChanges(team, newName, newManagerId) {
  if (newName) {
    team.name = newName;
  }

  if (newManagerId !== team.managerId) {
    if (newManagerId) {
      colleaguesDb.teams.forEach(t => {
        if (t.id !== team.id && t.managerId === newManagerId) {
          t.managerId = '';
        }
      });
    }
    team.managerId = newManagerId;
  }

  await saveColleaguesDb();
  reindexColleaguesDb();
  renderTeamPanel();
}

function showTeamSettingsModal(teamId) {
  const team = colleaguesDb.teams.find(t => t.id === teamId);
  if (!team) return;

  const resolvedTeamName = getTeamDisplayName(team);

  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.openTeamSettingsModal === 'function') {
    overlaysBridge.openTeamSettingsModal({
      teamId,
      initialName: resolvedTeamName,
      initialManagerId: team.managerId || '',
      leaderOptions: _getTeamSettingsLeaderOptions(),
      onAddColleague: () => _createColleagueQuickForTeam(),
      onSave: (newName, newManagerId) => _saveTeamSettingsChanges(team, newName, newManagerId),
    });
  }
}

function _buildMeViewState(container) {
  const cleanName = colleaguesDb.me.label || (t('team.meTab') || 'Me');
  const color = colorForGroup(cleanName);
  const currentTeamId = colleaguesDb.me.teamId || 'team-my-own-team';
  const currentTeam = colleaguesDb.teams.find(t => t.id === currentTeamId);
  const isManagerOfCurrentTeam = currentTeam ? currentTeam.managerId === 'me' : false;
  const collabTags = typeof getCollaboratorLabels === 'function' ? getCollaboratorLabels(cleanName) : [];

  const mgrId = getColleagueManagerId('me');
  let manager = null;
  if (mgrId && !mgrId.startsWith('virtual-manager-')) {
    const mgrLabel = mgrId === 'me' ? colleaguesDb.me.label : (colleaguesById.get(mgrId)?.label || mgrId);
    manager = {
      id: mgrId,
      label: mgrLabel,
      modalName: mgrId === 'me' ? 'me' : mgrLabel,
      isMe: mgrId === 'me',
    };
  }

  const peers = getColleaguePeers('me').map(p => ({
    id: p.id,
    label: p.label,
    modalName: p.id === 'me' ? 'me' : p.label,
    isMe: p.id === 'me',
  }));

  const directs = getColleagueDirects('me').map(d => ({
    id: d.id,
    label: d.label,
    modalName: d.id === 'me' ? 'me' : d.label,
    isMe: d.id === 'me',
  }));

  return {
    cleanName,
    avatarBg: color.bg,
    avatarText: color.text,
    currentTeamId,
    isOtherBucket: currentTeamId === 'team-other-bucket',
    isManagerOfCurrentTeam,
    tagsValue: collabTags.join(', '),
    manager,
    peers,
    directs,
    mountTeamCombobox: (mountEl) => {
      const teamCombo = createTeamCombobox({
        currentTeamId,
        allowCreate: true,
        onCreateTeam: async () => {
          const teamName = await showPromptDialog(t('team.newTeamNamePrompt') || "Nom de la nouvelle équipe / New team name:");
          if (!teamName || !teamName.trim()) return;

          const newTeam = {
            id: 'team-' + Date.now(),
            name: teamName.trim(),
            managerId: ''
          };
          colleaguesDb.teams.push(newTeam);
          colleaguesDb.me.teamId = newTeam.id;

          await saveColleaguesDb();
          reindexColleaguesDb();
          if (typeof renderTeamPanel === 'function') renderTeamPanel();
          if (typeof renderBoard === 'function') renderBoard();
          renderMeView(container);
        },
        onSelect: async (newTeamId) => {
          colleaguesDb.me.teamId = newTeamId;
          if (newTeamId === 'team-other-bucket') {
            const team = colleaguesDb.teams.find(t => t.id === newTeamId);
            if (team && team.managerId === 'me') team.managerId = '';
          }
          await saveColleaguesDb();
          reindexColleaguesDb();
          if (typeof renderTeamPanel === 'function') renderTeamPanel();
          if (typeof renderBoard === 'function') renderBoard();
          renderMeView(container);
        }
      });
      mountEl.appendChild(teamCombo);
    },
    onToggleManager: async (checked) => {
      const activeTeamId = colleaguesDb.me.teamId;
      if (!activeTeamId || activeTeamId === 'team-other-bucket') return;

      const team = colleaguesDb.teams.find(t => t.id === activeTeamId);
      if (team) {
        if (checked) {
          team.managerId = 'me';
        } else if (team.managerId === 'me') {
          team.managerId = '';
        }
      }

      await saveColleaguesDb();
      reindexColleaguesDb();
      if (typeof renderTeamPanel === 'function') renderTeamPanel();
      if (typeof renderBoard === 'function') renderBoard();
    },
    onTagsChange: async (rawValue) => {
      const tags = String(rawValue || '').split(',').map(tag => tag.trim()).filter(Boolean);
      setCollaboratorLabels(cleanName, tags);
      if (typeof renderTeamPanel === 'function') renderTeamPanel();
      if (typeof renderBoard === 'function') renderBoard();
    },
    onOpenCollaborator: (modalName) => {
      showCollaboratorModal(modalName);
    },
  };
}

function renderMeView(container) {
  if (
    window.__secretaryCollabBridge &&
    typeof window.__secretaryCollabBridge.syncMeView === 'function' &&
    container &&
    container.id === 'collab-team-layout-host'
  ) {
    window.__secretaryCollabBridge.syncMeView(_buildMeViewState(container));
  }
}

let registrySearchQuery = '';
let registryStatusFilter = 'all'; // 'all' | 'active' | 'proposed' | 'superseded'
let registryViewMode = 'cards'; // 'cards' | 'compact' | 'timeline' | 'kanban' | 'analytics'
let registryAuthorityFilter = 'all'; // 'all' | 'manager'
let registryImpactFilter = 'all'; // 'all' | 'high' | 'med' | 'low'
let favoriteRegistryProjects = new Set();
let pendingDecisionsList = [];
let _draggedWorkstreamTab = null;
let workstreamCustomOrder = [];

function getWsIcon(name, size = 15, className = "") {
  return typeof AppIcons !== "undefined" ? AppIcons.get(name, { size, className }) : "";
}
try {
  const savedOrder = localStorage.getItem('secretaryWorkstreamOrder');
  if (savedOrder) {
    const parsed = JSON.parse(savedOrder);
    if (Array.isArray(parsed)) workstreamCustomOrder = parsed;
  }
} catch (e) {}

function saveWorkstreamOrder(order) {
  workstreamCustomOrder = order;
  try {
    localStorage.setItem('secretaryWorkstreamOrder', JSON.stringify(order));
  } catch (e) {}
}


function openDecisionNoteOverlay(notePath) {
  window._collabReturnContext = { restore: true, collabView: 'registry' };
  if (typeof openNoteOverlay === 'function') openNoteOverlay(notePath);
}
window.openDecisionNoteOverlay = openDecisionNoteOverlay;

function copyDecisionToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      if (typeof toast === 'function') toast(t('team.decisionCopied') || 'Décision copiée dans le presse-papier !');
    }).catch(() => {});
  }
}
window.copyDecisionToClipboard = copyDecisionToClipboard;

function copyDecisionHashLink(decId) {
  const url = `${window.location.origin}${window.location.pathname}#tab=decisions&dec=${encodeURIComponent(decId)}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => {
      if (typeof toast === 'function') toast(t('team.linkCopied') || 'Lien direct copié !');
    }).catch(() => {});
  }
}
window.copyDecisionHashLink = copyDecisionHashLink;

function toggleFavoriteProject(major) {
  if (favoriteRegistryProjects.has(major)) favoriteRegistryProjects.delete(major);
  else favoriteRegistryProjects.add(major);
  const container = document.querySelector('.collab-team-layout');
  if (container) renderRegisterView(container);
}
window.toggleFavoriteProject = toggleFavoriteProject;

async function promoteProposedDecisionToActive(decId) {
  let dec = pendingDecisionsList.find(d => (d.id && d.id === decId) || d.text === decId);
  if (!dec) dec = decisionsList.find(d => (d.id && d.id === decId) || d.text === decId);

  if (dec) {
    const decisionText = dec.text || decId;
    const notePaths = [];
    for (const n of [...(dec.takenNotes || []), ...(dec.linkedNotes || [])]) {
      if (n && n.notePath && !notePaths.includes(n.notePath)) notePaths.push(n.notePath);
    }
    if (!notePaths.length && dec.notePath) notePaths.push(dec.notePath);

    if (notePaths.length && typeof updateDecisionStatusInFile === 'function') {
      for (const p of notePaths) {
        try {
          await updateDecisionStatusInFile(p, decisionText, 'active');
          const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(p) : null;
          if (meta && Array.isArray(meta.decisions) && typeof upsertMeta === 'function') {
            const updated = meta.decisions.map(d =>
              String(d.text || '').trim() === String(decisionText || '').trim()
                ? { ...d, status: 'active' }
                : d);
            upsertMeta({ ...meta, decisions: updated, decisionsReady: true, modified: new Date().toISOString() });
          }
        } catch (e) {
          console.error('Failed to update decision status in file:', p, e);
        }
      }
    }
  }

  const pendingIndex = pendingDecisionsList.findIndex(d => d.id === decId || d.text === decId);
  if (pendingIndex !== -1) {
    const item = pendingDecisionsList.splice(pendingIndex, 1)[0];
    item.status = 'active';
    item.date = new Date().toISOString().slice(0, 10);
    decisionsList.unshift(item);
  } else {
    const item = decisionsList.find(d => d.id === decId || d.text === decId);
    if (item) item.status = 'active';
  }
  if (typeof toast === 'function') toast(t('team.decisionValidated') || 'Décision validée et activée !');
  const container = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
  if (container) renderRegisterView(container);
}
window.promoteProposedDecisionToActive = promoteProposedDecisionToActive;

function openNewProposedDecisionDialog(defaultMajor = '') {
  const newDec = {
    id: `prop-${Date.now()}`,
    text: '',
    status: 'proposed',
    isLinked: false,
    noteId: '',
    noteTitle: t('team.proposedDecisionNoteTitle') || 'Décision proposée',
    notePath: '',
    date: new Date().toISOString().slice(0, 10),
    major_topic_tags: [(defaultMajor || (typeof selectedRegistryProject !== 'undefined' && selectedRegistryProject !== REGISTRY_ALL_PROJECTS_KEY ? selectedRegistryProject : 'General')) || 'General'],
    topic_tags: [],
    authority: 'team',
    impact: 'high',
    rationale: '',
    isNew: true
  };

  openEditDecisionModal(newDec);
}
window.openNewProposedDecisionDialog = openNewProposedDecisionDialog;

function openExportDecisionsModal() {
  if (typeof openModal === 'function') {
    openModal('modal-export-decisions');
  } else {
    const modal = document.getElementById('modal-export-decisions');
    if (modal) modal.classList.add('active');
  }
}
window.openExportDecisionsModal = openExportDecisionsModal;

function confirmExportDecisions() {
  const selectedFormat = document.querySelector('input[name="export-format"]:checked')?.value || 'md';
  if (selectedFormat === 'json') exportDecisionsAsJSON();
  else if (selectedFormat === 'csv') exportDecisionsAsCSV();
  else exportDecisionsAsMarkdown();

  if (typeof closeModal === 'function') {
    closeModal('modal-export-decisions');
  } else {
    const modal = document.getElementById('modal-export-decisions');
    if (modal) modal.classList.remove('active');
  }
  if (typeof toast === 'function') {
    toast(t('team.exportSuccessToast') || 'Fichier d\'exportation généré avec succès !');
  }
}
window.confirmExportDecisions = confirmExportDecisions;

function exportDecisionsAsMarkdown() {
  refreshDecisionListFromMetadataIfAvailable();
  const allDecs = [...pendingDecisionsList, ...decisionsList];
  let md = `# 📜 ${t('team.decisionsRegistryExportTitle') || 'Decisions Registry'} — ${new Date().toISOString().slice(0, 10)}\n\n`;
  
  allDecs.forEach((d, idx) => {
    const statusIcon = d.status === 'proposed' ? `⏳ ${t('team.filterProposed') || 'Proposed'}` : d.status === 'superseded' ? `↩ ${t('team.filterSuperseded') || 'Superseded'}` : `✓ ${t('team.filterActive') || 'Active'}`;
    const auth = d.authority === 'manager' ? ' [👔 Manager]' : '';
    const imp = d.impact === 'high' ? ' [🔴 High Impact]' : '';
    md += `### ${idx + 1}. ${d.text}\n`;
    md += `- **${t('team.status') || 'Status'}:** ${statusIcon}${auth}${imp}\n`;
    md += `- **${t('team.date') || 'Date'}:** ${d.date || 'N/A'}\n`;
    md += `- **${t('team.project') || 'Project'}:** ${(d.major_topic_tags || []).join(', ') || t('common.general') || 'General'}\n`;
    if (d.noteTitle) md += `- **${t('team.sourceNote') || 'Source'}:** ${d.noteTitle}\n`;
    md += `\n`;
  });

  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `decisions-export-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(url);
}
window.exportDecisionsAsMarkdown = exportDecisionsAsMarkdown;

function exportDecisionsAsJSON() {
  refreshDecisionListFromMetadataIfAvailable();
  const allDecs = [...pendingDecisionsList, ...decisionsList];
  const jsonStr = JSON.stringify(allDecs, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `decisions-export-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
window.exportDecisionsAsJSON = exportDecisionsAsJSON;

function exportDecisionsAsCSV() {
  refreshDecisionListFromMetadataIfAvailable();
  const allDecs = [...pendingDecisionsList, ...decisionsList];
  
  const headers = ['ID', 'Date', 'Statut', 'Autorite', 'Impact', 'Projet', 'Decision', 'Source'];
  const rows = allDecs.map(d => [
    `"${String(d.id || '').replace(/"/g, '""')}"`,
    `"${String(d.date || '').replace(/"/g, '""')}"`,
    `"${String(d.status || '').replace(/"/g, '""')}"`,
    `"${String(d.authority || '').replace(/"/g, '""')}"`,
    `"${String(d.impact || '').replace(/"/g, '""')}"`,
    `"${(Array.isArray(d.major_topic_tags) ? d.major_topic_tags.join('; ') : String(d.project || 'General')).replace(/"/g, '""')}"`,
    `"${String(d.text || '').replace(/"/g, '""')}"`,
    `"${String(d.noteTitle || '').replace(/"/g, '""')}"`
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `decisions-export-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
window.exportDecisionsAsCSV = exportDecisionsAsCSV;

let editingDecisionRef = null;
let editingDecisionElement = null; // inline .note-decision-wrapper span when editing a note decision
let editingDecisionMode = 'registry'; // 'registry' | 'note'
let editingDecisionOriginalText = ''; // decision text at open time, used to match spans in note files
let editingDecisionAssocNotes = []; // working list of associated notes
let editingDecisionRemovedNotes = []; // notes removed during this modal session

// Note paths a (grouped) registry decision is recorded in, so edits can be written back to disk.
function _decisionNotePaths(dec) {
  const paths = [];
  const add = (p) => { const v = String(p || '').trim(); if (v && !paths.includes(v)) paths.push(v); };
  if (dec) {
    for (const n of [...(dec.takenNotes || []), ...(dec.linkedNotes || [])]) add(n && n.notePath);
    add(dec.notePath);
  }
  return paths;
}

// Notes that contain the decision currently being edited (deduped by note path).
function _decisionModalAssocNoteEntries() {
  const decText = editingDecisionRef?.text || '';
  if (!decText || typeof getAllMetadataDecisionEntries !== 'function') return [];
  const norm = decText.trim().toLowerCase();
  const byPath = new Map();
  for (const e of getAllMetadataDecisionEntries()) {
    if (String(e.text || '').trim().toLowerCase() !== norm) continue;
    if (e.notePath && !byPath.has(e.notePath)) byPath.set(e.notePath, e);
  }
  return Array.from(byPath.values());
}

function openEditDecisionModal(dec, options = {}) {
  if (!dec) return;
  editingDecisionRef = dec;
  editingDecisionElement = options.element || null;
  editingDecisionMode = options.mode || 'registry';
  editingDecisionOriginalText = dec.text || '';
  editingDecisionRemovedNotes = [];

  // Populate working list of associated notes
  const existingNotes = _decisionModalAssocNoteEntries();
  editingDecisionAssocNotes = [...existingNotes];

  // If in note mode and currentNote is open, ensure current note is in the list
  if (editingDecisionMode === 'note' && typeof currentNote !== 'undefined' && currentNote && currentNote.path) {
    if (!editingDecisionAssocNotes.some(n => n.notePath === currentNote.path)) {
      editingDecisionAssocNotes.push({
        notePath: currentNote.path,
        noteTitle: currentNote.title || currentNote.path.split('/').pop().replace('.html', ''),
        date: currentNote.date || '',
        isCurrentNote: true
      });
    }
  }

  const modal = document.getElementById('modal-edit-decision');
  if (!modal) return;

  const titleEl = document.getElementById('ed-dialog-title');
  if (titleEl) {
    titleEl.textContent = dec.isNew
      ? (t('team.addDecisionModalTitle') || 'Ajouter une décision')
      : (t('team.editDecisionModalTitle') || 'Modifier la décision');
  }

  const idInput = document.getElementById('ed-decision-id');
  const textInput = document.getElementById('ed-text');
  const statusSelect = document.getElementById('ed-status');
  const authoritySelect = document.getElementById('ed-authority');
  const impactSelect = document.getElementById('ed-impact');
  const rationaleArea = document.getElementById('ed-rationale');

  if (idInput) idInput.value = dec.id || dec.text || '';
  if (textInput) textInput.value = dec.text || '';
  if (statusSelect) statusSelect.value = dec.status || 'proposed';
  if (authoritySelect) authoritySelect.value = dec.authority || 'team';
  if (impactSelect) impactSelect.value = dec.impact || 'high';
  if (rationaleArea) rationaleArea.value = dec.rationale || dec.context || '';

  // Major Topic: multi-tag autocomplete reusing the note editor's tag editor (filtering dropdown).
  const majorTags = (Array.isArray(dec.major_topic_tags) && dec.major_topic_tags.length)
    ? dec.major_topic_tags
    : (editingDecisionMode === 'note' ? [] : ['General']);
  if (typeof populateTagEditor === 'function') {
    populateTagEditor('ed-major-topic', majorTags, 'major');
  }

  // Setup Note Linking Search
  setupDecisionNotePicker();

  // Associated notes (bloc-modal style)
  renderDecisionModalAssocNotes();

  // When opened from the note editor overlay (z-index 1000), lift the modal above it. Kept below the
  // tag-suggest dropdown (10050) and confirm dialog (99999) so those still render on top.
  modal.style.zIndex = editingDecisionMode === 'note' ? '5000' : '';

  if (typeof openModal === 'function') {
    openModal('modal-edit-decision');
  } else {
    modal.classList.add('active');
  }
}
window.openEditDecisionModal = openEditDecisionModal;

function setupDecisionNotePicker() {
  const searchInput = document.getElementById('ed-linked-notes-search');
  const dropdown = document.getElementById('ed-linked-notes-list');
  if (!searchInput || !dropdown) return;

  searchInput.value = '';
  dropdown.style.display = 'none';
  dropdown.innerHTML = '';

  const updateDropdown = () => {
    const query = searchInput.value.trim().toLowerCase();
    const existingPaths = new Set(editingDecisionAssocNotes.map(n => n.notePath));
    const allNotes = Array.isArray(manifest) ? manifest : [];
    const filtered = allNotes.filter(m => {
      if (!m || !m.path || existingPaths.has(m.path)) return false;
      if (!query) return true;
      const titleMatch = (m.title || '').toLowerCase().includes(query);
      const pathMatch = (m.path || '').toLowerCase().includes(query);
      const dateMatch = (m.date || '').toLowerCase().includes(query);
      return titleMatch || pathMatch || dateMatch;
    }).slice(0, 15);

    if (!filtered.length) {
      dropdown.innerHTML = `<div style="padding:8px 12px; font-size:0.8rem; color:var(--text-muted); text-align:center;">${escH(t('team.noNotesFound') || 'Aucune note trouvée')}</div>`;
      dropdown.style.display = 'block';
      return;
    }

    dropdown.innerHTML = '';
    filtered.forEach(m => {
      const item = document.createElement('div');
      item.className = 'planner-dropdown-item';
      item.style.cssText = 'padding:6px 10px; cursor:pointer; font-size:0.82rem; display:flex; align-items:center; justify-content:space-between; gap:6px; border-bottom:1px solid var(--card-border); transition:background 0.15s;';
      item.innerHTML = `
        <span style="display:flex; align-items:center; gap:6px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:500; color:var(--text);">
          <span>📄</span>
          <span>${escH(m.title || m.path.split('/').pop().replace('.html', ''))}</span>
        </span>
        <span style="font-size:0.72rem; color:var(--text-muted); flex-shrink:0;">${escH(m.date || '')}</span>
      `;
      item.addEventListener('mouseenter', () => item.style.background = 'var(--card-bg-hover)');
      item.addEventListener('mouseleave', () => item.style.background = 'transparent');
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        editingDecisionAssocNotes.push({
          notePath: m.path,
          noteTitle: m.title || m.path.split('/').pop().replace('.html', ''),
          date: m.date || '',
          isNewLink: true
        });
        // If it was in removed list, un-remove it
        editingDecisionRemovedNotes = editingDecisionRemovedNotes.filter(r => r.notePath !== m.path);
        searchInput.value = '';
        dropdown.style.display = 'none';
        renderDecisionModalAssocNotes();
      });
      dropdown.appendChild(item);
    });
    dropdown.style.display = 'block';
  };

  searchInput.onfocus = () => updateDropdown();
  searchInput.oninput = () => updateDropdown();

  // Close dropdown on click outside
  const onDocClick = (e) => {
    const wrap = document.getElementById('ed-linked-notes-search-wrap');
    if (wrap && !wrap.contains(e.target)) {
      dropdown.style.display = 'none';
    }
  };
  if (window._decisionNotePickerDocClick) {
    document.removeEventListener('click', window._decisionNotePickerDocClick);
  }
  window._decisionNotePickerDocClick = onDocClick;
  document.addEventListener('click', onDocClick);
}

function renderDecisionModalAssocNotes() {
  const field = document.getElementById('ed-assoc-notes-field');
  const container = document.getElementById('ed-assoc-notes-container');
  if (!field || !container) return;

  container.innerHTML = '';
  if (!editingDecisionAssocNotes.length) {
    const empty = document.createElement('div');
    empty.style.cssText = 'font-size:0.78rem; color:var(--text-muted); font-style:italic; padding:4px 0;';
    empty.textContent = t('team.noNotesAssociated') || 'Aucune note associée. Utilisez la recherche ci-dessus pour associer des notes.';
    container.appendChild(empty);
    return;
  }

  editingDecisionAssocNotes.forEach((e, idx) => {
    const box = document.createElement('div');
    box.className = 'planner-bloc-box note-type assoc-note';
    box.title = t('planner.openNote') || 'Open Note';
    box.style.cssText = 'margin-bottom:2px;';
    box.innerHTML = `
      <span class="bloc-icon">🔗</span>
      <span class="title-text">${escH(e.noteTitle || 'Untitled')}</span>
      <span class="meta-text">${escH(e.date || '')}</span>
      <button type="button" class="remove-btn" title="${t('planner.removeToChange') || 'Remove'}">✕</button>
    `;
    box.addEventListener('click', (ev) => {
      if (ev.target.closest('.remove-btn')) return;
      if (e.notePath) {
        if (typeof openDecisionNoteOverlay === 'function') openDecisionNoteOverlay(e.notePath);
        else if (typeof openNoteOverlay === 'function') openNoteOverlay(e.notePath);
      }
    });
    box.querySelector('.remove-btn').addEventListener('click', (ev) => {
      ev.stopPropagation();
      const removed = editingDecisionAssocNotes.splice(idx, 1)[0];
      if (removed && !removed.isNewLink) {
        editingDecisionRemovedNotes.push(removed);
      }
      renderDecisionModalAssocNotes();
    });
    container.appendChild(box);
  });
}

async function saveDecisionFromModal() {
  if (!editingDecisionRef) {
    if (typeof closeModal === 'function') closeModal('modal-edit-decision');
    else document.getElementById('modal-edit-decision')?.classList.remove('active');
    return;
  }

  const textInput = document.getElementById('ed-text');
  const statusSelect = document.getElementById('ed-status');
  const authoritySelect = document.getElementById('ed-authority');
  const impactSelect = document.getElementById('ed-impact');
  const rationaleArea = document.getElementById('ed-rationale');
  const majorTags = (typeof readTagEditor === 'function') ? readTagEditor('ed-major-topic') : [];

  const textVal = textInput ? textInput.value.trim() : '';
  if (!textVal) {
    if (typeof toast === 'function') toast(t('team.decisionTitleRequired') || 'Veuillez saisir un intitulé de décision.');
    return;
  }

  const statusVal = statusSelect ? statusSelect.value : 'active';
  const authorityVal = authoritySelect ? authoritySelect.value : 'team';
  const impactVal = impactSelect ? impactSelect.value : 'high';
  const rationaleVal = rationaleArea ? rationaleArea.value.trim() : '';

  // ── Note-backed decision opened from note editor: write attributes back to the inline span and persist via the editor. ──
  if (editingDecisionMode === 'note' && editingDecisionElement) {
    if (typeof window.saveDecisionModalToNote === 'function') {
      window.saveDecisionModalToNote(editingDecisionElement, {
        status: statusVal,
        text: textVal,
        authority: authorityVal,
        impact: impactVal,
        major_topic_tags: majorTags,
        rationale: rationaleVal
      });
    }
  }

  // ── Handle unlinking notes ──
  for (const r of editingDecisionRemovedNotes) {
    if (r.notePath && typeof window.removeDecisionFromNoteFile === 'function') {
      await window.removeDecisionFromNoteFile(r.notePath, editingDecisionOriginalText || textVal);
    }
  }

  // ── Handle newly linked notes ──
  for (const n of editingDecisionAssocNotes) {
    if (n.isNewLink && n.notePath) {
      try {
        const originalHTML = await StorageAPI.readNoteContent(n.notePath);
        const parsed = parseNoteHTML(originalHTML);
        const badgeHTML = `<strong class="pill-decision pill-decision-${escH(statusVal)}" contenteditable="false">!decision:${escH(statusVal)}</strong>`;
        const decisionHTML = `<span class="note-decision-wrapper note-decision-draft" data-decision-status="${escH(statusVal)}" data-decision-text="${escH(textVal)}" data-decision-authority="${escH(authorityVal)}" data-decision-impact="${escH(impactVal)}" data-decision-major="${escH(encodeTagListToStorage(majorTags))}" data-decision-context="${escH(rationaleVal)}" contenteditable="false">${badgeHTML} <span class="note-decision-text" contenteditable="true">${escH(textVal)}</span></span>`;
        
        let newMainHTML = parsed.mainHTML || '';
        if (newMainHTML.includes('</ul>')) {
          newMainHTML = newMainHTML.replace(/<\/ul>([^<\/ul>]*)$/, `<li>${decisionHTML}</li></ul>$1`);
        } else {
          newMainHTML += `\n<p>${decisionHTML}</p>`;
        }
        
        const changes = {
          title: parsed.title,
          date: parsed.date || '',
          group_tags: parsed.group_tags || [],
          major_topic_tags: parsed.major_topic_tags || [],
          topic_tags: parsed.topic_tags || [],
          extra_tags: parsed.extra_tags || [],
          mainHTML: newMainHTML
        };
        const updatedHTML = applyNoteEdits(originalHTML, changes);
        await StorageAPI.writeNoteContent(n.notePath, updatedHTML);
        
        const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(n.notePath) : null;
        if (meta && typeof extractDecisionsFromHTML === 'function' && typeof upsertMeta === 'function') {
          const decisions = extractDecisionsFromHTML(newMainHTML);
          upsertMeta({ ...meta, decisions, decisionsReady: true, modified: new Date().toISOString() });
        }
      } catch (err) {
        console.error('Failed to append decision to newly linked note:', n.notePath, err);
      }
    }
  }

  // ── Update existing note-backed decisions ──
  const notePaths = _decisionNotePaths(editingDecisionRef);
  for (const n of editingDecisionAssocNotes) {
    if (n.notePath && !n.isNewLink && !notePaths.includes(n.notePath)) notePaths.push(n.notePath);
  }

  if (notePaths.length && typeof window.updateDecisionInFile === 'function') {
    for (const p of notePaths) {
      await window.updateDecisionInFile(p, editingDecisionOriginalText, {
        status: statusVal,
        authority: authorityVal,
        impact: impactVal,
        major: majorTags,
        rationale: rationaleVal,
        newText: textVal
      });
    }
  }

  // Update in-memory reference
  editingDecisionRef.text = textVal;
  editingDecisionRef.status = statusVal;
  editingDecisionRef.authority = authorityVal;
  editingDecisionRef.impact = impactVal;
  editingDecisionRef.major_topic_tags = majorTags;
  editingDecisionRef.rationale = rationaleVal;

  if (editingDecisionRef.isNew) {
    delete editingDecisionRef.isNew;
    pendingDecisionsList.unshift({ ...editingDecisionRef });
  } else {
    const matchIndex = pendingDecisionsList.findIndex(d => d.id === editingDecisionRef.id || d.text === editingDecisionOriginalText);
    if (matchIndex !== -1) {
      pendingDecisionsList[matchIndex] = { ...pendingDecisionsList[matchIndex], ...editingDecisionRef };
    }
    const decIndex = decisionsList.findIndex(d => d.id === editingDecisionRef.id || d.text === editingDecisionOriginalText);
    if (decIndex !== -1) {
      decisionsList[decIndex] = { ...decisionsList[decIndex], ...editingDecisionRef };
    }
    if (matchIndex === -1 && decIndex === -1) {
      pendingDecisionsList.unshift({ ...editingDecisionRef });
    }
  }

  if (typeof toast === 'function') {
    toast(t('team.decisionSaved') || 'Décision enregistrée !');
  }

  editingDecisionRef = null;
  editingDecisionElement = null;
  editingDecisionMode = 'registry';

  if (typeof closeModal === 'function') {
    closeModal('modal-edit-decision');
  } else {
    document.getElementById('modal-edit-decision')?.classList.remove('active');
  }

  const container = document.querySelector('.collab-team-layout');
  if (container) renderRegisterView(container);
}
window.saveDecisionFromModal = saveDecisionFromModal;

window.deleteDecisionFromModal = async function() {
  if (!editingDecisionRef) return;
  const dec = editingDecisionRef;
  const decName = dec.text || t('team.thisDecision') || 'cette décision';
  const confirmMsg = t('team.confirmDeleteDecision', { name: decName }) || `Supprimer cette décision ?`;
  const ok = (typeof showConfirmDialog === 'function')
    ? await showConfirmDialog(confirmMsg, { isDanger: true, confirmLabel: t('common.delete') || 'Supprimer' })
    : confirm(confirmMsg);
  if (!ok) return;

  if (editingDecisionMode === 'note' && editingDecisionElement) {
    editingDecisionElement.remove();
    const editTa = document.getElementById('edit-textarea');
    if (editTa) {
      editTa.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof scheduleAutoSave === 'function') scheduleAutoSave();
    }
    editingDecisionRef = null;
    editingDecisionElement = null;
    editingDecisionMode = 'registry';
    if (typeof closeModal === 'function') closeModal('modal-edit-decision');
    else document.getElementById('modal-edit-decision')?.classList.remove('active');
    toast(t('team.decisionDeleted') || 'Décision supprimée.');
    return;
  }

  // Registry mode: remove from all note files containing this decision
  const norm = (dec.text || '').trim().toLowerCase();
  if (typeof getAllMetadataDecisionEntries === 'function' && typeof window.removeDecisionFromNoteFile === 'function') {
    const targets = getAllMetadataDecisionEntries().filter(e => String(e.text || '').trim().toLowerCase() === norm);
    const paths = [...new Set(targets.map(x => x.notePath).filter(Boolean))];
    for (const p of paths) await window.removeDecisionFromNoteFile(p, dec.text);
  }

  const pIdx = pendingDecisionsList.findIndex(d => d.id === dec.id || d.text === dec.text);
  if (pIdx !== -1) pendingDecisionsList.splice(pIdx, 1);

  const dIdx = decisionsList.findIndex(d => d.id === dec.id || d.text === dec.text);
  if (dIdx !== -1) decisionsList.splice(dIdx, 1);

  editingDecisionRef = null;
  editingDecisionElement = null;
  editingDecisionMode = 'registry';

  if (typeof closeModal === 'function') closeModal('modal-edit-decision');
  else document.getElementById('modal-edit-decision')?.classList.remove('active');

  if (typeof toast === 'function') toast(t('team.decisionDeleted') || 'Décision supprimée.');
  const container = document.querySelector('.collab-team-layout');
  if (container) renderRegisterView(container);
};

async function deleteDecisionItem(dec) {
  if (!dec) return;
  const decName = dec.text || t('team.thisDecision') || 'cette décision';
  const confirmMsg = t('team.confirmDeleteDecision', { name: decName }) || `Supprimer cette décision ?`;
  const ok = (typeof showConfirmDialog === 'function')
    ? await showConfirmDialog(confirmMsg, { isDanger: true, confirmLabel: t('common.delete') || 'Supprimer' })
    : confirm(confirmMsg);
  if (!ok) return;

  const norm = (dec.text || '').trim().toLowerCase();
  if (typeof getAllMetadataDecisionEntries === 'function' && typeof window.removeDecisionFromNoteFile === 'function') {
    const targets = getAllMetadataDecisionEntries().filter(e => String(e.text || '').trim().toLowerCase() === norm);
    const paths = [...new Set(targets.map(x => x.notePath).filter(Boolean))];
    for (const p of paths) await window.removeDecisionFromNoteFile(p, dec.text);
  }

  const pIdx = pendingDecisionsList.findIndex(d => d.id === dec.id || d.text === dec.text);
  if (pIdx !== -1) pendingDecisionsList.splice(pIdx, 1);

  const dIdx = decisionsList.findIndex(d => d.id === dec.id || d.text === dec.text);
  if (dIdx !== -1) decisionsList.splice(dIdx, 1);

  if (typeof toast === 'function') toast(t('team.decisionDeleted') || 'Décision supprimée.');
  const container = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
  if (container) renderRegisterView(container);
}
window.deleteDecisionItem = deleteDecisionItem;

function highlightDecisionFromHash() {
  const hash = window.location.hash || '';
  if (!hash.includes('dec=')) return;
  const match = hash.match(/dec=([^&]+)/);
  if (!match || !match[1]) return;
  const decId = decodeURIComponent(match[1]);
  
  setTimeout(() => {
    const card = document.getElementById(`dec-card-${decId}`) || Array.from(document.querySelectorAll('.decision-card-modern')).find(el => (el.dataset.decText || '').includes(decId));
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      card.classList.add('decision-card-highlight-pulse');
      setTimeout(() => card.classList.remove('decision-card-highlight-pulse'), 3000);
    }
  }, 250);
}
window.highlightDecisionFromHash = highlightDecisionFromHash;


function createTodoFromDecision(decText) {
  if (typeof openNewTodoDialog === 'function') {
    openNewTodoDialog({
      title: `[Décision] ${decText}`,
      priority: 'High'
    });
  }
}
window.createTodoFromDecision = createTodoFromDecision;

let activeWorkstreamSubTab = 'overview'; // 'overview' | 'decisions' | 'tasks' | 'notes' | 'meetings' | 'chat'
let isWorkstreamLoading = false;
let workstreamLoadingName = '';
const REGISTRY_OTHER_PROJECTS_KEY = '__OTHER_WORKSTREAM__';

function _getCollabOverlaysBridge() {
  return typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge || null : null;
}

function _stripWorkstreamHtml(raw) {
  return String(raw || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function _getWorkstreamNotesSource() {
  if (typeof manifest !== 'undefined' && Array.isArray(manifest)) return manifest;
  if (typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) return notesManifest;
  if (typeof window !== 'undefined' && Array.isArray(window.manifest)) return window.manifest;
  if (typeof window !== 'undefined' && Array.isArray(window.notesManifest)) return window.notesManifest;
  return [];
}

function _toWorkstreamNotePreview(n) {
  let summaryText = '';
  if (n.summary) {
    summaryText = _stripWorkstreamHtml(n.summary);
  } else if (typeof cachedPreviews !== 'undefined' && cachedPreviews[n.path]) {
    summaryText = _stripWorkstreamHtml(cachedPreviews[n.path]);
  }
  return {
    path: n.path,
    title: n.title || 'Untitled Note',
    date: n.date || '',
    summaryText: summaryText.slice(0, 150),
    groupTag: n.group_tags?.[0] || '',
    majorTag: n.major_topic_tags?.[0] || '',
    topicTag: n.topic_tags?.[0] || ''
  };
}

function _buildWorkstreamHierarchyNotice(rule, workstreamName) {
  const relations = detectTagGroupHierarchy(rule, workstreamName);
  if (!relations || relations.length === 0) return null;
  const primary = relations[0];
  const tagsFormatted = formatTagGroupSummary(primary.otherRule);
  const params = { workstream: primary.workstream, tags: tagsFormatted };
  let msg;
  let type;
  if (primary.type === 'part_of') {
    type = 'part_of';
    msg = (typeof t === 'function' && t('workstream.partOfWorkstream', params)) || `Part of workstream: ${primary.workstream}: ${tagsFormatted}`;
  } else if (primary.type === 'contains') {
    type = 'contains';
    msg = (typeof t === 'function' && t('workstream.includesWorkstream', params)) || `Includes workstream: ${primary.workstream}: ${tagsFormatted}`;
  } else {
    type = 'matches';
    msg = (typeof t === 'function' && t('workstream.matchesWorkstream', params)) || `Matches workstream: ${primary.workstream}: ${tagsFormatted}`;
  }
  return { type, msg };
}

function _suggestWorkstreamTags(type, query, context) {
  const fl = String(query || '').trim().toLowerCase();
  const known = getKnownWorkstreamTags(type).filter(tag => !fl || tag.toLowerCase().includes(fl));
  const ctx = context || {};
  const otherG = (type !== 'group' && ctx.group && ctx.group !== '*') ? ctx.group.toLowerCase() : null;
  const otherM = (type !== 'major' && ctx.major && ctx.major !== '*') ? ctx.major.toLowerCase() : null;
  const otherT = (type !== 'topic' && ctx.topic && ctx.topic !== '*') ? ctx.topic.toLowerCase() : null;
  const hasContext = !!(otherG || otherM || otherT);
  const notes = hasContext ? _getWorkstreamNotesSource() : [];
  return known.map(tag => {
    let isCoOccurring = false;
    if (hasContext && tag !== '*') {
      const lowerTag = String(tag).toLowerCase();
      isCoOccurring = notes.some(n => {
        const itemGs = (n.group_tags || []).map(v => String(v || '').toLowerCase());
        const itemMs = (n.major_topic_tags || []).map(v => String(v || '').toLowerCase());
        const itemTs = (n.topic_tags || []).map(v => String(v || '').toLowerCase());
        const hasThis = type === 'group' ? itemGs.includes(lowerTag) : type === 'major' ? itemMs.includes(lowerTag) : itemTs.includes(lowerTag);
        if (!hasThis) return false;
        if (otherG && !itemGs.includes(otherG)) return false;
        if (otherM && !itemMs.includes(otherM)) return false;
        if (otherT && !itemTs.includes(otherT)) return false;
        return true;
      });
    }
    return { tag, isCoOccurring };
  });
}

function _refreshTeamPanelRegisterView() {
  const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
  if (c && typeof renderRegisterView === 'function') renderRegisterView(c);
}

function openCreateWorkstreamModal(initialData = {}) {
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  const evaluateSelection = (tags, currentWsName) => {
    const groupVal = (tags.group || '').trim().toLowerCase();
    const majorVal = (tags.major || '').trim().toLowerCase();
    const topicVal = (tags.topic || '').trim().toLowerCase();
    const notes = _getWorkstreamNotesSource();

    let matchingNotes;
    if (!groupVal && !majorVal && !topicVal) {
      matchingNotes = notes.slice(0, 10);
    } else {
      matchingNotes = notes.filter(n => {
        if (!n) return false;
        const itemGs = (n.group_tags || []).map(v => String(v || '').trim().toLowerCase());
        const itemMs = (n.major_topic_tags || []).map(v => String(v || '').trim().toLowerCase());
        const itemTs = (n.topic_tags || []).map(v => String(v || '').trim().toLowerCase());
        const matchG = !groupVal || groupVal === '*' || itemGs.includes(groupVal);
        const matchM = !majorVal || majorVal === '*' || itemMs.includes(majorVal);
        const matchT = !topicVal || topicVal === '*' || itemTs.includes(topicVal);
        return matchG && matchM && matchT;
      });
    }

    return {
      hierarchy: _buildWorkstreamHierarchyNotice({ group: tags.group || '', major: tags.major || '', topic: tags.topic || '' }, currentWsName || ''),
      matchingNotes: matchingNotes.slice(0, 10).map(_toWorkstreamNotePreview),
      totalMatchedNotes: matchingNotes.length
    };
  };

  const finishCreation = async ({ name, prompt, tags }, withSynthesis) => {
    if (!name) {
      toast(t('workstream.nameRequired') || 'Workstream name required!');
      return 'focus-name';
    }
    const groupVal = (tags.group || '').trim();
    const majorVal = (tags.major || '').trim();
    const topicVal = (tags.topic || '').trim();
    if (!groupVal && !majorVal && !topicVal) {
      toast(t('workstream.tagGroupRequiredError') || 'Please configure at least one tag field to define this workstream');
      return 'stay';
    }
    const rule = { id: `rule_${Date.now()}`, group: groupVal, major: majorVal, topic: topicVal };

    const notifyCreated = () => {
      if (typeof initialData?.onCreated === 'function') {
        try { initialData.onCreated(name); } catch (e) { console.error('Error in onCreated callback:', e); }
      }
      window.dispatchEvent(new CustomEvent('workstream-created', { detail: { name } }));
    };

    const existing = typeof getMajorTopicMemory === 'function' ? await getMajorTopicMemory(name, { skipAutoArchive: true }) : null;
    if (existing) {
      const wantOpen = confirm(t('workstream.existsConfirm', { name }) || `A workstream named "${name}" already exists. Would you like to open it instead of overwriting?`);
      if (wantOpen) {
        bridge.closeCreateWorkstreamModal();
        selectedRegistryProject = name;
        _refreshTeamPanelRegisterView();
        notifyCreated();
        return 'stay';
      }
    }

    bridge.closeCreateWorkstreamModal();
    const payload = {
      summary: prompt || `Workstream memory dossier for ${name}.`,
      mappedTags: {
        major_topic_tags: [rule.major].filter(Boolean),
        group_tags: [rule.group].filter(Boolean),
        topic_tags: [rule.topic].filter(Boolean),
        tagGroups: [rule]
      }
    };

    if (withSynthesis) {
      if (typeof WorkstreamMemoryEngine !== 'undefined') {
        await WorkstreamMemoryEngine.saveMajorTopicMemory(name, payload);
      }
      selectedRegistryProject = name;
      _refreshTeamPanelRegisterView();
      notifyCreated();
      openWorkstreamSynthesisModal(name, { prompt });
      return 'stay';
    }

    if (typeof WorkstreamMemoryEngine !== 'undefined') {
      await WorkstreamMemoryEngine.saveMajorTopicMemory(name, payload);
      selectedRegistryProject = name;
      toast(`${t('workstream.createdToast') || 'Workstream memory created'}: "${name}"`);
      _refreshTeamPanelRegisterView();
      notifyCreated();
    }
    return 'stay';
  };

  const initTags = initialData?.tags || {};
  bridge.openCreateWorkstreamModal({
    initialTopicName: initialData?.topicName || '',
    initialPrompt: initialData?.scope || initialData?.prompt || '',
    initialTags: { group: initTags.group || '', major: initTags.major || '', topic: initTags.topic || '' },
    getKnownTags: _suggestWorkstreamTags,
    evaluateSelection,
    onOpenNote: (path) => { if (path) openDecisionNoteOverlay(path); },
    onCreateEmpty: (params) => finishCreation(params, false),
    onCreateAndSynthesize: (params) => finishCreation(params, true)
  });
}
window.openCreateWorkstreamModal = openCreateWorkstreamModal;
window.openWorkstreamDossier = (topicName) => {
  if (typeof DailyReviewController !== 'undefined' && DailyReviewController.openWorkstreamDossier) {
    DailyReviewController.openWorkstreamDossier(topicName);
  } else {
    if (typeof switchTab === 'function') switchTab('decisions');
    if (typeof openTopicMemoryModal === 'function') openTopicMemoryModal(topicName);
  }
};

/**
 * Interactive Workstream AI Synthesis Modal
 * Features: Live step progress loop, candidate scanning stats, interactive agent scoping questions form, and deep synthesis with progress bar and console log
 */
async function openWorkstreamSynthesisModal(topicName, options = {}) {
  if (!topicName) return;
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  let logSeq = 0;
  const stamp = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  const makeLog = (text, type) => ({ id: `ws-log-${++logSeq}`, timestamp: stamp(), text, type });
  const patch = (partial) => bridge.updateWorkstreamSynthesisModal((prev) => ({ ...prev, ...partial }));
  const addLog = (text, type = 'info') => bridge.updateWorkstreamSynthesisModal((prev) => ({
    ...prev,
    consoleLogs: [...prev.consoleLogs, makeLog(text, type)]
  }));
  const progress = (percent, label, logMessage, logType = 'active') => {
    const safePercent = Math.min(100, Math.max(0, parseInt(percent, 10) || 0));
    bridge.updateWorkstreamSynthesisModal((prev) => ({
      ...prev,
      progressPercent: safePercent,
      progressStageLabel: label || prev.progressStageLabel,
      consoleLogs: logMessage ? [...prev.consoleLogs, makeLog(logMessage, logType)] : prev.consoleLogs
    }));
  };

  let lastParams = null;

  const runSynthesisExecution = async (customAnswers, selectedMode) => {
    const isReset = selectedMode === 'reset';
    patch({
      step: 3,
      errorMessage: null,
      progressPercent: 20,
      progressStageLabel: isReset ? 'Secretary AI is rebuilding workstream memory from scratch (0)...' : 'Secretary AI is synthesizing & updating workstream memory...',
      consoleLogs: [makeLog(isReset ? 'Deep synthesis triggered (Start from 0). Rebuilding memory clean from notes...' : 'Deep synthesis triggered (Incremental baseline). Merging updates with current state...', 'active')]
    });

    try {
      progress(35, 'Analyzing candidate notes & context...', 'Parsing excerpts from top candidate notes...');

      let result = null;
      if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.synthesizeWorkstreamMemoryWithAI) {
        result = await WorkstreamMemoryEngine.synthesizeWorkstreamMemoryWithAI(topicName, {
          prompt: options.prompt || '',
          userScopeAnswers: customAnswers,
          synthesisMode: selectedMode,
          onProgress: (stage, data) => {
            if (stage === 'thinking' && data?.thinkingText) {
              addLog(data.thinkingText, 'thinking');
            } else if (stage === 'synthesizing') {
              progress(70, 'Running neural LLM synthesis on deep contexts...', `Running LLM neural synthesis on ${data?.topNotesCount || 10} candidate notes...`);
              if (data?.thinkingText) addLog(data.thinkingText, 'thinking');
            }
          }
        });
      }

      progress(90, 'Formatting Scope & Agent Memory...', 'Writing structured Scope, key facts, milestones, and agent memory dossier...');
      await new Promise(r => setTimeout(r, 400));
      progress(100, 'Memory ready!', 'Synthesis complete! Scope and memory dossier saved.', 'success');

      patch({
        step: 4,
        metrics: {
          keyFactsCount: Array.isArray(result?.keyFacts) ? result.keyFacts.length : 0,
          milestonesCount: Array.isArray(result?.activeMilestones) ? result.activeMilestones.length : 0,
          decisionsCount: Array.isArray(result?.decisions) ? result.decisions.length : 0,
          linkedNotesCount: Array.isArray(result?.associatedNotes) ? result.associatedNotes.length : 0
        }
      });
      _refreshTeamPanelRegisterView();
    } catch (err) {
      console.error('Synthesis failed:', err);
      progress(100, 'Synthesis failed', `Error: ${err.message || err}`, 'error');
      patch({ errorMessage: `Failed to synthesize workstream: ${err.message || String(err)}` });
    }
  };

  bridge.openWorkstreamSynthesisModal({
    topicName,
    step: 1,
    progressPercent: 15,
    progressStageLabel: 'Scanning notes manifest & rules...',
    consoleLogs: [makeLog(`Initializing candidate scan for "${topicName}"...`, 'active')],
    hasExistingMemory: false,
    isQuestionsFromAi: false,
    scopingQuestions: [],
    initialPrompt: options.prompt || '',
    metrics: null,
    errorMessage: null,
    onSynthesize: ({ focusDimensions, userInstructions, selectedMode, quick }) => {
      const answers = quick
        ? { quick: true, instructions: userInstructions || options.prompt || '' }
        : { focusDimensions, userInstructions };
      lastParams = { answers, selectedMode };
      return runSynthesisExecution(answers, selectedMode);
    },
    onRetry: () => (lastParams ? runSynthesisExecution(lastParams.answers, lastParams.selectedMode) : undefined),
    onViewWorkstream: () => {
      selectedRegistryProject = topicName;
      const navBtn = document.getElementById('tab-decisions');
      if (navBtn && typeof switchTab === 'function') switchTab('decisions');
      _refreshTeamPanelRegisterView();
    }
  });

  const memory = (typeof getMajorTopicMemory === 'function') ? await getMajorTopicMemory(topicName, { skipAutoArchive: true }) : null;
  const mapped = memory?.mappedTags || { major_topic_tags: [topicName], topic_tags: [], group_tags: [], tagGroups: [] };
  const allNotesList = _getWorkstreamNotesSource();

  const assignedMajors = Array.from(new Set([topicName, ...(mapped.major_topic_tags || [])])).map(v => String(v).toLowerCase());
  const assignedGroups = (mapped.group_tags || []).map(v => String(v).toLowerCase());
  const assignedTopics = (mapped.topic_tags || []).map(v => String(v).toLowerCase());

  const candidateNotes = allNotesList.filter(n => {
    if (!n) return false;
    const noteMajors = (n.major_topic_tags || []).map(v => String(v).toLowerCase());
    const noteGroups = (n.group_tags || []).map(v => String(v).toLowerCase());
    const noteTopics = (n.topic_tags || []).map(v => String(v).toLowerCase());
    const noteTitle = String(n.title || '').toLowerCase();

    const matchRes = (typeof matchTagsToWorkstreamSelectionGroups === 'function')
      ? matchTagsToWorkstreamSelectionGroups(n, mapped.tagGroups)
      : null;
    const hasTagGroupMatch = matchRes ? matchRes.matched : (mapped.tagGroups || []).some(tg => {
      if (!tg) return false;
      const g = (tg.group || '').trim().toLowerCase();
      const m = (tg.major || '').trim().toLowerCase();
      const tp = (tg.topic || '').trim().toLowerCase();
      if (!g && !m && !tp) return false;
      const matchG = !g || g === '*' || noteGroups.includes(g);
      const matchM = !m || m === '*' || noteMajors.includes(m);
      const matchT = !tp || tp === '*' || noteTopics.includes(tp);
      return matchG && matchM && matchT;
    });

    return hasTagGroupMatch || noteMajors.some(m => assignedMajors.includes(m)) || noteGroups.some(g => assignedGroups.includes(g)) || noteTopics.some(tp => assignedTopics.includes(tp)) || noteTitle.includes(topicName.toLowerCase());
  });

  progress(45, 'Evaluating candidate notes & decisions...', `Found ${candidateNotes.length} matching candidate notes across configured tag rules.`);

  const allDec = (typeof getAllMetadataDecisionEntries === 'function') ? getAllMetadataDecisionEntries() : (typeof decisionsList !== 'undefined' ? decisionsList : []);
  const activeDecisions = allDec.filter(d => {
    if (!d) return false;
    const mTags = (d.major_topic_tags || []).map(v => String(v).toLowerCase());
    const gTags = (d.group_tags || []).map(v => String(v).toLowerCase());
    return mTags.some(m => assignedMajors.includes(m)) || gTags.some(g => assignedGroups.includes(g)) || String(d.text || '').toLowerCase().includes(topicName.toLowerCase());
  });

  progress(75, 'Formulating scoping questions with Secretary AI...', `Identified ${activeDecisions.length} decisions associated with this workstream.`);

  let scopingQuestionsRes = null;
  let isQuestionsFromAi = false;
  try {
    if (typeof LLMService !== 'undefined' && typeof LLMService.generateWorkstreamClarifyingQuestions === 'function') {
      scopingQuestionsRes = await LLMService.generateWorkstreamClarifyingQuestions(topicName, {
        notes: candidateNotes.slice(0, 10),
        decisions: activeDecisions,
        tasks: []
      });
    }
  } catch (_e) {}

  let scopingQuestions = [];
  if (scopingQuestionsRes && typeof scopingQuestionsRes === 'object' && Array.isArray(scopingQuestionsRes.questions)) {
    scopingQuestions = scopingQuestionsRes.questions;
    isQuestionsFromAi = !!scopingQuestionsRes.isAiGenerated;
  } else if (Array.isArray(scopingQuestionsRes)) {
    scopingQuestions = scopingQuestionsRes;
    isQuestionsFromAi = !!scopingQuestionsRes.isAiGenerated;
  }

  if (!Array.isArray(scopingQuestions) || scopingQuestions.length === 0) {
    isQuestionsFromAi = false;
    const tr = (key, fallback) => (typeof t === 'function' ? (t(key) || fallback) : fallback);
    scopingQuestions = [
      {
        id: 'scope_focus',
        question: tr('workstream.scopeQuestionFocus', `Which core dimensions should define the scope of "${topicName}"?`),
        multiSelect: true,
        options: [
          { id: 'deliverables', label: tr('workstream.optDeliverables', 'Key deliverables, milestones & active deadlines'), selectedByDefault: true },
          { id: 'decisions_impact', label: tr('workstream.optDecisions', 'Strategic decisions taken & direct impacts'), selectedByDefault: true },
          { id: 'dependencies', label: tr('workstream.optDependencies', 'Cross-workstream dependencies & external blockers'), selectedByDefault: true },
          { id: 'stakeholders', label: tr('workstream.optStakeholders', 'Key stakeholders, ownership & team governance'), selectedByDefault: false }
        ]
      },
      {
        id: 'scope_boundaries',
        question: tr('workstream.scopeQuestionBoundaries', 'How should historical context and boundaries be recorded?'),
        multiSelect: true,
        options: [
          { id: 'explicit_non_goals', label: tr('workstream.optNonGoals', 'Define explicit Out-of-Scope / Non-Goals to avoid scope creep'), selectedByDefault: true },
          { id: 'include_escalations', label: tr('workstream.optEscalations', 'Document past escalations, critical incidents & resolved conflicts'), selectedByDefault: true },
          { id: 'strict_recent', label: tr('workstream.optRecentOnly', 'Focus primarily on recent notes from the last 30 days'), selectedByDefault: false }
        ]
      }
    ];
  }

  const hasExistingMemory = !!(memory && (memory.summary || memory.scratchpad || (memory.keyFacts && memory.keyFacts.length > 0)));
  patch({ step: 2, hasExistingMemory, isQuestionsFromAi, scopingQuestions });
}
window.openWorkstreamSynthesisModal = openWorkstreamSynthesisModal;

/**
 * Edit Scratchpad Memory Modal (Dark & Light Theme Compliant with Tab Indentation Support)
 */
async function _saveWorkstreamScratchpad(topicName, memory, finalContent) {
  if (typeof saveMajorTopicMemory !== 'function') return;
  await saveMajorTopicMemory(topicName, {
    ...memory,
    scratchpad: finalContent
  });
  toast(`${t('common.saved') || 'Scratchpad memory updated!'}`);
  const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
  if (c) renderRegisterView(c);
}

function openEditScratchpadModal(topicName, memory) {
  const initialText = (memory?.scratchpad || '').trim();
  let initialHtml = initialText;
  if (initialText && !initialText.includes('<') && (initialText.includes('#') || initialText.includes('*') || initialText.includes('-'))) {
    if (typeof marked !== 'undefined' && typeof marked.parse === 'function') {
      initialHtml = marked.parse(initialText);
    }
  }

  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.openScratchpadModal === 'function') {
    overlaysBridge.openScratchpadModal({
      topicName,
      initialHtml: initialHtml || '',
      sanitizeHtml: (raw) => (typeof sanitizeHTML === 'function' ? sanitizeHTML(raw || '') : (raw || '')),
      onAttachRichText: (editorEl) => {
        if (typeof attachRichTextShortcutsAndToolbar === 'function' && editorEl) {
          attachRichTextShortcutsAndToolbar(editorEl);
        }
      },
      onSave: (finalContent) => _saveWorkstreamScratchpad(topicName, memory, finalContent),
    });
  }
}
window.openEditScratchpadModal = openEditScratchpadModal;

function getKnownWorkstreamTags(type) {
  const extraSet = new Set();
  if (typeof knownTagsForType === 'function') {
    (knownTagsForType(type) || []).forEach(t => t && extraSet.add(String(t).trim()));
  }

  const allNotesList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) ? notesManifest : []);
  allNotesList.forEach(n => {
    const list = type === 'group' ? (n.group_tags || []) : type === 'major' ? (n.major_topic_tags || []) : (n.topic_tags || []);
    list.forEach(t => t && extraSet.add(String(t).trim()));
  });

  const allTodos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : ((typeof todosList !== 'undefined' && Array.isArray(todosList)) ? todosList : []);
  allTodos.forEach(t => {
    const list = type === 'group' ? (t.group_tags || []) : type === 'major' ? (t.major_topic_tags || []) : (t.topic_tags || []);
    list.forEach(item => item && extraSet.add(String(item).trim()));
  });

  if (typeof pendingDecisionsList !== 'undefined' && Array.isArray(pendingDecisionsList)) {
    pendingDecisionsList.forEach(d => {
      const list = type === 'group' ? (d.group_tags || []) : type === 'major' ? (d.major_topic_tags || []) : (d.topic_tags || []);
      list.forEach(item => item && extraSet.add(String(item).trim()));
    });
  }
  if (typeof decisionsList !== 'undefined' && Array.isArray(decisionsList)) {
    decisionsList.forEach(d => {
      const list = type === 'group' ? (d.group_tags || []) : type === 'major' ? (d.major_topic_tags || []) : (d.topic_tags || []);
      list.forEach(item => item && extraSet.add(String(item).trim()));
    });
  }

  return Array.from(extraSet).filter(Boolean).sort((a, b) => a.localeCompare(b));
}

function setupWorkstreamSelectionTagEditor(containerEl, initialVal, type, onTagSelect = null, getContextSelected = null) {
  if (!containerEl) return null;
  const tagCss = type === 'group' ? 'group-tag' : type === 'major' ? 'major-tag' : 'topic-tag';
  const tagBg = type === 'group' ? '#bfdbfe' : type === 'major' ? '#fde68a' : '#bbf7d0';
  const tagFg = type === 'group' ? '#1d4ed8' : type === 'major' ? '#9a3412' : '#166534';
  const typeIcon = type === 'group' ? getWsIcon('users', 11) : type === 'major' ? getWsIcon('brain', 11) : getWsIcon('tag', 11);

  containerEl.innerHTML = '';
  let currentVal = initialVal ? String(initialVal).trim() : '';

  const renderPill = (val) => {
    const existingPill = containerEl.querySelector('.tag-pill');
    if (existingPill) existingPill.remove();

    if (!val) return;
    if (typeof window.createTagPill === 'function') {
      const pill = window.createTagPill(val, {
        type,
        cssClass: val === '*' ? 'extra-tag' : '',
        icon: val === '*' ? getWsIcon('globe', 12) : typeIcon,
        title: t('common.clickToRemoveTag', { tag: val }) || 'Remove',
        onRemove: () => {
          pill.remove();
          currentVal = '';
          input.placeholder = t('common.addTagPlaceholder') || '+ Add tag...';
          input.focus();
          if (typeof onTagSelect === 'function') onTagSelect('');
        }
      });
      containerEl.insertBefore(pill, input);
      return;
    }

    const pill = document.createElement('span');
    pill.className = `tag-pill ${val === '*' ? 'extra-tag' : tagCss}`;
    pill.dataset.tag = val;
    pill.innerHTML = `<span>${val === '*' ? getWsIcon('globe', 12) + ' *' : typeIcon + ' ' + escH(val)}</span><button type="button" class="rm" title="${escA(t('common.clickToRemoveTag', { tag: val }) || 'Remove')}">✕</button>`;

    pill.querySelector('.rm')?.addEventListener('click', (e) => {
      e.stopPropagation();
      pill.remove();
      currentVal = '';
      input.placeholder = t('common.addTagPlaceholder') || '+ Add tag...';
      input.focus();
      if (typeof onTagSelect === 'function') onTagSelect('');
    });

    containerEl.insertBefore(pill, input);
  };

  const input = document.createElement('input');
  input.className = 'tag-add';
  input.placeholder = currentVal ? '' : (t('common.addTagPlaceholder') || '+ Add tag...');
  input.title = t('common.clickAndTypeToAddTag') || 'Click to choose tag';

  containerEl.appendChild(input);
  if (currentVal) renderPill(currentVal);

  let dropdown = null;

  function closeDropdown() {
    if (dropdown) {
      dropdown.remove();
      dropdown = null;
    }
  }

  function isTagCoOccurring(tag) {
    if (!tag || tag === '*' || typeof getContextSelected !== 'function') return false;
    const ctx = getContextSelected();
    if (!ctx) return false;
    const otherG = (type !== 'group' && ctx.group && ctx.group !== '*') ? ctx.group.toLowerCase() : null;
    const otherM = (type !== 'major' && ctx.major && ctx.major !== '*') ? ctx.major.toLowerCase() : null;
    const otherT = (type !== 'topic' && ctx.topic && ctx.topic !== '*') ? ctx.topic.toLowerCase() : null;
    if (!otherG && !otherM && !otherT) return false;

    const notes = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) ? notesManifest : []);
    const lowerTag = String(tag).toLowerCase();

    return notes.some(n => {
      const itemGs = (n.group_tags || []).map(t => String(t || '').toLowerCase());
      const itemMs = (n.major_topic_tags || []).map(t => String(t || '').toLowerCase());
      const itemTs = (n.topic_tags || []).map(t => String(t || '').toLowerCase());

      const hasThis = type === 'group' ? itemGs.includes(lowerTag) : type === 'major' ? itemMs.includes(lowerTag) : itemTs.includes(lowerTag);
      if (!hasThis) return false;

      if (otherG && !itemGs.includes(otherG)) return false;
      if (otherM && !itemMs.includes(otherM)) return false;
      if (otherT && !itemTs.includes(otherT)) return false;

      return true;
    });
  }

  function renderDropdown(filter) {
    if (!dropdown) {
      dropdown = document.createElement('div');
      dropdown.className = 'tag-suggest-dropdown';
      dropdown.style.zIndex = '10050';
      document.body.appendChild(dropdown);
    }
    dropdown.innerHTML = '';

    const fl = (filter || '').toLowerCase();
    const allKnown = getKnownWorkstreamTags(type);
    const matching = allKnown.filter(t => !fl || t.toLowerCase().includes(fl));

    function makeChip(tag, isAssigned) {
      const isCoOccurring = !isAssigned && isTagCoOccurring(tag);
      if (typeof window.makeTagChip === 'function') {
        return window.makeTagChip(tag, {
          isAssigned,
          isMatch: isCoOccurring,
          bg: isAssigned ? 'var(--accent)' : tagBg,
          fg: isAssigned ? 'var(--text-on-accent)' : tagFg,
          onRemove: () => {
            currentVal = '';
            const p = containerEl.querySelector('.tag-pill');
            if (p) p.remove();
            input.placeholder = t('common.addTagPlaceholder') || '+ Add tag...';
            closeDropdown();
            if (typeof onTagSelect === 'function') onTagSelect(currentVal);
          },
          onSelect: (selectedTag) => {
            currentVal = selectedTag;
            renderPill(selectedTag);
            input.value = '';
            input.placeholder = '';
            closeDropdown();
            if (typeof onTagSelect === 'function') onTagSelect(currentVal);
          }
        });
      }

      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'tag-suggest-chip ' + (isAssigned ? 'assigned' : 'suggestion') + (isCoOccurring ? ' matching-highlight' : '');
      chip.innerHTML = (isAssigned ? getWsIcon('check', 11) + ' ' : '') + (tag === '*' ? getWsIcon('globe', 11) + ' * (Wildcard)' : escH(tag));
      chip.style.background = isAssigned ? 'var(--accent)' : tagBg;
      chip.style.color = isAssigned ? 'var(--text-on-accent)' : tagFg;
      if (isCoOccurring) {
        chip.style.fontWeight = '700';
        chip.style.opacity = '1';
      }
      chip.title = isAssigned ? t('common.clickToRemoveTag', { tag }) : t('common.clickToAddTag', { tag });

      chip.addEventListener('mousedown', (e) => {
        e.preventDefault();
        if (isAssigned) {
          currentVal = '';
          const p = containerEl.querySelector('.tag-pill');
          if (p) p.remove();
          input.placeholder = t('common.addTagPlaceholder') || '+ Add tag...';
        } else {
          currentVal = tag;
          renderPill(tag);
          input.value = '';
          input.placeholder = '';
        }
        closeDropdown();
        if (typeof onTagSelect === 'function') onTagSelect(currentVal);
      });
      return chip;
    }

    if (currentVal && (!fl || currentVal.toLowerCase().includes(fl))) {
      const sec = document.createElement('div');
      sec.className = 'tag-suggest-section';
      sec.textContent = t('common.assigned') || 'Assigned';
      dropdown.appendChild(sec);
      const row = document.createElement('div');
      row.className = 'tag-suggest-chips';
      row.appendChild(makeChip(currentVal, true));
      dropdown.appendChild(row);
    }

    const unassigned = matching.filter(t => t.toLowerCase() !== currentVal.toLowerCase());
    if (unassigned.length > 0) {
      const sec = document.createElement('div');
      sec.className = 'tag-suggest-section';
      sec.textContent = t('common.other') || 'Existing Tags';
      dropdown.appendChild(sec);
      const row = document.createElement('div');
      row.className = 'tag-suggest-chips';
      unassigned.forEach(t => row.appendChild(makeChip(t, false)));
      dropdown.appendChild(row);
    }

    if (!currentVal && unassigned.length === 0) {
      const em = document.createElement('div');
      em.className = 'tag-suggest-empty';
      em.textContent = t('common.noExistingTagsYet') || 'No existing tags found';
      dropdown.appendChild(em);
    }

    if (typeof window.positionTagDropdown === 'function') {
      window.positionTagDropdown(dropdown, containerEl);
    } else {
      const rect = containerEl.getBoundingClientRect();
      const dropdownHeight = dropdown.offsetHeight || 180;
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < dropdownHeight && rect.top > dropdownHeight) {
        dropdown.style.top = (rect.top - dropdownHeight - 4) + 'px';
      } else {
        dropdown.style.top = (rect.bottom + 4) + 'px';
      }
      dropdown.style.left = rect.left + 'px';
    }
  }

  input.addEventListener('focus', () => renderDropdown(input.value.trim()));
  input.addEventListener('input', () => renderDropdown(input.value.trim()));

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      if (val === '*') {
        currentVal = '*';
        renderPill('*');
        input.value = '';
        input.placeholder = '';
        closeDropdown();
        if (typeof onTagSelect === 'function') onTagSelect('*');
        return;
      }
      // ONLY allow existing tags - creating new tags is disabled in workstream selection
      const allKnown = getKnownWorkstreamTags(type);
      const existing = allKnown.find(t => t.toLowerCase() === val.toLowerCase());
      if (existing) {
        currentVal = existing;
        renderPill(existing);
        input.value = '';
        input.placeholder = '';
        closeDropdown();
        if (typeof onTagSelect === 'function') onTagSelect(existing);
      } else {
        toast(`⚠️ "${val}" is not an existing tag`);
        input.value = '';
        if (dropdown) renderDropdown('');
      }
    } else if (e.key === 'Backspace' && !input.value) {
      if (currentVal) {
        currentVal = '';
        const p = containerEl.querySelector('.tag-pill');
        if (p) p.remove();
        input.placeholder = t('common.addTagPlaceholder') || '+ Add tag...';
        renderDropdown('');
        if (typeof onTagSelect === 'function') onTagSelect('');
      }
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  });

  input.addEventListener('blur', () => {
    setTimeout(() => {
      closeDropdown();
    }, 200);
  });

  containerEl.addEventListener('click', () => {
    input.focus();
  });

  return {
    getValue: () => currentVal,
    setValue: (v) => {
      currentVal = v ? String(v).trim() : '';
      renderPill(currentVal);
      input.placeholder = currentVal ? '' : (t('common.addTagPlaceholder') || '+ Add tag...');
      if (!currentVal) {
        const p = containerEl.querySelector('.tag-pill');
        if (p) p.remove();
      }
    },
    closeDropdown
  };
}

function openAssignTagModal(topicName, memory, editGroupIndex = -1) {
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  const currentMapped = memory?.mappedTags || { major_topic_tags: [], topic_tags: [], group_tags: [], tagGroups: [] };
  const currentTagGroups = Array.isArray(currentMapped.tagGroups) ? [...currentMapped.tagGroups] : [];

  const existingRule = (editGroupIndex >= 0 && currentTagGroups[editGroupIndex]) ? currentTagGroups[editGroupIndex] : null;
  const isEditMode = editGroupIndex >= 0 && !!existingRule;

  const pickList = (primary, winKey) => {
    if (Array.isArray(primary) && primary.length > 0) return primary;
    if (typeof window !== 'undefined' && Array.isArray(window[winKey])) return window[winKey];
    return Array.isArray(primary) ? primary : [];
  };

  const evaluateSelection = (tags) => {
    const groupVal = (tags.group || '').trim().toLowerCase();
    const majorVal = (tags.major || '').trim().toLowerCase();
    const topicVal = (tags.topic || '').trim().toLowerCase();

    const isAllEmpty = !groupVal && !majorVal && !topicVal;
    const isWildcardAll = (!groupVal || groupVal === '*') && (!majorVal || majorVal === '*') && (!topicVal || topicVal === '*');

    const matchEntity = (item) => {
      if (!item) return false;
      if (isAllEmpty || isWildcardAll) return true;
      const itemGs = (item.group_tags || (item.group ? [item.group] : [])).map(v => String(v || '').trim().toLowerCase());
      const itemMs = (item.major_topic_tags || (item.major ? [item.major] : (item.workstream ? [item.workstream] : []))).map(v => String(v || '').trim().toLowerCase());
      const itemTs = (item.topic_tags || (item.topic ? [item.topic] : [])).map(v => String(v || '').trim().toLowerCase());
      const matchG = !groupVal || groupVal === '*' || itemGs.includes(groupVal);
      const matchM = !majorVal || majorVal === '*' || itemMs.includes(majorVal);
      const matchT = !topicVal || topicVal === '*' || itemTs.includes(topicVal);
      return matchG && matchM && matchT;
    };

    const notes = _getWorkstreamNotesSource();
    const matchingNotes = isAllEmpty ? notes : notes.filter(matchEntity);

    const decListSource = pickList(typeof decisionsList !== 'undefined' ? decisionsList : null, 'decisionsList');
    const pendingListSource = pickList(typeof pendingDecisionsList !== 'undefined' ? pendingDecisionsList : null, 'pendingDecisionsList');
    const allDecisions = [...pendingListSource, ...decListSource];
    const matchingDecisions = isAllEmpty ? allDecisions : allDecisions.filter(matchEntity);

    let allTasks = [];
    if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest) && todosManifest.length > 0) allTasks = todosManifest;
    else if (typeof todosList !== 'undefined' && Array.isArray(todosList) && todosList.length > 0) allTasks = todosList;
    else if (typeof window !== 'undefined' && Array.isArray(window.todosManifest)) allTasks = window.todosManifest;
    else if (typeof window !== 'undefined' && Array.isArray(window.todosList)) allTasks = window.todosList;
    const matchingTasks = isAllEmpty ? allTasks : allTasks.filter(matchEntity);

    return {
      isAllEmpty,
      isWildcardAll,
      hierarchy: _buildWorkstreamHierarchyNotice({ group: groupVal, major: majorVal, topic: topicVal }, topicName),
      notesCount: matchingNotes.length,
      decisionsCount: matchingDecisions.length,
      tasksCount: matchingTasks.length,
      totalCovered: matchingNotes.length + matchingDecisions.length + matchingTasks.length,
      previewNotes: matchingNotes.slice(0, 10).map(_toWorkstreamNotePreview),
      previewDecisions: matchingDecisions.slice(0, 10).map(d => ({
        text: d.text || d.title || 'Decision',
        status: d.status || 'Active',
        groupTag: d.group_tags?.[0] || d.group || '',
        majorTag: d.major_topic_tags?.[0] || d.major || '',
        topicTag: d.topic_tags?.[0] || d.topic || ''
      })),
      previewTasks: matchingTasks.slice(0, 10).map(tItem => ({
        title: tItem.title || tItem.text || 'Task',
        dueDate: tItem.dueDate || '',
        isDone: Boolean(tItem.priority === 'Done' || tItem.status === 'completed' || tItem.completed === true || tItem.done === true),
        groupTag: tItem.group_tags?.[0] || tItem.group || '',
        majorTag: tItem.major_topic_tags?.[0] || tItem.major || tItem.workstream || '',
        topicTag: tItem.topic_tags?.[0] || tItem.topic || ''
      }))
    };
  };

  bridge.openAssignTagGroupModal({
    topicName,
    isEditMode,
    initialTags: {
      group: existingRule ? (existingRule.group || '') : '',
      major: existingRule ? (existingRule.major || '') : '',
      topic: existingRule ? (existingRule.topic || '') : ''
    },
    getKnownTags: _suggestWorkstreamTags,
    evaluateSelection,
    onOpenNote: (path) => { if (path) openDecisionNoteOverlay(path); },
    onSave: async (tags) => {
      const groupVal = (tags.group || '').trim();
      const majorVal = (tags.major || '').trim();
      const topicVal = (tags.topic || '').trim();
      const isWildcardAll = (!groupVal || groupVal === '*') && (!majorVal || majorVal === '*') && (!topicVal || topicVal === '*');
      if (isWildcardAll) {
        const confirmed = confirm(t('workstream.wildcardConfirm') || 'This selection group will match ALL notes, decisions, and tasks in your workspace. Are you sure you want to save this wildcard selection?');
        if (!confirmed) return false;
      }

      if (typeof saveMajorTopicMemory === 'function') {
        const mapped = memory.mappedTags || { major_topic_tags: [], topic_tags: [], group_tags: [], tagGroups: [] };
        const tagGroups = Array.isArray(mapped.tagGroups) ? [...mapped.tagGroups] : [];
        const newRule = {
          id: existingRule?.id || `rule_${Date.now()}`,
          group: groupVal,
          major: majorVal,
          topic: topicVal
        };
        if (isEditMode && editGroupIndex >= 0 && editGroupIndex < tagGroups.length) {
          tagGroups[editGroupIndex] = newRule;
        } else {
          tagGroups.push(newRule);
        }
        mapped.tagGroups = tagGroups;

        await saveMajorTopicMemory(topicName, { ...memory, mappedTags: mapped });
        toast(`${t('common.saved') || 'Tag selection saved!'}`);
        _refreshTeamPanelRegisterView();
      }
      return true;
    },
    onDelete: isEditMode ? async () => {
      if (!confirm(t('workstream.deleteSelectionConfirm') || 'Delete this selection group?')) return false;
      if (typeof saveMajorTopicMemory === 'function') {
        const mapped = memory.mappedTags || { major_topic_tags: [], topic_tags: [], group_tags: [], tagGroups: [] };
        const tagGroups = Array.isArray(mapped.tagGroups) ? [...mapped.tagGroups] : [];
        if (editGroupIndex >= 0 && editGroupIndex < tagGroups.length) {
          tagGroups.splice(editGroupIndex, 1);
        }
        mapped.tagGroups = tagGroups;
        await saveMajorTopicMemory(topicName, { ...memory, mappedTags: mapped });
        toast(`${t('common.saved') || 'Selection group removed'}`);
        _refreshTeamPanelRegisterView();
      }
      return true;
    } : undefined
  });
}

function isFullTopicMemory(mem) {
  return !!(mem && (Array.isArray(mem.keyFacts) || Array.isArray(mem.activeMilestones) || Array.isArray(mem.decisions) || typeof mem.scratchpad === 'string' || mem.mappedTags));
}

function openDeleteWorkstreamModal(topicName) {
  if (!topicName) return;
  const modal = document.getElementById('modal-delete-workstream');
  if (!modal) {
    if (confirm((typeof t === 'function' ? t('workstream.deleteModalMessage', { name: topicName }) : '') || `Delete workstream "${topicName}"?`)) {
      if (typeof WorkstreamMemoryEngine !== 'undefined') {
        WorkstreamMemoryEngine.deleteTopicMemory(topicName).then(() => {
          toast(t('workstream.deletedToast') || 'Workstream memory deleted!');
          selectedRegistryProject = REGISTRY_OTHER_PROJECTS_KEY;
          if (typeof renderTeamPanel === 'function') renderTeamPanel();
          if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();
        });
      }
    }
    return;
  }

  const msgEl = document.getElementById('delete-ws-confirm-msg');
  if (msgEl) {
    const rawMsg = (typeof t === 'function' ? t('workstream.deleteModalMessage', { name: topicName }) : '') || `Are you sure you want to delete the workstream "${topicName}"?`;
    msgEl.textContent = rawMsg;
  }

  const confirmBtn = document.getElementById('btn-confirm-delete-ws');
  if (confirmBtn) {
    confirmBtn.onclick = async () => {
      if (typeof closeModal === 'function') closeModal('modal-delete-workstream');
      if (typeof WorkstreamMemoryEngine !== 'undefined') {
        await WorkstreamMemoryEngine.deleteTopicMemory(topicName);
        toast(t('workstream.deletedToast') || 'Workstream memory deleted!');
        selectedRegistryProject = REGISTRY_OTHER_PROJECTS_KEY;
        if (typeof renderTeamPanel === 'function') renderTeamPanel();
        if (typeof renderNotesWorkstreamBar === 'function') renderNotesWorkstreamBar();
      }
    };
  }

  if (typeof openModal === 'function') {
    openModal('modal-delete-workstream');
  } else {
    modal.classList.add('active');
  }
}
window.openDeleteWorkstreamModal = openDeleteWorkstreamModal;

async function renderWorkstreamHeader(topicName, parentContainer, existingMemory = null) {
  if (!topicName || topicName === REGISTRY_ALL_PROJECTS_KEY || topicName === REGISTRY_OTHER_PROJECTS_KEY) return null;

  const validExisting = isFullTopicMemory(existingMemory) ? existingMemory : null;
  const memory = validExisting ||
    (typeof getMajorTopicMemorySync === 'function' ? getMajorTopicMemorySync(topicName) : null) ||
    (typeof getMajorTopicMemory === 'function' ? (await getMajorTopicMemory(topicName, { skipAutoArchive: true })) : null) || {
      topicName,
      summary: '',
      keyFacts: [],
      activeMilestones: [],
      decisions: [],
      openThreads: [],
      participants: [],
      associatedNotes: [],
      scratchpad: '',
      status: 'active',
      pinned: false,
      mappedTags: { major_topic_tags: [topicName], topic_tags: [], group_tags: [], tagGroups: [] }
    };

  const isArchived = memory?.status === 'archived';
  const isPinned = !!memory?.pinned;

  const headerCard = document.createElement('div');
  headerCard.className = 'workstream-dossier-header-bar';
  headerCard.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:nowrap; padding:8px 12px; margin:0 0 6px 0; border:1px solid var(--card-border); background:var(--card-bg-alt); border-radius:8px; flex-shrink:0;';

  headerCard.innerHTML = `
    <div style="display:flex; align-items:center; gap:6px; flex:1; min-width:0;">
      <span style="font-size:1.05rem; font-weight:700; color:var(--accent); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:inline-flex; align-items:center; gap:6px;">${getWsIcon('workstream', 18)} ${escH(topicName)}</span>
      <button type="button" class="btn-icon" id="btn-pin-ws" title="${escA(isPinned ? (t('workstream.unpinTooltip') || 'Unpin workstream') : (t('workstream.pinTooltip') || 'Pin workstream to top'))}" style="background:none; border:none; cursor:pointer; font-size:0.95rem; opacity:${isPinned ? '1' : '0.4'};">
        ${isPinned ? getWsIcon('starFilled', 16) : getWsIcon('star', 16)}
      </button>
      <span class="badge" style="font-size:0.7rem; padding:1px 6px; border-radius:10px; background:${isArchived ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)'}; color:${isArchived ? '#ef4444' : '#10b981'}; border:1px solid ${isArchived ? 'rgba(239,68,68,0.3)' : 'rgba(16,185,129,0.3)'};">
        ${isArchived ? (t('workstream.statusArchived') || 'Archived (>30d)') : (t('workstream.statusActive') || 'Active')}
      </span>
    </div>
    
    <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
      <button type="button" class="btn btn-secondary" style="font-size:0.75rem; padding:4px 10px; font-weight:600; display:inline-flex; align-items:center; gap:4px; height:28px; line-height:1;" id="btn-generate-ai-ws" title="${escA(t('workstream.generateWithAITooltip') || 'Synthesize memory dossier using Secretary AI Agent')}">
        ${getWsIcon('sparkles', 14)} ${escH(t('workstream.aiSynthBtn') || 'Synthèse IA')}
      </button>
      <button type="button" class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px; font-weight:500; height:28px; display:inline-flex; align-items:center; gap:4px; line-height:1;" id="btn-toggle-archive-ws" title="${escA(isArchived ? (t('workstream.reactivateTooltip') || 'Reactivate workstream memory') : (t('workstream.archiveTooltip') || 'Archive workstream memory'))}">
        ${isArchived ? getWsIcon('folderOpen', 14) + ' ' + escH(t('workstream.reactivate') || 'Reactivate') : getWsIcon('archive', 14) + ' ' + escH(t('workstream.archive') || 'Archive')}
      </button>
      <button type="button" class="btn btn-secondary" style="font-size:0.75rem; padding:4px 8px; color:#ef4444; height:28px; display:inline-flex; align-items:center; justify-content:center; line-height:1;" id="btn-delete-ws" title="${escA(t('workstream.deleteTooltip') || 'Delete this workstream memory file')}">
        ${getWsIcon('trash', 14)}
      </button>
    </div>
  `;

  parentContainer.innerHTML = '';
  parentContainer.appendChild(headerCard);

  headerCard.querySelector('#btn-generate-ai-ws')?.addEventListener('click', () => {
    openWorkstreamSynthesisModal(topicName);
  });

  headerCard.querySelector('#btn-pin-ws')?.addEventListener('click', async () => {
    if (typeof saveMajorTopicMemory === 'function') {
      await saveMajorTopicMemory(topicName, {
        ...memory,
        pinned: !isPinned
      });
      toast(isPinned ? (t('workstream.unpinnedToast') || 'Workstream unpinned') : (t('workstream.pinnedToast') || 'Workstream pinned!'));
      if (typeof renderTeamPanel === 'function') renderTeamPanel();
    }
  });

  headerCard.querySelector('#btn-toggle-archive-ws')?.addEventListener('click', async () => {
    if (typeof WorkstreamMemoryEngine !== 'undefined') {
      if (isArchived) {
        await WorkstreamMemoryEngine.unarchiveTopicMemory(topicName);
        toast(t('workstream.reactivatedToast') || 'Workstream reactivated!');
      } else {
        await WorkstreamMemoryEngine.archiveTopicMemory(topicName);
        toast(t('workstream.archivedToast') || 'Workstream archived!');
      }
      if (typeof renderTeamPanel === 'function') renderTeamPanel();
    }
  });

  headerCard.querySelector('#btn-delete-ws')?.addEventListener('click', () => {
    openDeleteWorkstreamModal(topicName);
  });

  return memory;
}

async function renderWorkstreamOverviewTab(topicName, parentContainer, existingMemory = null) {
  if (!topicName || topicName === REGISTRY_ALL_PROJECTS_KEY || topicName === REGISTRY_OTHER_PROJECTS_KEY) return;

  const validExisting = isFullTopicMemory(existingMemory) ? existingMemory : null;
  const memory = validExisting ||
    (typeof getMajorTopicMemorySync === 'function' ? getMajorTopicMemorySync(topicName) : null) ||
    (typeof getMajorTopicMemory === 'function' ? (await getMajorTopicMemory(topicName, { skipAutoArchive: true })) : null) || {
      topicName,
      summary: '',
      keyFacts: [],
      activeMilestones: [],
      decisions: [],
      openThreads: [],
      participants: [],
      associatedNotes: [],
      scratchpad: '',
      status: 'active',
      pinned: false,
      mappedTags: { major_topic_tags: [topicName], topic_tags: [], group_tags: [], tagGroups: [] }
    };

  const overviewView = document.createElement('div');
  overviewView.className = 'workstream-overview-tab';
  overviewView.style.cssText = 'display:flex; flex-direction:column; gap:10px; width:100%;';

  const keyFactsList = Array.isArray(memory.keyFacts) ? memory.keyFacts : [];
  const milestonesList = Array.isArray(memory.activeMilestones) ? memory.activeMilestones : [];
  const openThreadsList = Array.isArray(memory.openThreads) ? memory.openThreads : (Array.isArray(memory.open_threads) ? memory.open_threads : []);
  const scratchpadText = (memory.scratchpad || '').trim();

  let scratchpadHtml = '';
  if (scratchpadText) {
    if (scratchpadText.includes('<') && (scratchpadText.includes('</') || scratchpadText.includes('/>') || scratchpadText.startsWith('<'))) {
      scratchpadHtml = scratchpadText;
    } else if (typeof marked !== 'undefined' && typeof marked.parse === 'function') {
      scratchpadHtml = marked.parse(scratchpadText);
    } else {
      scratchpadHtml = escH(scratchpadText).replace(/\n/g, '<br>');
    }
  }

  const mapped = memory.mappedTags || {};
  const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];
  const groupTags = (mapped.group_tags || []).filter(Boolean);
  const majorTags = (mapped.major_topic_tags || []).filter(Boolean);
  const topicTags = (mapped.topic_tags || []).filter(Boolean);

  const hasWildcard = majorTags.includes('*') || groupTags.includes('*') || topicTags.includes('*') || tagGroups.some(tg => tg && (tg.group === '*' || tg.major === '*' || tg.topic === '*'));
  const isTagless = tagGroups.length === 0 && groupTags.length === 0 && majorTags.length === 0 && topicTags.length === 0;

  const hasScratchpadContent = !!scratchpadText;
  const scratchpadTooltip = hasScratchpadContent
    ? (t('workstream.clickToModify') || 'Click to modify')
    : (t('workstream.editScratchpadTooltip') || 'Click to view & edit agent memory scratchpad');

  const activeSynth = (typeof window !== 'undefined' && window._activeWorkstreamSyntheses) ? window._activeWorkstreamSyntheses.get(topicName) : null;
  const isSynthRunning = !!(activeSynth && activeSynth.status === 'running');

  overviewView.innerHTML = `
    ${isSynthRunning ? `
      <!-- Active Workstream AI Synthesis Live Progress & Console Log Stream Banner -->
      <div class="ws-overview-synthesis-banner" id="ws-overview-synthesis-banner" style="border:1px solid var(--accent); background:rgba(99, 102, 241, 0.06); padding:12px 14px; border-radius:10px; display:flex; flex-direction:column; gap:10px; margin-bottom:4px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-weight:700; font-size:0.88rem; color:var(--text); display:flex; align-items:center; gap:8px;">
            <span class="ws-synthesis-spinner" style="width:14px; height:14px; border:2px solid var(--accent); border-top-color:transparent; border-radius:50%; display:inline-block; animation:spin 0.8s linear infinite;"></span>
            <span id="ws-overview-progress-label">${escH(activeSynth.label || 'Synthesizing workstream memory with Secretary AI...')}</span>
          </span>
          <span id="ws-overview-progress-percent" style="font-weight:700; font-size:0.82rem; color:var(--accent);">${activeSynth.percent || 15}%</span>
        </div>
        <div style="height:6px; background:var(--card-border); border-radius:4px; overflow:hidden;">
          <div id="ws-overview-progress-fill" style="height:100%; background:var(--accent); width:${activeSynth.percent || 15}%; transition:width 0.3s ease;"></div>
        </div>
        <div style="display:flex; flex-direction:column; gap:4px;">
          <div style="font-size:0.72rem; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.05em; display:flex; align-items:center; gap:5px;">
            <span>${getWsIcon('terminal', 13)}</span> <span>${escH(t('workstream.consoleLogTitle') || 'Console Activity Log')}</span>
          </div>
          <div id="ws-overview-console-stream" class="ws-synthesis-console-box" style="max-height:140px; overflow-y:auto; font-family:var(--font-mono, monospace); font-size:0.75rem; background:rgba(0,0,0,0.2); padding:8px 10px; border-radius:6px; border:1px solid var(--card-border);">
            ${(activeSynth.logs || []).map(log => `<div class="ws-console-line"><span class="ws-console-text">${escH(log)}</span></div>`).join('')}
          </div>
        </div>
      </div>
    ` : ''}

    <!-- Scope (Auto-saves on input/blur & rich HTML editable) -->
    <div style="display:flex; flex-direction:column; gap:4px;">
      <div style="font-size:0.78rem; font-weight:600; color:var(--text-muted); display:inline-flex; align-items:center; gap:5px;">
        ${getWsIcon('target', 14)} ${escH(t('workstream.summaryLabel') || 'Workstream Scope:')}
        ${isSynthRunning ? `<span style="font-size:0.72rem; color:var(--accent); font-weight:600; font-style:italic;">(${escH(t('workstream.scopeSynthesizing') || 'Synthesizing...')}...)</span>` : ''}
      </div>
      <div id="ws-dossier-summary" class="field-input workstream-scope-editable" contenteditable="true" style="width:100%; min-height:56px; max-height:220px; overflow-y:auto; font-size:0.84rem; padding:8px 12px; border-radius:6px; border:1px solid var(--card-border); background:var(--card-bg); color:var(--text); line-height:1.5; outline:none; box-sizing:border-box;" title="${escA(t('workstream.summaryInputTooltip') || 'Edit scope and boundaries for this workstream')}" data-placeholder="${escA(t('workstream.summaryPlaceholder') || '1-sentence explanation of the workstream, then bullet points defining in-scope and out-of-scope if needed...')}"></div>
    </div>

    <!-- Assigned Selection Groups Section -->
    <div style="display:flex; flex-direction:column; gap:6px; border:1px solid var(--card-border); border-radius:8px; padding:8px 10px; background:var(--card-bg);">
      <div style="display:flex; flex-direction:column; gap:2px;">
        <div style="font-weight:600; font-size:0.78rem; color:var(--text-muted);">
          ${getWsIcon('tag', 14)} ${escH(t('workstream.selectionGroups') || 'Assigned Selection Groups:')}
        </div>
        <div style="font-size:0.74rem; color:var(--text-muted); line-height:1.4;">
          ${escH(t('workstream.selectionGroupsDesc') || 'Selection groups define which notes, tasks, and decisions belong to this workstream based on combinations of tags.')}
        </div>
      </div>

      <div style="display:flex; flex-wrap:wrap; gap:6px; min-height:26px; align-items:center;">
        ${tagGroups.length > 0 ? tagGroups.map((tg, idx) => {
          const relations = detectTagGroupHierarchy(tg, topicName);
          const relInfo = relations.length > 0 ? relations[0] : null;
          let relBadgeHtml = '';
          if (relInfo) {
            const relText = `${relInfo.workstream}: ${formatTagGroupSummary(relInfo.otherRule)}`;
            const relPrefix = relInfo.type === 'part_of' ? '↳ ' : (relInfo.type === 'contains' ? '↱ ' : '≈ ');
            relBadgeHtml = `<span class="workstream-hierarchy-chip-hint" style="font-size:0.68rem; opacity:0.85; margin-left:4px; padding:1px 5px; border-radius:4px; background:rgba(0,0,0,0.06); font-weight:500;" title="${escA(relInfo.summary)}">${relPrefix}${escH(relText)}</span>`;
          }
          let isActiveMatch = false;
          if (typeof currentNote !== 'undefined' && currentNote) {
            if (typeof matchTagsToSelectionGroup === 'function') {
              isActiveMatch = matchTagsToSelectionGroup(currentNote, tg) && (tg.group || tg.major || tg.topic);
            } else {
              const noteGroups = currentNote.group_tags || [];
              const noteMajors = currentNote.major_topic_tags || [];
              const noteTopics = currentNote.topic_tags || [];
              const grpMatch = !tg.group || tg.group === '*' || noteGroups.some(g => String(g || '').toLowerCase() === String(tg.group || '').toLowerCase());
              const majMatch = !tg.major || tg.major === '*' || noteMajors.some(m => String(m || '').toLowerCase() === String(tg.major || '').toLowerCase());
              const topMatch = !tg.topic || tg.topic === '*' || noteTopics.some(t => String(t || '').toLowerCase() === String(tg.topic || '').toLowerCase());
              if (grpMatch && majMatch && topMatch && (tg.group || tg.major || tg.topic)) {
                isActiveMatch = true;
              }
            }
          }
          return `
          <div class="workstream-selection-chip ${isActiveMatch ? 'is-active-match' : ''}" data-index="${idx}" title="${escA(isActiveMatch ? ((t('workstream.activeSelectionGroupMatch') || 'Active selection group match') + ' - ' + (t('workstream.clickToEditSelection') || 'Click to edit')) : (t('workstream.clickToEditSelection') || 'Click to edit selection group'))}">
            ${isActiveMatch ? `<span style="color:var(--accent); font-weight:700; margin-right:2px;" title="${escA(t('workstream.matchedSelectionGroup') || 'Matched')}">✓</span>` : ''}
            ${tg.group ? `<span style="display:inline-flex; align-items:center; gap:3px;"><span style="opacity:0.85;">${getWsIcon('users', 11)}</span> <strong>${escH(tg.group)}</strong></span>` : ''}
            ${(tg.group && (tg.major || tg.topic)) ? `<span style="opacity:0.4;">·</span>` : ''}
            ${tg.major ? `<span style="display:inline-flex; align-items:center; gap:3px;"><span style="opacity:0.85;">${getWsIcon('brain', 11)}</span> <strong>${escH(tg.major)}</strong></span>` : ''}
            ${(tg.major && tg.topic) ? `<span style="opacity:0.4;">·</span>` : ''}
            ${tg.topic ? `<span style="display:inline-flex; align-items:center; gap:3px;"><span style="opacity:0.85;">${getWsIcon('tag', 11)}</span> <strong>${escH(tg.topic)}</strong></span>` : ''}
            ${(!tg.group && !tg.major && !tg.topic) ? `<span style="display:inline-flex; align-items:center; gap:3px;">${getWsIcon('globe', 12)} ${escH(t('workstream.allMatching') || 'All matching')}</span>` : ''}
            ${relBadgeHtml}
            <button type="button" class="workstream-selection-remove" data-index="${idx}" title="${escA(t('workstream.deleteSelectionGroup') || 'Delete selection')}">✕</button>
          </div>
        `}).join('') : `
          ${(isTagless || hasWildcard) ? `
            <span class="tag-pill" id="btn-wildcard-chip" style="cursor:pointer; font-weight:600; background:rgba(99, 102, 241, 0.12); color:var(--accent); border:1px dashed var(--accent); display:inline-flex; align-items:center; gap:5px;" title="${escA(t('workstream.wildcardChipTooltip') || 'Matches all content. Click to configure specific tags.')}">
              <span>${getWsIcon('globe', 12)} ${escH(t('workstream.allMatching') || 'All matching')}</span>
              <button type="button" class="rm workstream-wildcard-remove" style="background:none; border:none; color:inherit; cursor:pointer; padding:0 2px; line-height:1;" title="${escA(t('workstream.configureTags') || 'Configure tags')}">✕</button>
            </span>
          ` : `
            ${groupTags.map(gt => `
              <span class="tag-pill group-tag" title="${escA(t('workstream.deassociateTooltip') || 'Remove tag')}">
                <span>${getWsIcon('users', 11)} ${escH(gt)}</span>
                <button type="button" class="rm workstream-tag-remove" data-tag-type="group" data-tag="${escA(gt)}" title="${escA(t('workstream.deassociateTooltip') || 'Remove tag')}">✕</button>
              </span>
            `).join('')}

            ${majorTags.map(mt => `
              <span class="tag-pill major-tag" title="${escA(t('workstream.deassociateTooltip') || 'Remove tag')}">
                <span>${getWsIcon('brain', 11)} ${escH(mt)}</span>
                <button type="button" class="rm workstream-tag-remove" data-tag-type="major" data-tag="${escA(mt)}" title="${escA(t('workstream.deassociateTooltip') || 'Remove tag')}">✕</button>
              </span>
            `).join('')}

            ${topicTags.map(tt => `
              <span class="tag-pill topic-tag" title="${escA(t('workstream.deassociateTooltip') || 'Remove tag')}">
                <span>${getWsIcon('tag', 11)} ${escH(tt)}</span>
                <button type="button" class="rm workstream-tag-remove" data-tag-type="topic" data-tag="${escA(tt)}" title="${escA(t('workstream.deassociateTooltip') || 'Remove tag')}">✕</button>
              </span>
            `).join('')}
          `}
        `}

        <button type="button" class="workstream-tag-add-btn" id="btn-assign-tag-modal" title="${escA(t('workstream.addSelectionGroup') || '+ New Selection Group')}">
          <span style="font-size:0.85rem; font-weight:700; line-height:1;">+</span>
          <span>${escH(t('workstream.addSelectionGroupShort') || 'Add')}</span>
        </button>
      </div>
    </div>

    <!-- Split Content Row: Left = Main Points & Open Topics, Right = Pure White Scratchpad HTML -->
    <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; font-size:0.78rem; align-items:stretch;">
      
      <!-- Left Column: Main Points (Key Facts & Milestones) + Open Topics -->
      <div style="display:flex; flex-direction:column; gap:10px;">
        
        <!-- Main Points & Milestones Card -->
        <div style="display:flex; flex-direction:column; gap:8px; border:1px solid var(--card-border); border-radius:8px; padding:10px 12px; background:var(--card-bg); flex:1;">
          <div style="font-weight:700; font-size:0.8rem; color:var(--accent); display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid var(--card-border); padding-bottom:6px;">
            <span style="display:inline-flex; align-items:center; gap:6px;">
              <span>${getWsIcon('pin', 14)} ${escH(t('workstream.mainPoints') || 'Main Points')}</span>
              <span class="badge" style="font-size:0.68rem; padding:1px 6px; border-radius:10px; background:rgba(99,102,241,0.12); color:var(--accent);">${keyFactsList.length}</span>
            </span>
            <span style="display:inline-flex; align-items:center; gap:6px;">
              <span>${getWsIcon('flag', 14)} ${escH(t('workstream.activeMilestones') || 'Milestones')}</span>
              <span class="badge" style="font-size:0.68rem; padding:1px 6px; border-radius:10px; background:rgba(245,158,11,0.12); color:#f59e0b;">${milestonesList.length}</span>
            </span>
          </div>
          
          <div style="display:flex; flex-direction:column; gap:4px; min-height:105px; max-height:220px; overflow-y:auto; padding-right:4px;">
            ${keyFactsList.length > 0 ? keyFactsList.map((fact, fIdx) => {
              const factText = typeof fact === 'string' ? fact : (fact.title || fact.text || JSON.stringify(fact));
              return `
              <div class="ws-point-item" data-point-type="fact" data-point-idx="${fIdx}">
                <div class="ws-point-content">
                  <span style="color:var(--accent); font-weight:700; flex-shrink:0;">•</span>
                  <span class="ws-point-text ws-point-fact-text" style="cursor:pointer; flex:1;" title="${escA(t('workstream.clickToEditPoint') || 'Click to edit this point')}">${escH(factText)}</span>
                </div>
                <button type="button" class="ws-point-remove-btn ws-btn-rm-fact" data-fact-idx="${fIdx}" title="${escA(t('workstream.removeMainPoint') || 'Remove bullet point')}">✕</button>
              </div>
            `}).join('') : `<div style="color:var(--text-muted); font-style:italic; font-size:0.75rem; padding:4px 6px;">${escH(t('workstream.noKeyFacts') || 'No key facts recorded yet')}</div>`}

            ${milestonesList.length > 0 ? `
              <div style="margin-top:6px; padding-top:6px; border-top:1px dashed var(--card-border); display:flex; flex-direction:column; gap:4px;">
                ${milestonesList.map((m, mIdx) => {
                  const mText = typeof m === 'string' ? m : (m.title || m.text || 'Milestone');
                  return `
                  <div class="ws-point-item" data-point-type="milestone" data-point-idx="${mIdx}">
                    <div class="ws-point-content" style="font-weight:600;">
                      <span style="color:#f59e0b; flex-shrink:0;">${getWsIcon('flag', 13)}</span>
                      <span class="ws-point-text ws-point-milestone-text" style="cursor:pointer; flex:1;" title="${escA(t('workstream.clickToEditPoint') || 'Click to edit this point')}">${escH(mText)}</span>
                    </div>
                    <button type="button" class="ws-point-remove-btn ws-btn-rm-milestone" data-milestone-idx="${mIdx}" title="${escA(t('workstream.removeMilestone') || 'Remove milestone')}">✕</button>
                  </div>
                `}).join('')}
              </div>
            ` : ''}
          </div>

          <!-- Add Main Point / Milestone Form -->
          <form class="ws-inline-add-form" id="form-add-main-point">
            <select class="ws-inline-select" id="ws-main-point-type" title="${escA(t('workstream.pointType') || 'Type')}">
              <option value="fact">${escH(t('workstream.bulletPoint') || 'Bullet Point')}</option>
              <option value="milestone">${escH(t('workstream.milestone') || 'Milestone')}</option>
            </select>
            <input type="text" class="ws-inline-input" id="ws-main-point-input" placeholder="${escA(t('workstream.addMainPointPlaceholder') || 'Add bullet point or milestone...')}" title="${escA(t('workstream.addMainPointTooltip') || 'Add bullet point or milestone')}" autocomplete="off" />
            <button type="submit" class="btn btn-secondary ws-inline-add-btn" title="${escA(t('workstream.addMainPointTooltip') || 'Add bullet point or milestone')}">+</button>
          </form>
        </div>

        <!-- Open Topics & Questions Card -->
        <div style="display:flex; flex-direction:column; gap:8px; border:1px solid var(--card-border); border-radius:8px; padding:10px 12px; background:var(--card-bg); flex:1;">
          <div style="font-weight:700; font-size:0.8rem; color:var(--accent); display:flex; align-items:center; justify-content:space-between; border-bottom:1px solid var(--card-border); padding-bottom:6px;">
            <span style="display:inline-flex; align-items:center; gap:6px;">
              <span>${getWsIcon('messageSquare', 14)} ${escH(t('workstream.openThreads') || 'Open Threads / Questions')}</span>
              <span class="badge" style="font-size:0.68rem; padding:1px 6px; border-radius:10px; background:rgba(239,68,68,0.12); color:#ef4444;">${openThreadsList.length}</span>
            </span>
          </div>

          <div style="display:flex; flex-direction:column; gap:4px; min-height:85px; max-height:180px; overflow-y:auto; padding-right:4px;">
            ${openThreadsList.length > 0 ? openThreadsList.map((thread, tIdx) => {
              const thText = typeof thread === 'string' ? thread : (thread.text || thread.title || JSON.stringify(thread));
              return `
              <div class="ws-point-item" data-point-type="thread" data-point-idx="${tIdx}">
                <div class="ws-point-content">
                  <span style="color:#ef4444; flex-shrink:0;">${getWsIcon('helpCircle', 13)}</span>
                  <span class="ws-point-text ws-point-thread-text" style="cursor:pointer; flex:1;" title="${escA(t('workstream.clickToEditThread') || 'Click to edit this question')}">${escH(thText)}</span>
                </div>
                <button type="button" class="ws-point-remove-btn ws-btn-rm-thread" data-thread-idx="${tIdx}" title="${escA(t('workstream.removeOpenTopic') || 'Remove open topic')}">✕</button>
              </div>
            `}).join('') : `<div style="color:var(--text-muted); font-style:italic; font-size:0.75rem; padding:4px 6px;">${escH(t('workstream.noOpenThreads') || 'No open topics or questions recorded yet')}</div>`}
          </div>

          <!-- Add Open Topic Form -->
          <form class="ws-inline-add-form" id="form-add-open-topic">
            <input type="text" class="ws-inline-input" id="ws-open-topic-input" placeholder="${escA(t('workstream.addOpenTopicPlaceholder') || 'Add an open topic or question...')}" title="${escA(t('workstream.addOpenTopicTooltip') || 'Add open topic or question')}" autocomplete="off" />
            <button type="submit" class="btn btn-secondary ws-inline-add-btn" title="${escA(t('workstream.addOpenTopicTooltip') || 'Add open topic or question')}">+</button>
          </form>
        </div>

      </div>

      <!-- Right Column: Pure White Scratchpad HTML Preview (Clickable anywhere to edit) -->
      <div id="ws-scratchpad-preview-box" class="workstream-scratchpad-box" style="display:flex; flex-direction:column; gap:6px; border:1px solid var(--card-border); border-radius:8px; padding:10px 12px; background:var(--card-bg); cursor:pointer; transition:all 0.15s ease;" title="${escA(scratchpadTooltip)}">
        <div style="font-weight:700; font-size:0.8rem; color:var(--accent); display:flex; justify-content:space-between; align-items:center; flex-shrink:0;">
          <span style="display:inline-flex; align-items:center; gap:6px;">
            <span>${getWsIcon('fileText', 14)}</span> <span>${escH(t('workstream.scratchpadPreview') || 'Scratchpad (Agent Memory)')}</span>
          </span>
        </div>

        <div class="workstream-scratchpad-container" style="flex:1;">
          ${scratchpadHtml ? `
            <div class="workstream-scratchpad-html-body">
              ${scratchpadHtml}
            </div>
          ` : `
            <div style="color:#64748b; font-style:italic; font-size:0.82rem; padding:20px 12px; text-align:center; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:6px; min-height:180px;">
              <span style="font-size:1.4rem; opacity:0.6;">${getWsIcon('fileText', 24)}</span>
              <span>${escH(t('workstream.emptyScratchpad') || 'No agent memory notes recorded yet. Click to view or edit...')}</span>
            </div>
          `}
        </div>
      </div>

    </div>
  `;

  parentContainer.innerHTML = '';
  parentContainer.appendChild(overviewView);

  // Scratchpad preview click listener
  const scratchpadBox = overviewView.querySelector('#ws-scratchpad-preview-box');
  if (scratchpadBox) {
    scratchpadBox.addEventListener('click', () => openEditScratchpadModal(topicName, memory));
  }

  // Main Point & Milestone Add Form Submit Listener
  const mainPointForm = overviewView.querySelector('#form-add-main-point');
  if (mainPointForm) {
    mainPointForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inputEl = mainPointForm.querySelector('#ws-main-point-input');
      const typeSelect = mainPointForm.querySelector('#ws-main-point-type');
      const val = (inputEl?.value || '').trim();
      const type = typeSelect?.value || 'fact';

      if (!val) return;

      if (typeof saveMajorTopicMemory === 'function') {
        const updatedMem = { ...memory };
        if (type === 'milestone') {
          const currentMilestones = Array.isArray(updatedMem.activeMilestones) ? [...updatedMem.activeMilestones] : [];
          currentMilestones.push(val);
          updatedMem.activeMilestones = currentMilestones;
          await saveMajorTopicMemory(topicName, updatedMem);
          toast(t('workstream.milestoneAddedToast') || 'Milestone added');
        } else {
          const currentFacts = Array.isArray(updatedMem.keyFacts) ? [...updatedMem.keyFacts] : [];
          currentFacts.push(val);
          updatedMem.keyFacts = currentFacts;
          await saveMajorTopicMemory(topicName, updatedMem);
          toast(t('workstream.mainPointAddedToast') || 'Main point added');
        }

        const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
        if (c && typeof renderRegisterView === 'function') renderRegisterView(c);
      }
    });
  }

  // Remove Main Point (Fact) Listener
  overviewView.querySelectorAll('.ws-btn-rm-fact').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const idx = parseInt(btn.getAttribute('data-fact-idx'), 10);
      if (isNaN(idx)) return;

      if (typeof saveMajorTopicMemory === 'function') {
        const currentFacts = Array.isArray(memory.keyFacts) ? [...memory.keyFacts] : [];
        if (idx >= 0 && idx < currentFacts.length) {
          currentFacts.splice(idx, 1);
          await saveMajorTopicMemory(topicName, { ...memory, keyFacts: currentFacts });
          toast(t('workstream.mainPointRemovedToast') || 'Main point removed');
          const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
          if (c && typeof renderRegisterView === 'function') renderRegisterView(c);
        }
      }
    });
  });

  // Remove Milestone Listener
  overviewView.querySelectorAll('.ws-btn-rm-milestone').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const idx = parseInt(btn.getAttribute('data-milestone-idx'), 10);
      if (isNaN(idx)) return;

      if (typeof saveMajorTopicMemory === 'function') {
        const currentMilestones = Array.isArray(memory.activeMilestones) ? [...memory.activeMilestones] : [];
        if (idx >= 0 && idx < currentMilestones.length) {
          currentMilestones.splice(idx, 1);
          await saveMajorTopicMemory(topicName, { ...memory, activeMilestones: currentMilestones });
          toast(t('workstream.milestoneRemovedToast') || 'Milestone removed');
          const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
          if (c && typeof renderRegisterView === 'function') renderRegisterView(c);
        }
      }
    });
  });

  // Open Topic Add Form Submit Listener
  const openTopicForm = overviewView.querySelector('#form-add-open-topic');
  if (openTopicForm) {
    openTopicForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inputEl = openTopicForm.querySelector('#ws-open-topic-input');
      const val = (inputEl?.value || '').trim();

      if (!val) return;

      if (typeof saveMajorTopicMemory === 'function') {
        const currentThreads = Array.isArray(memory.openThreads)
          ? [...memory.openThreads]
          : (Array.isArray(memory.open_threads) ? [...memory.open_threads] : []);
        currentThreads.push(val);

        await saveMajorTopicMemory(topicName, {
          ...memory,
          openThreads: currentThreads,
          open_threads: currentThreads
        });

        toast(t('workstream.openTopicAddedToast') || 'Open topic added');
        const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
        if (c && typeof renderRegisterView === 'function') renderRegisterView(c);
      }
    });
  }

  // Remove Open Topic Listener
  overviewView.querySelectorAll('.ws-btn-rm-thread').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const idx = parseInt(btn.getAttribute('data-thread-idx'), 10);
      if (isNaN(idx)) return;

      if (typeof saveMajorTopicMemory === 'function') {
        const currentThreads = Array.isArray(memory.openThreads)
          ? [...memory.openThreads]
          : (Array.isArray(memory.open_threads) ? [...memory.open_threads] : []);
        if (idx >= 0 && idx < currentThreads.length) {
          currentThreads.splice(idx, 1);
          await saveMajorTopicMemory(topicName, {
            ...memory,
            openThreads: currentThreads,
            open_threads: currentThreads
          });
          toast(t('workstream.openTopicRemovedToast') || 'Open topic removed');
          const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
          if (c && typeof renderRegisterView === 'function') renderRegisterView(c);
        }
      }
    });
  });

  // Inline editing for main points (facts), milestones, and open questions
  const setupInlinePointEditing = (element, type, idx, initialText) => {
    element.addEventListener('click', (e) => {
      e.stopPropagation();
      if (element.querySelector('input')) return; // Already editing

      const originalText = initialText;
      const input = document.createElement('input');
      input.type = 'text';
      input.value = originalText;
      input.className = 'ws-point-inline-edit';
      input.style.cssText = 'width:100%; font:inherit; color:inherit; background:transparent; border:1px solid var(--accent); border-radius:4px; padding:1px 5px; outline:none; box-sizing:border-box;';
      input.title = type === 'thread'
        ? (t('workstream.clickToEditThread') || 'Click to edit this question')
        : (t('workstream.clickToEditPoint') || 'Click to edit this point');

      let isFinished = false;

      const finishEdit = async (save) => {
        if (isFinished) return;
        isFinished = true;
        const newText = input.value.trim();

        if (save && newText && newText !== originalText) {
          element.textContent = newText;
          if (typeof saveMajorTopicMemory === 'function') {
            const updatedMem = { ...memory };
            if (type === 'fact') {
              const facts = Array.isArray(updatedMem.keyFacts) ? [...updatedMem.keyFacts] : [];
              if (idx >= 0 && idx < facts.length) {
                facts[idx] = newText;
                updatedMem.keyFacts = facts;
              }
            } else if (type === 'milestone') {
              const ms = Array.isArray(updatedMem.activeMilestones) ? [...updatedMem.activeMilestones] : [];
              if (idx >= 0 && idx < ms.length) {
                if (typeof ms[idx] === 'object' && ms[idx] !== null) {
                  ms[idx] = { ...ms[idx], title: newText, text: newText };
                } else {
                  ms[idx] = newText;
                }
                updatedMem.activeMilestones = ms;
              }
            } else if (type === 'thread') {
              const threads = Array.isArray(updatedMem.openThreads) ? [...updatedMem.openThreads] : (Array.isArray(updatedMem.open_threads) ? [...updatedMem.open_threads] : []);
              if (idx >= 0 && idx < threads.length) {
                if (typeof threads[idx] === 'object' && threads[idx] !== null) {
                  threads[idx] = { ...threads[idx], title: newText, text: newText };
                } else {
                  threads[idx] = newText;
                }
                updatedMem.openThreads = threads;
                updatedMem.open_threads = threads;
              }
            }

            await saveMajorTopicMemory(topicName, updatedMem);
            const updateMsg = type === 'thread' ? (t('workstream.questionUpdatedToast') || 'Question updated') : (t('workstream.pointUpdatedToast') || 'Point updated');
            if (typeof toast === 'function') {
              toast(updateMsg);
            } else if (typeof window !== 'undefined' && typeof window.toast === 'function') {
              window.toast(updateMsg);
            }
            const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
            if (c && typeof renderRegisterView === 'function') renderRegisterView(c);
          }
        } else {
          element.textContent = originalText;
        }
      };

      input.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') {
          ke.preventDefault();
          finishEdit(true);
        } else if (ke.key === 'Escape') {
          ke.preventDefault();
          finishEdit(false);
        }
      });

      input.addEventListener('blur', () => {
        finishEdit(true);
      });

      element.innerHTML = '';
      element.appendChild(input);
      input.focus();
      input.select();
    });
  };

  overviewView.querySelectorAll('.ws-point-fact-text').forEach(el => {
    const item = el.closest('.ws-point-item');
    const idx = parseInt(item?.getAttribute('data-point-idx'), 10);
    const initialText = el.textContent.trim();
    setupInlinePointEditing(el, 'fact', idx, initialText);
  });

  overviewView.querySelectorAll('.ws-point-milestone-text').forEach(el => {
    const item = el.closest('.ws-point-item');
    const idx = parseInt(item?.getAttribute('data-point-idx'), 10);
    const initialText = el.textContent.trim();
    setupInlinePointEditing(el, 'milestone', idx, initialText);
  });

  overviewView.querySelectorAll('.ws-point-thread-text').forEach(el => {
    const item = el.closest('.ws-point-item');
    const idx = parseInt(item?.getAttribute('data-point-idx'), 10);
    const initialText = el.textContent.trim();
    setupInlinePointEditing(el, 'thread', idx, initialText);
  });

  // Assign tag modal listener (+ button)
  const assignTagBtn = overviewView.querySelector('#btn-assign-tag-modal');
  if (assignTagBtn) {
    assignTagBtn.addEventListener('click', () => openAssignTagModal(topicName, memory, -1));
  }

  // Selection chips click listener (to edit)
  overviewView.querySelectorAll('.workstream-selection-chip').forEach(chip => {
    chip.addEventListener('click', (e) => {
      if (e.target.closest('.workstream-selection-remove')) return;
      const idx = parseInt(chip.getAttribute('data-index'), 10);
      openAssignTagModal(topicName, memory, isNaN(idx) ? -1 : idx);
    });
  });

  // Remove selection group button listener
  overviewView.querySelectorAll('.workstream-selection-remove').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const idx = parseInt(btn.getAttribute('data-index'), 10);
      if (isNaN(idx)) return;
      if (typeof saveMajorTopicMemory === 'function') {
        const m = memory.mappedTags || { major_topic_tags: [], topic_tags: [], group_tags: [], tagGroups: [] };
        const groups = Array.isArray(m.tagGroups) ? [...m.tagGroups] : [];
        if (idx >= 0 && idx < groups.length) {
          groups.splice(idx, 1);
        }
        m.tagGroups = groups;
        await saveMajorTopicMemory(topicName, { ...memory, mappedTags: m });
        toast(`${t('common.saved') || 'Selection group removed'}`);
        const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
        if (c) renderRegisterView(c);
      }
    });
  });

  // Wildcard chip click listener
  overviewView.querySelectorAll('#btn-wildcard-chip, .workstream-wildcard-remove').forEach(el => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      openAssignTagModal(topicName, memory, -1);
    });
  });

  // Remove tag listener (legacy fallback)
  overviewView.querySelectorAll('.workstream-tag-remove').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const tagToRemove = btn.getAttribute('data-tag');
      const tagType = btn.getAttribute('data-tag-type');
      if (tagToRemove && typeof saveMajorTopicMemory === 'function') {
        const m = memory.mappedTags || { major_topic_tags: [], topic_tags: [], group_tags: [] };
        if (tagType === 'group') {
          m.group_tags = (m.group_tags || []).filter(t => t !== tagToRemove);
        } else if (tagType === 'topic') {
          m.topic_tags = (m.topic_tags || []).filter(t => t !== tagToRemove);
        } else {
          m.major_topic_tags = (m.major_topic_tags || []).filter(t => t !== tagToRemove);
        }
        await saveMajorTopicMemory(topicName, { ...memory, mappedTags: m });
        toast(t('common.saved') || 'Tag unassigned');
        const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
        if (c) renderRegisterView(c);
      }
    });
  });

  // Auto-Save summary on debounce & blur + dynamic contenteditable handling
  const summaryEl = overviewView.querySelector('#ws-dossier-summary');
  if (summaryEl) {
    let rawSummary = (memory?.summary || '').trim() || (memory?.oneSentenceSummary || '').trim();
    if (rawSummary && !rawSummary.includes('<') && (rawSummary.includes('\n') || rawSummary.includes('*') || rawSummary.includes('-'))) {
      if (typeof marked !== 'undefined' && typeof marked.parse === 'function') {
        summaryEl.innerHTML = marked.parse(rawSummary);
      } else {
        summaryEl.innerHTML = escH(rawSummary).replace(/\n/g, '<br>');
      }
    } else {
      summaryEl.innerHTML = rawSummary;
    }

    let summarySaveTimeout = null;
    const triggerAutoSaveSummary = async () => {
      const summaryHtml = summaryEl.innerHTML.trim();
      if (typeof saveMajorTopicMemory === 'function' && summaryHtml !== (memory?.summary || '')) {
        const plain = summaryEl.textContent ? summaryEl.textContent.trim().split(/(?<=[.!?])\s+/)[0].trim() : '';
        await saveMajorTopicMemory(topicName, {
          ...memory,
          summary: summaryHtml,
          oneSentenceSummary: plain,
          status: memory?.status === 'archived' ? 'archived' : 'active',
          pinned: !!memory?.pinned
        });
      }
    };

    summaryEl.addEventListener('input', () => {
      clearTimeout(summarySaveTimeout);
      summarySaveTimeout = setTimeout(triggerAutoSaveSummary, 800);
    });

    summaryEl.addEventListener('blur', () => {
      clearTimeout(summarySaveTimeout);
      triggerAutoSaveSummary();
    });

    if (typeof attachRichTextShortcutsAndToolbar === 'function') {
      attachRichTextShortcutsAndToolbar(summaryEl);
    }
  }

  // Subscribe to live synthesis progress events for this topic
  const onProgressEvent = (e) => {
    if (e.detail?.topicName === topicName) {
      const state = e.detail.state || (window._activeWorkstreamSyntheses ? window._activeWorkstreamSyntheses.get(topicName) : null);
      if (state) {
        const fill = overviewView.querySelector('#ws-overview-progress-fill');
        const pct = overviewView.querySelector('#ws-overview-progress-percent');
        const label = overviewView.querySelector('#ws-overview-progress-label');
        const consoleStream = overviewView.querySelector('#ws-overview-console-stream');

        if (fill) fill.style.width = `${state.percent || 15}%`;
        if (pct) pct.textContent = `${state.percent || 15}%`;
        if (label && state.label) label.textContent = state.label;
        if (consoleStream && Array.isArray(state.logs) && state.logs.length > 0) {
          const lastLog = state.logs[state.logs.length - 1];
          const line = document.createElement('div');
          line.className = 'ws-console-line';
          line.innerHTML = `<span class="ws-console-text">${escH(lastLog)}</span>`;
          consoleStream.appendChild(line);
          consoleStream.scrollTop = consoleStream.scrollHeight;
        }

        if (state.status === 'completed') {
          window.removeEventListener('workstream-synthesis-progress', onProgressEvent);
          const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
          if (c && typeof renderRegisterView === 'function') renderRegisterView(c);
        }
      }
    }
  };
  window.addEventListener('workstream-synthesis-progress', onProgressEvent);
}

async function renderWorkstreamDossierPanel(topicName, parentContainer) {
  return renderWorkstreamHeader(topicName, parentContainer);
}

async function _associateNoteWithWorkstream(topicName, note) {
  if (!note || typeof getMajorTopicMemory !== 'function') return;
  const memory = await getMajorTopicMemory(topicName, { skipAutoArchive: true }) || { topicName, associatedNotes: [] };
  const currentNotes = Array.isArray(memory.associatedNotes) ? memory.associatedNotes : [];
  if (!currentNotes.some(x => (typeof x === 'string' ? x : x.path) === note.path)) {
    currentNotes.push({ id: note.id, title: note.title, path: note.path });
    await saveMajorTopicMemory(topicName, { ...memory, associatedNotes: currentNotes });
    toast(`${t('common.saved') || 'Note associated with'} "${topicName}"`);
    const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
    if (c) renderRegisterView(c);
  }
}

function openAssociateNoteModal(topicName) {
  const notes = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) ? notesManifest : []);

  const overlaysBridge = typeof window !== 'undefined' ? window.__secretaryCollabOverlaysBridge : null;
  if (overlaysBridge && typeof overlaysBridge.openAssociateNoteModal === 'function') {
    overlaysBridge.openAssociateNoteModal({
      topicName,
      notes: notes.map(n => ({ id: n.id, title: n.title || '', path: n.path || '' })),
      onSelectNote: (note) => _associateNoteWithWorkstream(topicName, note),
    });
  }
}

async function deassociateNoteFromWorkstream(topicName, notePathOrId) {
  if (!topicName || typeof getMajorTopicMemory !== 'function') return;
  const memory = await getMajorTopicMemory(topicName, { skipAutoArchive: true });
  if (memory) {
    const updatedAssoc = (memory.associatedNotes || []).filter(n => {
      const p = typeof n === 'string' ? n : (n.path || n.id);
      return p !== notePathOrId;
    });
    await saveMajorTopicMemory(topicName, { ...memory, associatedNotes: updatedAssoc });
    toast(t('common.saved') || 'Note de-associated from workstream!');
    const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
    if (c) renderRegisterView(c);
  }
}

async function deassociateDecisionFromWorkstream(topicName, decisionIdOrText) {
  let found = pendingDecisionsList.find(d => (d.id && d.id === decisionIdOrText) || d.text === decisionIdOrText);
  if (!found) found = decisionsList.find(d => (d.id && d.id === decisionIdOrText) || d.text === decisionIdOrText);
  if (found) {
    const originalMajors = found.major_topic_tags || [];
    const newMajors = originalMajors.filter(t => t !== topicName);
    found.major_topic_tags = newMajors;

    const notePaths = _decisionNotePaths(found);
    if (notePaths.length && typeof window.updateDecisionInFile === 'function') {
      for (const p of notePaths) {
        await window.updateDecisionInFile(p, found.text, {
          status: found.status || 'active',
          authority: found.authority || 'team',
          impact: found.impact || 'high',
          major: newMajors,
          rationale: found.rationale || found.context || '',
          newText: found.text
        });
      }
    }

    toast(t('common.saved') || 'Decision de-associated from workstream!');
    const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
    if (c) renderRegisterView(c);
  }
}

async function deassociateTaskFromWorkstream(topicName, taskIdOrTitle) {
  const rawTodos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest))
    ? todosManifest
    : (typeof todosList !== 'undefined' && Array.isArray(todosList) ? todosList : []);
  const task = rawTodos.find(t => t && (t.id === taskIdOrTitle || t.title === taskIdOrTitle));
  if (task) {
    task.major_topic_tags = (task.major_topic_tags || []).filter(t => t !== topicName);
    task.topic_tags = (task.topic_tags || []).filter(t => t !== topicName);
    if (typeof saveTodos === 'function') {
      saveTodos();
    }
    toast(t('common.saved') || 'Task de-associated from workstream!');
    const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
    if (c) renderRegisterView(c);
  }
}

function doesItemMatchWorkstream(item, topicName, memory) {
  if (!topicName || topicName === REGISTRY_ALL_PROJECTS_KEY) return true;
  if (topicName === REGISTRY_OTHER_PROJECTS_KEY) return false;

  // 1. Check if explicitly in memory.associatedNotes (for notes)
  const assocList = Array.isArray(memory?.associatedNotes) ? memory.associatedNotes : [];
  const isManuallyAssoc = assocList.some(an => {
    if (!an) return false;
    const p = typeof an === 'string' ? an : (an.path || an.id);
    return p && (p === item?.path || p === item?.id || (item?.title && (an.title === item?.title || p === item?.title)));
  });
  if (isManuallyAssoc) return true;

  const mapped = memory?.mappedTags || {};
  const tagGroups = Array.isArray(mapped.tagGroups) ? mapped.tagGroups : [];

  const itemMajors = (item?.major_topic_tags || []).map(t => String(t || '').trim().toLowerCase());
  const itemGroups = (item?.group_tags || []).map(t => String(t || '').trim().toLowerCase());
  const itemTopics = (item?.topic_tags || []).map(t => String(t || '').trim().toLowerCase());

  const topicLower = topicName.toLowerCase();
  if (itemMajors.includes(topicLower)) return true;
  if (item?.workstream && String(item.workstream).toLowerCase().split(',').map(s => s.trim()).includes(topicLower)) return true;
  if (Array.isArray(item?.workstreams) && item.workstreams.some(w => String(w || '').trim().toLowerCase() === topicLower)) return true;

  if (typeof matchTagsToWorkstreamSelectionGroups === 'function') {
    const matchRes = matchTagsToWorkstreamSelectionGroups(item, tagGroups);
    if (matchRes.matched) return true;
  } else if (tagGroups.length > 0) {
    const hasMatch = tagGroups.some(tg => {
      if (!tg) return false;
      const g = String(tg.group || '').trim().toLowerCase();
      const m = String(tg.major || '').trim().toLowerCase();
      const t = String(tg.topic || '').trim().toLowerCase();
      if (!g && !m && !t) return false;
      const matchG = !g || g === '*' || itemGroups.includes(g);
      const matchM = !m || m === '*' || itemMajors.includes(m);
      const matchT = !t || t === '*' || itemTopics.includes(t);
      return matchG && matchM && matchT;
    });
    if (hasMatch) return true;
  }

  const groupTags = (mapped.group_tags || []).map(t => String(t || '').trim().toLowerCase());
  const majorTags = (mapped.major_topic_tags || []).map(t => String(t || '').trim().toLowerCase());
  const topicTags = (mapped.topic_tags || []).map(t => String(t || '').trim().toLowerCase());

  if (majorTags.includes('*') || groupTags.includes('*') || topicTags.includes('*')) return true;
  if (majorTags.some(m => itemMajors.includes(m))) return true;
  if (groupTags.some(g => itemGroups.includes(g))) return true;
  if (topicTags.some(t => itemTopics.includes(t))) return true;

  return false;
}
window.doesItemMatchWorkstream = doesItemMatchWorkstream;

let _isFetchingCatalogForRegistry = false;

function _serializeRegisterDecisionItem(d) {
  const taken = (d.takenNotes && d.takenNotes.length > 0)
    ? d.takenNotes.map(n => ({ noteTitle: n.noteTitle || 'Note', notePath: n.notePath || '' }))
    : (d.noteTitle && d.notePath ? [{ noteTitle: d.noteTitle, notePath: d.notePath }] : []);
  return {
    id: d.id || '',
    text: d.text || '',
    status: d.status || 'active',
    authority: d.authority || (String(d.text || '').toLowerCase().includes('manager') ? 'manager' : 'team'),
    impact: d.impact || 'high',
    date: d.date || '',
    noteTitle: d.noteTitle || '',
    notePath: d.notePath || '',
    takenNotes: taken,
    rawDecision: d,
  };
}

function _buildGroupedRegisterDecisions(projectDecs) {
  const groupedProjectDecs = [];
  const groupedByDecisionKey = new Map();
  for (const decision of projectDecs) {
    const key = `${decision.status || 'active'}::${(decision.text || '').trim().toLowerCase()}`;
    if (!groupedByDecisionKey.has(key)) {
      groupedByDecisionKey.set(key, {
        id: decision.id || key,
        status: decision.status || 'active',
        text: decision.text || '',
        authority: decision.authority || (String(decision.text || '').toLowerCase().includes('manager') ? 'manager' : 'team'),
        impact: decision.impact || 'high',
        taken: [],
        linked: []
      });
    }
    const bucket = groupedByDecisionKey.get(key);
    if (decision.isLinked) bucket.linked.push(decision);
    else bucket.taken.push(decision);
  }

  for (const bucket of groupedByDecisionKey.values()) {
    bucket.taken.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    bucket.linked.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (bucket.linked.length > 0 && bucket.taken.length > 0) {
      const canonical = bucket.taken[0];
      groupedProjectDecs.push({
        ...canonical,
        id: bucket.id,
        status: bucket.status,
        text: bucket.text,
        authority: bucket.authority,
        impact: bucket.impact,
        linkedNotes: bucket.linked,
        takenNotes: bucket.taken
      });
      continue;
    }
    if (bucket.taken.length > 0) {
      bucket.taken.forEach(item => groupedProjectDecs.push({ ...item, id: bucket.id, authority: bucket.authority, impact: bucket.impact, linkedNotes: [], takenNotes: [item] }));
      continue;
    }
    bucket.linked.forEach(item => groupedProjectDecs.push({ ...item, id: bucket.id, authority: bucket.authority, impact: bucket.impact, linkedNotes: [], takenNotes: [] }));
  }

  groupedProjectDecs.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return groupedProjectDecs;
}

function _buildRegisterNoteWeekGroups(projectNotes, manualAssocList) {
  if (!projectNotes || projectNotes.length === 0) return [];
  const sortedNotes = [...projectNotes].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const today = typeof getTodayDateString === 'function' ? getTodayDateString() : new Date().toISOString().slice(0, 10);
  const currentWeekKey = typeof getNoteWeekKey === 'function' ? getNoteWeekKey(today).key : '';
  const lastWeekDate = new Date();
  lastWeekDate.setDate(lastWeekDate.getDate() - 7);
  const lastWeekStr = lastWeekDate.toISOString().slice(0, 10);
  const lastWeekKey = typeof getNoteWeekKey === 'function' ? getNoteWeekKey(lastWeekStr).key : '';

  const weekGroupsMap = new Map();
  sortedNotes.forEach(n => {
    const weekInfo = (typeof getNoteWeekKey === 'function') ? getNoteWeekKey(n.date) : { key: 'unknown', label: n.date || 'Other' };
    const wKey = weekInfo.key || 'unknown';
    if (!weekGroupsMap.has(wKey)) {
      const label = (typeof getWeekLaneLabel === 'function') ? getWeekLaneLabel(wKey, currentWeekKey, lastWeekKey) : (weekInfo.label || wKey);
      weekGroupsMap.set(wKey, { key: wKey, label, notes: [] });
    }
    let summaryHtml = '';
    if (n.summary) {
      summaryHtml = n.summary;
    } else if (typeof cachedPreviews !== 'undefined' && cachedPreviews[n.path]) {
      const raw = cachedPreviews[n.path];
      summaryHtml = (typeof marked !== 'undefined' && typeof marked.parse === 'function') ? marked.parse(raw) : escH(raw);
    }
    const isManuallyAssoc = manualAssocList.some(an => {
      if (!an) return false;
      const p = typeof an === 'string' ? an : (an.path || an.id);
      return p && (p === n.path || p === n.id || (n.title && (an.title === n.title || p === n.title)));
    });
    weekGroupsMap.get(wKey).notes.push({
      id: n.id || '',
      path: n.path || '',
      title: n.title || 'Untitled Note',
      date: n.date || '',
      summaryHtml,
      isManuallyAssoc,
      groupTag: n.group_tags?.[0] || '',
      majorTag: n.major_topic_tags?.[0] || '',
      topicTag: n.topic_tags?.[0] || '',
    });
  });
  return Array.from(weekGroupsMap.values());
}

function _buildRegisterViewState(container, prevScrollTop) {
  refreshDecisionListFromMetadataIfAvailable();
  const decisionSource = [...pendingDecisionsList, ...decisionsList];
  const uncategorizedProjectLabel = t('team.uncategorizedDecisions') || 'Uncategorized';

  const registeredWorkstreams = new Set();
  if (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache && Array.isArray(_topicMemoriesIndexCache.topics)) {
    _topicMemoriesIndexCache.topics.forEach(tm => {
      if (tm && tm.status !== 'archived') {
        const name = tm.topicName || tm.key;
        if (name) registeredWorkstreams.add(name);
      }
    });
  } else if (typeof localStorage !== 'undefined') {
    try {
      const cached = localStorage.getItem('secretary_topic_memories_index_v1');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.topics && Array.isArray(parsed.topics)) {
          parsed.topics.forEach(tm => {
            if (tm && tm.status !== 'archived') {
              const name = tm.topicName || tm.key;
              if (name) registeredWorkstreams.add(name);
            }
          });
        }
      }
    } catch (_) {}
  }

  if (typeof getKnownWorkstreamsList === 'function') {
    try {
      const allNotesList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) ? notesManifest : []);
      const known = getKnownWorkstreamsList(allNotesList);
      if (Array.isArray(known)) {
        known.forEach(name => {
          if (name && typeof name === 'string' && name.trim()) registeredWorkstreams.add(name.trim());
        });
      }
    } catch (_) {}
  }
  if (typeof settings !== 'undefined' && Array.isArray(settings?.workstreams)) {
    settings.workstreams.forEach(ws => {
      const name = typeof ws === 'string' ? ws : ws?.name;
      if (name && ws?.status !== 'archived') registeredWorkstreams.add(String(name).trim());
    });
  }
  if (typeof workstreamsList !== 'undefined' && Array.isArray(workstreamsList)) {
    workstreamsList.forEach(ws => {
      const name = typeof ws === 'string' ? ws : ws?.name;
      if (name && ws?.status !== 'archived') registeredWorkstreams.add(String(name).trim());
    });
  }
  for (const dec of decisionSource) {
    if (dec?.workstream) registeredWorkstreams.add(String(dec.workstream).trim());
    if (Array.isArray(dec?.major_topic_tags)) {
      dec.major_topic_tags.forEach(tag => { if (tag) registeredWorkstreams.add(String(tag).trim()); });
    }
  }

  if (typeof WorkstreamMemoryEngine !== 'undefined' && typeof WorkstreamMemoryEngine.getTopicMemoriesCatalog === 'function' && (!registeredWorkstreams.size) && !_isFetchingCatalogForRegistry) {
    _isFetchingCatalogForRegistry = true;
    WorkstreamMemoryEngine.getTopicMemoriesCatalog().then((catalog) => {
      _isFetchingCatalogForRegistry = false;
      if (Array.isArray(catalog) && catalog.length > 0) {
        const containerEl = document.getElementById('team-panel');
        if (containerEl && containerEl.style.display !== 'none' && activeCollabView === 'registry') {
          if (typeof renderTeamPanel === 'function') {
            renderTeamPanel();
          } else {
            renderRegisterView(containerEl);
          }
        }
      }
    }).catch(() => {
      _isFetchingCatalogForRegistry = false;
    });
  }

  const decisionsByMajor = new Map();
  decisionsByMajor.set(uncategorizedProjectLabel, []);
  registeredWorkstreams.forEach(name => decisionsByMajor.set(name, []));

  for (const dec of decisionSource) {
    const majors = (dec?.major_topic_tags || []).map(x => String(x || '').trim()).filter(Boolean);
    let matchedAny = false;
    for (const major of majors) {
      if (decisionsByMajor.has(major)) {
        decisionsByMajor.get(major).push(dec);
        matchedAny = true;
      }
    }
    for (const wsName of registeredWorkstreams) {
      if (!majors.includes(wsName) && typeof doesItemMatchWorkstream === 'function' && doesItemMatchWorkstream(dec, wsName)) {
        const list = decisionsByMajor.get(wsName);
        if (list && !list.includes(dec)) {
          list.push(dec);
          matchedAny = true;
        }
      }
    }
    if (!matchedAny) {
      decisionsByMajor.get(uncategorizedProjectLabel).push(dec);
    }
  }

  const allMajors = Array.from(registeredWorkstreams).sort((a, b) => {
    const idxA = workstreamCustomOrder.indexOf(a);
    const idxB = workstreamCustomOrder.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    const isPinnedA = favoriteRegistryProjects.has(a) || (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics?.find(tm => tm.topicName === a || tm.key === a)?.pinned);
    const isPinnedB = favoriteRegistryProjects.has(b) || (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics?.find(tm => tm.topicName === b || tm.key === b)?.pinned);
    if (isPinnedA && !isPinnedB) return -1;
    if (!isPinnedA && isPinnedB) return 1;
    return a.localeCompare(b);
  });

  if (!selectedRegistryProject || (selectedRegistryProject !== REGISTRY_ALL_PROJECTS_KEY && selectedRegistryProject !== REGISTRY_OTHER_PROJECTS_KEY && !allMajors.includes(selectedRegistryProject))) {
    selectedRegistryProject = allMajors[0] || REGISTRY_OTHER_PROJECTS_KEY;
  }

  const isOther = selectedRegistryProject === REGISTRY_OTHER_PROJECTS_KEY;
  if (isOther && activeWorkstreamSubTab === 'overview') {
    activeWorkstreamSubTab = 'decisions';
  }

  let currentWsMemory = (typeof getMajorTopicMemorySync === 'function') ? getMajorTopicMemorySync(selectedRegistryProject) : null;
  if (!currentWsMemory && typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics) {
    currentWsMemory = _topicMemoriesIndexCache.topics.find(tm => tm.topicName === selectedRegistryProject || tm.key === selectedRegistryProject);
  }

  let projectDecisions = [];
  if (selectedRegistryProject === REGISTRY_OTHER_PROJECTS_KEY) {
    projectDecisions = decisionsByMajor.get(uncategorizedProjectLabel) || [];
  } else if (selectedRegistryProject === REGISTRY_ALL_PROJECTS_KEY) {
    projectDecisions = decisionSource;
  } else {
    projectDecisions = decisionSource.filter(d => doesItemMatchWorkstream(d, selectedRegistryProject, currentWsMemory));
    if (projectDecisions.length === 0) {
      projectDecisions = decisionsByMajor.get(selectedRegistryProject) || [];
    }
  }

  let projectNotes = [];
  const allNotesList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : ((typeof notesManifest !== 'undefined' && Array.isArray(notesManifest)) ? notesManifest : []);
  if (selectedRegistryProject === REGISTRY_OTHER_PROJECTS_KEY) {
    projectNotes = allNotesList.filter(n => !(n.major_topic_tags || []).some(tag => allMajors.includes(tag)));
  } else {
    projectNotes = allNotesList.filter(n => doesItemMatchWorkstream(n, selectedRegistryProject, currentWsMemory));
  }

  let projectTasks = [];
  const allTasksList = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : ((typeof todosList !== 'undefined' && Array.isArray(todosList)) ? todosList : []);
  if (selectedRegistryProject === REGISTRY_OTHER_PROJECTS_KEY) {
    projectTasks = allTasksList.filter(tsk => !(tsk.major_topic_tags || []).some(tag => allMajors.includes(tag)));
  } else {
    projectTasks = allTasksList.filter(tsk => doesItemMatchWorkstream(tsk, selectedRegistryProject, currentWsMemory));
  }

  let projectMeetingsData = { upcoming: [], past: [] };
  if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.getWorkstreamMeetings) {
    projectMeetingsData = WorkstreamMemoryEngine.getWorkstreamMeetings(selectedRegistryProject, { memory: currentWsMemory });
  }

  const manualAssocList = Array.isArray(currentWsMemory?.associatedNotes) ? currentWsMemory.associatedNotes : [];
  const groupedProjectDecs = _buildGroupedRegisterDecisions(projectDecisions);

  return {
    allMajors: allMajors.map(major => ({
      name: major,
      isPinned: Boolean(favoriteRegistryProjects.has(major) || (typeof _topicMemoriesIndexCache !== 'undefined' && _topicMemoriesIndexCache?.topics?.find(tm => tm.topicName === major || tm.key === major)?.pinned)),
      decisionCount: (decisionsByMajor.get(major) || []).length,
    })),
    selectedProject: selectedRegistryProject,
    isOther,
    isWorkstreamLoading: Boolean(isWorkstreamLoading),
    workstreamLoadingName: workstreamLoadingName || '',
    activeSubTab: activeWorkstreamSubTab || 'overview',
    prevScrollTop,
    tasks: projectTasks.map(tItem => ({
      id: tItem.id || tItem.title || 'chk',
      title: tItem.title || tItem.text || 'Task',
      completed: Boolean(tItem.completed),
      dueDate: tItem.dueDate || '',
    })),
    noteCount: projectNotes.length,
    hasManualNotes: manualAssocList.length > 0,
    noteWeekGroups: _buildRegisterNoteWeekGroups(projectNotes, manualAssocList),
    upcomingMeetingsCount: projectMeetingsData.upcoming.length,
    decisionsTotalCount: projectDecisions.length,
    rawProjectDecisions: projectDecisions.map(_serializeRegisterDecisionItem),
    groupedDecisions: groupedProjectDecs.map(_serializeRegisterDecisionItem),
    searchQuery: registrySearchQuery,
    statusFilter: registryStatusFilter,
    authorityFilter: registryAuthorityFilter,
    impactFilter: registryImpactFilter,
    viewMode: registryViewMode,
    onSelectProject: (projectKey) => {
      selectedRegistryProject = projectKey;
      renderRegisterView(container);
    },
    onReorderWorkstreams: (newOrder) => {
      saveWorkstreamOrder(newOrder);
      renderRegisterView(container);
    },
    onOpenCreateWorkstream: () => openCreateWorkstreamModal(),
    onSubTabChange: (tabKey) => {
      activeWorkstreamSubTab = tabKey;
    },
    onSearchQueryChange: (q) => {
      registrySearchQuery = q;
    },
    onStatusFilterChange: (status) => {
      registryStatusFilter = status;
    },
    onAuthorityFilterChange: (authority) => {
      registryAuthorityFilter = authority;
    },
    onViewModeChange: (mode) => {
      registryViewMode = mode;
    },
    onOpenNewProposedDecision: () => openNewProposedDecisionDialog(),
    onToggleTaskCompleted: (taskId, completed) => {
      const task = projectTasks.find(tItem => (tItem.id || tItem.title || 'chk') === taskId);
      if (task) {
        task.completed = Boolean(completed);
        if (typeof saveTodos === 'function') saveTodos();
      }
    },
    onDeassociateTask: (taskIdOrTitle) => {
      deassociateTaskFromWorkstream(selectedRegistryProject, taskIdOrTitle);
    },
    onAssociateNote: () => openAssociateNoteModal(selectedRegistryProject),
    onClearManualNotes: async () => {
      if (typeof getMajorTopicMemory === 'function' && typeof saveMajorTopicMemory === 'function') {
        const mem = await getMajorTopicMemory(selectedRegistryProject, { skipAutoArchive: true });
        if (mem) {
          await saveMajorTopicMemory(selectedRegistryProject, { ...mem, associatedNotes: [] });
          toast(`${t('workstream.manualNotesClearedToast') || 'Manual note associations cleared!'}`);
          const c = document.querySelector('.collab-team-layout') || document.getElementById('team-panel');
          if (c) renderRegisterView(c);
        }
      }
    },
    onOpenNote: (notePath) => {
      if (notePath) openDecisionNoteOverlay(notePath);
    },
    onDeassociateNote: (notePathOrId) => {
      deassociateNoteFromWorkstream(selectedRegistryProject, notePathOrId);
    },
    onEditDecision: (rawDecision) => {
      openEditDecisionModal(rawDecision);
    },
    onValidateDecision: (decIdOrText) => {
      promoteProposedDecisionToActive(decIdOrText);
    },
    onCreateTodoFromDecision: (decText) => {
      createTodoFromDecision(decText);
    },
    onCopyDecisionLink: (decIdOrText) => {
      copyDecisionHashLink(decIdOrText);
    },
    onCopyDecisionText: (decText) => {
      copyDecisionToClipboard(decText);
    },
    onDeleteDecision: (rawDecision) => {
      deleteDecisionItem(rawDecision);
    },
    onPersistKanbanStatus: (rawDecision, decIdOrText, newStatus) => {
      persistKanbanDecisionStatus(rawDecision, decIdOrText, newStatus);
    },
    mountWorkstreamHeader: (slotEl, onAfterMount) => {
      renderWorkstreamHeader(selectedRegistryProject, slotEl, currentWsMemory).then(() => {
        if (typeof onAfterMount === 'function') onAfterMount();
      }).catch(() => {});
    },
    mountAsyncSubTab: (tabKey, slotEl) => {
      if (tabKey === 'overview' && !isOther) {
        renderWorkstreamOverviewTab(selectedRegistryProject, slotEl, currentWsMemory);
      } else if (tabKey === 'chat') {
        renderWorkstreamChatTab(selectedRegistryProject, slotEl, currentWsMemory);
      } else if (tabKey === 'meetings') {
        renderWorkstreamMeetingsTab(selectedRegistryProject, slotEl, currentWsMemory, projectMeetingsData);
      }
    },
  };
}

function renderRegisterView(container) {
  let prevScrollTop = 0;
  const existingUnified = container?.querySelector?.('.decision-toolbar-unified') || document.querySelector('.decision-toolbar-unified');
  if (existingUnified) {
    prevScrollTop = existingUnified.scrollTop;
  }

  if (
    window.__secretaryCollabBridge &&
    typeof window.__secretaryCollabBridge.syncRegisterView === 'function' &&
    container &&
    container.id === 'collab-team-layout-host'
  ) {
    window.__secretaryCollabBridge.syncRegisterView(_buildRegisterViewState(container, prevScrollTop));
  }
}

// ── Workstream AI Copilot Tab View ──

function buildWorkstreamSystemPrompt(topicName, memory = {}, options = {}) {
  const isOther = (topicName === REGISTRY_OTHER_PROJECTS_KEY);
  const langInfo = options.langInfo || { code: 'en', name: 'English' };

  if (isOther) {
    const allMajors = options.allMajors || (typeof decisionsByMajor !== 'undefined' ? Array.from(decisionsByMajor.keys()).filter(k => k !== uncategorizedProjectLabel) : []);
    const rawTodos = options.todosList || (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest) ? todosManifest : []);
    const allDec = options.decisionsList || (typeof getAllMetadataDecisionEntries === 'function' ? getAllMetadataDecisionEntries() : []);

    const activeTasks = rawTodos.filter(t => !t.completed);
    const uncategorizedTasks = activeTasks.filter(t => !(t.major_topic_tags || []).some(tag => allMajors.includes(tag)));
    const uncategorizedDecisions = (Array.isArray(allDec) ? allDec : []).filter(d => ((d.status || 'active') === 'active' || d.status === 'proposed') && !(d.major_topic_tags || []).some(tag => allMajors.includes(tag)));

    const workstreamsSummary = allMajors.map(wsName => {
      const wsMemory = (typeof getMajorTopicMemorySync === 'function' ? getMajorTopicMemorySync(wsName) : null) || {};
      const wsTasks = activeTasks.filter(t => (t.major_topic_tags || []).includes(wsName));
      const wsMilestones = (wsMemory.activeMilestones || []).map(m => typeof m === 'string' ? m : m.title);
      return {
        name: wsName,
        summary: wsMemory.oneSentenceSummary || wsMemory.summary || 'No summary registered',
        openTaskCount: wsTasks.length,
        topTasks: wsTasks.slice(0, 5),
        milestones: wsMilestones
      };
    });

    const totalOpenTasks = activeTasks.length;

    return `You are the Executive Portfolio Secretary AI Copilot. Your primary mission and purpose is to review all active workstreams, synthesize cross-workstream status, analyze remaining work across all workstreams and uncategorized items, and provide a comprehensive executive overview of remaining work, priorities, and potential bottlenecks.

You possess full access to all workstreams and remaining deliverables across the organization:

1. WORKSTREAM PORTFOLIO OVERVIEW (${workstreamsSummary.length} Workstreams):
${workstreamsSummary.map(ws => `• [${ws.name}] - Scope: ${ws.summary} | Remaining Tasks: ${ws.openTaskCount} | Milestones: ${ws.milestones.join(', ') || 'None'}`).join('\n') || 'No active workstreams'}

2. REMAINING WORK BREAKDOWN BY WORKSTREAM:
${workstreamsSummary.map(ws => `• ${ws.name} (${ws.openTaskCount} remaining tasks):\n` + (ws.topTasks.map(t => `  - ${t.title}${t.dueDate ? ' (Due: ' + t.dueDate + ')' : ''}`).join('\n') || '  - No open tasks')).join('\n') || 'None'}

3. UNCATEGORIZED / OTHER REMAINING WORK (${uncategorizedTasks.length} tasks, ${uncategorizedDecisions.length} decisions):
• Active Uncategorized Tasks:
${uncategorizedTasks.slice(0, 10).map(t => '  - ' + t.title + (t.dueDate ? ' (Due: ' + t.dueDate + ')' : '')).join('\n') || '  - None'}
• Active Uncategorized Decisions:
${uncategorizedDecisions.slice(0, 5).map(d => '  - [' + (d.status || 'active') + '] ' + (d.text || d.title)).join('\n') || '  - None'}

4. TOTAL REMAINING WORK SUMMARY:
• Total Open Tasks across organization: ${totalOpenTasks}
• Total Workstreams: ${workstreamsSummary.length}

EXCELLENCE & INTERACTION DIRECTIVES:
- MANDATORY LANGUAGE DIRECTIVE: You MUST formulate your entire response in ${langInfo.name}.
- Deliver crisp, executive-grade portfolio analysis, clear workstream progress review, remaining work estimate, and actionable priorities.
- If cross-workstream alignment or review is needed, proactively suggest scheduling a strategic meeting specifying attendees and agenda.
- When proposing a meeting, append a strict JSON block at the very end of your reply enclosed in \`\`\`json and \`\`\` with this exact schema:
{
  "suggestedMeetings": [
    {
      "title": "Meeting title in ${langInfo.name}",
      "targetParticipants": ["Name 1", "Name 2"],
      "durationMinutes": 30,
      "reason": "Strategic rationale in ${langInfo.name}",
      "agenda": ["Point 1", "Point 2", "Point 3"]
    }
  ]
}`;
  }

  const activeDec = (options.activeDec || []).filter(d => (d.status || 'active') === 'active' || (d.status === 'proposed'));
  const activeTasks = options.activeTasks || [];
  const meetingsData = options.meetingsData || { upcoming: [], past: [] };

  return `You are the dedicated Secretary AI Copilot and Executive Chief of Staff for the Workstream "${topicName}".
You possess full access to the strategic scope, decision log, open threads, active deliverables, and calendar events for this workstream:

1. WORKSTREAM SCOPE & BOUNDARIES:
${memory.summary || 'Not specified'}

2. KEY FACTS & CONTEXT (${(memory.keyFacts || []).length}):
${(memory.keyFacts || []).map(f => '- ' + f).join('\n') || 'None logged'}

3. ACTIVE MILESTONES & GOALS:
${(memory.activeMilestones || []).map(m => '- ' + (typeof m === 'string' ? m : m.title)).join('\n') || 'None'}

4. DECISION REGISTER (${activeDec.length}):
${activeDec.map(d => '- [' + (d.status || 'active') + '] ' + (d.text || d.title)).join('\n') || 'None'}

5. OPEN THREADS & BLOCKERS (${(memory.openThreads || []).length}):
${(memory.openThreads || []).map(q => '- ❓ ' + q).join('\n') || 'None'}

6. ACTIVE TASKS & DELIVERABLES (${activeTasks.length}):
${activeTasks.slice(0, 10).map(t => '- ' + t.title + (t.dueDate ? ' (Due: ' + t.dueDate + ')' : '')).join('\n') || 'None'}

7. STAKEHOLDERS & COLLABORATORS:
${(memory.participants || []).join(', ') || 'Team'}

8. PLANNER MEETINGS (Upcoming: ${meetingsData.upcoming.length}, Past: ${meetingsData.past.length}):
${meetingsData.upcoming.slice(0, 5).map(e => '- [' + e.date + ' ' + (e.startTime || '') + '] ' + e.title + ' (Attendees: ' + (e.collaborators || []).join(', ') + ')').join('\n') || 'No upcoming meetings scheduled'}

EXCELLENCE & INTERACTION DIRECTIVES:
- MANDATORY LANGUAGE DIRECTIVE: You MUST formulate your entire response in ${langInfo.name}.
- Deliver crisp, executive-grade, structured analyses, sharp strategic clarity, and directly actionable solutions.
- If an open question, milestone, or blocker requires multi-stakeholder alignment, proactively suggest scheduling a strategic meeting specifying attendees and an itemized agenda.
- When proposing a meeting, append a strict JSON block at the very end of your reply enclosed in \`\`\`json and \`\`\` with this exact schema:
{
  "suggestedMeetings": [
    {
      "title": "Meeting title in ${langInfo.name}",
      "targetParticipants": ["Name 1", "Name 2"],
      "durationMinutes": 30,
      "reason": "Strategic rationale in ${langInfo.name}",
      "agenda": ["Point 1", "Point 2", "Point 3"]
    }
  ]
}`;
}

if (typeof window !== 'undefined') {
  window.buildWorkstreamSystemPrompt = buildWorkstreamSystemPrompt;
}

async function renderWorkstreamChatTab(topicName, parentContainer, currentWsMemory) {
  parentContainer.innerHTML = '';

  const isAiSetup = (typeof LLMService !== 'undefined' && typeof LLMService.isSetup === 'function')
    ? LLMService.isSetup()
    : false;

  if (!isAiSetup) {
    if (typeof renderAiOnboardingHTML === 'function') {
      parentContainer.innerHTML = renderAiOnboardingHTML();
    } else if (typeof AIChatController !== 'undefined' && typeof AIChatController.renderOnboardingHTML === 'function') {
      parentContainer.innerHTML = AIChatController.renderOnboardingHTML();
    } else {
      const headerText = (typeof t === 'function' ? t('chat.tabTitle') : '') || 'AI Chat';
      const introText = (typeof t === 'function' ? t('chat.onboardingIntro') : '') || 'Local LLM features are currently disabled. You can easily enable a local LLM from the settings panel to chat, fetch contexts, and orchestrate planner events.';
      const stepsTitle = (typeof t === 'function' ? t('chat.onboardingStepsTitle') : '') || 'How to setup your local AI Agent';
      const btnText = (typeof t === 'function' ? t('chat.goToPreferences') : '') || 'Go to Preferences';
      const btnTooltip = (typeof t === 'function' ? t('chat.goToPreferencesTooltip') : '') || 'Open AI configuration settings';
      parentContainer.innerHTML = `
        <div class="chat-onboarding">
          <h2>💬 ${escH(headerText)}</h2>
          <p>${escH(introText)}</p>
          <div class="chat-onboarding-steps">
            <h3>🛠️ ${escH(stepsTitle)}</h3>
            <ol>
              <li><strong>LM Studio</strong>:
                <ul>
                  <li>Download and open LM Studio.</li>
                  <li>Download a model (e.g. <code>qwen2.5-coder-7b-instruct</code>).</li>
                  <li>Go to the Local Server tab and click "Start Server" (runs on <code>http://localhost:1234/v1</code>).</li>
                </ul>
              </li>
              <li><strong>Ollama</strong>:
                <ul>
                  <li>Install Ollama and run <code>ollama run qwen2.5-coder:7b</code> in your terminal.</li>
                  <li>Ollama exposes an OpenAI-compatible endpoint at <code>http://localhost:11434/v1</code>.</li>
                </ul>
              </li>
              <li><strong>Jan</strong>:
                <ul>
                  <li>Open Jan, download a model, and click "Start Server" on the Local API page (runs on <code>http://localhost:1337/v1</code>).</li>
                </ul>
              </li>
            </ol>
          </div>
          <button class="btn btn-primary" onclick="if (typeof switchTab === 'function') switchTab('prefs'); if (typeof switchPrefsTab === 'function') switchPrefsTab('ai');" title="${escA(btnTooltip)}" style="margin-top: 1rem; padding: var(--space-3) var(--space-6);">
            ⚙️ ${escH(btnText)}
          </button>
        </div>
      `;
    }
    return;
  }

  const chatLayout = document.createElement('div');
  chatLayout.className = 'workstream-chat-layout';

  const isOther = (topicName === REGISTRY_OTHER_PROJECTS_KEY);
  const displayTopicName = isOther
    ? (t('workstream.otherTab') || 'Other')
    : (topicName === REGISTRY_ALL_PROJECTS_KEY ? (t('team.filterAll') || 'All') : (topicName || 'Workstream'));

  let chatData = { topicName, messages: [], thinkingEffort: 'medium' };
  try {
    if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.loadWorkstreamChat) {
      chatData = await WorkstreamMemoryEngine.loadWorkstreamChat(topicName);
    }
  } catch (err) {
    console.warn('Could not load workstream chat history:', err);
  }

  let currentEffort = chatData.thinkingEffort || 'medium';
  let isGenerating = false;
  let abortController = null;

  const starterChipsHTML = isOther ? `
    <button type="button" class="workstream-starter-chip" data-prompt="${escA(t('workstream.promptPortfolioOverview') || 'Overview of remaining work by workstream')}">${getWsIcon('target', 13)} ${escH(t('workstream.promptPortfolioOverview') || 'Overview of remaining work by workstream')}</button>
    <button type="button" class="workstream-starter-chip" data-prompt="${escA(t('workstream.promptCrossWorkstreamBlockers') || 'Synthesis of global blockers & risks')}">${getWsIcon('search', 13)} ${escH(t('workstream.promptCrossWorkstreamBlockers') || 'Synthesis of global blockers & risks')}</button>
    <button type="button" class="workstream-starter-chip" data-prompt="${escA(t('workstream.promptUnassignedTasks') || 'Uncategorized tasks & remaining work')}">${getWsIcon('checkSquare', 13)} ${escH(t('workstream.promptUnassignedTasks') || 'Uncategorized tasks & remaining work')}</button>
    <button type="button" class="workstream-starter-chip" data-prompt="${escA(t('workstream.promptPriorityNextSteps') || 'Priorities & next steps for progress')}">${getWsIcon('bolt', 13)} ${escH(t('workstream.promptPriorityNextSteps') || 'Priorities & next steps for progress')}</button>
  ` : `
    <button type="button" class="workstream-starter-chip" data-prompt="${escA(t('workstream.promptStateOfUnion') || 'État des lieux & Priorités')}">${getWsIcon('target', 13)} ${escH(t('workstream.promptStateOfUnion') || 'État des lieux & Priorités')}</button>
    <button type="button" class="workstream-starter-chip" data-prompt="${escA(t('workstream.promptOpenQuestions') || 'Blocages & Sujets ouverts')}">${getWsIcon('search', 13)} ${escH(t('workstream.promptOpenQuestions') || 'Blocages & Sujets ouverts')}</button>
    <button type="button" class="workstream-starter-chip" data-prompt="${escA(t('workstream.promptReviewMeetings') || 'Passer en revue les réunions')}">${getWsIcon('calendar', 13)} ${escH(t('workstream.promptReviewMeetings') || 'Passer en revue les réunions')}</button>
    <button type="button" class="workstream-starter-chip" data-prompt="${escA(t('workstream.promptSuggestMeetings') || 'Suggérer des réunions stratégiques')}">${getWsIcon('lightbulb', 13)} ${escH(t('workstream.promptSuggestMeetings') || 'Suggérer des réunions stratégiques')}</button>
    <button type="button" class="workstream-starter-chip" data-prompt="${escA(t('workstream.promptNextSteps') || 'Prochaines étapes concrètes')}">${getWsIcon('bolt', 13)} ${escH(t('workstream.promptNextSteps') || 'Prochaines étapes concrètes')}</button>
  `;

  chatLayout.innerHTML = `
    <div class="workstream-chat-header">
      <div style="display:flex; align-items:center; gap:8px; font-weight:700; color:var(--text);">
        <span>${getWsIcon('bot', 18)}</span>
        <span>${escH(t('workstream.copilotHeader') || 'Copilote IA :')} ${escH(displayTopicName)}</span>
        <span class="badge" style="font-size:0.68rem; padding:1px 6px; border-radius:10px; background:rgba(99, 102, 241, 0.12); color:var(--accent); border:1px solid rgba(99, 102, 241, 0.25);">Context-Aware</span>
      </div>
      <div style="display:flex; align-items:center; gap:8px;">
        <div style="display:inline-flex; align-items:center; gap:4px; font-size:0.75rem; color:var(--text-muted);">
          <span>${escH(t('common.thinkingEffort') || 'Effort:')}</span>
          <select id="ws-chat-effort-select" class="field-input" style="padding:2px 6px; font-size:0.72rem; border-radius:4px; height:24px;">
            <option value="low" ${currentEffort === 'low' ? 'selected' : ''}>Low</option>
            <option value="medium" ${currentEffort === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="high" ${currentEffort === 'high' ? 'selected' : ''}>High</option>
          </select>
        </div>
        <button type="button" class="btn btn-secondary" id="btn-clear-ws-chat" style="padding:2px 8px; font-size:0.72rem; height:24px;" title="${escA(t('workstream.clearChatTooltip') || 'Clear conversation history')}">
          ${getWsIcon('trash', 12)} ${escH(t('common.clear') || 'Clear')}
        </button>
      </div>
    </div>

    <div class="workstream-chat-history" id="ws-chat-history">
      <!-- Messages rendered here -->
    </div>

    <div class="workstream-chat-starters">
      ${starterChipsHTML}
    </div>

    <div class="workstream-chat-input-bar">
      <textarea id="ws-chat-input" class="workstream-chat-textarea" placeholder="${escA(t('workstream.chatPlaceholder') || 'Poser une question, demander une analyse ou ordonner une action...')}" rows="1"></textarea>
      <button type="button" class="btn btn-primary" id="btn-send-ws-chat" style="height:36px; padding:0 14px; font-weight:600; display:inline-flex; align-items:center; justify-content:center;" title="${escA(t('common.send') || 'Send')}">
        ${getWsIcon('send', 14)}
      </button>
    </div>
  `;

  parentContainer.appendChild(chatLayout);

  const historyEl = chatLayout.querySelector('#ws-chat-history');
  const inputEl = chatLayout.querySelector('#ws-chat-input');
  const sendBtn = chatLayout.querySelector('#btn-send-ws-chat');
  const effortSelect = chatLayout.querySelector('#ws-chat-effort-select');
  const clearBtn = chatLayout.querySelector('#btn-clear-ws-chat');

  effortSelect?.addEventListener('change', () => {
    currentEffort = effortSelect.value;
    chatData.thinkingEffort = currentEffort;
    if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.saveWorkstreamChat) {
      WorkstreamMemoryEngine.saveWorkstreamChat(topicName, chatData);
    }
  });

  clearBtn?.addEventListener('click', async () => {
    chatData.messages = [];
    if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.clearWorkstreamChat) {
      await WorkstreamMemoryEngine.clearWorkstreamChat(topicName);
    }
    renderMessages();
    toast(t('common.cleared') || 'Historique effacé');
  });

  const renderMessages = () => {
    if (!historyEl) return;
    historyEl.innerHTML = '';

    if (!chatData.messages || chatData.messages.length === 0) {
      const welcome = document.createElement('div');
      welcome.style.cssText = 'color:var(--text-muted); font-size:0.85rem; text-align:center; padding:2rem 1rem; display:flex; flex-direction:column; align-items:center; gap:8px; line-height:1.5;';
      const welcomeDescText = isOther
        ? (t('workstream.otherWelcomeDesc') || 'I review all workstreams to give you a clear overview of remaining work, priorities, and uncategorized tasks.')
        : (t('workstream.welcomeDesc') || 'Je connais l\'ensemble des objectifs, décisions, notes, tâches et réunions de cet axe de travail. Posez-moi une question ou utilisez les boutons rapides ci-dessous.');

      welcome.innerHTML = `
        <span style="opacity:0.85;">${getWsIcon('bot', 32)}</span>
        <div style="font-weight:700; color:var(--text);">${escH(displayTopicName)} — ${escH(t('workstream.copilotHeader') || 'Copilote IA')}</div>
        <div style="max-width:440px;">${escH(welcomeDescText)}</div>
      `;
      historyEl.appendChild(welcome);
      return;
    }

    chatData.messages.forEach(msg => {
      const msgWrap = document.createElement('div');
      msgWrap.className = `workstream-chat-msg ${msg.role === 'user' ? 'user' : 'assistant'}`;

      let rawContent = msg.content || '';
      if (msg.role === 'assistant') {
        rawContent = rawContent
          .replace(/```(?:json)?\s*\{[\s\S]*?"suggestedMeetings"[\s\S]*?\}\s*```/gi, '')
          .replace(/\{[\s\r\n]*"suggestedMeetings"[\s\S]*\}\s*$/gi, '')
          .trim();
      }

      let formattedBody = '';
      if (msg.role === 'assistant' && typeof marked !== 'undefined' && typeof marked.parse === 'function') {
        formattedBody = marked.parse(rawContent);
      } else {
        formattedBody = escH(rawContent).replace(/\n/g, '<br>');
      }

      msgWrap.innerHTML = `
        <div class="workstream-chat-bubble ${msg.role === 'user' ? 'workstream-chat-bubble-user' : 'workstream-chat-bubble-ai'}">
          ${formattedBody}
        </div>
      `;

      // Render any interactive suggested meeting cards from the assistant
      if (Array.isArray(msg.suggestedMeetings) && msg.suggestedMeetings.length > 0) {
        msg.suggestedMeetings.forEach(sug => {
          const card = document.createElement('div');
          card.className = 'workstream-suggested-card';
          card.style.cssText = 'margin-top:8px; border-left:3px solid var(--accent);';
          card.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <span style="font-weight:700; font-size:0.88rem; color:var(--accent); display:inline-flex; align-items:center; gap:4px;">${getWsIcon('calendar', 13)} ${escH(sug.title || 'Réunion suggérée')}</span>
              <span class="badge" style="font-size:0.68rem; padding:1px 6px; display:inline-flex; align-items:center; gap:3px;">${getWsIcon('clock', 11)} ${sug.durationMinutes || 30} min</span>
            </div>
            <div style="font-size:0.8rem; color:var(--text-muted);">${escH(sug.reason || '')}</div>
            <div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:2px;">
              ${(sug.targetParticipants || []).map(p => `<span class="badge" style="font-size:0.68rem; padding:1px 6px; background:rgba(99,102,241,0.12); color:var(--accent);">${getWsIcon('user', 11)} ${escH(p)}</span>`).join('')}
            </div>
            ${Array.isArray(sug.agenda) && sug.agenda.length > 0 ? `
              <ul style="margin:4px 0 6px 16px; padding:0; font-size:0.8rem; color:var(--text);">
                ${sug.agenda.map(a => `<li>${escH(a)}</li>`).join('')}
              </ul>
            ` : ''}
            <button type="button" class="btn btn-primary btn-book-suggested" style="font-size:0.75rem; padding:4px 10px; font-weight:600; align-self:flex-start; margin-top:4px;" title="${escA(t('workstream.scheduleInPlanner') || 'Schedule in Planner')}">
              ${getWsIcon('calendar', 13)} ${escH(t('workstream.scheduleInPlanner') || 'Planifier dans le Planner')}
            </button>
          `;

          card.querySelector('.btn-book-suggested')?.addEventListener('click', () => {
            openScheduleMeetingModal(sug, topicName);
          });

          msgWrap.appendChild(card);
        });
      }

      historyEl.appendChild(msgWrap);
    });

    historyEl.scrollTop = historyEl.scrollHeight;
  };

  renderMessages();

  // Handle Starter chips
  chatLayout.querySelectorAll('.workstream-starter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const promptText = chip.getAttribute('data-prompt');
      if (promptText && inputEl) {
        inputEl.value = promptText;
        handleSendMessage();
      }
    });
  });

  // Handle Send Message
  const handleSendMessage = async () => {
    const text = (inputEl.value || '').trim();
    if (!text || isGenerating) return;

    inputEl.value = '';
    inputEl.style.height = 'auto';

    chatData.messages.push({
      id: 'msg-' + Date.now(),
      role: 'user',
      content: text,
      timestamp: new Date().toISOString()
    });

    renderMessages();
    if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.saveWorkstreamChat) {
      await WorkstreamMemoryEngine.saveWorkstreamChat(topicName, chatData);
    }

    isGenerating = true;
    sendBtn.innerHTML = getWsIcon('spinner', 14);
    sendBtn.disabled = true;

    // Loading indicator
    const thinkingBubble = document.createElement('div');
    thinkingBubble.className = 'workstream-chat-msg assistant';
    thinkingBubble.innerHTML = `
      <div class="workstream-chat-bubble workstream-chat-bubble-ai" style="display:flex; align-items:center; gap:8px; color:var(--text-muted); font-style:italic;">
        <span>⚙️</span>
        <span>${escH(t('workstream.loadingSuggestions') || 'Secretary Copilot réfléchit et analyse le contexte...')}</span>
      </div>
    `;
    historyEl.appendChild(thinkingBubble);
    historyEl.scrollTop = historyEl.scrollHeight;

    try {
      const memory = (currentWsMemory || (typeof getMajorTopicMemory === 'function' ? await getMajorTopicMemory(topicName, { skipAutoArchive: true }) : null)) || {};
      const meetingsData = (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.getWorkstreamMeetings)
        ? WorkstreamMemoryEngine.getWorkstreamMeetings(topicName, { memory })
        : { upcoming: [], past: [] };

      const allDec = (typeof getAllMetadataDecisionEntries === 'function') ? getAllMetadataDecisionEntries() : (typeof decisionsList !== 'undefined' ? decisionsList : []);
      const activeDec = (Array.isArray(allDec) ? allDec : []).filter(d => (d.status || 'active') === 'active' || (d.status === 'proposed'));

      const rawTodos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : [];
      const activeTasks = rawTodos.filter(t => !t.completed);

      const langInfo = (function() {
        let lang = 'en';
        if (typeof settings !== 'undefined' && settings) {
          if (settings.ai && settings.ai.language && settings.ai.language !== 'auto') {
            lang = settings.ai.language;
          } else if (typeof detectTextLanguage === 'function') {
            const sample = `${topicName} ${memory.summary || ''} ${text}`;
            lang = detectTextLanguage(sample, settings.language || 'en');
          } else if (settings.language) {
            lang = settings.language;
          }
        }
        lang = String(lang).toLowerCase().split('-')[0];
        const names = (typeof APP_LANGUAGE_NAMES !== 'undefined') ? APP_LANGUAGE_NAMES : {
          en: 'English', de: 'Deutsch (German)', fr: 'Français (French)', cs: 'Čeština (Czech)',
          es: 'Español (Spanish)', hu: 'Magyar (Hungarian)', it: 'Italiano (Italian)', nl: 'Nederlands (Dutch)',
          pl: 'Polski (Polish)', pt: 'Português (Portuguese)', ro: 'Română (Romanian)', ru: 'Русский (Russian)',
          sv: 'Svenska (Swedish)', tr: 'Türkçe (Turkish)', uk: 'Українська (Ukrainian)'
        };
        const code = names[lang] ? lang : 'en';
        return { code, name: names[code] || 'English' };
      })();

      const systemPrompt = buildWorkstreamSystemPrompt(topicName, memory, {
        activeDec,
        activeTasks,
        meetingsData,
        langInfo,
        allMajors: (typeof decisionsByMajor !== 'undefined' ? Array.from(decisionsByMajor.keys()).filter(k => k !== uncategorizedProjectLabel) : []),
        todosList: rawTodos,
        decisionsList: allDec
      });

      const historyMessages = chatData.messages.slice(-6).map(m => ({ role: m.role, content: m.content }));
      const fullMessages = [
        { role: 'system', content: systemPrompt },
        ...historyMessages
      ];

      abortController = new AbortController();
      let res = null;
      if (typeof LLMService !== 'undefined' && typeof LLMService.chat === 'function') {
        res = await LLMService.chat(fullMessages, {
          reasoningEffort: currentEffort,
          signal: abortController.signal
        });
      }

      thinkingBubble.remove();

      let replyContent = res?.reply || 'Je suis à votre disposition pour analyser et faire avancer ce workstream.';
      let suggestedMeetingsList = [];

      const jsonMatch = replyContent.match(/```(?:json)?\s*(\{[\s\S]*?"suggestedMeetings"[\s\S]*?\})\s*```/i);
      if (res?.parsed && Array.isArray(res.parsed.suggestedMeetings)) {
        suggestedMeetingsList = res.parsed.suggestedMeetings;
      } else if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[1]);
          if (Array.isArray(parsed.suggestedMeetings)) {
            suggestedMeetingsList = parsed.suggestedMeetings;
          }
        } catch (_e) {}
      }

      if (jsonMatch) {
        replyContent = replyContent.replace(jsonMatch[0], '').trim();
      } else {
        const bareJsonMatch = replyContent.match(/(\{[\s\r\n]*"suggestedMeetings"[\s\S]*\})\s*$/i);
        if (bareJsonMatch) {
          try {
            const parsed = JSON.parse(bareJsonMatch[1]);
            if (Array.isArray(parsed.suggestedMeetings)) {
              if (!suggestedMeetingsList.length) suggestedMeetingsList = parsed.suggestedMeetings;
              replyContent = replyContent.replace(bareJsonMatch[0], '').trim();
            }
          } catch (_e) {}
        }
      }

      chatData.messages.push({
        id: 'msg-' + Date.now(),
        role: 'assistant',
        content: replyContent,
        suggestedMeetings: suggestedMeetingsList,
        timestamp: new Date().toISOString()
      });

      renderMessages();
      if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.saveWorkstreamChat) {
        await WorkstreamMemoryEngine.saveWorkstreamChat(topicName, chatData);
      }

    } catch (err) {
      thinkingBubble.remove();
      toast(`Erreur : ${err.message || err}`, true);
    } finally {
      isGenerating = false;
      sendBtn.innerHTML = getWsIcon('send', 14);
      sendBtn.disabled = false;
    }
  };

  sendBtn?.addEventListener('click', handleSendMessage);
  inputEl?.addEventListener('input', () => {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(inputEl.scrollHeight, 140) + 'px';
  });
  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  });
}

// ── Workstream Meetings Tab View ──

// ── Workstream Meetings Tab View & Helpers ──

async function getMeetingLinkedNotes(meetingEvent, topicName = '') {
  const rawPlanner = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const liveEvt = rawPlanner.find(e => e && e.id === meetingEvent?.id) || meetingEvent || {};

  const candidateIds = new Set();
  if (liveEvt.noteId) candidateIds.add(String(liveEvt.noteId).trim());
  if (Array.isArray(liveEvt.linkedNoteIds)) {
    liveEvt.linkedNoteIds.forEach(id => {
      if (id) candidateIds.add(String(id).trim());
    });
  }
  if (liveEvt.notePath) candidateIds.add(String(liveEvt.notePath).trim());

  if (liveEvt.linkedPrepEventId) {
    const prepEvt = rawPlanner.find(e => e && e.id === liveEvt.linkedPrepEventId);
    if (prepEvt) {
      if (prepEvt.noteId) candidateIds.add(String(prepEvt.noteId).trim());
      if (Array.isArray(prepEvt.linkedNoteIds)) {
        prepEvt.linkedNoteIds.forEach(id => {
          if (id) candidateIds.add(String(id).trim());
        });
      }
      if (prepEvt.notePath) candidateIds.add(String(prepEvt.notePath).trim());
    }
  }

  const manifestList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];
  const resolvedNotes = [];

  candidateIds.forEach(cand => {
    if (!cand) return;
    const lower = cand.toLowerCase();
    const found = manifestList.find(n => {
      if (!n) return false;
      return String(n.id).toLowerCase() === lower ||
             String(n.path || '').toLowerCase() === lower ||
             String(n.path || '').toLowerCase().endsWith('/' + lower) ||
             String(n.path || '').toLowerCase().endsWith(lower) ||
             String(n.title || '').toLowerCase() === lower;
    });
    if (found && !resolvedNotes.some(rn => rn.path === found.path)) {
      resolvedNotes.push(found);
    }
  });

  // Fallback: Check if notes in manifest have matching eventId or same date + topic/title
  if (resolvedNotes.length === 0 && liveEvt.date) {
    const dateMatches = manifestList.filter(n => n && n.date === liveEvt.date);
    dateMatches.forEach(n => {
      const nTitle = String(n.title || '').toLowerCase();
      const eTitle = String(liveEvt.title || '').toLowerCase();
      const ws = String(topicName || '').toLowerCase();
      const nMajors = (n.major_topic_tags || []).map(t => String(t).toLowerCase());
      if (n.eventId === liveEvt.id || n.linkedEventId === liveEvt.id || (eTitle && nTitle.includes(eTitle)) || (ws && (nTitle.includes(ws) || nMajors.includes(ws)))) {
        if (!resolvedNotes.some(rn => rn.path === n.path)) {
          resolvedNotes.push(n);
        }
      }
    });
  }

  // Read contents of resolved notes
  const noteTexts = [];
  for (const n of resolvedNotes) {
    if (n && n.path && typeof StorageAPI !== 'undefined' && StorageAPI.readNoteContent) {
      try {
        const rawHtml = await StorageAPI.readNoteContent(n.path);
        let plain = '';
        if (typeof turndownService !== 'undefined') {
          plain = turndownService.turndown(rawHtml);
        } else if (rawHtml) {
          if (typeof stripHtmlTags === 'function') {
            plain = stripHtmlTags(rawHtml).replace(/\s{2,}/g, ' ').trim();
          } else {
            let str = rawHtml;
            let prev;
            do {
              prev = str;
              str = str.replace(/<[^>]+>/g, ' ');
            } while (str !== prev);
            plain = str.replace(/[<>]/g, '').replace(/\s{2,}/g, ' ').trim();
          }
        }
        if (plain) {
          noteTexts.push(`### Note: ${n.title || 'Untitled'} (${n.date || ''})\n${plain}`);
        }
      } catch (_e) {}
    }
  }

  return {
    notes: resolvedNotes,
    combinedText: noteTexts.join('\n\n---\n\n') || liveEvt.description || ''
  };
}

async function renderWorkstreamMeetingsTab(topicName, parentContainer, currentWsMemory, projectMeetingsData) {
  parentContainer.innerHTML = '';
  const meetingsLayout = document.createElement('div');
  meetingsLayout.className = 'workstream-meetings-container';
  meetingsLayout.style.cssText = 'display:flex; flex-direction:column; gap:12px; width:100%; min-height:540px;';

  const upcomingMeetings = projectMeetingsData?.upcoming || [];
  const pastMeetings = projectMeetingsData?.past || [];
  const allProvided = projectMeetingsData?.all || [...upcomingMeetings, ...pastMeetings];

  // Unique meetings map
  const allMeetingsMap = new Map();
  allProvided.forEach(m => {
    if (m && (m.id || m.title)) {
      const key = m.id || `${m.date}_${m.startTime}_${m.title}`;
      if (!allMeetingsMap.has(key)) {
        allMeetingsMap.set(key, m);
      }
    }
  });
  const allMeetings = Array.from(allMeetingsMap.values());

  // Top Section: Actions Bar
  const actionsBar = document.createElement('div');
  actionsBar.style.cssText = 'display:flex; justify-content:space-between; align-items:center; margin-bottom:4px; flex-wrap:wrap; gap:8px;';
  actionsBar.innerHTML = `
    <div style="font-weight:700; font-size:0.9rem; color:var(--text); display:flex; align-items:center; gap:6px;">
      ${getWsIcon('calendar', 16)} ${escH(t('workstream.subtabMeetings') || 'Meetings')} (${allMeetings.length})
    </div>
    <div style="display:flex; align-items:center; gap:6px;">
      <button type="button" class="btn btn-secondary" id="btn-refresh-meeting-sug" style="font-size:0.75rem; padding:3px 8px; color:var(--text-muted);" title="${escA(t('workstream.refreshSuggestionsTooltip') || 'Re-analyze workstream and refresh suggested meetings')}">
        ${getWsIcon('refresh', 13)} ${escH(t('common.refresh') || 'Actualiser')}
      </button>
      <button type="button" class="btn btn-secondary" id="btn-new-ws-meeting" style="font-size:0.75rem; padding:3px 10px; font-weight:600;" title="${escA(t('workstream.scheduleNewMeeting') || '+ Planifier une réunion')}">
        ${getWsIcon('plus', 13)} ${escH(t('workstream.scheduleNewMeetingShort') || '+ Planifier')}
      </button>
    </div>
  `;
  meetingsLayout.appendChild(actionsBar);

  actionsBar.querySelector('#btn-new-ws-meeting')?.addEventListener('click', () => {
    openScheduleMeetingModal({ title: `Point : ${topicName}`, targetParticipants: currentWsMemory?.participants || [], durationMinutes: 30 }, topicName);
  });

  // Suggested Section Container (Holds initial Banner, Progress bar, or Proposals)
  const suggestionsBox = document.createElement('div');
  suggestionsBox.id = 'ws-suggested-meetings-wrapper';
  suggestionsBox.style.cssText = 'display:flex; flex-direction:column; gap:10px;';
  meetingsLayout.appendChild(suggestionsBox);

  // Helper to persist updated suggestions to topic memory
  const persistSuggestions = async (newSuggestions) => {
    if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.saveMajorTopicMemory) {
      try {
        const fullMem = (await WorkstreamMemoryEngine.getMajorTopicMemory(topicName, { skipAutoArchive: true })) || currentWsMemory || {};
        await WorkstreamMemoryEngine.saveMajorTopicMemory(topicName, {
          ...fullMem,
          suggestedMeetings: newSuggestions
        });
      } catch (_e) {
        console.warn('Could not persist updated suggestions:', _e);
      }
    }
  };

  // Render Trigger Banner (Initial State before running review)
  const renderTriggerBanner = () => {
    suggestionsBox.innerHTML = `
      <div class="workstream-ai-review-banner">
        <div class="workstream-ai-review-banner-header">
          <div style="font-weight:700; font-size:0.88rem; color:var(--accent); display:flex; align-items:center; gap:6px;">
            <span>✨</span> <span>${escH(t('workstream.requestAiMeetingReview') || 'Request AI Meeting Review')}</span>
          </div>
          <button type="button" class="btn btn-primary" id="btn-request-ai-meeting-review" style="font-size:0.75rem; padding:4px 12px; font-weight:600;" title="${escA(t('workstream.requestAiMeetingReviewTooltip') || 'Analyze workstream blockers, milestones, and upcoming calendar to suggest strategic meetings')}">
            ${getWsIcon('sparkles', 13)} ${escH(t('workstream.requestAiMeetingReview') || 'Request AI Review')}
          </button>
        </div>
        <div class="workstream-ai-review-notice">
          <span>📅</span> <span>${escH(t('workstream.calendarUpToDateNotice') || 'Please ensure your calendar is up to date before requesting an AI review so upcoming meetings are properly taken into account.')}</span>
        </div>
      </div>
    `;

    suggestionsBox.querySelector('#btn-request-ai-meeting-review')?.addEventListener('click', () => {
      loadSuggestions(true);
    });
  };

  // Render Small Progress Bar (Loading State during analysis)
  const renderProgressBar = () => {
    suggestionsBox.innerHTML = `
      <div class="workstream-ai-progressbar-container">
        <div class="workstream-ai-progressbar-text">
          <span>${(typeof AppIcons !== 'undefined' && AppIcons.get) ? AppIcons.get('workstream', { size: 13 }) : ''}</span> <span>${escH(t('workstream.aiReviewingProgress') || 'AI is analyzing workstream memory and upcoming calendar events...')}</span>
        </div>
        <div class="workstream-ai-progressbar-track">
          <div class="workstream-ai-progressbar-fill"></div>
        </div>
      </div>
    `;
  };

  // Render Suggestion Cards (Completed State with proposals)
  const renderSuggestionCards = (suggestions) => {
    if (!suggestions || suggestions.length === 0) {
      suggestionsBox.innerHTML = `
        <div class="workstream-suggested-section">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <div style="font-weight:700; font-size:0.9rem; color:var(--accent); display:flex; align-items:center; gap:6px;">
              <span>💡</span> <span>${escH(t('workstream.suggestedMeetingsTitle') || 'Strategic Meetings Suggested by AI')}</span>
            </div>
          </div>
          <div style="font-size:0.82rem; color:var(--text-muted); font-style:italic; padding:4px 0;">
            ${escH(t('workstream.noProposalsNeeded') || 'No additional strategic meetings required at this time. All topics are on track or covered.')}
          </div>
        </div>
      `;
      return;
    }

    suggestionsBox.innerHTML = `
      <div class="workstream-suggested-section">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="font-weight:700; font-size:0.9rem; color:var(--accent); display:flex; align-items:center; gap:6px;">
            <span>💡</span> <span>${escH(t('workstream.suggestedMeetingsTitle') || 'Strategic Meetings Suggested by AI')}</span>
          </div>
        </div>
        <div id="ws-suggested-cards-container" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap:10px;"></div>
      </div>
    `;

    const sugCardsContainer = suggestionsBox.querySelector('#ws-suggested-cards-container');
    if (!sugCardsContainer) return;

    let activeSuggestions = [...suggestions];

    activeSuggestions.forEach((sug, idx) => {
      const isEnrich = sug.proposalType === 'enrich_existing';
      const card = document.createElement('div');
      card.className = 'workstream-suggested-card';

      card.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
          <span style="font-weight:700; font-size:0.88rem; color:var(--accent); display:inline-flex; align-items:center; gap:4px;">
            ${getWsIcon('calendar', 13)} ${escH(sug.title || (isEnrich ? t('workstream.proposedContext') : t('workstream.suggestedMeetingsTitle')))}
          </span>
          ${isEnrich ? `
            <span class="badge" style="font-size:0.68rem; padding:2px 6px; background:rgba(99,102,241,0.15); color:var(--accent); display:inline-flex; align-items:center; gap:3px;">
              ${getWsIcon('calendar', 11)} ${escH(t('workstream.existingUpcomingMeeting') || 'Upcoming meeting')}
            </span>
          ` : `
            <span class="badge" style="font-size:0.68rem; padding:1px 6px; display:inline-flex; align-items:center; gap:3px;">
              ${getWsIcon('clock', 11)} ${sug.durationMinutes || 30} min
            </span>
          `}
        </div>
        ${isEnrich && (sug.existingMeetingTitle || sug.existingMeetingDate) ? `
          <div style="font-size:0.78rem; font-weight:600; color:var(--accent); background:rgba(99,102,241,0.08); padding:3px 8px; border-radius:4px; display:inline-flex; align-items:center; gap:4px; width:fit-content;">
            <span>📅</span> <span>${escH(t('workstream.upcomingMeetingDetected') || 'Upcoming meeting covers this')}: <em>${escH(sug.existingMeetingTitle || '')} ${sug.existingMeetingDate ? `(${escH(sug.existingMeetingDate)})` : ''}</em></span>
          </div>
        ` : ''}
        <div style="font-size:0.8rem; color:var(--text-muted);">${escH(sug.reason || '')}</div>
        ${sug.proposedContext ? `
          <div style="font-size:0.8rem; background:rgba(99,102,241,0.05); border-left:3px solid var(--accent); padding:5px 8px; border-radius:4px; color:var(--text);">
            <strong style="font-size:0.75rem; color:var(--accent);">${escH(t('workstream.proposedContext') || 'Proposed context')}:</strong> ${escH(sug.proposedContext)}
          </div>
        ` : ''}
        ${Array.isArray(sug.targetParticipants) && sug.targetParticipants.length > 0 ? `
          <div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:2px;">
            ${sug.targetParticipants.map(p => `<span class="badge" style="font-size:0.68rem; padding:1px 6px; background:rgba(99,102,241,0.12); color:var(--accent);">${getWsIcon('user', 11)} ${escH(p)}</span>`).join('')}
          </div>
        ` : ''}
        ${Array.isArray(sug.agenda) && sug.agenda.length > 0 ? `
          <ul style="margin:4px 0 6px 16px; padding:0; font-size:0.8rem; color:var(--text);">
            ${sug.agenda.map(a => `<li>${escH(a)}</li>`).join('')}
          </ul>
        ` : ''}
        <div style="display:flex; align-items:center; gap:8px; margin-top:6px; flex-wrap:wrap;">
          ${isEnrich ? `
            <button type="button" class="btn btn-primary btn-apply-context" style="font-size:0.75rem; padding:4px 10px; font-weight:600;" title="${escA(t('workstream.applyContextToMeetingTooltip') || 'Append this strategic context and agenda directly to the scheduled meeting')}">
              ${getWsIcon('check', 12)} ${escH(t('workstream.applyContextToMeeting') || 'Add Context to Meeting')}
            </button>
          ` : `
            <button type="button" class="btn btn-primary btn-book-suggested" style="font-size:0.75rem; padding:4px 10px; font-weight:600;" title="${escA(t('workstream.scheduleInPlanner') || 'Schedule in Planner')}">
              ${getWsIcon('calendar', 13)} ${escH(t('workstream.acceptProposal') || 'Accept & Schedule')}
            </button>
          `}
          <button type="button" class="btn btn-secondary btn-dismiss-proposal" style="font-size:0.75rem; padding:4px 8px; color:var(--text-muted);" title="${escA(t('workstream.dismissProposalTooltip') || 'Dismiss this meeting proposal')}">
            ${getWsIcon('trash', 12)} ${escH(t('workstream.dismissProposal') || 'Dismiss')}
          </button>
        </div>
      `;

      // Accept / Apply Context
      card.querySelector('.btn-apply-context')?.addEventListener('click', async () => {
        let matchedEvt = null;
        if (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) {
          if (sug.existingMeetingId) {
            matchedEvt = plannerEvents.find(e => e.id === sug.existingMeetingId);
          }
          if (!matchedEvt && sug.existingMeetingTitle) {
            matchedEvt = plannerEvents.find(e => (e.title || '').toLowerCase() === sug.existingMeetingTitle.toLowerCase());
          }
        }

        if (matchedEvt) {
          const contextLines = [
            sug.proposedContext ? `\n📌 Context: ${sug.proposedContext}` : '',
            Array.isArray(sug.agenda) && sug.agenda.length > 0 ? `\n📋 Agenda:\n${sug.agenda.map(a => `- ${a}`).join('\n')}` : ''
          ].filter(Boolean).join('\n');
          matchedEvt.description = (matchedEvt.description ? (matchedEvt.description + '\n' + contextLines) : contextLines).trim();
          if (typeof StorageAPI !== 'undefined' && StorageAPI.writePlanner) {
            await StorageAPI.writePlanner({ events: plannerEvents });
          }
        }

        if (typeof showToast === 'function') {
          showToast(t('workstream.contextAppliedSuccess') || 'Context successfully added to meeting');
        }

        activeSuggestions.splice(idx, 1);
        await persistSuggestions(activeSuggestions);
        renderSuggestionCards(activeSuggestions);
      });

      // Accept & Schedule new meeting
      card.querySelector('.btn-book-suggested')?.addEventListener('click', () => {
        openScheduleMeetingModal(sug, topicName);
        activeSuggestions.splice(idx, 1);
        persistSuggestions(activeSuggestions);
      });

      // Dismiss proposal
      card.querySelector('.btn-dismiss-proposal')?.addEventListener('click', async () => {
        activeSuggestions.splice(idx, 1);
        await persistSuggestions(activeSuggestions);
        renderSuggestionCards(activeSuggestions);
      });

      sugCardsContainer.appendChild(card);
    });
  };

  const existingSuggestions = Array.isArray(currentWsMemory?.suggestedMeetings) && currentWsMemory.suggestedMeetings.length > 0
    ? currentWsMemory.suggestedMeetings
    : (Array.isArray(projectMeetingsData?.suggestions) && projectMeetingsData.suggestions.length > 0 ? projectMeetingsData.suggestions : null);

  // Async load / refresh suggestions
  const loadSuggestions = async (forceRefresh = false) => {
    renderProgressBar();
    try {
      let suggestions = [];
      if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.suggestWorkstreamMeetingsWithAI) {
        suggestions = await WorkstreamMemoryEngine.suggestWorkstreamMeetingsWithAI(topicName, { memory: currentWsMemory, forceRefresh });
      }
      renderSuggestionCards(suggestions);
    } catch (e) {
      suggestionsBox.innerHTML = `
        <div class="workstream-suggested-section">
          <div style="font-size:0.82rem; color:#ef4444;">Erreur : ${escH(e.message || e)}</div>
        </div>
      `;
    }
  };

  if (existingSuggestions) {
    renderSuggestionCards(existingSuggestions);
  } else {
    renderTriggerBanner();
  }

  actionsBar.querySelector('#btn-refresh-meeting-sug')?.addEventListener('click', () => loadSuggestions(true));


  // Chronological Weekly Meetings Grid (Matching Notes view)
  if (allMeetings.length === 0) {
    const empty = document.createElement('div');
    empty.style.cssText = 'color:var(--text-muted); font-style:italic; font-size:0.85rem; padding:3rem 1rem; text-align:center; background:rgba(255,255,255,0.02); border-radius:8px; border:1px dashed var(--card-border); min-height:460px; display:flex; align-items:center; justify-content:center;';
    empty.textContent = t('workstream.noMeetings') || 'Aucune réunion trouvée pour ce workstream.';
    meetingsLayout.appendChild(empty);
  } else {
    // 1. Sort meetings chronologically (newest first)
    const sortedMeetings = [...allMeetings].sort((a, b) => {
      const dCmp = (b.date || '').localeCompare(a.date || '');
      if (dCmp !== 0) return dCmp;
      return (b.startTime || '').localeCompare(a.startTime || '');
    });

    // 2. Group into ISO weeks
    const today = typeof getTodayDateString === 'function' ? getTodayDateString() : new Date().toISOString().slice(0, 10);
    const currentWeekKey = typeof getNoteWeekKey === 'function' ? getNoteWeekKey(today).key : '';
    const lastWeekDate = new Date();
    lastWeekDate.setDate(lastWeekDate.getDate() - 7);
    const lastWeekStr = lastWeekDate.toISOString().slice(0, 10);
    const lastWeekKey = typeof getNoteWeekKey === 'function' ? getNoteWeekKey(lastWeekStr).key : '';

    const weekGroups = new Map();
    sortedMeetings.forEach(m => {
      const weekInfo = (typeof getNoteWeekKey === 'function') ? getNoteWeekKey(m.date) : { key: 'unknown', label: m.date || 'Other' };
      const wKey = weekInfo.key || 'unknown';
      if (!weekGroups.has(wKey)) {
        const label = (typeof getWeekLaneLabel === 'function') ? getWeekLaneLabel(wKey, currentWeekKey, lastWeekKey) : (weekInfo.label || wKey);
        weekGroups.set(wKey, { key: wKey, label, meetings: [] });
      }
      weekGroups.get(wKey).meetings.push(m);
    });

    const rawPlanner = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
    const manifestList = (typeof manifest !== 'undefined' && Array.isArray(manifest)) ? manifest : [];

    // 3. Render each week section
    weekGroups.forEach(wg => {
      const section = document.createElement('div');
      section.className = 'workstream-week-section';

      const sectionHeader = document.createElement('div');
      sectionHeader.className = 'workstream-week-header';
      sectionHeader.innerHTML = `
        <div class="workstream-week-title">
          <span>${getWsIcon('calendar', 14)}</span> <span>${escH(wg.label)}</span>
        </div>
        <span class="workstream-week-badge">${wg.meetings.length}</span>
        <div class="workstream-week-divider"></div>
      `;
      section.appendChild(sectionHeader);

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap:12px; width:100%;';

      wg.meetings.forEach(evt => {
        const liveEvt = rawPlanner.find(pe => pe && pe.id === evt.id) || evt;
        const card = document.createElement('div');
        card.className = 'workstream-note-card workstream-meeting-card';
        card.setAttribute('role', 'article');
        card.setAttribute('tabindex', '0');
        card.title = t('workstream.clickToOpenBlockModal') || 'Cliquer pour ouvrir le bloc dans le Planner';

        const collabs = [...(liveEvt.collaborators || []), ...(liveEvt.collaboratorIds || [])];
        const isPast = String(liveEvt.date || '') < today;
        const hasPrep = !!liveEvt.linkedPrepEventId || rawPlanner.some(pe => pe && pe.type === 'prep' && pe.prepForEventId === liveEvt.id);

        let statusBadge = '';
        if (isPast) {
          statusBadge = `<span class="badge" style="font-size:0.68rem; padding:1px 6px; background:rgba(255,255,255,0.06); color:var(--text-muted); display:inline-flex; align-items:center; gap:3px;">${getWsIcon('history', 11)} ${escH(t('workstream.pastMeetingsTitle') || 'Passée')}</span>`;
        } else if (hasPrep) {
          statusBadge = `<span class="badge workstream-prep-badge ready">${getWsIcon('check', 11)} ${escH(t('workstream.prepReady') || 'Prep prête')}</span>`;
        } else {
          statusBadge = `<span class="badge workstream-prep-badge missing">${getWsIcon('clock', 11)} ${escH(t('workstream.prepNeeded') || 'À préparer')}</span>`;
        }

        // Linked notes lookup for pill display
        const linkedNoteIds = new Set();
        if (liveEvt.noteId) linkedNoteIds.add(String(liveEvt.noteId).trim());
        if (Array.isArray(liveEvt.linkedNoteIds)) {
          liveEvt.linkedNoteIds.forEach(id => id && linkedNoteIds.add(String(id).trim()));
        }
        if (liveEvt.notePath) linkedNoteIds.add(String(liveEvt.notePath).trim());

        const matchingNotes = [];
        linkedNoteIds.forEach(cand => {
          const lower = cand.toLowerCase();
          const found = manifestList.find(n => n && (String(n.id).toLowerCase() === lower || String(n.path || '').toLowerCase() === lower || String(n.path || '').toLowerCase().endsWith('/' + lower) || String(n.path || '').toLowerCase().endsWith(lower) || String(n.title || '').toLowerCase() === lower));
          if (found && !matchingNotes.some(mn => mn.path === found.path)) matchingNotes.push(found);
        });

        // Summary / Agenda text snippet
        let summaryText = liveEvt.description || '';
        if (!summaryText && Array.isArray(liveEvt.agenda) && liveEvt.agenda.length > 0) {
          summaryText = liveEvt.agenda.join(' · ');
        }

        card.innerHTML = `
          <div style="display:flex; flex-direction:column; gap:6px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <span style="font-weight:700; font-size:0.92rem; color:var(--text); line-height:1.3; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;">${getWsIcon('calendar', 14)} ${escH(liveEvt.title || 'Réunion')}</span>
              <div style="flex-shrink:0;">${statusBadge}</div>
            </div>
            <div style="font-size:0.75rem; color:var(--text-muted); display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              <span>${getWsIcon('calendar', 11)} <strong>${escH(liveEvt.date || '')}</strong></span>
              ${liveEvt.startTime ? `<span>·</span> <span>${escH(liveEvt.startTime)}${liveEvt.endTime ? ' - ' + escH(liveEvt.endTime) : ''}</span>` : ''}
            </div>
          </div>

          ${summaryText ? `
            <div class="workstream-note-summary" style="font-size:0.8rem; color:var(--text-muted); line-height:1.35; max-height:48px; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical;">
              ${escH(summaryText)}
            </div>
          ` : ''}

          <div style="display:flex; flex-direction:column; gap:6px; margin-top:auto;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:4px; flex-wrap:wrap;">
              <div style="display:flex; gap:4px; flex-wrap:wrap; align-items:center;">
                ${collabs.map(c => `<span class="tag-pill group-tag" style="font-size:0.68rem; padding:1px 6px;">${getWsIcon('user', 11)} ${escH(c)}</span>`).join('')}
                ${matchingNotes.map(n => `
                  <span class="manual-assoc-badge linked-note-pill" data-path="${escA(n.path)}" title="${escA(t('editor.openNoteTitleTooltip', { title: n.title || 'Note' }))}">
                    <span>${getWsIcon('link', 11)} ${escH(n.title || 'Note')}</span>
                  </span>
                `).join('')}
              </div>
            </div>

            <div class="workstream-meeting-actions">
              <button type="button" class="btn btn-secondary btn-sync-meeting" title="${escA(t('workstream.syncMeetingNotesTooltip') || 'Synchroniser le compte-rendu')}">
                ${getWsIcon('download', 12)} ${escH(t('workstream.syncMeetingBtn') || 'Synchroniser')}
              </button>
              ${!isPast ? `
                <button type="button" class="btn btn-secondary btn-prep-meeting" style="color:var(--accent);" title="${escA(t('workstream.prepareMeetingTooltip') || t('workstream.prepareMeetingBtn') || 'Préparer')}">
                  ${getWsIcon('sparkles', 12)} ${escH(t('workstream.prepareMeetingBtn') || 'Préparer')}
                </button>
              ` : ''}
              <button type="button" class="btn btn-secondary btn-jump-planner" style="padding:3px 7px;" title="${escA(t('editor.jumpToPlannerTooltip') || 'Ouvrir dans le Planner')}">
                ${getWsIcon('externalLink', 11)} Planner
              </button>
            </div>
          </div>
        `;

        // Card click: open block modal
        card.addEventListener('click', (e) => {
          if (e.target.closest('button') || e.target.closest('.linked-note-pill')) return;
          const freshEvt = rawPlanner.find(pe => pe && pe.id === evt.id) || liveEvt;
          if (typeof openPlanEventModal === 'function') {
            openPlanEventModal(freshEvt);
          }
        });

        // Click on linked note pill
        card.querySelectorAll('.linked-note-pill').forEach(pill => {
          pill.addEventListener('click', (e) => {
            e.stopPropagation();
            const p = pill.getAttribute('data-path');
            if (p && typeof openDecisionNoteOverlay === 'function') {
              openDecisionNoteOverlay(p);
            }
          });
        });

        // Button Sync
        card.querySelector('.btn-sync-meeting')?.addEventListener('click', (e) => {
          e.stopPropagation();
          const freshEvt = rawPlanner.find(pe => pe && pe.id === evt.id) || liveEvt;
          openPostMeetingSyncModal(freshEvt, topicName);
        });

        // Button Prep
        card.querySelector('.btn-prep-meeting')?.addEventListener('click', (e) => {
          e.stopPropagation();
          const freshEvt = rawPlanner.find(pe => pe && pe.id === evt.id) || liveEvt;
          openMeetingPrepBriefingModal(freshEvt, topicName);
        });

        // Button Planner jump
        card.querySelector('.btn-jump-planner')?.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (typeof switchTab === 'function') {
            await switchTab('planner');
          }
        });

        grid.appendChild(card);
      });

      section.appendChild(grid);
      meetingsLayout.appendChild(section);
    });
  }

  parentContainer.appendChild(meetingsLayout);
}

// ── Meeting Prep & Agenda Briefing Modal ──

async function openMeetingPrepBriefingModal(meetingEvent, topicName) {
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  let rawBriefing = null;
  const persistPlanner = async () => {
    if (typeof savePlanner === 'function') await savePlanner();
    else if (typeof StorageAPI !== 'undefined' && StorageAPI.writePlanner) await StorageAPI.writePlanner({ events: plannerEvents });
  };

  const onCopyAgenda = () => {
    const b = rawBriefing;
    if (!b) return;
    const agendaText = `Ordre du Jour : ${meetingEvent.title || 'Réunion'}
Objectif : ${b.objective}

Points à aborder :
${(b.talkingPoints || []).map((p, i) => `${i + 1}. ${p}`).join('\n')}

Décisions à trancher :
${(b.decisionsToValidate || []).map(d => `- ${d}`).join('\n')}
`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(agendaText);
      toast(t('common.copied') || 'Ordre du jour copié !');
    }
  };

  const onInjectPlannerDesc = async () => {
    const b = rawBriefing;
    if (!b) return;
    const agendaDesc = `Objectif : ${b.objective}\n\nOrdre du jour :\n${(b.talkingPoints || []).map((p, i) => `${i + 1}. ${p}`).join('\n')}`;
    meetingEvent.description = (meetingEvent.description ? meetingEvent.description + '\n\n' : '') + agendaDesc;
    await persistPlanner();
    toast(t('workstream.agendaInjectedToast') || 'Description du Planner mise à jour !');
    bridge.closeMeetingPrepBriefingModal();
  };

  const onInjectPrepNote = async () => {
    const b = rawBriefing;
    if (!b) return;
    const prepNoteHtml = `<h1>Prep : ${escH(meetingEvent.title || 'Réunion')}</h1>
<p><strong>Workstream :</strong> ${escH(topicName)}</p>
<p><strong>Date & Heure :</strong> ${escH(meetingEvent.date || '')} (${escH(meetingEvent.startTime || '')} - ${escH(meetingEvent.endTime || '')})</p>
<p><strong>Participants :</strong> ${escH((b.participants || []).join(', ') || 'Équipe')}</p>

<h2>Objectif Principal</h2>
<p>${escH(b.objective)}</p>

<h2>Ordre du Jour & Sujets à aborder</h2>
<ul>
  ${(b.talkingPoints || []).map(p => `<li>${escH(p)}</li>`).join('\n  ')}
</ul>

<h2>Décisions & Arbitrages à valider</h2>
<ul>
  ${(b.decisionsToValidate || []).map(d => `<li>${escH(d)}</li>`).join('\n  ')}
</ul>

<h2>Points de vigilance</h2>
<ul>
  ${(b.criticalTasksOrRisks || []).map(r => `<li>${escH(r)}</li>`).join('\n  ')}
</ul>

<h2>Notes de séance & Conclusions</h2>
<p><em>Prise de notes en direct...</em></p>
`;

    const noteId = (typeof generateNoteId === 'function') ? generateNoteId() : ('note-' + Date.now());
    const notePath = (typeof getCanonicalNotePath === 'function') ? getCanonicalNotePath(noteId) : `raw/notes/${noteId}.html`;

    const noteEntry = {
      id: noteId,
      path: notePath,
      title: `Prep : ${meetingEvent.title || 'Réunion'}`,
      date: meetingEvent.date || new Date().toISOString().slice(0, 10),
      group_tags: [],
      major_topic_tags: [topicName],
      topic_tags: ['Prep', 'Réunion'],
      summary: `<p>Préparation de réunion : ${escH(b.objective)}</p>`,
      mainHTML: prepNoteHtml,
      modified: new Date().toISOString()
    };

    try {
      if (typeof StorageAPI !== 'undefined' && StorageAPI.writeNoteContent) {
        await StorageAPI.writeNoteContent(notePath, prepNoteHtml);
      }
      if (typeof manifest !== 'undefined' && Array.isArray(manifest)) {
        manifest.unshift(noteEntry);
        if (typeof StorageAPI !== 'undefined' && StorageAPI.writeManifest) {
          await StorageAPI.writeManifest(manifest);
        }
      }

      meetingEvent.noteId = noteId;
      meetingEvent.linkedNoteIds = [noteId];
      await persistPlanner();

      toast(t('workstream.agendaInjectedToast') || 'Note de préparation créée et liée à la réunion !');
      bridge.closeMeetingPrepBriefingModal();

      if (typeof openNoteOverlay === 'function') {
        openNoteOverlay(notePath);
      }
    } catch (err) {
      toast(`Erreur création note : ${err.message || err}`, true);
    }
  };

  bridge.openMeetingPrepBriefingModal({
    status: 'loading',
    briefing: null,
    onCopyAgenda,
    onInjectPlannerDesc,
    onInjectPrepNote
  });

  try {
    if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.generateMeetingAgendaWithAI) {
      rawBriefing = await WorkstreamMemoryEngine.generateMeetingAgendaWithAI(topicName, meetingEvent);
    }
  } catch (e) {
    console.error('Error generating agenda briefing:', e);
  }

  if (!rawBriefing) {
    bridge.updateMeetingPrepBriefingModal({ status: 'error', errorMessage: 'Impossible de générer le briefing de réunion.' });
    return;
  }

  bridge.updateMeetingPrepBriefingModal({
    status: 'ready',
    briefing: {
      title: meetingEvent.title || rawBriefing.title || '',
      date: meetingEvent.date || rawBriefing.date || '',
      startTime: meetingEvent.startTime || '',
      endTime: meetingEvent.endTime || '',
      participants: rawBriefing.participants || [],
      objective: rawBriefing.objective || '',
      talkingPoints: rawBriefing.talkingPoints || [],
      decisionsToValidate: Array.isArray(rawBriefing.decisionsToValidate) ? rawBriefing.decisionsToValidate : [],
      criticalTasksOrRisks: Array.isArray(rawBriefing.criticalTasksOrRisks) ? rawBriefing.criticalTasksOrRisks : []
    }
  });
}

// ── Schedule Meeting Modal ──

async function openScheduleMeetingModal(suggestion, topicName) {
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  const toMins = (tStr) => {
    if (typeof timeToMinutes === 'function') return timeToMinutes(tStr);
    const parts = String(tStr || '').split(':').map(Number);
    return (parts[0] || 0) * 60 + (parts[1] || 0);
  };

  const toTimeStr = (mins) => {
    if (typeof minutesToTime === 'function') return minutesToTime(mins);
    const clamped = Math.max(0, Math.min(1439, Math.round(mins)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  const formatDisplayDate = (dStr) => {
    try {
      const d = new Date(dStr + 'T00:00:00');
      const lang = (typeof settings !== 'undefined' && settings?.language) || 'fr';
      return d.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' });
    } catch (_e) {
      return dStr;
    }
  };

  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (tomorrow.getDay() === 6) tomorrow.setDate(tomorrow.getDate() + 2);
  else if (tomorrow.getDay() === 0) tomorrow.setDate(tomorrow.getDate() + 1);

  const todayStr = today.toISOString().slice(0, 10);
  const tomorrowStr = tomorrow.toISOString().slice(0, 10);

  const durationMins = parseInt(suggestion?.durationMinutes, 10) || 30;
  let initialStartMins = 600;

  if (typeof PlannerEngine !== 'undefined' && typeof PlannerEngine.findAvailableGaps === 'function') {
    const gaps = PlannerEngine.findAvailableGaps(tomorrowStr);
    if (gaps && gaps.length > 0) {
      initialStartMins = toMins(gaps[0].startTime || '10:00');
    }
  }

  bridge.openScheduleMeetingModal({
    topicName,
    todayStr,
    tomorrowStr,
    initialTitle: suggestion?.title || `Point : ${topicName}`,
    initialDate: tomorrowStr,
    initialStartMins,
    initialDurationMins: durationMins,
    initialParticipants: (suggestion?.targetParticipants || []).join(', '),
    initialAgenda: Array.isArray(suggestion?.agenda) ? suggestion.agenda.join('\n') : (suggestion?.reason || ''),
    getDayEvents: (dateStr) => {
      const rawEvents = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
      return rawEvents
        .filter(e => e && e.date === dateStr && !(e.type === 'ooo' && e.allDay))
        .map((e, idx) => ({
          id: String(e.id || `evt-${idx}`),
          title: e.title || '',
          startTime: e.startTime || '09:00',
          endTime: e.endTime || toTimeStr(toMins(e.startTime || '09:00') + 30)
        }));
    },
    formatDisplayDate,
    onConfirm: async ({ title, dateStr, startTime, durationMins: dur, hasPrep, prepDurationMins, participantsRaw, agendaRaw }) => {
      const parts = String(participantsRaw || '').split(',').map(s => s.trim()).filter(Boolean);
      const agendaText = String(agendaRaw || '').trim();
      const startMins = toMins(startTime);
      const endTime = toTimeStr(startMins + dur);

      const newMeetingEvt = {
        id: 'evt-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        type: 'call',
        title,
        date: dateStr,
        startTime,
        endTime,
        duration: dur,
        description: agendaText,
        workstream: topicName,
        major_topic_tags: [topicName],
        collaborators: parts,
        collaboratorIds: parts
      };

      if (typeof plannerEvents === 'undefined') window.plannerEvents = [];

      if (hasPrep) {
        const prepStartTime = toTimeStr(Math.max(0, startMins - prepDurationMins));
        const prepEvt = {
          id: 'evt-' + Date.now() + '-prep-' + Math.random().toString(36).slice(2, 6),
          type: 'prep',
          title: `Prep : ${title}`,
          date: dateStr,
          startTime: prepStartTime,
          endTime: startTime,
          duration: prepDurationMins,
          description: `Session de préparation pour : ${title}\nOrdre du jour :\n${agendaText}`,
          workstream: topicName,
          major_topic_tags: [topicName],
          prepForEventId: newMeetingEvt.id,
          collaborators: parts,
          collaboratorIds: parts
        };
        newMeetingEvt.linkedPrepEventId = prepEvt.id;
        plannerEvents.push(prepEvt);
      }

      plannerEvents.push(newMeetingEvt);

      if (typeof savePlanner === 'function') await savePlanner();
      else if (typeof StorageAPI !== 'undefined' && StorageAPI.writePlanner) await StorageAPI.writePlanner({ events: plannerEvents });
      if (typeof renderPlanner === 'function') renderPlanner();

      if (suggestion && topicName && typeof getMajorTopicMemory === 'function' && typeof saveMajorTopicMemory === 'function') {
        try {
          const mem = await getMajorTopicMemory(topicName, { skipAutoArchive: true });
          if (mem && Array.isArray(mem.suggestedMeetings) && mem.suggestedMeetings.length > 0) {
            const updatedSug = mem.suggestedMeetings.filter(s => s && s.title !== suggestion.title);
            await saveMajorTopicMemory(topicName, { ...mem, suggestedMeetings: updatedSug });
          }
        } catch (_e) {}
      }

      toast(t('workstream.meetingScheduledToast') || 'Réunion planifiée avec succès dans le Planner !');
      bridge.closeScheduleMeetingModal();
      _refreshTeamPanelRegisterView();
    }
  });
}

// ── Post-Meeting Sync Modal ──

async function openPostMeetingSyncModal(meetingEvent, topicName) {
  const bridge = _getCollabOverlaysBridge();
  if (!bridge) return;

  const rawPlanner = (typeof plannerEvents !== 'undefined' && Array.isArray(plannerEvents)) ? plannerEvents : [];
  const liveEvt = rawPlanner.find(e => e && e.id === meetingEvent?.id) || meetingEvent || {};

  let resThreads = [];
  let valDecisions = [];
  let newFacts = [];
  let newTasks = [];

  const onApply = async (selected) => {
    try {
      const memory = (typeof getMajorTopicMemory === 'function') ? await getMajorTopicMemory(topicName, { skipAutoArchive: true }) : null;
      if (!memory) return;

      const checkedThreads = selected.resolvedThreadIndices.map(i => resThreads[i]);
      if (checkedThreads.length > 0 && Array.isArray(memory.openThreads)) {
        memory.openThreads = memory.openThreads.filter(th => !checkedThreads.some(ct => String(th).toLowerCase().includes(String(ct).toLowerCase()) || String(ct).toLowerCase().includes(String(th).toLowerCase())));
      }

      const checkedDecisions = selected.validatedDecisionIndices.map(i => valDecisions[i]);
      if (checkedDecisions.length > 0 && Array.isArray(memory.decisions)) {
        memory.decisions = memory.decisions.map(d => {
          if (checkedDecisions.some(cd => String(d.text).toLowerCase().includes(String(cd).toLowerCase()))) {
            return { ...d, status: 'active' };
          }
          return d;
        });
      }

      const checkedFacts = selected.newFactIndices.map(i => newFacts[i]);
      if (checkedFacts.length > 0) {
        memory.keyFacts = [...(memory.keyFacts || []), ...checkedFacts];
      }

      if (typeof saveMajorTopicMemory === 'function') {
        await saveMajorTopicMemory(topicName, memory);
      }

      const checkedTasks = selected.newTaskIndices.map(i => newTasks[i]);
      if (checkedTasks.length > 0 && typeof todosManifest !== 'undefined') {
        checkedTasks.forEach(taskObj => {
          const taskTitle = typeof taskObj === 'string' ? taskObj : taskObj.title;
          todosManifest.push({
            id: 'todo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
            title: taskTitle,
            completed: false,
            workstream: topicName,
            major_topic_tags: [topicName],
            owner: taskObj.assignee || '',
            dueDate: taskObj.dueDate || ''
          });
        });
        if (typeof saveTodos === 'function') saveTodos();
      }

      toast(t('workstream.syncSuccessToast') || 'Mémoire du workstream mise à jour avec succès !');
      bridge.closePostMeetingSyncModal();
      _refreshTeamPanelRegisterView();
    } catch (e) {
      toast(`Erreur synchronisation : ${e.message || e}`, true);
    }
  };

  bridge.openPostMeetingSyncModal({ status: 'loading', data: null, onApply });

  const linkedData = await getMeetingLinkedNotes(liveEvt, topicName);
  const noteText = linkedData.combinedText || liveEvt.description || liveEvt.title || '';

  let syncResult = null;
  try {
    if (typeof WorkstreamMemoryEngine !== 'undefined' && WorkstreamMemoryEngine.syncPostMeetingWithAI) {
      syncResult = await WorkstreamMemoryEngine.syncPostMeetingWithAI(topicName, liveEvt, noteText);
    }
  } catch (e) {
    console.error('Post meeting sync error:', e);
  }

  if (!syncResult) {
    bridge.updatePostMeetingSyncModal({ status: 'error', errorMessage: 'Aucune note exploitable trouvée pour cette réunion.' });
    return;
  }

  resThreads = Array.isArray(syncResult.resolvedThreads) ? syncResult.resolvedThreads : [];
  valDecisions = Array.isArray(syncResult.validatedDecisions) ? syncResult.validatedDecisions : [];
  newFacts = Array.isArray(syncResult.newFacts) ? syncResult.newFacts : [];
  newTasks = Array.isArray(syncResult.newTasks) ? syncResult.newTasks : [];

  bridge.updatePostMeetingSyncModal({
    status: 'ready',
    data: {
      meetingTitle: liveEvt.title || 'Réunion',
      linkedNotes: (linkedData.notes || []).map(n => ({ title: n.title || n.path, path: n.path })),
      resolvedThreads: resThreads,
      validatedDecisions: valDecisions,
      newFacts,
      newTasks: newTasks.map(tk => (typeof tk === 'string' ? { title: tk } : { title: tk.title, assignee: tk.assignee, dueDate: tk.dueDate }))
    }
  });
}



function updateDecisionStatus(decIdOrText, newStatus) {
  let found = pendingDecisionsList.find(d => (d.id && d.id === decIdOrText) || d.text === decIdOrText);
  if (found) {
    found.status = newStatus;
  } else {
    found = decisionsList.find(d => (d.id && d.id === decIdOrText) || d.text === decIdOrText);
    if (found) {
      pendingDecisionsList.unshift({ ...found, status: newStatus });
    }
  }
  if (typeof toast === 'function') {
    const statusLabels = {
      active: t('team.filterActive') || 'Active',
      proposed: t('team.filterProposed') || 'Proposée',
      superseded: t('team.filterSuperseded') || 'Remplacée'
    };
    toast(t('team.decisionStatusUpdated', { status: statusLabels[newStatus] || newStatus }) || `Statut mis à jour : ${statusLabels[newStatus] || newStatus}`);
  }
  const container = document.querySelector('.collab-team-layout');
  if (container) renderRegisterView(container);
}
window.updateDecisionStatus = updateDecisionStatus;

// Persist a status change coming from the decision kanban.
// Note-backed decisions are written to their note file(s) (source of truth) and mirrored into the
// in-memory metadata buffer so the registry reflects the change instead of overwriting it on re-render.
async function persistKanbanDecisionStatus(dec, decIdOrText, newStatus) {
  const decisionText = (dec && dec.text) ? dec.text : decIdOrText;
  const notePaths = [];
  if (dec) {
    for (const n of [...(dec.takenNotes || []), ...(dec.linkedNotes || [])]) {
      if (n && n.notePath && !notePaths.includes(n.notePath)) notePaths.push(n.notePath);
    }
    if (!notePaths.length && dec.notePath) notePaths.push(dec.notePath);
  }

  if (notePaths.length && typeof updateDecisionStatusInFile === 'function') {
    for (const p of notePaths) {
      try {
        await updateDecisionStatusInFile(p, decisionText, newStatus);
        // Mirror the change into the metadata buffer so refreshDecisionListFromMetadataIfAvailable()
        // (called at the top of renderRegisterView) surfaces the new status rather than the old one.
        const meta = (typeof getMetaByPath === 'function') ? getMetaByPath(p) : null;
        if (meta && Array.isArray(meta.decisions) && typeof upsertMeta === 'function') {
          const updated = meta.decisions.map(d =>
            String(d.text || '').trim() === String(decisionText || '').trim()
              ? { ...d, status: newStatus }
              : d);
          upsertMeta({ ...meta, decisions: updated, decisionsReady: true });
        }
      } catch (e) {
        console.error('Failed to persist decision status from kanban:', p, e);
      }
    }
    if (typeof toast === 'function') {
      const statusLabels = {
        active: t('team.filterActive') || 'Active',
        proposed: t('team.filterProposed') || 'Proposée',
        superseded: t('team.filterSuperseded') || 'Remplacée'
      };
      toast(t('team.decisionStatusUpdated', { status: statusLabels[newStatus] || newStatus }) || `Statut mis à jour : ${statusLabels[newStatus] || newStatus}`);
    }
    const container = document.querySelector('.collab-team-layout');
    if (container) renderRegisterView(container);
  } else {
    // Registry-only (non note-backed) decision: fall back to the in-memory update path.
    updateDecisionStatus(decIdOrText, newStatus);
  }
}
window.persistKanbanDecisionStatus = persistKanbanDecisionStatus;

async function createSyncNoteForCollaborator(name) {
  const col = collaboratorsMap[name] || { agenda: [], delegations: [] };
  const dateStr = new Date().toISOString().slice(0, 10);
  const lang = typeof getWorkingLanguage === 'function' ? getWorkingLanguage() : (typeof getNoteLanguage === 'function' ? getNoteLanguage() : 'en');
  
  const strings = {
    agendaPoints: t('team.syncNote.agendaPoints', { lang, fallback: "Agenda / Points to Discuss" }),
    discuterPointsEnCours: t('team.syncNote.discuterPointsEnCours', { lang, fallback: "Discuss points in progress with" }),
    suiviTachesDeleguees: t('team.syncNote.suiviTachesDeleguees', { lang, fallback: "Follow-up on Delegated Tasks (Waiting For)" }),
    suiviTask: t('team.syncNote.suiviTask', { lang, fallback: "Follow-up on task" }),
    meetingNotes: t('team.syncNote.meetingNotes', { lang, fallback: "Meeting Notes" })
  };

  // Format agenda items checklist
  let agendaMarkdown = '';
  if (col.agenda.length === 0) {
    agendaMarkdown = `- [ ] ${strings.discuterPointsEnCours} @${name}\n`;
  } else {
    for (const item of col.agenda) {
      agendaMarkdown += `- [ ] @${name} ${item.text} (ref: [[${item.noteTitle}]])\n`;
    }
  }

  const pendingDel = col.delegations.filter(d => (d.status || '').toLowerCase() !== 'done');
  
  // Also collect active delegated tasks from todosManifest
  const manifestDelTodos = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest))
    ? todosManifest.filter(t => t && t.priority !== 'Done' && (
        (t.owner && t.owner.toLowerCase() === name.toLowerCase()) ||
        (t.ownerId && t.ownerId.toLowerCase() === name.toLowerCase()) ||
        (t.delegatedTo && t.delegatedTo.toLowerCase() === name.toLowerCase()) ||
        (t.delegatedToColleagueId && t.delegatedToColleagueId.toLowerCase() === name.toLowerCase())
      ))
    : [];

  let delegationMarkdown = '';
  if (pendingDel.length > 0 || manifestDelTodos.length > 0) {
    delegationMarkdown = `\n# ${strings.suiviTachesDeleguees}\n`;
    for (const item of pendingDel) {
      delegationMarkdown += `- [ ] ${strings.suiviTask} @${name}: ${item.text} (ref: [[${item.noteTitle}]])\n`;
    }
    for (const tItem of manifestDelTodos) {
      const returnDateInfo = tItem.dueDate ? ` (Expected: ${tItem.dueDate})` : '';
      const latestUpdate = (Array.isArray(tItem.updates) && tItem.updates.length > 0)
        ? ` [${tItem.updates[tItem.updates.length - 1].type}: ${tItem.updates[tItem.updates.length - 1].text}]`
        : '';
      delegationMarkdown += `- [ ] ${strings.suiviTask} @${name}: ${tItem.title}${returnDateInfo}${latestUpdate}\n`;
    }
  }
  
  const content = `# ${strings.agendaPoints}\n${agendaMarkdown}${delegationMarkdown}\n# ${strings.meetingNotes}\n- \n`;
  
  // Open modal and prefill
  const modal = document.getElementById('modal-new-note');
  if (!modal) return;
  modal.classList.add('active');
  
  const titleEl = document.getElementById('nn-title');
  if (titleEl) titleEl.value = `Sync Point @${name}`;
  
  const dateEl = document.getElementById('nn-date');
  if (dateEl) dateEl.value = dateStr;
  
  const groupEl = document.getElementById('nn-group');
  if (groupEl) groupEl.value = 'Sync';
  
  const topicEl = document.getElementById('nn-topic');
  if (topicEl) topicEl.value = name;
  
  const contentEl = document.getElementById('nn-content');
  if (contentEl) contentEl.value = content;
  
  // Update preview
  showMdTab('write');
}

