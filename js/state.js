/**
 * GapFinder — Application State Management
 *
 * Centralizes all state and propagates finding edits/reclassifications
 * to the Brief, Checklist, and Client Questions outputs.
 */
(function (global) {
  'use strict';

  const SAMPLE_REQUEST =
    'Build a modern website quickly for our local bakery with a contact form and mobile support. We will send the logo later.';

  function createInitialState() {
    return {
      rawMessage: '',
      hasAnalyzed: false,
      activeSection: 'analyse', // 'analyse' | 'findings' | 'brief' | 'checklist' | 'questions'
      selectedFindingId: null,
      editingFindingId: null,
      findings: [],
      brief: global.GapFinderAnalyzer.buildEmptyBrief(),
      briefEditedFields: {}, // tracks manually edited brief keys so re-sync won't overwrite user edits
      checklist: [],
      questions: []
    };
  }

  let state = createInitialState();
  const listeners = [];

  function subscribe(fn) {
    listeners.push(fn);
  }

  function notify() {
    listeners.forEach(function (fn) {
      fn(state);
    });
  }

  function getState() {
    return state;
  }

  function setSection(section) {
    state.activeSection = section;
    notify();
  }

  function selectFinding(findingId) {
    state.selectedFindingId = findingId;
    notify();
  }

  function setEditingFinding(findingId) {
    state.editingFindingId = findingId;
    notify();
  }

  function runAnalysis(rawText) {
    const cleanText = rawText || '';
    const result = global.GapFinderAnalyzer.analyze(cleanText);
    state.rawMessage = cleanText;
    state.hasAnalyzed = true;
    state.findings = result.findings;
    state.brief = result.brief;
    state.briefEditedFields = {};
    state.checklist = result.checklist;
    state.questions = result.questions;
    state.selectedFindingId = result.findings.length ? result.findings[0].id : null;
    state.editingFindingId = null;
    notify();
  }

  function resetAnalysis() {
    state = createInitialState();
    notify();
  }

  /**
   * Re-syncs derived outputs after findings are edited, reclassified, added, or deleted.
   * Preserves custom/checked checklist items and manually edited brief fields.
   */
  function syncDerivedOutputs() {
    const freshBrief = global.GapFinderAnalyzer.generateBrief(state.findings, state.rawMessage);
    Object.keys(freshBrief).forEach(function (key) {
      if (!state.briefEditedFields[key]) {
        state.brief[key] = freshBrief[key];
      }
    });

    // Preserve checked state and custom checklist items
    const existingBySource = {};
    const customChecklist = [];
    state.checklist.forEach(function (item) {
      if (item.sourceFindingId) {
        existingBySource[item.sourceFindingId] = item;
      } else if (item.custom) {
        customChecklist.push(item);
      }
    });

    const freshChecklist = global.GapFinderAnalyzer.generateChecklist(state.findings).map(function (item) {
      if (item.sourceFindingId && existingBySource[item.sourceFindingId]) {
        item.checked = existingBySource[item.sourceFindingId].checked;
      }
      return item;
    });
    state.checklist = freshChecklist.concat(customChecklist);

    // Preserve custom or manually edited questions
    const existingQBySource = {};
    const customQuestions = [];
    state.questions.forEach(function (q) {
      if (q.sourceFindingId) {
        existingQBySource[q.sourceFindingId] = q;
      } else if (q.custom) {
        customQuestions.push(q);
      }
    });

    const freshQuestions = global.GapFinderAnalyzer.generateQuestions(state.findings).map(function (q) {
      const prev = existingQBySource[q.sourceFindingId];
      if (prev && prev.edited) {
        return prev;
      }
      return q;
    });
    state.questions = freshQuestions.concat(customQuestions);
  }

  function updateFinding(id, updates) {
    const idx = state.findings.findIndex(function (f) { return f.id === id; });
    if (idx === -1) return;
    const prev = state.findings[idx];
    const next = Object.assign({}, prev, updates);

    // If reclassified to unclear/missing and no questionPrompt exists, create one
    if ((next.type === 'unclear' || next.type === 'missing') && !next.questionPrompt) {
      next.questionPrompt = next.type === 'missing'
        ? 'Could you confirm the details for: ' + next.label + '?'
        : 'Could you clarify what you mean by "' + next.quote + '"?';
      next.priority = next.priority || 'medium';
    }

    state.findings[idx] = next;
    state.editingFindingId = null;
    syncDerivedOutputs();
    notify();
  }

  function deleteFinding(id) {
    state.findings = state.findings.filter(function (f) { return f.id !== id; });
    if (state.selectedFindingId === id) {
      state.selectedFindingId = state.findings.length ? state.findings[0].id : null;
    }
    if (state.editingFindingId === id) {
      state.editingFindingId = null;
    }
    syncDerivedOutputs();
    notify();
  }

  function addFinding(payload) {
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
    state.findings.push(newFinding);
    syncDerivedOutputs();
    notify();
  }

  // Brief actions
  function updateBriefField(key, value) {
    state.brief[key] = value;
    state.briefEditedFields[key] = true;
  }

  // Checklist actions
  function toggleChecklistItem(id) {
    const item = state.checklist.find(function (c) { return c.id === id; });
    if (item) {
      item.checked = !item.checked;
      notify();
    }
  }

  function updateChecklistItemText(id, text) {
    const item = state.checklist.find(function (c) { return c.id === id; });
    if (item && text.trim()) {
      item.text = text.trim();
      notify();
    }
  }

  function deleteChecklistItem(id) {
    state.checklist = state.checklist.filter(function (c) { return c.id !== id; });
    notify();
  }

  function addChecklistItem(text) {
    if (!text || !text.trim()) return;
    state.checklist.push({
      id: 'chk_custom_' + Date.now(),
      text: text.trim(),
      checked: false,
      sourceFindingId: null,
      custom: true
    });
    notify();
  }

  // Question actions
  function updateQuestion(id, updates) {
    const q = state.questions.find(function (item) { return item.id === id; });
    if (!q) return;
    Object.assign(q, updates, { edited: true });
    const rank = { high: 0, medium: 1, low: 2 };
    state.questions.sort(function (a, b) {
      return (rank[a.priority] || 1) - (rank[b.priority] || 1);
    });
    notify();
  }

  function deleteQuestion(id) {
    state.questions = state.questions.filter(function (q) { return q.id !== id; });
    notify();
  }

  function addQuestion(text, priority) {
    if (!text || !text.trim()) return;
    state.questions.push({
      id: 'q_custom_' + Date.now(),
      text: text.trim(),
      priority: priority || 'medium',
      category: 'Custom',
      sourceFindingId: null,
      custom: true
    });
    const rank = { high: 0, medium: 1, low: 2 };
    state.questions.sort(function (a, b) {
      return (rank[a.priority] || 1) - (rank[b.priority] || 1);
    });
    notify();
  }

  global.GapFinderState = {
    SAMPLE_REQUEST: SAMPLE_REQUEST,
    subscribe: subscribe,
    getState: getState,
    setSection: setSection,
    selectFinding: selectFinding,
    setEditingFinding: setEditingFinding,
    runAnalysis: runAnalysis,
    resetAnalysis: resetAnalysis,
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
