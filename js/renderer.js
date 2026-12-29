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

  function captureFocus(container) {
    const active = document.activeElement;
    if (!active || !container || !container.contains(active)) return null;
    const action = active.getAttribute('data-action');
    const id = active.getAttribute('data-id');
    if (action && id) {
      return { action: action, id: id };
    }
    return null;
  }

  function restoreFocus(container, token) {
    if (!token || !container) return;
    const target = container.querySelector(
      '[data-action="' + token.action + '"][data-id="' + token.id + '"]'
    );
    if (target) {
      target.focus();
    }
  }

  function render(state) {
    const checklistEl = document.getElementById('checklist-list');
    const questionsEl = document.getElementById('questions-groups');
    const checklistFocus = captureFocus(checklistEl);
    const questionsFocus = captureFocus(questionsEl);

    renderNavigation(state);
    renderSummary(state);
    renderHighlighter(state);
    renderFollowUp(state);
    renderSnapshots(state);
    renderFindings(state);
    renderBrief(state);
    renderChecklist(state);
    renderQuestions(state);
    renderReplyTemplates(state);
    renderPrintSheet(state);

    restoreFocus(checklistEl, checklistFocus);
    restoreFocus(questionsEl, questionsFocus);
  }

  function renderNavigation(state) {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(function (tab) {
      const sec = tab.getAttribute('data-section');
      const isActive = sec === state.activeSection;
      tab.classList.toggle('is-active', isActive);
      if (isActive) {
        tab.setAttribute('aria-current', 'step');
      } else {
        tab.removeAttribute('aria-current');
      }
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
    const topSaveBtn = document.getElementById('btn-save-snapshot');
    const panelSaveBtn = document.getElementById('btn-save-snapshot-panel');

    if (topSaveBtn) topSaveBtn.classList.toggle('is-hidden', !state.hasAnalyzed);
    if (panelSaveBtn) panelSaveBtn.classList.toggle('is-hidden', !state.hasAnalyzed);

    if (!state.hasAnalyzed) {
      strip.classList.add('is-hidden');
      analyseFooter.classList.add('is-hidden');
      return;
    }

    strip.classList.remove('is-hidden');
    analyseFooter.classList.remove('is-hidden');

    const confirmed = state.findings.filter(function (f) { return f.type === 'confirmed' || f.type === 'phased'; }).length;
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
      confirmed: state.findings.filter(function (f) { return f.type === 'confirmed' || f.type === 'phased'; }),
      unclear: state.findings.filter(function (f) { return f.type === 'unclear'; }),
      missing: state.findings.filter(function (f) { return f.type === 'missing'; }),
      removed: state.findings.filter(function (f) { return f.type === 'removed'; })
    };

    document.getElementById('count-confirmed').textContent = String(groups.confirmed.length);
    document.getElementById('count-unclear').textContent = String(groups.unclear.length);
    document.getElementById('count-missing').textContent = String(groups.missing.length);

    renderFindingColumn('list-confirmed', groups.confirmed, state.editingFindingId);
    renderFindingColumn('list-unclear', groups.unclear, state.editingFindingId);
    renderFindingColumn('list-missing', groups.missing, state.editingFindingId);

    // Render Removed from Scope items separately so they are never confused with Missing
    let removedCard = document.getElementById('removed-findings-card');
    if (groups.removed.length > 0) {
      if (!removedCard) {
        removedCard = el('div', 'card removed-findings-card');
        removedCard.id = 'removed-findings-card';
        colsEl.parentNode.insertBefore(removedCard, colsEl.nextSibling);
      }
      removedCard.classList.remove('is-hidden');
      removedCard.innerHTML = '';
      const hdr = el('div', 'card-header');
      hdr.appendChild(el('h2', '', 'Removed from Scope (' + groups.removed.length + ')'));
      hdr.appendChild(el('span', 'card-hint', 'Explicitly dropped or deferred by the client—not missing.'));
      removedCard.appendChild(hdr);
      const body = el('div', 'card-body removed-list');
      groups.removed.forEach(function (rf) {
        const item = el('div', 'removed-item');
        item.appendChild(el('strong', '', rf.label));
        item.appendChild(el('span', 'removed-quote', ' — "' + rf.quote + '"'));
        body.appendChild(item);
      });
      removedCard.appendChild(body);
    } else if (removedCard) {
      removedCard.classList.add('is-hidden');
    }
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
        if (f.type === 'phased') {
          meta.appendChild(el('span', 'priority-badge priority-high', 'First-launch priority'));
        }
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
      card.appendChild(el('p', 'empty-title', 'All currently identified requirements have been clarified.'));
      card.appendChild(el('p', 'empty-text', 'No open client questions remain. You can still add a custom question above if needed.'));
      groupsEl.appendChild(card);
    }
  }

  function formatTimestamp(iso) {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return iso;
    }
  }

  function renderDiffListSection(parent, title, badgeClass, items, emptyMsg) {
    const section = el('div', 'diff-subsection');
    const hdr = el('div', 'diff-subsection-header');
    hdr.appendChild(el('h4', '', title));
    hdr.appendChild(el('span', 'status-badge ' + badgeClass, String(items.length)));
    section.appendChild(hdr);

    if (!items.length) {
      section.appendChild(el('p', 'diff-empty', emptyMsg));
    } else {
      const ul = el('ul', 'diff-list');
      items.forEach(function (txt) {
        ul.appendChild(el('li', '', txt));
      });
      section.appendChild(ul);
    }
    parent.appendChild(section);
  }

  function renderFollowUp(state) {
    const card = document.getElementById('followup-card');
    const countEl = document.getElementById('followup-count');
    const reminderEl = document.getElementById('snapshot-reminder');
    const diffEl = document.getElementById('followup-diff-output');
    if (!card) return;

    if (!state.hasAnalyzed) {
      card.classList.add('is-hidden');
      if (reminderEl) reminderEl.classList.add('is-hidden');
      diffEl.classList.add('is-hidden');
      diffEl.innerHTML = '';
      return;
    }

    card.classList.remove('is-hidden');
    if (reminderEl) {
      reminderEl.classList.toggle('is-hidden', !state.pendingSnapshotReminder);
    }
    const n = state.followUpHistory.length;
    countEl.textContent = n + (n === 1 ? ' reply analysed' : ' replies analysed');

    if (!state.lastFollowUpDiff) {
      diffEl.classList.add('is-hidden');
      diffEl.innerHTML = '';
      return;
    }

    diffEl.classList.remove('is-hidden');
    diffEl.innerHTML = '';
    const diff = state.lastFollowUpDiff;

    const header = el('div', 'diff-header');
    header.appendChild(el('h3', '', 'Latest Reply Comparison'));
    diffEl.appendChild(header);

    const removedList = diff.removedFromScope || [];
    const phasedList = diff.phaseChanged || [];
    const hasUpdates =
      diff.missingToConfirmed.length > 0 ||
      diff.unclearToConfirmed.length > 0 ||
      removedList.length > 0 ||
      phasedList.length > 0 ||
      diff.newlyIntroduced.length > 0;

    if (!hasUpdates) {
      diffEl.appendChild(
        el('p', 'diff-notice', 'No new requirements or clarifications were detected in this reply. Unresolved items remain unchanged.')
      );
      return;
    }

    const grid = el('div', 'diff-grid');
    renderDiffListSection(
      grid,
      'Missing → Confirmed',
      'badge-confirmed',
      diff.missingToConfirmed.map(function (m) { return m.before + ' → ' + m.after; }),
      'None resolved in this reply.'
    );
    renderDiffListSection(
      grid,
      'Unclear → Confirmed',
      'badge-confirmed',
      diff.unclearToConfirmed.map(function (u) { return u.before + ' → ' + u.after; }),
      'None clarified in this reply.'
    );
    if (phasedList.length > 0) {
      renderDiffListSection(
        grid,
        'Priority / Phase Changed',
        'badge-confirmed',
        phasedList.map(function (p) { return p.label + ' — Prioritised for first launch ("' + p.quote + '")'; }),
        'None.'
      );
    }
    if (removedList.length > 0) {
      renderDiffListSection(
        grid,
        'Removed from Scope',
        'badge-missing',
        removedList.map(function (r) { return r.label + ' ("' + r.quote + '")'; }),
        'None.'
      );
    }
    renderDiffListSection(
      grid,
      'Newly Introduced',
      'badge-unclear',
      diff.newlyIntroduced.map(function (nItem) {
        return '[' + nItem.type.toUpperCase() + '] ' + nItem.label + ' ("' + nItem.quote + '")';
      }),
      'No new items introduced.'
    );
    renderDiffListSection(
      grid,
      'Still Unresolved',
      'badge-missing',
      diff.remainingUnresolved.map(function (r) {
        return '[' + r.type.toUpperCase() + '] ' + r.label;
      }),
      'All requirements resolved!'
    );
    diffEl.appendChild(grid);
  }

  function renderSnapshots(state) {
    const card = document.getElementById('snapshots-card');
    const projSel = document.getElementById('project-select');
    const listEl = document.getElementById('snapshots-list');
    const selA = document.getElementById('compare-version-a');
    const selB = document.getElementById('compare-version-b');
    const diffOut = document.getElementById('version-diff-output');
    if (!card) return;

    const projectCount = (state.allProjects && state.allProjects.length) || 0;
    if (!state.hasAnalyzed && state.snapshots.length === 0 && projectCount <= 1) {
      card.classList.add('is-hidden');
      return;
    }
    card.classList.remove('is-hidden');

    // Populate Active Project switcher
    if (projSel && Array.isArray(state.allProjects)) {
      projSel.innerHTML = '';
      state.allProjects.forEach(function (proj) {
        const opt = el(
          'option',
          '',
          proj.title + ' (' + proj.snapshotCount + (proj.snapshotCount === 1 ? ' snapshot)' : ' snapshots)')
        );
        opt.value = proj.id;
        if (proj.id === state.projectId) opt.selected = true;
        projSel.appendChild(opt);
      });
    }

    // Render saved snapshots list for THIS project only
    listEl.innerHTML = '';
    if (state.snapshots.length === 0) {
      listEl.appendChild(
        el('p', 'empty-text', 'No snapshots saved yet for this project. Click Save Snapshot to create Version 1 (v1).')
      );
    } else {
      state.snapshots.slice().reverse().forEach(function (snap) {
        const row = el('div', 'snapshot-row');
        const info = el('div', 'snapshot-info');
        const isInitial = snap.version === 1 || snap.sourceType === 'initial';
        const headingLabel = isInitial
          ? 'v' + snap.version + ' – Initial Client Request'
          : 'v' + snap.version + ' – Client Follow-up';

        const titleRow = el('div', 'snapshot-title-row');
        titleRow.appendChild(el('span', 'version-pill', 'v' + snap.version));
        titleRow.appendChild(el('strong', '', headingLabel));
        info.appendChild(titleRow);

        const messageText = isInitial
          ? 'Original client request: ' + (snap.rawMessage || '')
          : 'Client reply: ' + (snap.replyText || 'Manual workspace update');
        info.appendChild(el('div', 'snapshot-reply-text', messageText));

        const cCount = (snap.findings || []).filter(function (f) { return f.type === 'confirmed'; }).length;
        const uCount = (snap.findings || []).filter(function (f) { return f.type === 'unclear'; }).length;
        const mCount = (snap.findings || []).filter(function (f) { return f.type === 'missing'; }).length;
        info.appendChild(
          el(
            'div',
            'snapshot-meta',
            formatTimestamp(snap.createdAt) +
              ' · Confirmed: ' + cCount +
              ' · Unclear: ' + uCount +
              ' · Missing: ' + mCount
          )
        );

        const actions = el('div', 'snapshot-actions');
        const loadBtn = el('button', 'btn btn-tertiary btn-sm', 'Load');
        loadBtn.type = 'button';
        loadBtn.setAttribute('data-action', 'load-snapshot');
        loadBtn.setAttribute('data-id', snap.id);
        loadBtn.setAttribute('aria-label', 'Load snapshot version ' + snap.version);

        const delBtn = el('button', 'btn btn-danger-ghost btn-sm', 'Delete');
        delBtn.type = 'button';
        delBtn.setAttribute('data-action', 'delete-snapshot');
        delBtn.setAttribute('data-id', snap.id);
        delBtn.setAttribute('aria-label', 'Delete snapshot version ' + snap.version);

        actions.appendChild(loadBtn);
        actions.appendChild(delBtn);
        row.appendChild(info);
        row.appendChild(actions);
        listEl.appendChild(row);
      });
    }

    // Populate compare dropdowns
    selA.innerHTML = '';
    selB.innerHTML = '';
    if (state.snapshots.length === 0) {
      selA.disabled = true;
      selB.disabled = true;
      diffOut.innerHTML = '';
      diffOut.appendChild(el('p', 'diff-empty', 'Save at least two snapshots to compare versions.'));
      return;
    }

    selA.disabled = false;
    selB.disabled = false;
    state.snapshots.forEach(function (snap) {
      const isInitial = snap.version === 1 || snap.sourceType === 'initial';
      const sourceTag = isInitial ? 'Initial Client Request' : 'Client Follow-up';
      const label = 'v' + snap.version + ' – ' + sourceTag + ' (' + formatTimestamp(snap.createdAt) + ')';
      const optA = el('option', '', label);
      optA.value = snap.id;
      if (snap.id === state.compareVersionA) optA.selected = true;
      selA.appendChild(optA);

      const optB = el('option', '', label);
      optB.value = snap.id;
      if (snap.id === state.compareVersionB) optB.selected = true;
      selB.appendChild(optB);
    });

    diffOut.innerHTML = '';
    if (state.snapshots.length < 2) {
      diffOut.appendChild(el('p', 'diff-empty', 'Save a second snapshot (e.g. after a client follow-up) to compare two versions.'));
      return;
    }

    const snapA = state.snapshots.find(function (s) { return s.id === state.compareVersionA; }) || state.snapshots[0];
    const snapB = state.snapshots.find(function (s) { return s.id === state.compareVersionB; }) || state.snapshots[state.snapshots.length - 1];

    if (snapA.id === snapB.id) {
      diffOut.appendChild(el('p', 'diff-empty', 'Select two different versions above to view changes between them.'));
      return;
    }

    const comp = global.GapFinderAnalyzer.compareSnapshots(snapA, snapB, BRIEF_FIELDS);

    const contextBox = el('div', 'compare-context-box');
    const aText = (snapA.version === 1 || snapA.sourceType === 'initial')
      ? 'v' + snapA.version + ' (Initial Client Request): "' + (snapA.rawMessage || '') + '"'
      : 'v' + snapA.version + ' (Client Follow-up): "' + (snapA.replyText || '') + '"';
    const bText = (snapB.version === 1 || snapB.sourceType === 'initial')
      ? 'v' + snapB.version + ' (Initial Client Request): "' + (snapB.rawMessage || '') + '"'
      : 'v' + snapB.version + ' (Client Follow-up): "' + (snapB.replyText || '') + '"';
    contextBox.appendChild(el('div', 'compare-context-line', aText));
    contextBox.appendChild(el('div', 'compare-context-line', bText));
    diffOut.appendChild(contextBox);

    const grid = el('div', 'diff-grid');

    renderDiffListSection(
      grid,
      'Newly Confirmed (v' + snapA.version + ' → v' + snapB.version + ')',
      'badge-confirmed',
      comp.newlyConfirmed.map(function (c) { return c.label + ' (was ' + c.fromType + ')'; }),
      'No requirements moved to Confirmed.'
    );
    renderDiffListSection(
      grid,
      'Newly Introduced',
      'badge-unclear',
      comp.newlyIntroduced.map(function (n) { return '[' + n.type.toUpperCase() + '] ' + n.label; }),
      'No new requirements introduced.'
    );
    renderDiffListSection(
      grid,
      'Still Unresolved in v' + snapB.version,
      'badge-missing',
      comp.unresolved.map(function (u) { return '[' + u.type.toUpperCase() + '] ' + u.label; }),
      'No unresolved items.'
    );
    renderDiffListSection(
      grid,
      'Project Brief Changes',
      'badge-confirmed',
      comp.briefChanges.map(function (b) { return b.label + ': "' + b.before + '" → "' + b.after + '"'; }),
      'No changes to project brief fields.'
    );

    const chkItems = [];
    comp.checklistChanges.added.forEach(function (t) { chkItems.push('Added: ' + t); });
    comp.checklistChanges.removed.forEach(function (t) { chkItems.push('Removed: ' + t); });
    comp.checklistChanges.statusChanged.forEach(function (s) {
      chkItems.push((s.checked ? 'Checked: ' : 'Unchecked: ') + s.text);
    });
    renderDiffListSection(
      grid,
      'Checklist Changes',
      'badge-confirmed',
      chkItems,
      'No checklist changes between these versions.'
    );

    diffOut.appendChild(grid);
  }

  function renderReplyTemplates(state) {
    if (!state.hasAnalyzed) return;
    const templates = global.GapFinderState.getReplyTemplates();
    const scopeEl = document.getElementById('template-scope-hold');
    const depositEl = document.getElementById('template-deposit-gate');
    const rangeEl = document.getElementById('template-range-quote');

    if (scopeEl && document.activeElement !== scopeEl) scopeEl.value = templates.scopeHold;
    if (depositEl && document.activeElement !== depositEl) depositEl.value = templates.depositGate;
    if (rangeEl && document.activeElement !== rangeEl) rangeEl.value = templates.rangeQuote;
  }

  function renderPrintSheet(state) {
    const sheet = document.getElementById('print-sheet');
    if (!sheet) return;
    sheet.innerHTML = '';

    if (!state.hasAnalyzed) {
      sheet.appendChild(el('p', '', 'No project brief has been analysed yet.'));
      return;
    }

    const title = global.GapFinderState.deriveProjectTitle(state.brief);
    const header = el('header', 'print-header');
    header.appendChild(el('h1', '', title + ' — Project Brief'));
    header.appendChild(el('p', 'print-meta', 'Generated with GapFinder · Read-Only Client Brief Sheet'));
    sheet.appendChild(header);

    const briefSec = el('section', 'print-section');
    briefSec.appendChild(el('h2', '', 'Structured Project Brief'));
    const dl = el('dl', 'print-brief-list');
    BRIEF_FIELDS.forEach(function (f) {
      dl.appendChild(el('dt', '', f.label));
      dl.appendChild(el('dd', '', state.brief[f.key] || 'To be confirmed'));
    });
    briefSec.appendChild(dl);
    sheet.appendChild(briefSec);

    const statusSec = el('section', 'print-section');
    statusSec.appendChild(el('h2', '', 'Requirement Statuses'));
    ['confirmed', 'unclear', 'missing'].forEach(function (type) {
      const items = state.findings.filter(function (f) { return f.type === type; });
      const label = type.charAt(0).toUpperCase() + type.slice(1) + ' (' + items.length + ')';
      statusSec.appendChild(el('h3', 'print-subheading', label));
      if (!items.length) {
        statusSec.appendChild(el('p', '', 'None.'));
      } else {
        const ul = el('ul', 'print-list');
        items.forEach(function (f) {
          const text = f.type === 'missing'
            ? f.label + ' — To be confirmed'
            : f.label + ' ("' + f.quote + '")';
          ul.appendChild(el('li', '', text));
        });
        statusSec.appendChild(ul);
      }
    });
    sheet.appendChild(statusSec);

    const chkSec = el('section', 'print-section');
    chkSec.appendChild(el('h2', '', 'Deliverables Checklist'));
    const chkUl = el('ul', 'print-list');
    state.checklist.forEach(function (c) {
      chkUl.appendChild(el('li', '', (c.checked ? '[x] ' : '[ ] ') + c.text));
    });
    chkSec.appendChild(chkUl);
    sheet.appendChild(chkSec);

    const qSec = el('section', 'print-section');
    qSec.appendChild(el('h2', '', 'Outstanding Client Questions'));
    if (!state.questions.length) {
      qSec.appendChild(el('p', '', 'No open questions remaining.'));
    } else {
      const qOl = el('ol', 'print-list');
      state.questions.forEach(function (q) {
        qOl.appendChild(el('li', '', '[' + q.priority.toUpperCase() + '] ' + q.text));
      });
      qSec.appendChild(qOl);
    }
    sheet.appendChild(qSec);
  }

  global.GapFinderRenderer = {
    BRIEF_FIELDS: BRIEF_FIELDS,
    render: render
  };
})(window);
