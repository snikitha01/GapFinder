/**
 * GapFinder — Project-Isolated Application State Management
 *
 * Every project has a unique ID and its own isolated data:
 * original client request, findings, follow-ups, snapshots, brief,
 * checklist, and client questions. Stored in localStorage under
 * `gapfinder_projects_v2`, with safe migration from `gapfinder_snapshots_v1`.
 */
(function (global) {
  'use strict';

  const SAMPLE_REQUEST =
    'Build a modern website quickly for our local bakery with a contact form and mobile support. We will send the logo later.';

  const PROJECTS_STORAGE_KEY = 'gapfinder_projects_v2';
  const LEGACY_SNAPSHOTS_KEY = 'gapfinder_snapshots_v1';

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function generateProjectId() {
    return 'proj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  }

  function normalizeText(str) {
    return (str || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function deriveProjectTitle(brief, rawMessage) {
    if (brief && brief.projectType && brief.projectType !== 'To be confirmed') {
      return brief.projectType;
    }
    if (brief && brief.overview && brief.overview !== 'To be confirmed') {
      return brief.overview.slice(0, 48);
    }
    if (rawMessage && rawMessage.trim()) {
      return rawMessage.trim().slice(0, 42) + (rawMessage.trim().length > 42 ? '...' : '');
    }
    return 'Untitled Project';
  }

  function createEmptyProjectRecord(id) {
    const now = new Date().toISOString();
    return {
      id: id || generateProjectId(),
      title: 'New Project (Draft)',
      createdAt: now,
      updatedAt: now,
      rawMessage: '',
      hasAnalyzed: false,
      findings: [],
      brief: global.GapFinderAnalyzer.buildEmptyBrief(),
      briefEditedFields: {},
      checklist: [],
      questions: [],
      followUpHistory: [],
      lastFollowUpDiff: null,
      pendingSnapshotReminder: false,
      pendingReplyText: '',
      hasUnsavedChanges: false,
      snapshots: [],
      compareVersionA: '',
      compareVersionB: '',
      replyTemplates: null
    };
  }

  function isValidProjectRecord(rec) {
    return (
      rec &&
      typeof rec === 'object' &&
      typeof rec.id === 'string' &&
      Array.isArray(rec.findings) &&
      Array.isArray(rec.snapshots)
    );
  }

  function migrateLegacySnapshots(store) {
    try {
      const rawLegacy = global.localStorage.getItem(LEGACY_SNAPSHOTS_KEY);
      if (!rawLegacy) return false;
      const parsed = JSON.parse(rawLegacy);
      if (!Array.isArray(parsed) || parsed.length === 0) return false;

      // Group legacy snapshots reliably by normalized rawMessage.
      // Snapshots without a rawMessage are kept in their own separate legacy project
      // so unrelated snapshots are never merged together.
      const groupsByMsg = {};
      parsed.forEach(function (snap, idx) {
        if (!snap || typeof snap.version !== 'number' || !Array.isArray(snap.findings)) return;
        const rawMsg = typeof snap.rawMessage === 'string' ? snap.rawMessage.trim() : '';
        const groupKey = rawMsg
          ? 'msg::' + normalizeText(rawMsg)
          : 'unassigned::' + (snap.id || idx);
        if (!groupsByMsg[groupKey]) {
          groupsByMsg[groupKey] = [];
        }
        groupsByMsg[groupKey].push(snap);
      });

      const keys = Object.keys(groupsByMsg);
      if (keys.length === 0) return false;

      keys.forEach(function (gKey, gIdx) {
        const groupSnaps = groupsByMsg[gKey].slice().sort(function (a, b) {
          return a.version - b.version;
        });
        const pid = 'proj_migrated_' + Date.now() + '_' + gIdx;
        const latest = groupSnaps[groupSnaps.length - 1];
        const scopedSnaps = groupSnaps.map(function (s, sIdx) {
          return Object.assign({}, deepClone(s), {
            projectId: pid,
            version: sIdx + 1
          });
        });
        const rec = createEmptyProjectRecord(pid);
        rec.title = latest.projectTitle || deriveProjectTitle(latest.brief, latest.rawMessage);
        rec.createdAt = groupSnaps[0].createdAt || rec.createdAt;
        rec.updatedAt = latest.createdAt || rec.updatedAt;
        rec.rawMessage = latest.rawMessage || '';
        rec.hasAnalyzed = Boolean(latest.rawMessage || (latest.findings && latest.findings.length));
        rec.findings = deepClone(latest.findings || []);
        rec.brief = deepClone(latest.brief || global.GapFinderAnalyzer.buildEmptyBrief());
        rec.checklist = deepClone(latest.checklist || []);
        rec.questions = deepClone(latest.questions || []);
        rec.followUpHistory = deepClone(latest.followUpHistory || []);
        rec.snapshots = scopedSnaps;
        rec.compareVersionA = scopedSnaps.length >= 2
          ? scopedSnaps[scopedSnaps.length - 2].id
          : scopedSnaps[0].id;
        rec.compareVersionB = scopedSnaps[scopedSnaps.length - 1].id;
        store.projects[pid] = rec;
        if (!store.activeProjectId) {
          store.activeProjectId = pid;
        }
      });

      return true;
    } catch (err) {
      return false;
    }
  }

  function loadStore() {
    const fallbackId = generateProjectId();
    const emptyStore = {
      activeProjectId: fallbackId,
      projects: {}
    };
    emptyStore.projects[fallbackId] = createEmptyProjectRecord(fallbackId);

    try {
      const raw = global.localStorage.getItem(PROJECTS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && parsed.projects && typeof parsed.projects === 'object') {
          const validProjects = {};
          Object.keys(parsed.projects).forEach(function (pid) {
            const rec = parsed.projects[pid];
            if (isValidProjectRecord(rec)) {
              // Ensure every snapshot inside this project carries its projectId
              rec.snapshots = rec.snapshots
                .filter(function (s) {
                  return s && typeof s.version === 'number' && typeof s.id === 'string' && Array.isArray(s.findings);
                })
                .map(function (s) {
                  return Object.assign({}, s, { projectId: rec.id });
                });
              validProjects[pid] = rec;
            }
          });
          const validIds = Object.keys(validProjects);
          if (validIds.length > 0) {
            const activeId = validProjects[parsed.activeProjectId]
              ? parsed.activeProjectId
              : validIds[0];
            return {
              activeProjectId: activeId,
              projects: validProjects
            };
          }
        }
      }

      // If no valid v2 store exists, check legacy snapshots for safe migration
      const migratedStore = { activeProjectId: '', projects: {} };
      if (migrateLegacySnapshots(migratedStore)) {
        persistStore(migratedStore);
        return migratedStore;
      }

      return emptyStore;
    } catch (err) {
      return emptyStore;
    }
  }

  function persistStore(storeObj) {
    try {
      global.localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(storeObj));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Storage unavailable' };
    }
  }

  let store = loadStore();

  function getActiveRecord() {
    if (!store.projects[store.activeProjectId]) {
      const ids = Object.keys(store.projects);
      if (ids.length > 0) {
        store.activeProjectId = ids[0];
      } else {
        const fresh = createEmptyProjectRecord();
        store.projects[fresh.id] = fresh;
        store.activeProjectId = fresh.id;
      }
    }
    return store.projects[store.activeProjectId];
  }

  function buildViewState(activeSection, selectedFindingId, editingFindingId) {
    const rec = getActiveRecord();
    const allProjects = Object.keys(store.projects).map(function (pid) {
      const p = store.projects[pid];
      return {
        id: p.id,
        title: p.title || deriveProjectTitle(p.brief, p.rawMessage),
        snapshotCount: (p.snapshots || []).length,
        hasAnalyzed: Boolean(p.hasAnalyzed),
        updatedAt: p.updatedAt
      };
    });

    return {
      projectId: rec.id,
      projectTitle: rec.title,
      allProjects: allProjects,
      rawMessage: rec.rawMessage,
      hasAnalyzed: rec.hasAnalyzed,
      activeSection: activeSection || 'analyse',
      selectedFindingId: selectedFindingId !== undefined ? selectedFindingId : (rec.findings.length ? rec.findings[0].id : null),
      editingFindingId: editingFindingId !== undefined ? editingFindingId : null,
      findings: rec.findings,
      brief: rec.brief,
      briefEditedFields: rec.briefEditedFields || {},
      checklist: rec.checklist,
      questions: rec.questions,
      followUpHistory: rec.followUpHistory || [],
      lastFollowUpDiff: rec.lastFollowUpDiff || null,
      pendingSnapshotReminder: Boolean(rec.pendingSnapshotReminder),
      pendingReplyText: rec.pendingReplyText || '',
      hasUnsavedChanges: Boolean(rec.hasUnsavedChanges),
      snapshots: rec.snapshots || [],
      compareVersionA: rec.compareVersionA || '',
      compareVersionB: rec.compareVersionB || '',
      replyTemplates: rec.replyTemplates || null
    };
  }

  let state = buildViewState('analyse');
  const listeners = [];

  function subscribe(fn) {
    listeners.push(fn);
  }

  function syncStateFromStore(keepSection) {
    const prevSection = keepSection ? state.activeSection : 'analyse';
    const prevSelected = keepSection ? state.selectedFindingId : undefined;
    const prevEditing = keepSection ? state.editingFindingId : null;
    state = buildViewState(prevSection, prevSelected, prevEditing);
  }

  function saveAndNotify(keepSection) {
    const rec = getActiveRecord();
    rec.updatedAt = new Date().toISOString();
    rec.title = rec.hasAnalyzed
      ? deriveProjectTitle(rec.brief, rec.rawMessage)
      : 'New Project (Draft)';
    persistStore(store);
    syncStateFromStore(keepSection);
    listeners.forEach(function (fn) {
      fn(state);
    });
  }

  function notifyOnly() {
    listeners.forEach(function (fn) {
      fn(state);
    });
  }

  function getState() {
    return state;
  }

  function setSection(section) {
    state.activeSection = section;
    notifyOnly();
  }

  function selectFinding(findingId) {
    state.selectedFindingId = findingId;
    notifyOnly();
  }

  function setEditingFinding(findingId) {
    state.editingFindingId = findingId;
    notifyOnly();
  }

  function runAnalysis(rawText) {
    const rec = getActiveRecord();
    const cleanText = rawText || '';
    if (!cleanText.trim()) return { autoCreatedV1: false };

    const isSameInitial =
      rec.hasAnalyzed &&
      rec.snapshots.length > 0 &&
      normalizeText(cleanText) === normalizeText(rec.rawMessage);

    if (isSameInitial) {
      return { autoCreatedV1: false, duplicateInitial: true };
    }

    const result = global.GapFinderAnalyzer.analyze(cleanText);
    rec.rawMessage = cleanText;
    rec.hasAnalyzed = true;
    rec.findings = result.findings;
    rec.brief = result.brief;
    rec.briefEditedFields = {};
    rec.checklist = result.checklist;
    rec.questions = result.questions;
    rec.followUpHistory = [];
    rec.lastFollowUpDiff = null;
    rec.pendingSnapshotReminder = false;
    rec.pendingReplyText = '';
    rec.hasUnsavedChanges = false;
    rec.replyTemplates = null;
    state.selectedFindingId = result.findings.length ? result.findings[0].id : null;
    state.editingFindingId = null;

    let autoCreatedV1 = false;
    if (rec.snapshots.length === 0) {
      const snapV1 = {
        id: 'snap_' + rec.id + '_v1_' + Date.now(),
        projectId: rec.id,
        version: 1,
        sourceType: 'initial',
        sourceLabel: 'Initial Client Request',
        replyText: '',
        createdAt: new Date().toISOString(),
        projectTitle: deriveProjectTitle(rec.brief, rec.rawMessage),
        rawMessage: rec.rawMessage,
        followUpHistory: [],
        findings: deepClone(rec.findings),
        brief: deepClone(rec.brief),
        checklist: deepClone(rec.checklist),
        questions: deepClone(rec.questions)
      };
      rec.snapshots = [snapV1];
      rec.compareVersionA = snapV1.id;
      rec.compareVersionB = snapV1.id;
      autoCreatedV1 = true;
    } else {
      rec.hasUnsavedChanges = true;
    }

    saveAndNotify(true);
    return { autoCreatedV1: autoCreatedV1 };
  }

  /**
   * Creates a brand-new isolated project with a unique ID and empty version history.
   * Never deletes snapshots belonging to previous projects.
   */
  function createNewProject() {
    const fresh = createEmptyProjectRecord();
    store.projects[fresh.id] = fresh;
    store.activeProjectId = fresh.id;
    persistStore(store);
    state = buildViewState('analyse', null, null);
    notifyOnly();
    return fresh.id;
  }

  function switchProject(projectId) {
    if (!store.projects[projectId]) return false;
    store.activeProjectId = projectId;
    persistStore(store);
    state = buildViewState('analyse');
    notifyOnly();
    return true;
  }

  function saveSnapshot() {
    const rec = getActiveRecord();
    if (!rec.hasAnalyzed) {
      return { ok: false, reason: 'no_analysis' };
    }
    if (rec.snapshots.length > 0 && !rec.hasUnsavedChanges) {
      return { ok: false, reason: 'no_changes' };
    }
    const maxVersion = rec.snapshots.reduce(function (max, s) {
      return s.version > max ? s.version : max;
    }, 0);
    const nextVersion = maxVersion + 1;
    const isInitial = nextVersion === 1 && !rec.pendingReplyText;
    const snapshot = {
      id: 'snap_' + rec.id + '_v' + nextVersion + '_' + Date.now(),
      projectId: rec.id,
      version: nextVersion,
      sourceType: isInitial ? 'initial' : 'followup',
      sourceLabel: isInitial ? 'Initial Client Request' : 'Client Follow-up',
      replyText: isInitial ? '' : (rec.pendingReplyText || 'Manual workspace update'),
      createdAt: new Date().toISOString(),
      projectTitle: deriveProjectTitle(rec.brief, rec.rawMessage),
      rawMessage: rec.rawMessage,
      followUpHistory: deepClone(rec.followUpHistory),
      findings: deepClone(rec.findings),
      brief: deepClone(rec.brief),
      checklist: deepClone(rec.checklist),
      questions: deepClone(rec.questions)
    };
    rec.snapshots = rec.snapshots.concat([snapshot]);
    rec.pendingSnapshotReminder = false;
    rec.pendingReplyText = '';
    rec.hasUnsavedChanges = false;
    if (rec.snapshots.length >= 2) {
      rec.compareVersionA = rec.snapshots[rec.snapshots.length - 2].id;
      rec.compareVersionB = snapshot.id;
    } else {
      rec.compareVersionA = snapshot.id;
      rec.compareVersionB = snapshot.id;
    }
    rec.updatedAt = new Date().toISOString();
    rec.title = snapshot.projectTitle;
    const persistRes = persistStore(store);
    syncStateFromStore(true);
    notifyOnly();
    return { ok: persistRes.ok, snapshot: snapshot, error: persistRes.error };
  }

  function loadSnapshot(snapshotId) {
    const rec = getActiveRecord();
    const snap = rec.snapshots.find(function (s) {
      return s.id === snapshotId && s.projectId === rec.id;
    });
    if (!snap) return false;
    rec.rawMessage = snap.rawMessage || '';
    rec.hasAnalyzed = true;
    rec.findings = deepClone(snap.findings || []);
    rec.brief = deepClone(snap.brief || global.GapFinderAnalyzer.buildEmptyBrief());
    rec.briefEditedFields = {};
    rec.checklist = deepClone(snap.checklist || []);
    rec.questions = deepClone(snap.questions || []);
    rec.followUpHistory = deepClone(snap.followUpHistory || []);
    rec.lastFollowUpDiff = null;
    rec.replyTemplates = null;
    state.selectedFindingId = rec.findings.length ? rec.findings[0].id : null;
    state.editingFindingId = null;
    saveAndNotify(true);
    return true;
  }

  function deleteSnapshot(snapshotId) {
    const rec = getActiveRecord();
    rec.snapshots = rec.snapshots.filter(function (s) { return s.id !== snapshotId; });
    if (rec.compareVersionA === snapshotId) {
      rec.compareVersionA = rec.snapshots.length ? rec.snapshots[0].id : '';
    }
    if (rec.compareVersionB === snapshotId) {
      rec.compareVersionB = rec.snapshots.length ? rec.snapshots[rec.snapshots.length - 1].id : '';
    }
    saveAndNotify(true);
  }

  function setCompareVersions(idA, idB) {
    const rec = getActiveRecord();
    const hasA = rec.snapshots.some(function (s) { return s.id === idA; });
    const hasB = rec.snapshots.some(function (s) { return s.id === idB; });
    if (!hasA || !hasB) return;
    rec.compareVersionA = idA;
    rec.compareVersionB = idB;
    saveAndNotify(true);
  }

  function applyFollowUpReply(replyText) {
    const rec = getActiveRecord();
    if (!rec.hasAnalyzed) {
      return { status: 'no_analysis' };
    }
    const res = global.GapFinderAnalyzer.analyzeFollowUp(
      rec.rawMessage,
      rec.findings,
      replyText,
      rec.followUpHistory
    );
    if (res.status === 'empty' || res.status === 'duplicate') {
      return res;
    }

    const entry = {
      id: 'reply_' + Date.now(),
      text: (replyText || '').trim(),
      analyzedAt: new Date().toISOString(),
      status: res.status,
      diff: res.diff
    };
    rec.followUpHistory = rec.followUpHistory.concat([entry]);
    rec.lastFollowUpDiff = res.diff;

    if (res.status === 'ok') {
      rec.findings = res.updatedFindings;
      rec.replyTemplates = null;
      rec.pendingSnapshotReminder = true;
      rec.pendingReplyText = (replyText || '').trim();
      rec.hasUnsavedChanges = true;
      syncDerivedOutputs();
    }
    saveAndNotify(true);
    return res;
  }

  function analyzeAndSaveFollowUp(replyText) {
    const res = applyFollowUpReply(replyText);
    if (res.status !== 'ok') {
      return res;
    }
    const snapRes = saveSnapshot();
    if (!snapRes.ok) {
      return {
        status: 'save_failed',
        diff: res.diff,
        error: snapRes.error || snapRes.reason
      };
    }
    return {
      status: 'ok',
      diff: res.diff,
      snapshot: snapRes.snapshot
    };
  }

  function buildDefaultReplyTemplates() {
    const rec = getActiveRecord();
    const projectLabel = deriveProjectTitle(rec.brief, rec.rawMessage);
    const highQuestions = rec.questions.filter(function (q) { return q.priority === 'high'; });
    const topQuestions = (highQuestions.length ? highQuestions : rec.questions)
      .slice(0, 4)
      .map(function (q, i) { return (i + 1) + '. ' + q.text; })
      .join('\n');
    const qBlock = topQuestions || '1. [List open scope or requirement questions here]';

    return {
      scopeHold:
        'Hi [Client Name],\n\nThank you for sharing your request for ' + projectLabel + '. Before we lock in the final scope and begin work, we need to clarify a few key details so there are no surprises:\n\n' + qBlock + '\n\nOnce we have your confirmation on these items, we can finalize the project brief and move forward.\n\nBest regards,\n[Your Name]',
      depositGate:
        'Hi [Client Name],\n\nWe are excited to get started on ' + projectLabel + '. To keep everything on track, our project timeline will officially begin once:\n\n1. The written project brief is approved.\n2. The [Deposit Percentage]% kickoff deposit ([Deposit Amount]) is received.\n3. Any outstanding items below are confirmed:\n' + qBlock + '\n\nPlease let us know if you would like us to send the brief for sign-off.\n\nBest regards,\n[Your Name]',
      rangeQuote:
        'Hi [Client Name],\n\nBased on the confirmed details so far for ' + projectLabel + ', an approximate ballpark range is [Min Estimate] – [Max Estimate], with an estimated timeline of [Estimated Duration].\n\nBecause the following items are still to be confirmed, the final quote and schedule may adjust once clarified:\n' + qBlock + '\n\nShare your thoughts on these points and we will prepare a fixed proposal.\n\nBest regards,\n[Your Name]'
    };
  }

  function getReplyTemplates() {
    const rec = getActiveRecord();
    if (!rec.replyTemplates) {
      rec.replyTemplates = buildDefaultReplyTemplates();
    }
    return rec.replyTemplates;
  }

  function updateReplyTemplate(key, value) {
    const rec = getActiveRecord();
    if (!rec.replyTemplates) {
      rec.replyTemplates = buildDefaultReplyTemplates();
    }
    rec.replyTemplates[key] = value;
    persistStore(store);
  }

  function syncDerivedOutputs() {
    const rec = getActiveRecord();
    const freshBrief = global.GapFinderAnalyzer.generateBrief(rec.findings, rec.rawMessage);
    Object.keys(freshBrief).forEach(function (key) {
      if (!rec.briefEditedFields[key]) {
        rec.brief[key] = freshBrief[key];
      }
    });

    const existingBySource = {};
    const customChecklist = [];
    rec.checklist.forEach(function (item) {
      if (item.sourceFindingId) {
        existingBySource[item.sourceFindingId] = item;
      } else if (item.custom) {
        customChecklist.push(item);
      }
    });

    const freshChecklist = global.GapFinderAnalyzer.generateChecklist(rec.findings).map(function (item) {
      if (item.sourceFindingId && existingBySource[item.sourceFindingId]) {
        item.checked = existingBySource[item.sourceFindingId].checked;
      }
      return item;
    });
    rec.checklist = freshChecklist.concat(customChecklist);

    const existingQBySource = {};
    const customQuestions = [];
    rec.questions.forEach(function (q) {
      if (q.sourceFindingId) {
        existingQBySource[q.sourceFindingId] = q;
      } else if (q.custom) {
        customQuestions.push(q);
      }
    });

    const freshQuestions = global.GapFinderAnalyzer.generateQuestions(rec.findings).map(function (q) {
      const prev = existingQBySource[q.sourceFindingId];
      if (prev && prev.edited) {
        return prev;
      }
      return q;
    });
    rec.questions = freshQuestions.concat(customQuestions);
  }

  function updateFinding(id, updates) {
    const rec = getActiveRecord();
    const idx = rec.findings.findIndex(function (f) { return f.id === id; });
    if (idx === -1) return;
    const prev = rec.findings[idx];
    const next = Object.assign({}, prev, updates);

    if ((next.type === 'unclear' || next.type === 'missing') && !next.questionPrompt) {
      next.questionPrompt = next.type === 'missing'
        ? 'Could you confirm the details for: ' + next.label + '?'
        : 'Could you clarify what you mean by "' + next.quote + '"?';
      next.priority = next.priority || 'medium';
    }

    rec.findings[idx] = next;
    rec.hasUnsavedChanges = true;
    state.editingFindingId = null;
    syncDerivedOutputs();
    saveAndNotify(true);
  }

  function deleteFinding(id) {
    const rec = getActiveRecord();
    rec.findings = rec.findings.filter(function (f) { return f.id !== id; });
    if (state.selectedFindingId === id) {
      state.selectedFindingId = rec.findings.length ? rec.findings[0].id : null;
    }
    if (state.editingFindingId === id) {
      state.editingFindingId = null;
    }
    syncDerivedOutputs();
    rec.hasUnsavedChanges = true;
    saveAndNotify(true);
  }

  function addFinding(payload) {
    const rec = getActiveRecord();
    const newFinding = {
      id: 'custom_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
      type: payload.type || 'confirmed',
      category: payload.category || 'General',
      label: payload.label || 'Custom finding',
      quote: payload.type === 'missing' ? 'To be confirmed' : (payload.quote || payload.label),
      start: -1,
      end: -1,
      explanation: payload.explanation || 'Manually added by reviewer.',
      questionPrompt: payload.type !== 'confirmed'
        ? (payload.questionPrompt || 'Could you clarify: ' + (payload.label || 'this requirement') + '?')
        : '',
      priority: payload.priority || 'medium',
      custom: true
    };
    rec.findings.push(newFinding);
    rec.hasUnsavedChanges = true;
    syncDerivedOutputs();
    saveAndNotify(true);
  }

  function updateBriefField(key, value) {
    const rec = getActiveRecord();
    rec.brief[key] = value;
    rec.briefEditedFields[key] = true;
    rec.hasUnsavedChanges = true;
    rec.updatedAt = new Date().toISOString();
    rec.title = deriveProjectTitle(rec.brief, rec.rawMessage);
    persistStore(store);
    syncStateFromStore(true);
  }

  function toggleChecklistItem(id) {
    const rec = getActiveRecord();
    const item = rec.checklist.find(function (c) { return c.id === id; });
    if (item) {
      item.checked = !item.checked;
      saveAndNotify(true);
    }
  }

  function updateChecklistItemText(id, text) {
    const rec = getActiveRecord();
    const item = rec.checklist.find(function (c) { return c.id === id; });
    if (item && text.trim()) {
      item.text = text.trim();
      saveAndNotify(true);
    }
  }

  function deleteChecklistItem(id) {
    const rec = getActiveRecord();
    rec.checklist = rec.checklist.filter(function (c) { return c.id !== id; });
    saveAndNotify(true);
  }

  function addChecklistItem(text) {
    if (!text || !text.trim()) return;
    const rec = getActiveRecord();
    rec.checklist.push({
      id: 'chk_custom_' + Date.now(),
      text: text.trim(),
      checked: false,
      sourceFindingId: null,
      custom: true
    });
    saveAndNotify(true);
  }

  function updateQuestion(id, updates) {
    const rec = getActiveRecord();
    const q = rec.questions.find(function (item) { return item.id === id; });
    if (!q) return;
    Object.assign(q, updates, { edited: true });
    const rank = { high: 0, medium: 1, low: 2 };
    rec.questions.sort(function (a, b) {
      return (rank[a.priority] || 1) - (rank[b.priority] || 1);
    });
    saveAndNotify(true);
  }

  function deleteQuestion(id) {
    const rec = getActiveRecord();
    rec.questions = rec.questions.filter(function (q) { return q.id !== id; });
    saveAndNotify(true);
  }

  function addQuestion(text, priority) {
    if (!text || !text.trim()) return;
    const rec = getActiveRecord();
    rec.questions.push({
      id: 'q_custom_' + Date.now(),
      text: text.trim(),
      priority: priority || 'medium',
      category: 'Custom',
      sourceFindingId: null,
      custom: true
    });
    const rank = { high: 0, medium: 1, low: 2 };
    rec.questions.sort(function (a, b) {
      return (rank[a.priority] || 1) - (rank[b.priority] || 1);
    });
    saveAndNotify(true);
  }

  global.GapFinderState = {
    SAMPLE_REQUEST: SAMPLE_REQUEST,
    subscribe: subscribe,
    getState: getState,
    setSection: setSection,
    selectFinding: selectFinding,
    setEditingFinding: setEditingFinding,
    runAnalysis: runAnalysis,
    resetAnalysis: createNewProject,
    createNewProject: createNewProject,
    switchProject: switchProject,
    saveSnapshot: saveSnapshot,
    loadSnapshot: loadSnapshot,
    deleteSnapshot: deleteSnapshot,
    setCompareVersions: setCompareVersions,
    applyFollowUpReply: applyFollowUpReply,
    analyzeAndSaveFollowUp: analyzeAndSaveFollowUp,
    getReplyTemplates: getReplyTemplates,
    updateReplyTemplate: updateReplyTemplate,
    deriveProjectTitle: deriveProjectTitle,
    updateFinding: updateFinding,
    deleteFinding: deleteFinding,
    addFinding: addFinding,
    updateBriefField: updateBriefField,
    toggleChecklistItem: toggleChecklistItem,
    updateChecklistItemText: updateChecklistItemText,
    deleteChecklistItem: deleteChecklistItem,
    addChecklistItem: addChecklistItem,
    updateQuestion: updateQuestion,
    deleteQuestion: deleteQuestion,
    addQuestion: addQuestion
  };
})(window);
