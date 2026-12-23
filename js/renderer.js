/**
 * GapFinder — Safe DOM Renderer
 *
 * Renders the interactive highlighter, findings, editable brief,
 * deliverables checklist, and prioritised client questions.
 * All user-supplied text is escaped or inserted via textContent/TextNodes.
 */
(function (global) {
  'use strict';

  const BRIEF_FIELDS = [
    { key: 'overview', label: 'Project Overview', full: true },
    { key: 'projectType', label: 'Project Type', full: false },
    { key: 'scopeAndDeliverables', label: 'Scope & Deliverables', full: false },
    { key: 'requiredFeatures', label: 'Required Features', full: true },
    { key: 'targetAudience', label: 'Target Audience', full: false },
    { key: 'designExpectations', label: 'Design Expectations', full: false },
    { key: 'timeline', label: 'Timeline', full: false },
    { key: 'budget', label: 'Budget', full: false },
    { key: 'clientResponsibilities', label: 'Client Responsibilities', full: false },
    { key: 'technicalRequirements', label: 'Technical Requirements', full: false },
    { key: 'approvalAndCompletion', label: 'Approval & Completion Criteria', full: true }
  ];

  const SECTION_PROGRESS = {
    analyse: { step: 1, pct: 20, label: 'Step 1 of 5 · Analyse' },
    findings: { step: 2, pct: 40, label: 'Step 2 of 5 · Findings' },
    brief: { step: 3, pct: 60, label: 'Step 3 of 5 · Project Brief' },
    checklist: { step: 4, pct: 80, label: 'Step 4 of 5 · Checklist' },
    questions: { step: 5, pct: 100, label: 'Step 5 of 5 · Client Questions' }
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function render(state) {
    renderNavigation(state);
    renderSummary(state);
    renderHighlighter(state);
    renderFindings(state);
    renderBrief(state);
    renderChecklist(state);
    renderQuestions(state);
  }

  function renderNavigation(state) {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(function (tab) {
      const sec = tab.getAttribute('data-section');
      tab.classList.toggle('is-active', sec === state.activeSection);
    });

    const sections = document.querySelectorAll('.workspace-section');
    sections.forEach(function (secEl) {
      secEl.classList.toggle('is-active', secEl.id === 'section-' + state.activeSection);
    });

    document.getElementById('nav-badge-findings').textContent = String(state.findings.length);
    document.getElementById('nav-badge-checklist').textContent = String(state.checklist.length);
    document.getElementById('nav-badge-questions').textContent = String(state.questions.length);

    const prog = SECTION_PROGRESS[state.activeSection] || SECTION_PROGRESS.analyse;
    document.getElementById('progress-label').textContent = prog.label;
    document.getElementById('progress-fill').style.width = prog.pct + '%';
  }

  function renderSummary(state) {
    const strip = document.getElementById('summary-strip');
    const analyseFooter = document.getElementById('analyse-footer');

    if (!state.hasAnalyzed) {
      strip.classList.add('is-hidden');
      analyseFooter.classList.add('is-hidden');
      return;
    }

    strip.classList.remove('is-hidden');
    analyseFooter.classList.remove('is-hidden');

    const confirmed = state.findings.filter(function (f) { return f.type === 'confirmed'; }).length;
    const unclear = state.findings.filter(function (f) { return f.type === 'unclear'; }).length;
    const missing = state.findings.filter(function (f) { return f.type === 'missing'; }).length;

    document.getElementById('metric-total').textContent = String(state.findings.length);
    document.getElementById('metric-confirmed').textContent = String(confirmed);
    document.getElementById('metric-unclear').textContent = String(unclear);
    document.getElementById('metric-missing').textContent = String(missing);
  }

  function renderHighlighter(state) {
    const emptyEl = document.getElementById('highlighter-empty');
    const contentEl = document.getElementById('highlighter-content');
    const hintEl = document.getElementById('highlighter-hint');
    const msgEl = document.getElementById('highlighted-message');
    const inspectorEl = document.getElementById('phrase-inspector');

    if (!state.hasAnalyzed) {
      emptyEl.classList.remove('is-hidden');
      contentEl.classList.add('is-hidden');
      hintEl.textContent = 'Run analysis to inspect phrases';
      return;
    }

    emptyEl.classList.add('is-hidden');
    contentEl.classList.remove('is-hidden');
    hintEl.textContent = 'Verbatim original text';

    // Build highlighted text safely using TextNodes and <mark> elements
    msgEl.innerHTML = '';
    const text = state.rawMessage;
    const spans = state.findings
      .filter(function (f) {
        return (f.type === 'confirmed' || f.type === 'unclear') &&
          typeof f.start === 'number' &&
          f.start >= 0 &&
          f.end > f.start &&
          f.end <= text.length;
      })
      .slice()
      .sort(function (a, b) { return a.start - b.start; });

    let cursor = 0;
    spans.forEach(function (f) {
      if (f.start < cursor) return; // safety guard against overlap
      if (f.start > cursor) {
        msgEl.appendChild(document.createTextNode(text.slice(cursor, f.start)));
      }
      const mark = el('mark', f.type === 'confirmed' ? 'hl-confirmed' : 'hl-unclear');
      mark.setAttribute('data-finding-id', f.id);
      mark.setAttribute('tabindex', '0');
      mark.setAttribute('role', 'button');
      if (state.selectedFindingId === f.id) {
        mark.classList.add('is-selected');
      }
      mark.textContent = text.slice(f.start, f.end);
      msgEl.appendChild(mark);
      cursor = f.end;
    });

    if (cursor < text.length) {
      msgEl.appendChild(document.createTextNode(text.slice(cursor)));
    }

    // Render Phrase Inspector
    inspectorEl.innerHTML = '';
    const selected = state.findings.find(function (f) { return f.id === state.selectedFindingId; });
    if (!selected) {
      inspectorEl.appendChild(
        el('div', 'inspector-placeholder', 'Select a highlighted phrase above to view its classification and explanation.')
      );
      return;
    }

    const header = el('div', 'inspector-header');
    const badgeClass =
      selected.type === 'confirmed'
        ? 'badge-confirmed'
        : selected.type === 'unclear'
          ? 'badge-unclear'
          : 'badge-missing';
    header.appendChild(el('span', 'status-badge ' + badgeClass, selected.type));
    header.appendChild(el('span', 'finding-category', selected.category));
    inspectorEl.appendChild(header);

    const quoteEl = el('div', 'inspector-quote', '"' + selected.quote + '"');
    inspectorEl.appendChild(quoteEl);
    inspectorEl.appendChild(el('p', 'inspector-explanation', selected.explanation));
  }

  function renderFindings(state) {
    const emptyEl = document.getElementById('findings-empty');
    const colsEl = document.getElementById('findings-columns');

    if (!state.hasAnalyzed) {
      emptyEl.classList.remove('is-hidden');
      colsEl.classList.add('is-hidden');
      return;
    }

    emptyEl.classList.add('is-hidden');
    colsEl.classList.remove('is-hidden');

    const groups = {
      confirmed: state.findings.filter(function (f) { return f.type === 'confirmed'; }),
      unclear: state.findings.filter(function (f) { return f.type === 'unclear'; }),
      missing: state.findings.filter(function (f) { return f.type === 'missing'; })
    };

    document.getElementById('count-confirmed').textContent = String(groups.confirmed.length);
    document.getElementById('count-unclear').textContent = String(groups.unclear.length);
    document.getElementById('count-missing').textContent = String(groups.missing.length);

    renderFindingColumn('list-confirmed', groups.confirmed, state.editingFindingId);
    renderFindingColumn('list-unclear', groups.unclear, state.editingFindingId);
    renderFindingColumn('list-missing', groups.missing, state.editingFindingId);
  }

  function renderFindingColumn(containerId, items, editingId) {
    const container = document.getElementById(containerId);
    container.innerHTML = '';

    if (items.length === 0) {
      container.appendChild(el('p', 'empty-text', 'No items in this category.'));
      return;
    }

    items.forEach(function (f) {
      const card = el('div', 'finding-card');
      card.setAttribute('data-finding-id', f.id);

      if (editingId === f.id) {
        const form = el('div', 'finding-edit-form');

        const typeLabel = el('label', '', 'Classification');
        const typeSelect = el('select');
        typeSelect.setAttribute('data-edit-field', 'type');
        ['confirmed', 'unclear', 'missing'].forEach(function (optVal) {
          const opt = el('option', '', optVal.charAt(0).toUpperCase() + optVal.slice(1));
          opt.value = optVal;
          if (f.type === optVal) opt.selected = true;
          typeSelect.appendChild(opt);
        });
        form.appendChild(typeLabel);
        form.appendChild(typeSelect);

        const catLabel = el('label', '', 'Category');
        const catInput = el('input');
        catInput.type = 'text';
        catInput.value = f.category;
        catInput.setAttribute('data-edit-field', 'category');
        form.appendChild(catLabel);
        form.appendChild(catInput);

        const titleLabel = el('label', '', 'Title');
        const titleInput = el('input');
        titleInput.type = 'text';
        titleInput.value = f.label;
        titleInput.setAttribute('data-edit-field', 'label');
        form.appendChild(titleLabel);
        form.appendChild(titleInput);

        const expLabel = el('label', '', 'Explanation');
        const expInput = el('textarea');
        expInput.rows = 2;
        expInput.value = f.explanation;
        expInput.setAttribute('data-edit-field', 'explanation');
        form.appendChild(expLabel);
        form.appendChild(expInput);

        const actions = el('div', 'finding-actions');
        const saveBtn = el('button', 'btn btn-primary btn-sm', 'Save Changes');
        saveBtn.type = 'button';
        saveBtn.setAttribute('data-action', 'save-finding');
        saveBtn.setAttribute('data-id', f.id);

        const cancelBtn = el('button', 'btn btn-tertiary btn-sm', 'Cancel');
        cancelBtn.type = 'button';
        cancelBtn.setAttribute('data-action', 'cancel-edit-finding');

        actions.appendChild(saveBtn);
        actions.appendChild(cancelBtn);
        form.appendChild(actions);
        card.appendChild(form);
      } else {
        const meta = el('div', 'finding-meta');
        meta.appendChild(el('span', 'finding-category', f.category));
        card.appendChild(meta);

        card.appendChild(el('h3', 'finding-title', f.label));

        const quoteLabel = f.type === 'missing' ? 'Status: To be confirmed' : 'Quote: "' + f.quote + '"';
        card.appendChild(el('div', 'finding-quote', quoteLabel));

        const details = el('details', 'finding-details');
        details.open = true;
        details.appendChild(el('summary', '', 'Rationale'));
        details.appendChild(el('p', 'finding-explanation', f.explanation));
        card.appendChild(details);

        const actions = el('div', 'finding-actions');
        const editBtn = el('button', 'btn btn-tertiary btn-sm', 'Edit');
        editBtn.type = 'button';
        editBtn.setAttribute('data-action', 'edit-finding');
        editBtn.setAttribute('data-id', f.id);

        const delBtn = el('button', 'btn btn-danger-ghost btn-sm', 'Delete');
        delBtn.type = 'button';
        delBtn.setAttribute('data-action', 'delete-finding');
        delBtn.setAttribute('data-id', f.id);

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);
        card.appendChild(actions);
      }

      container.appendChild(card);
    });
  }

  function renderBrief(state) {
    const emptyEl = document.getElementById('brief-empty');
    const containerEl = document.getElementById('brief-container');
    const gridEl = document.getElementById('brief-grid');

    if (!state.hasAnalyzed) {
      emptyEl.classList.remove('is-hidden');
      containerEl.classList.add('is-hidden');
      return;
    }

    emptyEl.classList.add('is-hidden');
    containerEl.classList.remove('is-hidden');
    gridEl.innerHTML = '';

    BRIEF_FIELDS.forEach(function (field) {
      const wrap = el('div', 'brief-field' + (field.full ? ' brief-field-full' : ''));
      const val = state.brief[field.key] || 'To be confirmed';
      const isTbc = val.trim().toLowerCase() === 'to be confirmed';

      const labelRow = el('div', 'brief-label-row');
      const label = el('label', '', field.label);
      label.setAttribute('for', 'brief-' + field.key);
      labelRow.appendChild(label);

      if (isTbc) {
        labelRow.appendChild(el('span', 'tbc-tag', 'To be confirmed'));
      }
      wrap.appendChild(labelRow);

      const input = el('textarea', 'brief-input' + (isTbc ? ' is-tbc' : ''));
      input.id = 'brief-' + field.key;
      input.rows = field.full ? 2 : 2;
      input.value = val;
      input.setAttribute('data-brief-key', field.key);
      wrap.appendChild(input);

      gridEl.appendChild(wrap);
    });
  }

  function renderChecklist(state) {
    const emptyEl = document.getElementById('checklist-empty');
    const containerEl = document.getElementById('checklist-container');
    const listEl = document.getElementById('checklist-list');
    const progressEl = document.getElementById('checklist-progress');

    if (!state.hasAnalyzed) {
      emptyEl.classList.remove('is-hidden');
      containerEl.classList.add('is-hidden');
      return;
    }

    emptyEl.classList.add('is-hidden');
    containerEl.classList.remove('is-hidden');

    const total = state.checklist.length;
    const done = state.checklist.filter(function (c) { return c.checked; }).length;
    progressEl.textContent = done + ' of ' + total + ' completed';
    const fillEl = document.getElementById('checklist-progress-fill');
    if (fillEl) {
      fillEl.style.width = total > 0 ? Math.round((done / total) * 100) + '%' : '0%';
    }

    listEl.innerHTML = '';
    if (total === 0) {
      listEl.appendChild(el('li', 'empty-text', 'No deliverables yet. Add one above.'));
      return;
    }

    state.checklist.forEach(function (item) {
      const li = el('li', 'checklist-item' + (item.checked ? ' is-checked' : ''));

      const checkbox = el('input', 'checklist-checkbox');
      checkbox.type = 'checkbox';
      checkbox.checked = item.checked;
      checkbox.setAttribute('data-action', 'toggle-checklist');
      checkbox.setAttribute('data-id', item.id);
      checkbox.setAttribute('aria-label', 'Mark deliverable complete: ' + item.text);

      const textInput = el('input', 'checklist-text-input');
      textInput.type = 'text';
      textInput.value = item.text;
      textInput.setAttribute('data-action', 'edit-checklist');
      textInput.setAttribute('data-id', item.id);
      textInput.setAttribute('aria-label', 'Edit deliverable text');

      const delBtn = el('button', 'btn btn-danger-ghost btn-sm', 'Delete');
      delBtn.type = 'button';
      delBtn.setAttribute('data-action', 'delete-checklist');
      delBtn.setAttribute('data-id', item.id);

      li.appendChild(checkbox);
      li.appendChild(textInput);
      li.appendChild(delBtn);
      listEl.appendChild(li);
    });
  }

  function renderQuestions(state) {
    const emptyEl = document.getElementById('questions-empty');
    const containerEl = document.getElementById('questions-container');
    const groupsEl = document.getElementById('questions-groups');

    if (!state.hasAnalyzed) {
      emptyEl.classList.remove('is-hidden');
      containerEl.classList.add('is-hidden');
      return;
    }

    emptyEl.classList.add('is-hidden');
    containerEl.classList.remove('is-hidden');
    groupsEl.innerHTML = '';

    const priorities = [
      { key: 'high', title: 'High Priority', badgeClass: 'priority-high' },
      { key: 'medium', title: 'Medium Priority', badgeClass: 'priority-medium' },
      { key: 'low', title: 'Low Priority', badgeClass: 'priority-low' }
    ];

    let renderedAny = false;
    priorities.forEach(function (p) {
      const items = state.questions.filter(function (q) { return q.priority === p.key; });
      if (items.length === 0) return;
      renderedAny = true;

      const group = el('div', 'question-priority-group');
      const header = el('div', 'question-group-header');
      header.appendChild(el('h2', '', p.title + ' (' + items.length + ')'));
      header.appendChild(el('span', 'priority-badge ' + p.badgeClass, p.key));
      group.appendChild(header);

      const list = el('div', 'question-list');
      items.forEach(function (q) {
        const row = el('div', 'question-row');

        const main = el('div', 'question-main');
        const input = el('input', 'question-input');
        input.type = 'text';
        input.value = q.text;
        input.setAttribute('data-action', 'edit-question');
        input.setAttribute('data-id', q.id);
        input.setAttribute('aria-label', 'Edit client question');
        main.appendChild(input);

        const meta = el('div', 'question-meta');
        meta.appendChild(el('span', '', 'Category: ' + (q.category || 'General')));
        main.appendChild(meta);

        const actions = el('div', 'question-actions');
        const priSelect = el('select');
        priSelect.setAttribute('data-action', 'priority-question');
        priSelect.setAttribute('data-id', q.id);
        priSelect.setAttribute('aria-label', 'Change question priority');
        ['high', 'medium', 'low'].forEach(function (optP) {
          const opt = el('option', '', optP.charAt(0).toUpperCase() + optP.slice(1));
          opt.value = optP;
          if (q.priority === optP) opt.selected = true;
          priSelect.appendChild(opt);
        });

        const copyBtn = el('button', 'btn btn-tertiary btn-sm', 'Copy');
        copyBtn.type = 'button';
        copyBtn.setAttribute('data-action', 'copy-question');
        copyBtn.setAttribute('data-id', q.id);

        const delBtn = el('button', 'btn btn-danger-ghost btn-sm', 'Remove');
        delBtn.type = 'button';
        delBtn.setAttribute('data-action', 'delete-question');
        delBtn.setAttribute('data-id', q.id);

        actions.appendChild(priSelect);
        actions.appendChild(copyBtn);
        actions.appendChild(delBtn);

        row.appendChild(main);
        row.appendChild(actions);
        list.appendChild(row);
      });

      group.appendChild(list);
      groupsEl.appendChild(group);
    });

    if (!renderedAny) {
      const card = el('div', 'card empty-state-card');
      card.appendChild(el('p', 'empty-title', 'No open questions remaining'));
      card.appendChild(el('p', 'empty-text', 'All requirements are confirmed or you can add a custom question above.'));
      groupsEl.appendChild(card);
    }
  }

  global.GapFinderRenderer = {
    BRIEF_FIELDS: BRIEF_FIELDS,
    render: render
  };
})(window);
