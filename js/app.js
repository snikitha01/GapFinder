/**
 * GapFinder — Application Controller
 *
 * Connects user interactions, navigation, clipboard operations, and state updates.
 */
(function (global) {
  'use strict';

  const State = global.GapFinderState;
  const Renderer = global.GapFinderRenderer;

  let toastTimer = null;

  function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toast.classList.remove('is-visible');
    }, 2400);
  }

  function copyToClipboard(text, successMsg) {
    if (!text) {
      showToast('Nothing to copy');
      return;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { showToast(successMsg || 'Copied to clipboard'); },
        function () { fallbackCopy(text, successMsg); }
      );
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(successMsg || 'Copied to clipboard');
    } catch (err) {
      showToast('Unable to copy automatically');
    }
    document.body.removeChild(ta);
  }

  function formatBriefForCopy(brief) {
    return Renderer.BRIEF_FIELDS.map(function (f) {
      return f.label + ':\n' + (brief[f.key] || 'To be confirmed');
    }).join('\n\n');
  }

  function formatChecklistForCopy(checklist) {
    if (!checklist.length) return '';
    return checklist.map(function (item) {
      return (item.checked ? '[x] ' : '[ ] ') + item.text;
    }).join('\n');
  }

  function formatAllQuestionsForCopy(questions) {
    if (!questions.length) return '';
    const groups = { high: [], medium: [], low: [] };
    questions.forEach(function (q) {
      (groups[q.priority] || groups.medium).push(q.text);
    });
    const parts = [];
    if (groups.high.length) {
      parts.push('HIGH PRIORITY\n' + groups.high.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n'));
    }
    if (groups.medium.length) {
      parts.push('MEDIUM PRIORITY\n' + groups.medium.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n'));
    }
    if (groups.low.length) {
      parts.push('LOW PRIORITY\n' + groups.low.map(function (t, i) { return (i + 1) + '. ' + t; }).join('\n'));
    }
    return parts.join('\n\n');
  }

  function init() {
    State.subscribe(Renderer.render);

    const textarea = document.getElementById('client-message-input');
    const charCount = document.getElementById('char-count');

    function updateCharCount() {
      const len = textarea.value.length;
      charCount.textContent = len + (len === 1 ? ' character' : ' characters');
    }

    textarea.addEventListener('input', updateCharCount);

    // Top navigation tabs & data-goto buttons
    document.addEventListener('click', function (e) {
      const navBtn = e.target.closest('[data-section]');
      if (navBtn) {
        State.setSection(navBtn.getAttribute('data-section'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const gotoBtn = e.target.closest('[data-goto]');
      if (gotoBtn) {
        State.setSection(gotoBtn.getAttribute('data-goto'));
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    });

    // Try Sample Request
    document.getElementById('btn-sample-request').addEventListener('click', function () {
      textarea.value = State.SAMPLE_REQUEST;
      updateCharCount();
      textarea.focus();
      showToast('Sample request loaded — click Analyse Request');
    });

    // Analyse Request
    document.getElementById('btn-analyse').addEventListener('click', function () {
      const raw = textarea.value;
      if (!raw.trim()) {
        showToast('Please paste a client request first');
        textarea.focus();
        return;
      }
      State.runAnalysis(raw);
      showToast('Analysis complete');
    });

    // New Analysis
    document.getElementById('btn-new-analysis').addEventListener('click', function () {
      textarea.value = '';
      updateCharCount();
      document.getElementById('add-finding-form').classList.add('is-hidden');
      State.resetAnalysis();
      textarea.focus();
      showToast('Started new analysis');
    });

    // Highlighted phrase click / keyboard selection
    const highlightedMsg = document.getElementById('highlighted-message');
    highlightedMsg.addEventListener('click', function (e) {
      const mark = e.target.closest('mark[data-finding-id]');
      if (mark) {
        State.selectFinding(mark.getAttribute('data-finding-id'));
      }
    });
    highlightedMsg.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        const mark = e.target.closest('mark[data-finding-id]');
        if (mark) {
          e.preventDefault();
          State.selectFinding(mark.getAttribute('data-finding-id'));
        }
      }
    });

    // Findings Panel: Add, Edit, Save, Delete
    const addForm = document.getElementById('add-finding-form');
    document.getElementById('btn-toggle-add-finding').addEventListener('click', function () {
      addForm.classList.toggle('is-hidden');
    });
    document.getElementById('btn-cancel-add-finding').addEventListener('click', function () {
      addForm.classList.add('is-hidden');
    });
    document.getElementById('btn-save-add-finding').addEventListener('click', function () {
      const type = document.getElementById('add-finding-type').value;
      const category = document.getElementById('add-finding-category').value.trim() || 'General';
      const label = document.getElementById('add-finding-label').value.trim();
      const quote = document.getElementById('add-finding-quote').value.trim();
      const explanation = document.getElementById('add-finding-explanation').value.trim();

      if (!label) {
        showToast('Please enter a finding title');
        return;
      }

      if (!State.getState().hasAnalyzed) {
        State.runAnalysis(textarea.value || label);
      }

      State.addFinding({
        type: type,
        category: category,
        label: label,
        quote: quote || label,
        explanation: explanation || 'Added manually during brief review.'
      });

      document.getElementById('add-finding-category').value = '';
      document.getElementById('add-finding-label').value = '';
      document.getElementById('add-finding-quote').value = '';
      document.getElementById('add-finding-explanation').value = '';
      addForm.classList.add('is-hidden');
      showToast('Finding added');
    });

    document.getElementById('findings-columns').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');

      if (action === 'edit-finding') {
        State.setEditingFinding(id);
      } else if (action === 'cancel-edit-finding') {
        State.setEditingFinding(null);
      } else if (action === 'delete-finding') {
        State.deleteFinding(id);
        showToast('Finding deleted');
      } else if (action === 'save-finding') {
        const card = btn.closest('.finding-card');
        const updates = {
          type: card.querySelector('[data-edit-field="type"]').value,
          category: card.querySelector('[data-edit-field="category"]').value.trim() || 'General',
          label: card.querySelector('[data-edit-field="label"]').value.trim() || 'Untitled finding',
          explanation: card.querySelector('[data-edit-field="explanation"]').value.trim()
        };
        State.updateFinding(id, updates);
        showToast('Finding updated');
      }
    });

    // Project Brief editing & copy
    document.getElementById('brief-grid').addEventListener('input', function (e) {
      const key = e.target.getAttribute('data-brief-key');
      if (key) {
        State.updateBriefField(key, e.target.value);
        const isTbc = e.target.value.trim().toLowerCase() === 'to be confirmed';
        e.target.classList.toggle('is-tbc', isTbc);
      }
    });

    document.getElementById('btn-copy-brief').addEventListener('click', function () {
      const st = State.getState();
      if (!st.hasAnalyzed) {
        showToast('Analyse a request first');
        return;
      }
      copyToClipboard(formatBriefForCopy(st.brief), 'Project brief copied');
    });

    // Checklist actions
    document.getElementById('btn-add-checklist').addEventListener('click', function () {
      const input = document.getElementById('new-checklist-input');
      if (!input.value.trim()) {
        showToast('Enter a deliverable item');
        return;
      }
      State.addChecklistItem(input.value);
      input.value = '';
      showToast('Deliverable added');
    });

    document.getElementById('new-checklist-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('btn-add-checklist').click();
      }
    });

    const checklistEl = document.getElementById('checklist-list');
    checklistEl.addEventListener('change', function (e) {
      const target = e.target;
      const action = target.getAttribute('data-action');
      const id = target.getAttribute('data-id');
      if (action === 'toggle-checklist') {
        State.toggleChecklistItem(id);
      } else if (action === 'edit-checklist') {
        State.updateChecklistItemText(id, target.value);
      }
    });

    checklistEl.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action="delete-checklist"]');
      if (btn) {
        State.deleteChecklistItem(btn.getAttribute('data-id'));
        showToast('Deliverable removed');
      }
    });

    document.getElementById('btn-copy-checklist').addEventListener('click', function () {
      const st = State.getState();
      if (!st.hasAnalyzed) {
        showToast('Analyse a request first');
        return;
      }
      copyToClipboard(formatChecklistForCopy(st.checklist), 'Checklist copied');
    });

    // Client Questions actions
    document.getElementById('btn-add-question').addEventListener('click', function () {
      const input = document.getElementById('new-question-input');
      const pri = document.getElementById('new-question-priority').value;
      if (!input.value.trim()) {
        showToast('Enter a question first');
        return;
      }
      State.addQuestion(input.value, pri);
      input.value = '';
      showToast('Question added');
    });

    document.getElementById('new-question-input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('btn-add-question').click();
      }
    });

    const questionsEl = document.getElementById('questions-groups');
    questionsEl.addEventListener('change', function (e) {
      const target = e.target;
      const action = target.getAttribute('data-action');
      const id = target.getAttribute('data-id');
      if (action === 'edit-question') {
        State.updateQuestion(id, { text: target.value });
      } else if (action === 'priority-question') {
        State.updateQuestion(id, { priority: target.value });
      }
    });

    questionsEl.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');

      if (action === 'copy-question') {
        const q = State.getState().questions.find(function (item) { return item.id === id; });
        if (q) copyToClipboard(q.text, 'Question copied');
      } else if (action === 'delete-question') {
        State.deleteQuestion(id);
        showToast('Question removed');
      }
    });

    document.getElementById('btn-copy-all-questions').addEventListener('click', function () {
      const st = State.getState();
      if (!st.hasAnalyzed || !st.questions.length) {
        showToast('No questions to copy');
        return;
      }
      copyToClipboard(formatAllQuestionsForCopy(st.questions), 'All questions copied');
    });

    // Initial render
    Renderer.render(State.getState());
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
