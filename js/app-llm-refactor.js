// Extracted companion module from js/app-llm.js (lines 8512-10603)
/* ── 🌟 Inline Uncertainty Highlight & Hover Actions Engine ── */
window.acceptInlineUncertainty = function(target) {
  let span = null;
  if (target && target.nodeType === 1) {
    span = target.classList.contains('inline-uncertain-text') ? target : target.closest('.inline-uncertain-text');
  } else if (typeof target === 'string') {
    span = document.querySelector(target);
  }
  if (!span) return;
  const parent = span.parentNode;
  if (!parent) return;

  const text = span.textContent;
  const textNode = document.createTextNode(text);
  parent.replaceChild(textNode, span);
  parent.dispatchEvent(new Event('input', { bubbles: true }));

  const bridgeHide = typeof window !== 'undefined' ? window.__secretaryUncertaintyPopoverBridge : null;
  if (bridgeHide && typeof bridgeHide.hide === 'function') {
    bridgeHide.hide();
  } else {
    const popover = document.getElementById('uncertainty-hover-popover');
    if (popover) popover.style.display = 'none';
  }

  if (typeof toast === 'function') {
    toast(typeof t === 'function' ? (t('dailyreview.inferenceAcceptedToast') || 'Inférence acceptée.') : 'Inference accepted.');
  }
};

window.revertInlineUncertainty = function(target) {
  let span = null;
  if (target && target.nodeType === 1) {
    span = target.classList.contains('inline-uncertain-text') ? target : target.closest('.inline-uncertain-text');
  } else if (typeof target === 'string') {
    span = document.querySelector(target);
  }
  if (!span) return;
  const parent = span.parentNode;
  if (!parent) return;

  const origText = span.getAttribute('data-original-text') || '';
  if (origText && origText.trim() && origText.toLowerCase() !== 'omitted' && origText.toLowerCase() !== 'null') {
    const textNode = document.createTextNode(origText);
    parent.replaceChild(textNode, span);
  } else {
    span.remove();
  }
  parent.dispatchEvent(new Event('input', { bubbles: true }));

  const bridgeHide = typeof window !== 'undefined' ? window.__secretaryUncertaintyPopoverBridge : null;
  if (bridgeHide && typeof bridgeHide.hide === 'function') {
    bridgeHide.hide();
  } else {
    const popover = document.getElementById('uncertainty-hover-popover');
    if (popover) popover.style.display = 'none';
  }

  if (typeof toast === 'function') {
    toast(typeof t === 'function' ? (t('dailyreview.inferenceRevertedToast') || 'Rétabli selon la note brute.') : 'Reverted to raw note.');
  }
};

window.setupUncertaintyHoverCards = function(containerEl) {
  if (!containerEl || typeof document === 'undefined') return;

  const bridge = typeof window !== 'undefined' ? window.__secretaryUncertaintyPopoverBridge : null;
  const useReactBridge = Boolean(bridge && typeof bridge.show === 'function');

  let popover = useReactBridge ? document.getElementById('uncertainty-hover-popover') : document.getElementById('uncertainty-hover-popover');
  if (!useReactBridge && !popover && document.body) {
    popover = document.createElement('div');
    popover.id = 'uncertainty-hover-popover';
    popover.className = 'uncertainty-hover-card';
    popover.style.display = 'none';
    document.body.appendChild(popover);
  }

  let hideTimeout = null;

  if (!useReactBridge && popover) {
    popover.onmouseenter = () => {
      if (hideTimeout) clearTimeout(hideTimeout);
    };
    popover.onmouseleave = () => {
      popover.style.display = 'none';
    };
  }

  const spans = containerEl.querySelectorAll('.inline-uncertain-text');
  spans.forEach(span => {
    if (span._hasHoverListener) return;
    span._hasHoverListener = true;

    span.addEventListener('mouseenter', () => {
      const activeBridge = typeof window !== 'undefined' ? window.__secretaryUncertaintyPopoverBridge : null;
      const reason = span.getAttribute('data-uncertainty-reason') || ((typeof t === 'function' && t('dailyreview.uncertainDetail')) || 'Détail inféré / incertain');
      const orig = span.getAttribute('data-original-text') || '';

      let top = 0;
      let left = 0;
      if (typeof span.getBoundingClientRect === 'function') {
        const rect = span.getBoundingClientRect();
        const existingPop = document.getElementById('uncertainty-hover-popover');
        const measured = existingPop && existingPop.getBoundingClientRect ? existingPop.getBoundingClientRect() : null;
        const popW = (measured && measured.width > 0) ? measured.width : 260;
        const popH = (measured && measured.height > 0) ? measured.height : 110;
        top = rect.bottom + 6;
        left = rect.left + (rect.width / 2) - (popW / 2);

        if (left < 10) left = 10;
        if (typeof window !== 'undefined' && left + popW > window.innerWidth - 10) {
          left = window.innerWidth - popW - 10;
        }
        if (typeof window !== 'undefined' && top + popH > window.innerHeight - 10) {
          top = rect.top - popH - 6;
        }
      }

      window._activeUncertainSpan = span;

      if (activeBridge && typeof activeBridge.show === 'function') {
        activeBridge.cancelHide?.();
        activeBridge.show({ reason, originalText: orig, top, left });
        return;
      }

      if (hideTimeout) clearTimeout(hideTimeout);
      if (!popover) return;

      const acceptLabel = (typeof t === 'function' && t('dailyreview.acceptInference')) || 'Accepter';
      const revertLabel = (typeof t === 'function' && t('dailyreview.revertInference')) || 'Rétablir';
      const titleLabel = (typeof t === 'function' && t('dailyreview.uncertainDetail')) || 'Point incertain / Inférence';

      popover.innerHTML = `
        <div class="uncertainty-hover-header">
          <span class="uncertainty-hover-icon">⚠️</span>
          <span class="uncertainty-hover-title">${escH(titleLabel)}</span>
        </div>
        <div class="uncertainty-hover-body">
          <div class="uncertainty-hover-reason">${escH(reason)}</div>
          ${orig && orig !== 'omitted' && orig !== 'null' ? `<div class="uncertainty-hover-orig"><strong>Note brute :</strong> <em>"${escH(orig)}"</em></div>` : ''}
        </div>
        <div class="uncertainty-hover-actions">
          <button type="button" class="btn btn-secondary btn-uncertain-revert" onclick="event.stopPropagation(); window.revertInlineUncertainty(window._activeUncertainSpan);" title="${escA(revertLabel)}">✕ ${escH(revertLabel)}</button>
          <button type="button" class="btn btn-primary btn-uncertain-accept" onclick="event.stopPropagation(); window.acceptInlineUncertainty(window._activeUncertainSpan);" title="${escA(acceptLabel)}">✓ ${escH(acceptLabel)}</button>
        </div>
      `;

      popover.style.display = 'flex';
      popover.style.top = `${Math.round(top)}px`;
      popover.style.left = `${Math.round(left)}px`;
    });

    span.addEventListener('mouseleave', () => {
      const activeBridge = typeof window !== 'undefined' ? window.__secretaryUncertaintyPopoverBridge : null;
      if (activeBridge && typeof activeBridge.scheduleHide === 'function') {
        activeBridge.scheduleHide(250);
        return;
      }
      hideTimeout = setTimeout(() => {
        if (popover) popover.style.display = 'none';
      }, 250);
    });
  });
};

/* ── 🌟 Perfect Note Refactoring Controller & Modals ── */
const RefactorModalController = {
  activeNote: null,
  activeNoteContent: '',
  originalHtmlSnapshot: '',
  originalHtml: '',
  activeTab: null,
  proposalA: '',
  proposalB: '',
  proposalC: '',
  proposalActionsA: null,
  proposalActionsB: null,
  proposalActionsC: null,
  meetingSummary: '',
  meetingSummaryA: '',
  meetingSummaryB: '',
  meetingSummaryC: '',
  proposedWorkstreams: [],
  proposedGroup: null,
  proposedTopic: null,
  tagChangeReason: '',
  acceptedTagChanges: false,
  tabBaselineHtml: { A: '', B: '', C: '', original: '' },
  scratchpad: '',
  scratchpadLog: [],
  topicMemories: [],
  proposedTopicSplits: [],
  clarificationQuestions: [],
  clarificationAnswers: {},
  currentAbortController: null,
  _boundKeyHandler: null,

  toggleAcceptTags(btn) {
    this.acceptedTagChanges = !this.acceptedTagChanges;
    const bridge = typeof window !== 'undefined' ? window.__secretaryRefactorModalBridge : null;
    if (bridge && typeof bridge.setTagsAccepted === 'function') {
      bridge.setTagsAccepted(this.acceptedTagChanges);
    }
    if (btn) {
      btn.textContent = this.acceptedTagChanges
        ? '✓ ' + ((typeof t === 'function' && t('common.accepted')) || 'Accepted')
        : '+ ' + ((typeof t === 'function' && t('dailyreview.acceptTagSuggestions')) || 'Accept Suggestions');
      btn.classList.toggle('btn-primary', this.acceptedTagChanges);
      btn.classList.toggle('btn-secondary', !this.acceptedTagChanges);
    }
    if (this.acceptedTagChanges) {
      toast(typeof t === 'function' ? (t('dailyreview.tagsAcceptedToast') || 'Suggestions de dossiers et tags sélectionnées pour validation') : 'Workstream & tag suggestions selected');
    }
  },

  renderTagsBanner(container, options = {}) {
    if (!container) return;
    const note = options.note || this.activeNote || (typeof currentNote !== 'undefined' ? currentNote : null);
    const proposal = options.proposal || this;
    const isAccepted = !!(options.accepted ?? proposal.acceptedTagChanges ?? this.acceptedTagChanges);
    const onToggle = options.onToggle || 'RefactorModalController.toggleAcceptTags(this)';

    const proposedWorkstreams = Array.isArray(proposal.proposedWorkstreams) ? proposal.proposedWorkstreams : [];
    const proposedGroup = proposal.proposedGroup || null;
    const proposedTopic = proposal.proposedTopic || null;
    const tagChangeReason = proposal.tagChangeReason || '';

    // Extract current tags from note
    const currentWorkstreams = (typeof getNoteWorkstreams === 'function' && note)
      ? getNoteWorkstreams(note)
      : (note?.workstreams || (typeof note?.workstream === 'string' ? note.workstream.split(',').map(s => s.trim()).filter(Boolean) : []));
    const currentGroup = note?.group || (Array.isArray(note?.group_tags) && note.group_tags.length ? note.group_tags.join(', ') : '') || '';
    const currentTopic = note?.topic || (Array.isArray(note?.topic_tags) && note.topic_tags.length ? note.topic_tags.join(', ') : '') || '';

    const bridge = typeof window !== 'undefined' ? window.__secretaryRefactorModalBridge : null;
    if (container.id === 'refactor-tags-container' && bridge && typeof bridge.syncTagsBanner === 'function') {
      if (proposedWorkstreams.length === 0 && !proposedGroup && !proposedTopic) {
        bridge.syncTagsBanner(null);
      } else {
        bridge.syncTagsBanner({
          currentWorkstreams: Array.isArray(currentWorkstreams) ? [...currentWorkstreams] : [],
          currentGroup,
          currentTopic,
          proposedWorkstreams: [...proposedWorkstreams],
          proposedGroup,
          proposedTopic,
          tagChangeReason,
          accepted: isAccepted,
        });
      }
      return;
    }

    if (proposedWorkstreams.length === 0 && !proposedGroup && !proposedTopic) {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    container.style.display = 'block';

    const noneLabel = (typeof t === 'function' && t('refactor.noTagsAssigned')) || 'None';
    const currentLabel = (typeof t === 'function' && t('refactor.currentTags')) || 'Currently Assigned';
    const proposedLabel = (typeof t === 'function' && t('refactor.proposedTags')) || 'Proposed Changes';
    const groupLabel = (typeof t === 'function' && t('refactor.groupLabel')) || 'Group';
    const topicLabel = (typeof t === 'function' && t('refactor.topicLabel')) || 'Topic';

    // Current tags layout
    const currentWsHtml = currentWorkstreams.length > 0
      ? currentWorkstreams.map(w => `<span class="workstream-chip" style="font-size:0.75rem; opacity:0.85;">${escH(w)}</span>`).join(' ')
      : `<span style="color:var(--text-muted); font-size:0.78rem;">${escH(noneLabel)}</span>`;

    const currentMetaParts = [];
    if (currentGroup) currentMetaParts.push(`${escH(groupLabel)}: <strong>${escH(currentGroup)}</strong>`);
    if (currentTopic) currentMetaParts.push(`${escH(topicLabel)}: <strong>${escH(currentTopic)}</strong>`);
    const currentMetaHtml = currentMetaParts.length ? currentMetaParts.join(' • ') : '';

    // Proposed tags layout
    const proposedWsHtml = proposedWorkstreams.length > 0
      ? proposedWorkstreams.map(w => `<span class="workstream-chip active-workstream-chip" style="font-size:0.78rem; font-weight:600;">${escH(w)}</span>`).join(' ')
      : `<span style="color:var(--text-muted); font-size:0.78rem;">${escH(noneLabel)}</span>`;

    const proposedMetaParts = [];
    if (proposedGroup) proposedMetaParts.push(`${escH(groupLabel)}: <strong>${escH(proposedGroup)}</strong>`);
    if (proposedTopic) proposedMetaParts.push(`${escH(topicLabel)}: <strong>${escH(proposedTopic)}</strong>`);
    const proposedMetaHtml = proposedMetaParts.join(' • ');

    const toggleHandlerAttr = typeof onToggle === 'function' ? '' : `onclick="${onToggle}"`;

    container.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
        <div style="flex:1; min-width:240px; display:flex; flex-direction:column; gap:4px;">
          <div style="display:flex; align-items:center; gap:8px; font-size:0.82rem; flex-wrap:wrap;">
            <div style="display:inline-flex; align-items:center; gap:4px; color:var(--text-muted);">
              <span style="font-weight:600;">${escH(currentLabel)}:</span>
              <span style="display:inline-flex; gap:3px; align-items:center;">${currentWsHtml}</span>
              ${currentMetaHtml ? `<span style="font-size:0.76rem;">(${currentMetaHtml})</span>` : ''}
            </div>
            <span style="color:var(--accent); font-weight:700; opacity:0.8;">➔</span>
            <div style="display:inline-flex; align-items:center; gap:4px;">
              <span style="font-weight:700; color:var(--accent);">🏷️ ${escH(proposedLabel)}:</span>
              <span style="display:inline-flex; gap:3px; align-items:center;">${proposedWsHtml}</span>
              ${proposedMetaHtml ? `<span style="font-size:0.78rem; color:var(--text-muted);">(${proposedMetaHtml})</span>` : ''}
            </div>
          </div>
          ${tagChangeReason ? `<div style="font-size:0.78rem; color:var(--text-muted); font-style:italic; line-height:1.3; margin-top:2px;">"${escH(tagChangeReason)}"</div>` : ''}
        </div>
        <button type="button" class="btn ${isAccepted ? 'btn-primary' : 'btn-secondary'} refactor-accept-tags-btn" style="font-size:0.75rem; padding:4px 10px; white-space:nowrap; align-self:center;" ${toggleHandlerAttr} title="${escA((typeof t === 'function' && t('dailyreview.acceptTagSuggestions')) || 'Accept Workstream & Tag suggestions')}">
          ${isAccepted ? '✓ ' + ((typeof t === 'function' && t('common.accepted')) || 'Accepted') : '+ ' + ((typeof t === 'function' && t('dailyreview.acceptTagSuggestions')) || 'Accept Suggestions')}
        </button>
      </div>
    `;

    if (typeof onToggle === 'function') {
      const btn = container.querySelector('.refactor-accept-tags-btn');
      if (btn) btn.onclick = (e) => onToggle(btn, e);
    }
  },

  async commitWorkstreamAndTagChanges(note, proposal) {
    if (!proposal) return;
    const isAccepted = proposal.acceptedTagChanges ?? this.acceptedTagChanges;
    if (!isAccepted) return;

    const targetNote = note || this.activeNote || (typeof currentNote !== 'undefined' ? currentNote : null);
    const proposedWorkstreams = Array.isArray(proposal.proposedWorkstreams) ? proposal.proposedWorkstreams : (this.proposedWorkstreams || []);
    const proposedGroup = proposal.proposedGroup || this.proposedGroup;
    const proposedTopic = proposal.proposedTopic || this.proposedTopic;

    if (Array.isArray(proposedWorkstreams) && proposedWorkstreams.length > 0) {
      for (const ws of proposedWorkstreams) {
        if (typeof assignNoteToWorkstream === 'function') {
          try { await assignNoteToWorkstream(ws); } catch (e) { console.warn('Failed to assign note to workstream', e); }
        }
      }
    }

    if (proposedGroup && typeof populateTagEditor === 'function') {
      populateTagEditor('editor-group', [proposedGroup], 'group');
      if (typeof currentNote !== 'undefined' && currentNote) currentNote.group_tags = [proposedGroup];
      if (targetNote) targetNote.group_tags = [proposedGroup];
    }

    if (proposedTopic && typeof populateTagEditor === 'function') {
      populateTagEditor('editor-topic', [proposedTopic], 'topic');
      if (typeof currentNote !== 'undefined' && currentNote) currentNote.topic_tags = [proposedTopic];
      if (targetNote) targetNote.topic_tags = [proposedTopic];
    }

    if (targetNote && Array.isArray(proposedWorkstreams) && proposedWorkstreams.length > 0) {
      targetNote.workstreams = [...proposedWorkstreams];
      targetNote.workstream = proposedWorkstreams.join(', ');
    }
  },

  popoutAuxiliaryWindow() {
    const note = this.activeNote || (typeof currentNote !== 'undefined' ? currentNote : null);
    if (note && window.AppBridge?.noteWindow) {
      window.AppBridge.noteWindow.open(note.id, note.path);
    }
  },

  setRefactorLockState(locked) {
    const editor = document.getElementById('edit-textarea');
    if (editor && typeof editor.setAttribute === 'function') {
      if (locked) {
        editor.setAttribute('contenteditable', 'false');
        if (editor.classList && typeof editor.classList.add === 'function') editor.classList.add('editor-locked');
      } else {
        editor.setAttribute('contenteditable', 'true');
        if (editor.classList && typeof editor.classList.remove === 'function') editor.classList.remove('editor-locked');
      }
    }
    const summaryEditor = document.getElementById('edit-summary');
    if (summaryEditor && typeof summaryEditor.setAttribute === 'function') {
      if (locked) {
        summaryEditor.setAttribute('contenteditable', 'false');
        if (summaryEditor.classList && typeof summaryEditor.classList.add === 'function') summaryEditor.classList.add('editor-locked');
      } else {
        summaryEditor.setAttribute('contenteditable', 'true');
        if (summaryEditor.classList && typeof summaryEditor.classList.remove === 'function') summaryEditor.classList.remove('editor-locked');
      }
    }
    const titleInput = document.getElementById('edit-title');
    if (titleInput) titleInput.disabled = locked;
    const dateInput = document.getElementById('edit-date');
    if (dateInput) dateInput.disabled = locked;

    // When calling an agent in the perfect note, the info tab can be hidden
    if (locked) {
      if (typeof metadataCollapsed !== 'undefined' && !metadataCollapsed) {
        if (typeof toggleMetadataCollapse === 'function') {
          toggleMetadataCollapse();
        } else if (typeof _applyMetadataCollapseState === 'function') {
          metadataCollapsed = true;
          _applyMetadataCollapseState();
        }
      }
    }

    const validateBtn = document.getElementById('overlay-validate-note-btn');
    if (validateBtn) {
      validateBtn.disabled = locked;
      validateBtn.style.pointerEvents = locked ? 'none' : '';
      validateBtn.style.opacity = locked ? '0.45' : '';
    }

    const drNextBtn = document.getElementById('btn-dr-next');
    if (drNextBtn) drNextBtn.disabled = locked;
    const drPrevBtn = document.getElementById('btn-dr-prev');
    if (drPrevBtn) {
      const isStep1OrInactive = typeof DailyReviewController !== 'undefined' ? DailyReviewController.currentStep <= 1 : true;
      drPrevBtn.disabled = locked || isStep1OrInactive;
    }
  },

  updateRefactorProgress(pct, statusMsg, thinkingText = '', customTitle = null) {
    const editorProgressWrap = document.getElementById('note-editor-ai-progress');
    const editorProgressBar = document.getElementById('note-editor-ai-progress-bar');
    const editorStatusEl = document.getElementById('note-editor-ai-progress-status');
    const editorTitleEl = document.getElementById('note-editor-ai-progress-title');
    const editorPctEl = document.getElementById('note-editor-ai-progress-pct');
    const editorCancelBtn = document.getElementById('btn-note-editor-ai-cancel');
    const editorThinkingEl = document.getElementById('note-editor-ai-progress-thinking');

    const drProgressWrap = document.getElementById('dr-step3-progress-container');
    const drProgressBar = document.getElementById('dr-step3-progress-bar');
    const drStatusEl = document.getElementById('dr-step3-progress-status');
    const drTitleEl = document.getElementById('dr-step3-progress-title');
    const drCancelBtn = document.getElementById('btn-dr-step3-cancel-refactor');

    const modalBanner = document.getElementById('refactor-modal-progress-banner');
    const modalText = document.getElementById('refactor-modal-progress-text');
    const modalBar = document.getElementById('refactor-modal-progress-bar');

    const modalEl = document.getElementById('modal-refactor-proposals');
    const isModalVisible = !!(modalEl && modalEl.style.display !== 'none' && (modalEl.classList.contains('active') || modalEl.style.visibility !== 'hidden'));

    if (pct === false || pct === null) {
      if (modalBanner) modalBanner.style.display = 'none';
      if (editorProgressWrap) editorProgressWrap.style.display = 'none';
      if (editorThinkingEl) {
        editorThinkingEl.style.display = 'none';
        editorThinkingEl.innerHTML = '';
      }
      if (drProgressWrap) drProgressWrap.style.display = 'none';
      return;
    }

    const clampedPct = Math.max(0, Math.min(100, Math.round(pct)));
    const titleText = customTitle || t('refactor.refactoringInProgress') || "Restructuration en cours par l'IA (Perfect Note)...";
    const cancelText = t('refactor.cancelButton') || 'Annuler';
    const cancelTooltip = t('refactor.cancelRefactorTooltip') || 'Cancel note refactoring process';

    if (modalBanner) {
      if (isModalVisible) {
        modalBanner.style.display = 'flex';
        if (modalText && statusMsg) modalText.textContent = statusMsg;
        if (modalBar) modalBar.style.width = `${clampedPct}%`;
      } else {
        modalBanner.style.display = 'none';
      }
    }

    if (editorProgressWrap) {
      if (isModalVisible) {
        editorProgressWrap.style.display = 'none';
        if (editorThinkingEl) {
          editorThinkingEl.style.display = 'none';
          editorThinkingEl.innerHTML = '';
        }
      } else {
        editorProgressWrap.style.display = 'flex';
        if (editorTitleEl) editorTitleEl.textContent = titleText;
        if (editorProgressBar) editorProgressBar.style.width = `${clampedPct}%`;
        if (editorPctEl) editorPctEl.textContent = `${clampedPct}%`;
        if (editorStatusEl && statusMsg) editorStatusEl.textContent = statusMsg;
        if (editorCancelBtn) {
          editorCancelBtn.textContent = `✕ ${cancelText}`;
          editorCancelBtn.title = cancelTooltip;
        }
        if (editorThinkingEl) {
          if (thinkingText && String(thinkingText).trim()) {
            editorThinkingEl.style.display = 'block';
            if (typeof LLMService !== 'undefined' && typeof LLMService.renderThinkingAccordionHTML === 'function') {
              editorThinkingEl.innerHTML = LLMService.renderThinkingAccordionHTML(thinkingText, {
                isOpen: false,
                title: t('chat.thinkingProcess') || 'Thought process'
              });
            } else {
              editorThinkingEl.textContent = thinkingText;
            }
          } else {
            editorThinkingEl.style.display = 'none';
            editorThinkingEl.innerHTML = '';
          }
        }
      }
    }

    if (drProgressWrap) {
      if (isModalVisible) {
        drProgressWrap.style.display = 'none';
      } else {
        drProgressWrap.style.display = 'block';
        if (drTitleEl) drTitleEl.textContent = titleText;
        if (drStatusEl && statusMsg) drStatusEl.textContent = statusMsg;
        if (drProgressBar) drProgressBar.style.width = `${clampedPct}%`;
        if (drCancelBtn) {
          drCancelBtn.textContent = `✕ ${cancelText}`;
          drCancelBtn.title = cancelTooltip;
        }
      }
    }
  },

  cancelRefactor() {
    if (this.currentAbortController) {
      try {
        this.currentAbortController.abort();
      } catch (_e) {}
    }
    if (typeof currentNote !== 'undefined' && currentNote) {
      const activeAiState = typeof getAiState === 'function' ? getAiState(currentNote) : null;
      if (activeAiState && activeAiState.controller) {
        try { activeAiState.controller.abort(); } catch (_e) {}
      }
    }
    this.closeClarificationsModal();
    this.closeProposalsModal();
    this.setRefactorLockState(false);
    this.updateRefactorProgress(false);
    if (typeof setAiActionState === 'function') {
      setAiActionState('idle');
    }
    toast(t('refactor.generationStopped') || 'Generation stopped.');
  },

  async startRefactor(note = currentNote) {
    if (!LLMService.isEnabled()) {
      toast(llmText('llm.disabledToast', 'Local LLM is disabled. Enable it in Preferences first.'), true);
      return;
    }
    if (!note) {
      toast(llmText('llm.noActiveNote', 'No active note to analyze.'), true);
      return;
    }

    const editor = document.getElementById('edit-textarea');
    this.originalHtmlSnapshot = editor ? editor.innerHTML : '';
    this.originalHtml = this.originalHtmlSnapshot;
    this.activeNote = note;
    this.activeNoteContent = getCleanEditorText();
    if (!this.activeNoteContent || this.activeNoteContent.trim().length < 3) {
      toast(t('refactor.noteTooShort') || 'Note is too short to refactor.', true);
      return;
    }

    const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');

    this.activeTab = null;
    this.proposalA = '';
    this.proposalB = '';
    this.proposalC = '';
    this.proposalActionsA = null;
    this.proposalActionsB = null;
    this.proposalActionsC = null;
    this.meetingSummary = '';
    this.meetingSummaryA = '';
    this.meetingSummaryB = '';
    this.meetingSummaryC = '';
    this.scratchpad = '';
    this.scratchpadLog = [];
    this.topicMemories = [];
    this.proposedTopicSplits = [];
    this.clarificationQuestions = [];
    this.clarificationAnswers = {};

    const feedbackInput = document.getElementById('refactor-feedback-input');
    if (feedbackInput) feedbackInput.value = '';
    this.toggleFeedbackDrawer(false);

    const pEl = document.getElementById('refactor-proposal-html');
    if (pEl) pEl.innerHTML = '';

    const tabCBtn = document.getElementById('tab-proposal-c');
    if (tabCBtn) tabCBtn.style.display = 'none';

    const refactorBtn = document.getElementById('btn-ai-refactor');
    const oldBtnHtml = refactorBtn ? refactorBtn.innerHTML : '';
    if (refactorBtn) {
      refactorBtn.disabled = true;
      refactorBtn.innerHTML = `<span class="spinner" style="display:inline-block; width:12px; height:12px; border:2px solid currentColor; border-right-color:transparent; border-radius:50%; animation:spin 0.8s linear infinite; margin-right:4px;"></span> ${t('refactor.refactoringInProgress') || 'Refactoring...'}`;
    }

    if (this.currentAbortController) {
      this.currentAbortController.abort();
    }
    this.currentAbortController = new AbortController();

    this.setRefactorLockState(true);
    if (typeof setAiActionState === 'function') {
      setAiActionState('refactoring');
    }
    this.updateRefactorProgress(15, t('refactor.stepIngest') || 'Analyse de la note et contexte...');

    try {
      toast(`✨ ${t('refactor.refactoringInProgress') || 'Analyzing note...'}`);
      const result = await LLMService.runRefactorAgentLoop(note, this.activeNoteContent, {
        noteHtml: this.originalHtmlSnapshot || note?.content || '',
        controller: this.currentAbortController,
        onProgress: (pct, msg) => this.updateRefactorProgress(pct, msg)
      });

      if (result.status === 'clarifications_needed') {
        this.scratchpad = result.scratchpad;
        this.scratchpadLog = result.scratchpadLog;
        this.topicMemories = result.topicMemories;
        this.showClarificationsModal(result.questions);
      } else if (result.status === 'proposals_ready') {
        const rawA = cleanProposalHtml(result.proposalA);
        const rawB = cleanProposalHtml(result.proposalB);
        const hasImagesA = (this.originalHtmlSnapshot && (this.originalHtmlSnapshot.includes('<img') || this.originalHtmlSnapshot.includes('NIMGTK') || this.originalHtmlSnapshot.includes('!['))) || /\[\s*IMAGE[_\s]\d+/i.test(rawA);
        const hasImagesB = (this.originalHtmlSnapshot && (this.originalHtmlSnapshot.includes('<img') || this.originalHtmlSnapshot.includes('NIMGTK') || this.originalHtmlSnapshot.includes('!['))) || /\[\s*IMAGE[_\s]\d+/i.test(rawB);
        this.proposalA = hasImagesA
          ? restoreOriginalImagesToProposal(this.originalHtmlSnapshot, rawA)
          : rawA;
        this.proposalB = hasImagesB
          ? restoreOriginalImagesToProposal(this.originalHtmlSnapshot, rawB)
          : rawB;
        this.meetingSummary = cleanMeetingSummaryHtml(result.meetingSummary || '', currentUserName);
        this.meetingSummaryA = cleanMeetingSummaryHtml(result.meetingSummaryA || this.meetingSummary, currentUserName);
        this.meetingSummaryB = cleanMeetingSummaryHtml(result.meetingSummaryB || this.meetingSummary, currentUserName);
        this.meetingSummaryC = '';
        this.proposalActionsA = extractProposedActionsFromProposal(this.proposalA, { proposed_decisions: result.proposedDecisionsA, proposed_todos: result.proposedTodosA, proposed_colleague_links: result.proposedColleaguesA, proposed_note_links: result.proposedNotesA });
        this.proposalActionsB = extractProposedActionsFromProposal(this.proposalB, { proposed_decisions: result.proposedDecisionsB, proposed_todos: result.proposedTodosB, proposed_colleague_links: result.proposedColleaguesB, proposed_note_links: result.proposedNotesB });
        this.scratchpad = result.scratchpad;
        this.scratchpadLog = result.scratchpadLog;
        this.topicMemories = result.topicMemories;
        this.proposedWorkstreams = result.proposedWorkstreams || [];
        this.proposedGroup = result.proposedGroup || null;
        this.proposedTopic = result.proposedTopic || null;
        this.tagChangeReason = result.tagChangeReason || '';
        this.acceptedTagChanges = false;
        this._presentProposals(note);
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        toast(t('refactor.generationStopped') || 'Generation stopped.');
        if (typeof setAiActionState === 'function') setAiActionState('idle');
        return;
      }
      console.error('Refactor failed', err);
      toast(`Refactor failed: ${err.message}`, true);
      if (typeof setAiActionState === 'function') setAiActionState('idle');
    } finally {
      const isModalActive = (document.getElementById('modal-refactor-proposals')?.style.display !== 'none' && document.getElementById('modal-refactor-proposals')?.classList.contains('active')) ||
        (document.getElementById('modal-refactor-clarifications')?.style.display !== 'none' && document.getElementById('modal-refactor-clarifications')?.classList.contains('active'));
      if (!isModalActive) {
        this.setRefactorLockState(false);
      }
      this.updateRefactorProgress(false);
      if (refactorBtn) {
        refactorBtn.disabled = false;
        refactorBtn.innerHTML = oldBtnHtml || `✨ ${t('editor.aiRefactorNote') || 'Perfect Note'}`;
      }
    }
  },

  _presentProposals(note = this.activeNote) {
    const targetNote = note || this.activeNote || (typeof currentNote !== 'undefined' ? currentNote : null);
    const isInsideDailyReview = typeof DailyReviewController !== 'undefined' &&
                                DailyReviewController.active &&
                                DailyReviewController.currentStep === 3 &&
                                targetNote?.path;
    if (isInsideDailyReview) {
      if (!DailyReviewController.noteProposals) DailyReviewController.noteProposals = {};
      DailyReviewController.noteProposals[targetNote.path] = {
        status: 'ready',
        note: targetNote,
        originalHtml: this.originalHtmlSnapshot || targetNote.content || '',
        originalHtmlSnapshot: this.originalHtmlSnapshot || targetNote.content || '',
        proposalA: this.proposalA,
        proposalB: this.proposalB,
        proposalC: this.proposalC || '',
        proposalActionsA: this.proposalActionsA,
        proposalActionsB: this.proposalActionsB,
        proposalActionsC: this.proposalActionsC || null,
        meetingSummary: this.meetingSummary,
        meetingSummaryA: this.meetingSummaryA,
        meetingSummaryB: this.meetingSummaryB,
        meetingSummaryC: this.meetingSummaryC || '',
        scratchpad: this.scratchpad,
        scratchpadLog: this.scratchpadLog,
        topicMemories: this.topicMemories,
        proposedWorkstreams: this.proposedWorkstreams,
        proposedGroup: this.proposedGroup,
        proposedTopic: this.proposedTopic,
        tagChangeReason: this.tagChangeReason,
        acceptedTagChanges: this.acceptedTagChanges || false,
        questions: this.clarificationQuestions || [],
        activeTab: 'A'
      };
      if (typeof DailyReviewController.renderStep3ListBadges === 'function') {
        DailyReviewController.renderStep3ListBadges();
      }
      if (typeof DailyReviewController.renderIntegratedProposalView === 'function') {
        DailyReviewController.renderIntegratedProposalView(targetNote.path);
      }
    } else {
      this.showProposalsModal();
    }
  },

  showClarificationsModal(questions) {
    this.clarificationQuestions = Array.isArray(questions) ? questions : [];
    const bridge = typeof window !== 'undefined' ? window.__secretaryRefactorModalBridge : null;
    const listContainer = document.getElementById('refactor-questions-list');

    if (bridge && typeof bridge.syncClarificationQuestions === 'function') {
      bridge.syncClarificationQuestions(
        this.clarificationQuestions
          .filter(Boolean)
          .map((q, idx) => ({
            id: q.id || `q_${idx}`,
            question: q.question || '',
            context: q.context || '',
          })),
      );
    } else {
      if (!listContainer) return;

      listContainer.innerHTML = '';
      this.clarificationQuestions.forEach((q, idx) => {
        if (!q) return;
        const card = document.createElement('div');
        card.className = 'refactor-question-card';
        const qId = q.id || `q_${idx}`;

        card.innerHTML = `
          <div class="refactor-question-title">
            <span style="color:var(--accent); font-weight:700;">#${idx + 1}</span>
            <span>${escH(q.question || '')}</span>
          </div>
          ${q.context ? `<div class="refactor-question-context">"${escH(q.context)}"</div>` : ''}
          <input type="text" class="refactor-question-input" data-question-id="${escA(qId)}" placeholder="${escA(t('refactor.answerPlaceholder') || 'Type clarification details or answer...')}" title="${escA(t('refactor.answerTooltip') || 'Enter additional context or clarification for this point')}" />
        `;
        const inputEl = card.querySelector('input');
        if (inputEl) {
          inputEl.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
              ev.preventDefault();
              RefactorModalController.submitClarifications();
            }
          });
        }
        listContainer.appendChild(card);
      });
    }

    const titleEl = document.getElementById('refactor-clarifications-title-text');
    if (titleEl) titleEl.textContent = t('refactor.clarificationTitle') || 'Points of Clarification';
    const descEl = document.getElementById('refactor-clarifications-desc');
    if (descEl) descEl.textContent = t('refactor.clarificationSubtitle') || 'The assistant detected some points that need clarification to build the perfect note:';
    const skipBtn = document.getElementById('btn-refactor-skip');
    if (skipBtn) {
      skipBtn.textContent = t('refactor.skipClarifications') || '⏭ Skip & Refactor directly';
      skipBtn.title = t('refactor.skipClarificationsTooltip') || 'Proceed directly to structured proposals without providing additional details';
    }
    const submitBtn = document.getElementById('btn-refactor-submit');
    if (submitBtn) {
      submitBtn.textContent = t('refactor.submitAnswers') || '✓ Submit Answers & Refactor';
      submitBtn.title = t('refactor.submitAnswersTooltip') || 'Submit your answers to refine and generate structured proposals';
    }

    const modal = document.getElementById('modal-refactor-clarifications');
    if (modal) {
      modal.style.display = 'flex';
      modal.classList.add('active');
      this._bindModalKeys(modal, () => this.closeClarificationsModal(), () => this.submitClarifications());
      const firstInp = modal.querySelector('input');
      if (firstInp) setTimeout(() => firstInp.focus(), 80);
    }
  },

  closeClarificationsModal() {
    const modal = document.getElementById('modal-refactor-clarifications');
    if (modal) {
      modal.style.display = 'none';
      modal.classList.remove('active');
    }
    this._unbindModalKeys();
    const isProposalsActive = document.getElementById('modal-refactor-proposals')?.classList.contains('active');
    if (!isProposalsActive) {
      this.setRefactorLockState(false);
    }
  },

  async submitClarifications() {
    const answers = {};
    const inputs = document.querySelectorAll('#refactor-questions-list .refactor-question-input');
    inputs.forEach(inp => {
      const qId = inp.dataset.questionId;
      const val = (inp.value || '').trim();
      if (qId && val) answers[qId] = val;
    });

    this.closeClarificationsModal();
    toast(`✨ ${t('refactor.refactoringInProgress') || 'Refactoring with your answers...'}`);

    this.setRefactorLockState(true);
    if (typeof setAiActionState === 'function') {
      setAiActionState('refactoring');
    }
    this.updateRefactorProgress(35, t('refactor.stepScratchpad') || 'Intégration des réponses...');

    const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');
    this.currentAbortController = new AbortController();
    try {
      const result = await LLMService.runRefactorAgentLoop(this.activeNote, this.activeNoteContent, {
        noteHtml: this.originalHtmlSnapshot || this.activeNote?.content || '',
        controller: this.currentAbortController,
        initialScratchpad: this.scratchpad,
        initialLog: this.scratchpadLog,
        clarificationAnswers: answers,
        skipClarifications: true,
        onProgress: (pct, msg) => this.updateRefactorProgress(pct, msg)
      });

      this.proposalA = cleanProposalHtml(result.proposalA);
      this.proposalB = cleanProposalHtml(result.proposalB);
      this.meetingSummary = cleanMeetingSummaryHtml(result.meetingSummary || '', currentUserName);
      this.meetingSummaryA = cleanMeetingSummaryHtml(result.meetingSummaryA || this.meetingSummary, currentUserName);
      this.meetingSummaryB = cleanMeetingSummaryHtml(result.meetingSummaryB || this.meetingSummary, currentUserName);
      this.meetingSummaryC = '';
      this.proposalActionsA = extractProposedActionsFromProposal(this.proposalA, { proposed_decisions: result.proposedDecisionsA, proposed_todos: result.proposedTodosA, proposed_colleague_links: result.proposedColleaguesA, proposed_note_links: result.proposedNotesA });
      this.proposalActionsB = extractProposedActionsFromProposal(this.proposalB, { proposed_decisions: result.proposedDecisionsB, proposed_todos: result.proposedTodosB, proposed_colleague_links: result.proposedColleaguesB, proposed_note_links: result.proposedNotesB });
      this.scratchpad = result.scratchpad;
      this.scratchpadLog = result.scratchpadLog;
      this.topicMemories = result.topicMemories;
      this.proposedWorkstreams = result.proposedWorkstreams || [];
      this.proposedGroup = result.proposedGroup || null;
      this.proposedTopic = result.proposedTopic || null;
      this.tagChangeReason = result.tagChangeReason || '';
      this.acceptedTagChanges = false;
      this._presentProposals(this.activeNote);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      console.error('Error submitting clarifications', err);
      toast(`Refactor failed: ${err.message}`, true);
    } finally {
      this.setRefactorLockState(false);
      this.updateRefactorProgress(false);
      if (typeof setAiActionState === 'function') {
        setAiActionState('idle');
      }
    }
  },

  async skipClarifications() {
    this.closeClarificationsModal();
    toast(`✨ ${t('refactor.refactoringInProgress') || 'Refactoring directly...'}`);

    this.setRefactorLockState(true);
    if (typeof setAiActionState === 'function') {
      setAiActionState('refactoring');
    }
    this.updateRefactorProgress(35, t('refactor.stepScratchpad') || 'Finalisation directe...');

    const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');
    this.currentAbortController = new AbortController();
    try {
      const result = await LLMService.runRefactorAgentLoop(this.activeNote, this.activeNoteContent, {
        noteHtml: this.originalHtmlSnapshot || this.activeNote?.content || '',
        controller: this.currentAbortController,
        initialScratchpad: this.scratchpad,
        initialLog: this.scratchpadLog,
        skipClarifications: true,
        onProgress: (pct, msg) => this.updateRefactorProgress(pct, msg)
      });

      this.proposalA = cleanProposalHtml(result.proposalA);
      this.proposalB = cleanProposalHtml(result.proposalB);
      this.meetingSummary = cleanMeetingSummaryHtml(result.meetingSummary || '', currentUserName);
      this.meetingSummaryA = cleanMeetingSummaryHtml(result.meetingSummaryA || this.meetingSummary, currentUserName);
      this.meetingSummaryB = cleanMeetingSummaryHtml(result.meetingSummaryB || this.meetingSummary, currentUserName);
      this.meetingSummaryC = '';
      this.proposalActionsA = extractProposedActionsFromProposal(this.proposalA, { proposed_decisions: result.proposedDecisionsA, proposed_todos: result.proposedTodosA, proposed_colleague_links: result.proposedColleaguesA, proposed_note_links: result.proposedNotesA });
      this.proposalActionsB = extractProposedActionsFromProposal(this.proposalB, { proposed_decisions: result.proposedDecisionsB, proposed_todos: result.proposedTodosB, proposed_colleague_links: result.proposedColleaguesB, proposed_note_links: result.proposedNotesB });
      this.scratchpad = result.scratchpad;
      this.scratchpadLog = result.scratchpadLog;
      this.topicMemories = result.topicMemories;
      this.proposedWorkstreams = result.proposedWorkstreams || [];
      this.proposedGroup = result.proposedGroup || null;
      this.proposedTopic = result.proposedTopic || null;
      this.tagChangeReason = result.tagChangeReason || '';
      this.acceptedTagChanges = false;
      this._presentProposals(this.activeNote);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      console.error('Error skipping clarifications', err);
      toast(`Refactor failed: ${err.message}`, true);
    } finally {
      this.setRefactorLockState(false);
      this.updateRefactorProgress(false);
      if (typeof setAiActionState === 'function') {
        setAiActionState('idle');
      }
    }
  },

  showProposalsModal() {
    const modal = document.getElementById('modal-refactor-proposals');
    if (!modal) return;

    const refactorBridge = typeof window !== 'undefined' ? window.__secretaryRefactorModalBridge : null;

    // Set topic memory badge
    if (refactorBridge && typeof refactorBridge.syncTopicMemoryNames === 'function') {
      refactorBridge.syncTopicMemoryNames(
        this.topicMemories && this.topicMemories.length > 0
          ? this.topicMemories.map(m => m.topicName || m.majorTopic).join(', ')
          : null,
      );
    } else {
      const badge = document.getElementById('refactor-topic-memory-badge');
      if (badge) {
        if (this.topicMemories && this.topicMemories.length > 0) {
          const brainIcon = typeof AppIcons !== 'undefined' ? AppIcons.get('brain', { size: 13 }) : '';
          badge.style.display = 'inline-flex';
          badge.style.alignItems = 'center';
          badge.style.gap = '4px';
          badge.innerHTML = `${brainIcon} ${escH(this.topicMemories.map(m => m.topicName || m.majorTopic).join(', '))}`;
          badge.title = t('refactor.topicMemoryTooltip') || 'Loaded persistent topic memory from prior notes in this topic';
        } else {
          badge.style.display = 'none';
        }
      }
    }

    // Render Proposed Workstream & Tags Recommendations Banner
    const tagsContainer = document.getElementById('refactor-tags-container');
    if (tagsContainer) {
      this.renderTagsBanner(tagsContainer, {
        note: this.activeNote,
        proposal: this,
        accepted: this.acceptedTagChanges,
        onToggle: 'RefactorModalController.toggleAcceptTags(this)'
      });
    }

    // Render New Topic Split Callout Banner if detected
    if (refactorBridge && typeof refactorBridge.syncTopicSplits === 'function') {
      refactorBridge.syncTopicSplits(
        this.proposedTopicSplits && this.proposedTopicSplits.length > 0
          ? this.proposedTopicSplits
              .filter(s => s && s.topicName)
              .map(s => ({
                topicName: s.topicName,
                initialSummary: s.initialSummary || '',
                reason: s.reason || '',
              }))
          : null,
      );
    } else {
      const bannerWrap = document.getElementById('refactor-topic-split-container');
      if (bannerWrap) {
        bannerWrap.innerHTML = '';
        if (this.proposedTopicSplits && this.proposedTopicSplits.length > 0) {
          bannerWrap.style.display = 'block';
          const lightbulbIcon = typeof AppIcons !== 'undefined' ? AppIcons.get('lightbulb', { size: 14 }) : '';
          this.proposedTopicSplits.forEach(split => {
            if (!split || !split.topicName) return;
            const card = document.createElement('div');
            card.style.cssText = 'background:rgba(99,102,241,0.08); border:1px solid rgba(99,102,241,0.3); border-radius:8px; padding:8px 12px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:0.83rem;';
            card.innerHTML = `
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="font-weight:700; color:var(--accent); display:inline-flex; align-items:center; gap:4px;">${lightbulbIcon} ${t('refactor.newTopicDetected') || 'New Major Workstream Detected'}:</span>
                <span>"${escH(split.topicName)}" — ${escH(split.reason || split.initialSummary || '')}</span>
              </div>
              <button type="button" class="btn btn-secondary" style="font-size:0.75rem; padding:3px 10px; white-space:nowrap;" onclick="RefactorModalController.confirmCreateTopicSplit('${escA(split.topicName)}', '${escA(split.initialSummary || '')}')" title="${escA(t('refactor.confirmTopicSplitTooltip') || 'Split this out into a separate Workstream Memory file upon applying')}">
                ✓ ${t('refactor.createTopicMemory') || 'Create Workstream Memory'}
              </button>
            `;
            bannerWrap.appendChild(card);
          });
        } else {
          bannerWrap.style.display = 'none';
        }
      }
    }

    // Set labels & localized tooltips
    const titleEl = document.getElementById('refactor-proposals-title-text');
    if (titleEl) titleEl.textContent = t('refactor.proposalsTitle') || 'Perfect Note Proposals';
    const tabABtn = document.getElementById('tab-proposal-a');
    if (tabABtn) {
      const targetIcon = typeof AppIcons !== 'undefined' ? AppIcons.get('target', { size: 13 }) : '';
      tabABtn.innerHTML = `${targetIcon} <span>${escH(t('refactor.proposalA') || 'Proposal A (Executive)')}</span>`;
      tabABtn.title = t('refactor.proposalATooltip') || 'View Executive / Action-Oriented proposal with clear headings and bulleted decisions';
    }
    const tabBBtn = document.getElementById('tab-proposal-b');
    if (tabBBtn) {
      const fileTextIcon = typeof AppIcons !== 'undefined' ? AppIcons.get('fileText', { size: 13 }) : '';
      tabBBtn.innerHTML = `${fileTextIcon} <span>${escH(t('refactor.proposalB') || 'Proposal B (Comprehensive)')}</span>`;
      tabBBtn.title = t('refactor.proposalBTooltip') || 'View Comprehensive / Contextual proposal preserving all nuances and discussion detail';
    }
    const tabCBtn = document.getElementById('tab-proposal-c');
    if (tabCBtn) {
      const sparklesIcon = typeof AppIcons !== 'undefined' ? AppIcons.get('sparkles', { size: 13 }) : '';
      tabCBtn.innerHTML = `${sparklesIcon} <span>${escH(t('refactor.proposalC') || 'Option C (Custom)')}</span>`;
      tabCBtn.title = t('refactor.proposalCTooltip') || 'View Custom synthesized version incorporating your specific feedback';
      tabCBtn.style.display = this.proposalC ? 'inline-flex' : 'none';
    }
    const tabOrigBtn = document.getElementById('tab-original');
    if (tabOrigBtn) {
      const notesIcon = typeof AppIcons !== 'undefined' ? AppIcons.get('notes', { size: 13 }) : '';
      tabOrigBtn.innerHTML = `${notesIcon} <span>${escH(t('refactor.tabOriginal') || 'Original Note')}</span>`;
      tabOrigBtn.title = t('refactor.tabOriginalTooltip') || 'View and edit original note before AI refactoring';
    }
    const tabScratchpadBtn = document.getElementById('tab-scratchpad');
    if (tabScratchpadBtn) {
      const brainIcon = typeof AppIcons !== 'undefined' ? AppIcons.get('brain', { size: 13 }) : '';
      tabScratchpadBtn.innerHTML = `${brainIcon} <span>${escH(t('refactor.scratchpadTab') || 'Agent Scratchpad')}</span>`;
      tabScratchpadBtn.title = t('refactor.scratchpadTooltip') || 'View internal agent research log, retrieved topic context, and structuring rationale';
    }

    const declineBtn = document.getElementById('btn-refactor-decline');
    if (declineBtn) {
      declineBtn.textContent = t('refactor.declineBoth') || 'Request Option C';
      declineBtn.title = t('refactor.declineBothTooltip') || 'Decline these proposals and provide custom instructions for Option C';
    }
    const copyBtn = document.getElementById('btn-refactor-copy');
    if (copyBtn) {
      copyBtn.textContent = t('refactor.copyProposal') || 'Copy';
      copyBtn.title = t('refactor.copyProposalTooltip') || 'Copy selected proposal to clipboard';
    }
    const reperfectBtn = document.getElementById('btn-refactor-reperfect');
    if (reperfectBtn) {
      reperfectBtn.textContent = t('refactor.reperfectProposal') || 'Re-perfect with Edits';
      reperfectBtn.title = t('refactor.reperfectProposalTooltip') || 'Re-perfect this proposal incorporating your manual edits';
    }
    const feedbackLabel = document.getElementById('refactor-feedback-label');
    if (feedbackLabel) feedbackLabel.textContent = t('refactor.feedbackTitle') || 'Option C Instructions:';
    const feedbackInput = document.getElementById('refactor-feedback-input');
    if (feedbackInput) {
      feedbackInput.placeholder = t('refactor.feedbackPlaceholder') || 'e.g., Make it more concise, emphasize deadlines...';
      if (!feedbackInput._boundEnter) {
        feedbackInput._boundEnter = true;
        feedbackInput.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            this.generateOptionC();
          }
        });
      }
    }
    const presetSelect = document.getElementById('refactor-feedback-preset');
    if (presetSelect) {
      presetSelect.title = t('refactor.presetTooltip') || 'Choose a quick refinement preset or customize below';
      const promptOpt = presetSelect.querySelector('option[value=""]');
      if (promptOpt) promptOpt.textContent = t('refactor.presetPrompt') || '⚡ Quick refinement preset...';
      const optConcise = presetSelect.querySelector('option[value="More concise & shorter bullets"]');
      if (optConcise) optConcise.textContent = t('refactor.presetConcise') || '⚡ More concise & shorter bullets';
      const optDeadlines = presetSelect.querySelector('option[value="Emphasize deadlines, owners & dates"]');
      if (optDeadlines) optDeadlines.textContent = t('refactor.presetDeadlines') || '🎯 Emphasize deadlines & owners';
      const optChronological = presetSelect.querySelector('option[value="Organize chronologically by agenda"]');
      if (optChronological) optChronological.textContent = t('refactor.presetChronological') || '📅 Chronological meeting flow';
      const optDecisions = presetSelect.querySelector('option[value="Highlight strategic decisions and blockers"]');
      if (optDecisions) optDecisions.textContent = t('refactor.presetDecisions') || '⚖️ Focus on strategic decisions';
      const optBullets = presetSelect.querySelector('option[value="Bullet points only (no paragraphs)"]');
      if (optBullets) optBullets.textContent = t('refactor.presetBulletsOnly') || '📋 Bullet points only';
      const optExec = presetSelect.querySelector('option[value="Executive tone with bold takeaways"]');
      if (optExec) optExec.textContent = t('refactor.presetExecutive') || '👔 Executive summary tone';
    }
    const genCBtn = document.getElementById('btn-generate-option-c');
    if (genCBtn) {
      genCBtn.textContent = `✨ ${t('refactor.generateOptionC') || 'Generate Option C'}`;
      genCBtn.title = t('refactor.generateOptionCTooltip') || 'Generate custom Option C according to your instructions';
    }

    const previewPane = document.getElementById('refactor-proposal-preview-pane');
    if (previewPane && !previewPane._boundRefactorInput) {
      previewPane._boundRefactorInput = true;
      previewPane.addEventListener('input', () => {
        if (this.hasUserEditedTab && this.activeTab) {
          this.hasUserEditedTab[this.activeTab] = true;
        }
        const htmlContainer = document.getElementById('refactor-proposal-html');
        const html = htmlContainer ? htmlContainer.innerHTML : previewPane.innerHTML;
        if (this.activeTab === 'A') this.proposalA = html;
        else if (this.activeTab === 'B') this.proposalB = html;
        else if (this.activeTab === 'C') this.proposalC = html;
        else if (this.activeTab === 'original') this.originalHtml = html;
        this.updateReperfectButtonState();
        if (this.activeTab === 'original') {
          this.updateApplyButtonState();
        }
      });
      if (typeof attachRichTextShortcutsAndToolbar === 'function') {
        attachRichTextShortcutsAndToolbar(previewPane);
      }
    }

    this.hasUserEditedTab = {
      A: false,
      B: false,
      C: false,
      original: false
    };

    this.tabBaselineHtml = {
      A: this.proposalA || '',
      B: this.proposalB || '',
      C: this.proposalC || '',
      original: this.originalHtmlSnapshot || ''
    };

    this.activeTab = null;
    this.toggleFeedbackDrawer(false);
    this.switchTab('A');
    modal.style.display = 'flex';
    modal.classList.add('active');
    this._bindModalKeys(modal, () => this.closeProposalsModal(), () => this.applyCurrentProposal());
  },

  async confirmCreateTopicSplit(topicName, initialSummary) {
    if (!topicName || typeof saveMajorTopicMemory !== 'function') return;
    await saveMajorTopicMemory(topicName, {
      summary: initialSummary || `${t('refactor.workstreamCreatedFromNote') || 'Workstream created from note'} "${this.activeNote?.title || 'Note'}"`,
      status: 'active',
      lastNoteId: this.activeNote?.id || '',
      lastNoteTitle: this.activeNote?.title || ''
    });
    toast(`✨ ${t('refactor.topicMemoryCreated') || 'Workstream Memory created'}: "${topicName}"`);
    this.proposedTopicSplits = (this.proposedTopicSplits || []).filter(s => s.topicName !== topicName);
    this.showProposalsModal();
  },

  async reperfectWithEdits() {
    const htmlContainer = document.getElementById('refactor-proposal-html') || document.getElementById('refactor-proposal-preview-pane');
    const editedHtml = htmlContainer ? htmlContainer.innerHTML : '';
    if (!editedHtml || !editedHtml.trim()) {
      toast(t('refactor.noProposalSelected') || 'No content to refine.', true);
      return;
    }

    const input = document.getElementById('refactor-feedback-input');
    const feedback = (input?.value || '').trim();

    const reperfectBtn = document.getElementById('btn-refactor-reperfect');
    const declineBtn = document.getElementById('btn-refactor-decline');
    const applyBtn = document.getElementById('btn-refactor-apply');
    const copyBtn = document.getElementById('btn-refactor-copy');

    if (reperfectBtn) {
      reperfectBtn.disabled = true;
      reperfectBtn.innerHTML = `<span class="spinner" style="display:inline-block; width:12px; height:12px; border:2px solid currentColor; border-right-color:transparent; border-radius:50%; animation:spin 0.8s linear infinite; margin-right:4px;"></span> ${t('refactor.refiningAmended') || 'Re-perfecting...'}`;
    }
    if (declineBtn) declineBtn.disabled = true;
    if (applyBtn) applyBtn.disabled = true;
    if (copyBtn) copyBtn.disabled = true;

    toast(`✨ ${t('refactor.refiningAmended') || 'Re-perfecting proposal with your edits...'}`);
    this.setRefactorLockState(true);
    this.updateRefactorProgress(45, t('refactor.refiningAmended') || 'Re-perfecting proposal with your edits...');

    const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');
    if (this.currentAbortController) this.currentAbortController.abort();
    this.currentAbortController = new AbortController();

    try {
      const result = await LLMService.refineAmendedProposal(
        this.activeNote,
        this.activeNoteContent,
        editedHtml,
        feedback,
        { controller: this.currentAbortController }
      );

      this.proposalC = cleanProposalHtml(result.proposalC);
      this.meetingSummaryC = cleanMeetingSummaryHtml(result.meetingSummary || this.meetingSummary, currentUserName);
      this.proposalActionsC = extractProposedActionsFromProposal(this.proposalC, { proposed_decisions: result.proposedDecisions, proposed_todos: result.proposedTodos, proposed_colleague_links: result.proposedColleagues, proposed_note_links: result.proposedNotes });
      this.scratchpadLog.push({ step: this.scratchpadLog.length + 1, title: t('refactor.stepReperfect') || 'Proposal Re-perfected', content: 'Incorporated direct user manual edits and feedback.' });

      if (this.tabBaselineHtml) {
        this.tabBaselineHtml.C = this.proposalC;
      }
      if (this.hasUserEditedTab) {
        this.hasUserEditedTab.C = false;
      }

      const tabC = document.getElementById('tab-proposal-c');
      if (tabC) tabC.style.display = 'inline-flex';

      this.toggleFeedbackDrawer(false);
      this.switchTab('C');
      toast(t('refactor.reperfectReady') || '🎉 Proposal re-perfected with edits!');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      console.error('Failed to re-perfect proposal', err);
      toast(`${t('common.error') || 'Error'}: ${err.message}`, true);
    } finally {
      this.setRefactorLockState(false);
      this.updateRefactorProgress(false);
      if (reperfectBtn) {
        reperfectBtn.disabled = false;
        reperfectBtn.textContent = t('refactor.reperfectProposal') || 'Re-perfect with Edits';
      }
      if (declineBtn) declineBtn.disabled = false;
      if (applyBtn) applyBtn.disabled = false;
      if (copyBtn) copyBtn.disabled = false;
      this.updateReperfectButtonState();
    }
  },

  closeProposalsModal() {
    if (this.currentAbortController) {
      try { this.currentAbortController.abort(); } catch (_e) {}
    }
    this._unbindModalKeys();
    const modal = document.getElementById('modal-refactor-proposals');
    if (modal) {
      modal.style.display = 'none';
      modal.classList.remove('active');
    }
    const feedbackInput = document.getElementById('refactor-feedback-input');
    if (feedbackInput) feedbackInput.value = '';
    this.toggleFeedbackDrawer(false);
    this.proposalC = '';
    this.proposalActionsC = null;
    this.meetingSummary = '';
    this.meetingSummaryA = '';
    this.meetingSummaryB = '';
    this.meetingSummaryC = '';
    this.hasUserEditedTab = { A: false, B: false, C: false, original: false };
    const tabCBtn = document.getElementById('tab-proposal-c');
    if (tabCBtn) tabCBtn.style.display = 'none';

    const pEl = document.getElementById('refactor-proposal-html');
    if (pEl) pEl.innerHTML = '';
    this.activeTab = null;
    this.setRefactorLockState(false);
    if (typeof setAiActionState === 'function') {
      setAiActionState('idle');
    }
  },

  _bindModalKeys(modalEl, onEscape, onCtrlEnter) {
    this._unbindModalKeys();
    this._boundKeyHandler = (e) => {
      const isEditing = e.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName);

      if (e.key === 'Escape') {
        e.preventDefault();
        if (onEscape) onEscape();
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (onCtrlEnter) onCtrlEnter();
      } else if (modalEl && modalEl.id === 'modal-refactor-proposals' && !isEditing) {
        if (e.key === '1' || e.key === 'a' || e.key === 'A') {
          this.switchTab('A');
        } else if (e.key === '2' || e.key === 'b' || e.key === 'B') {
          this.switchTab('B');
        } else if ((e.key === '3' || e.key === 'c' || e.key === 'C') && this.proposalC) {
          this.switchTab('C');
        } else if (e.key === '0' || e.key === 'o' || e.key === 'O') {
          this.switchTab('original');
        } else if (e.key === 's' || e.key === 'S') {
          this.switchTab('scratchpad');
        }
      }
    };
    window.addEventListener('keydown', this._boundKeyHandler);

    if (modalEl) {
      modalEl.onclick = (e) => {
        if (e.target === modalEl) {
          if (onEscape) onEscape();
        }
      };
    }
  },

  _unbindModalKeys() {
    if (this._boundKeyHandler) {
      window.removeEventListener('keydown', this._boundKeyHandler);
      this._boundKeyHandler = null;
    }
  },

  isCurrentTabEdited() {
    if (!this.activeTab || this.activeTab === 'scratchpad') return false;
    if (!this.hasUserEditedTab || !this.hasUserEditedTab[this.activeTab]) return false;
    const currentContainer = document.getElementById('refactor-proposal-html') || document.getElementById('refactor-proposal-preview-pane');
    const currentHtml = currentContainer ? currentContainer.innerHTML : '';
    let baseline = '';
    if (this.tabBaselineHtml && typeof this.tabBaselineHtml === 'object') {
      baseline = this.tabBaselineHtml[this.activeTab] || '';
    }
    return (currentHtml || '').trim() !== (baseline || '').trim();
  },

  updateReperfectButtonState() {
    const reperfectBtn = document.getElementById('btn-refactor-reperfect');
    if (!reperfectBtn) return;
    if (this.activeTab === 'scratchpad' || !this.isCurrentTabEdited()) {
      reperfectBtn.style.display = 'none';
    } else {
      reperfectBtn.style.display = 'inline-flex';
      reperfectBtn.textContent = t('refactor.reperfectProposal') || 'Re-perfect with Edits';
      reperfectBtn.title = t('refactor.reperfectProposalTooltip') || 'Re-perfect this proposal incorporating your manual edits';
    }
  },

  updateDeclineButtonLabel() {
    const declineBtn = document.getElementById('btn-refactor-decline');
    if (!declineBtn) return;
    if (this.activeTab === 'C') {
      declineBtn.textContent = t('refactor.regenerateOptionC') || 'Refine Option C';
      declineBtn.title = t('refactor.regenerateOptionCTooltip') || 'Open guidance panel to regenerate Option C';
    } else {
      declineBtn.textContent = t('refactor.declineBoth') || 'Request Option C';
      declineBtn.title = t('refactor.declineBothTooltip') || 'Decline these proposals and provide custom instructions for Option C';
    }
  },

  updateApplyButtonState() {
    const applyBtn = document.getElementById('btn-refactor-apply');
    if (!applyBtn) return;

    if (this.activeTab === 'original') {
      if (this.isCurrentTabEdited()) {
        applyBtn.textContent = t('refactor.applyOriginal') || '✓ Apply Original';
        applyBtn.title = t('refactor.applyOriginalTooltip') || 'Apply modified original note to editor';
      } else {
        applyBtn.textContent = t('refactor.keepOriginal') || '✓ Keep Original';
        applyBtn.title = t('refactor.keepOriginalTooltip') || 'Keep original note unchanged and close dialog';
      }
    } else {
      applyBtn.textContent = t('refactor.applyProposal') || '✓ Apply Proposal';
      applyBtn.title = t('refactor.applyProposalTooltip') || 'Apply selected proposal to note editor (creates automatic backup snapshot)';
    }
  },

  switchTab(tabKey) {
    // Preserve any manual edits made to the current preview HTML before switching
    const currentHtmlContainer = document.getElementById('refactor-proposal-html') || document.getElementById('refactor-proposal-preview-pane');
    if (currentHtmlContainer && this.activeTab && this.activeTab !== 'scratchpad') {
      if (this.activeTab === 'A') this.proposalA = currentHtmlContainer.innerHTML;
      else if (this.activeTab === 'B') this.proposalB = currentHtmlContainer.innerHTML;
      else if (this.activeTab === 'C') this.proposalC = currentHtmlContainer.innerHTML;
      else if (this.activeTab === 'original') this.originalHtml = currentHtmlContainer.innerHTML;
    }

    this.activeTab = tabKey;

    const tabs = ['A', 'B', 'C', 'original', 'scratchpad'];
    tabs.forEach(k => {
      let btnId = '';
      if (k === 'scratchpad') btnId = 'tab-scratchpad';
      else if (k === 'original') btnId = 'tab-original';
      else btnId = `tab-proposal-${k.toLowerCase()}`;
      const btn = document.getElementById(btnId);
      if (btn) btn.classList.toggle('active', k === tabKey);
    });

    const previewPane = document.getElementById('refactor-proposal-preview-pane');
    const scratchpadPane = document.getElementById('refactor-scratchpad-pane');
    const toolbarEl = document.getElementById('refactor-modal-toolbar');
    const descEl = document.getElementById('refactor-tab-desc');
    const applyBtn = document.getElementById('btn-refactor-apply');

    if (tabKey === 'scratchpad') {
      if (previewPane) previewPane.style.display = 'none';
      if (scratchpadPane) scratchpadPane.style.display = 'block';
      if (toolbarEl) toolbarEl.style.display = 'none';
      if (descEl) descEl.textContent = t('refactor.scratchpadDesc') || 'Internal agent research log, retrieved topic context, and structuring rationale.';
      if (applyBtn) applyBtn.style.display = 'none';
      this.updateReperfectButtonState();
      this.renderScratchpadView();
    } else {
      if (previewPane) previewPane.style.display = 'block';
      if (scratchpadPane) scratchpadPane.style.display = 'none';
      if (toolbarEl) toolbarEl.style.display = 'flex';
      if (applyBtn) applyBtn.style.display = '';

      let html = '';
      let descText = '';
      if (tabKey === 'A') {
        html = this.proposalA;
        descText = t('refactor.proposalADesc') || 'Action-oriented structure with clear headings, bold takeaways, and bulleted decisions.';
      } else if (tabKey === 'B') {
        html = this.proposalB;
        descText = t('refactor.proposalBDesc') || 'Comprehensive discussion flow preserving all context, nuance, and thematic details.';
      } else if (tabKey === 'C') {
        html = this.proposalC;
        descText = t('refactor.proposalCDesc') || 'Custom synthesized version incorporating your specific feedback and instructions.';
      } else if (tabKey === 'original') {
        html = this.originalHtml !== undefined && this.originalHtml !== null ? this.originalHtml : this.originalHtmlSnapshot;
        descText = t('refactor.originalDesc') || 'Original raw note before AI refactoring. You can edit, copy, or restore.';
      }

      // Populate HTML into container
      const htmlContainer = document.getElementById('refactor-proposal-html');
      if (htmlContainer) {
        const syncResolved = (typeof resolveNoteImagesSync === 'function') ? resolveNoteImagesSync(html) : html;
        htmlContainer.innerHTML = (typeof sanitizeHTML === 'function') ? sanitizeHTML(syncResolved) : syncResolved;

        // If user hasn't edited this tab, establish exact DOM baseline
        if (!this.hasUserEditedTab?.[tabKey] && this.tabBaselineHtml) {
          this.tabBaselineHtml[tabKey] = htmlContainer.innerHTML;
        }

        if (typeof resolveNoteImages === 'function' && html && html.includes('_assets/')) {
          resolveNoteImages(html).then(resolved => {
            if (htmlContainer && LLMService.activeTab === tabKey) {
              htmlContainer.innerHTML = resolved;
              if (!this.hasUserEditedTab?.[tabKey] && this.tabBaselineHtml) {
                this.tabBaselineHtml[tabKey] = resolved;
              }
              if (typeof setupUncertaintyHoverCards === 'function') {
                setupUncertaintyHoverCards(previewPane || htmlContainer);
              }
            }
          });
        }
      }

      this.updateApplyButtonState();
      this.updateReperfectButtonState();
      this.updateDeclineButtonLabel();

      // Compute word count comparison metrics
      const rawWords = (this.activeNoteContent || '').trim().split(/\s+/).filter(Boolean).length;
      const strippedProposal = (html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
      const proposalWords = strippedProposal ? strippedProposal.split(' ').filter(Boolean).length : 0;
      const diffPercent = rawWords > 0 ? Math.round(((proposalWords - rawWords) / rawWords) * 100) : 0;
      const readMin = Math.max(1, Math.round(proposalWords / 200));

      const metricsHtml = `<span style="display:inline-flex; align-items:center; gap:6px; margin-left:8px; font-size:0.78rem; font-weight:600; opacity:0.85;"><span>📊 ${proposalWords} words (${diffPercent > 0 ? '+' : ''}${diffPercent}%)</span> • <span>⏱ ~${readMin} min read</span></span>`;

      if (descEl) descEl.innerHTML = `${escH(descText)} ${metricsHtml}`;

      if (typeof setupUncertaintyHoverCards === 'function') {
        setupUncertaintyHoverCards(previewPane || htmlContainer);
      }

      this.renderActionsReviewPanel(tabKey);
    }
  },

  renderActionsReviewPanel(tabKey) {
    const container = document.getElementById('refactor-actions-review-container');
    if (!container) return;

    if (tabKey === 'original') {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    let actions = null;
    if (tabKey === 'A') actions = this.proposalActionsA;
    else if (tabKey === 'B') actions = this.proposalActionsB;
    else if (tabKey === 'C') actions = this.proposalActionsC;

    if (!actions) {
      const html = tabKey === 'A' ? this.proposalA : (tabKey === 'B' ? this.proposalB : this.proposalC);
      actions = extractProposedActionsFromProposal(html);
      if (tabKey === 'A') this.proposalActionsA = actions;
      else if (tabKey === 'B') this.proposalActionsB = actions;
      else if (tabKey === 'C') this.proposalActionsC = actions;
    }

    const { decisions = [], todos = [], colleagues = [], notes = [] } = actions || {};

    if (decisions.length === 0 && todos.length === 0 && colleagues.length === 0 && notes.length === 0) {
      container.style.display = 'none';
      container.innerHTML = '';
      return;
    }

    container.style.display = 'block';

    let markup = `
      <div class="refactor-actions-review-panel" contenteditable="false" style="background:var(--card-bg-alt); border:1px solid var(--card-border); border-radius:10px; padding:12px 14px;">
        <div style="font-weight:700; font-size:0.88rem; color:var(--accent); margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;" contenteditable="false">
          <span contenteditable="false">⚡ ${t('refactor.proposedActionsHeader') || 'Proposed Actions & Decisions Review'}</span>
          <span style="font-size:0.75rem; color:var(--text-muted); font-weight:normal;" contenteditable="false">${t('refactor.reviewBeforeApplying') || 'Review & edit before applying'}</span>
        </div>
    `;

    // Decisions List
    if (decisions.length > 0) {
      markup += `
        <div style="margin-bottom:12px;" contenteditable="false">
          <div style="font-weight:700; font-size:0.8rem; color:var(--text); margin-bottom:6px;" contenteditable="false">🎯 ${t('refactor.proposedDecisions') || 'Proposed Decisions'} (${decisions.length})</div>
          <div style="display:flex; flex-direction:column; gap:6px;" contenteditable="false">
      `;
      decisions.forEach((dec, idx) => {
        markup += `
          <div style="display:flex; align-items:center; gap:8px; background:var(--card-bg); border:1px solid var(--card-border); border-radius:6px; padding:6px 10px;" contenteditable="false">
            <input type="checkbox" class="refactor-check-dec" data-idx="${idx}" checked id="refactor-dec-chk-${tabKey}-${idx}" style="cursor:pointer;" />
            <span class="note-decision-badge" contenteditable="false" style="font-size:0.68rem;">🎯 Decision</span>
            <input type="text" id="refactor-dec-input-${tabKey}-${idx}" name="refactor-dec-input-${tabKey}-${idx}" class="refactor-dec-input field-input" data-idx="${idx}" value="${escA(dec.text || '')}" style="flex:1; font-size:0.82rem; padding:2px 6px; border:1px solid var(--card-border); border-radius:4px; background:var(--card-bg-alt); color:var(--text);" title="${escA(dec.text || 'Decision')}" />
          </div>
        `;
      });
      markup += `</div></div>`;
    }

    // Todos List
    if (todos.length > 0) {
      markup += `
        <div style="margin-bottom:12px;" contenteditable="false">
          <div style="font-weight:700; font-size:0.8rem; color:var(--text); margin-bottom:6px;" contenteditable="false">📋 ${t('refactor.proposedTodos') || 'Proposed Todos & Action Items'} (${todos.length})</div>
          <div style="display:flex; flex-direction:column; gap:8px;" contenteditable="false">
      `;
      todos.forEach((todo, idx) => {
        const imp = todo.importance || todo.priority || 'Medium';
        const urg = todo.urgency || 'Medium';

        markup += `
          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; background:var(--card-bg); border:1px solid var(--card-border); border-radius:8px; padding:8px 10px;" contenteditable="false">
            <input type="checkbox" class="refactor-check-todo" data-idx="${idx}" checked id="refactor-todo-chk-${tabKey}-${idx}" style="cursor:pointer;" />
            <input type="text" id="refactor-todo-title-${tabKey}-${idx}" name="refactor-todo-title-${tabKey}-${idx}" class="refactor-todo-title field-input" data-idx="${idx}" value="${escA(todo.title || '')}" placeholder="Action item title..." style="flex:2; min-width:180px; font-size:0.82rem; padding:4px 8px; border:1px solid var(--card-border); border-radius:4px; background:var(--card-bg-alt); color:var(--text);" title="${escA(todo.title || 'Action item title')}" />
            
            <div style="display:flex; align-items:center; gap:4px;" contenteditable="false">
              <span style="font-size:0.72rem; color:var(--text-muted); font-weight:600;" contenteditable="false">👤</span>
              <div id="refactor-todo-owner-picker-${tabKey}-${idx}" class="tag-input-container refactor-todo-owner-picker" data-idx="${idx}" style="min-width:140px; font-size:0.78rem; padding:2px 4px; border:1px solid var(--card-border); border-radius:4px; background:var(--card-bg-alt); color:var(--text); display:inline-flex; align-items:center;"></div>
            </div>

            <div style="display:flex; align-items:center; gap:4px;" contenteditable="false">
              <span style="font-size:0.72rem; color:var(--text-muted); font-weight:600;" contenteditable="false">⚡ Imp:</span>
              <select id="refactor-todo-imp-${tabKey}-${idx}" name="refactor-todo-imp-${tabKey}-${idx}" class="refactor-todo-imp field-select" data-idx="${idx}" style="font-size:0.78rem; padding:3px 6px; border-radius:4px; border:1px solid var(--card-border); background:var(--card-bg); color:var(--text);" title="${escA(t('refactor.importance') || 'Importance')}">
                <option value="High" ${imp === 'High' ? 'selected' : ''}>High</option>
                <option value="Medium" ${imp === 'Medium' ? 'selected' : ''}>Medium</option>
                <option value="Low" ${imp === 'Low' ? 'selected' : ''}>Low</option>
              </select>
            </div>

            <div style="display:flex; align-items:center; gap:4px;" contenteditable="false">
              <span style="font-size:0.72rem; color:var(--text-muted); font-weight:600;" contenteditable="false">⏳ Urg:</span>
              <select id="refactor-todo-urg-${tabKey}-${idx}" name="refactor-todo-urg-${tabKey}-${idx}" class="refactor-todo-urg field-select" data-idx="${idx}" style="font-size:0.78rem; padding:3px 6px; border-radius:4px; border:1px solid var(--card-border); background:var(--card-bg); color:var(--text);" title="${escA(t('refactor.urgency') || 'Urgency')}">
                <option value="High" ${urg === 'High' ? 'selected' : ''}>High</option>
                <option value="Medium" ${urg === 'Medium' ? 'selected' : ''}>Medium</option>
                <option value="Low" ${urg === 'Low' ? 'selected' : ''}>Low</option>
              </select>
            </div>
          </div>
        `;
      });
      markup += `</div></div>`;
    }

    // Linked Colleagues & Notes
    if (colleagues.length > 0 || notes.length > 0) {
      markup += `<div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; border-top:1px dashed var(--card-border); padding-top:8px; margin-top:6px;" contenteditable="false">`;
      if (colleagues.length > 0) {
        markup += `<span style="font-size:0.78rem; font-weight:600; color:var(--text-muted);" contenteditable="false">👤 ${t('refactor.linkedColleagues') || 'Colleagues'}:</span>`;
        colleagues.forEach(c => {
          const name = typeof c === 'string' ? c : c.name;
          markup += `<span class="note-todo-badge owner-tag" style="font-size:0.72rem;" contenteditable="false">@${escH(name.replace(/^@/, ''))}</span>`;
        });
      }
      if (notes.length > 0) {
        markup += `<span style="font-size:0.78rem; font-weight:600; color:var(--text-muted); margin-left:8px;" contenteditable="false">📝 ${t('refactor.linkedNotes') || 'Notes'}:</span>`;
        notes.forEach(n => {
          const title = typeof n === 'string' ? n : n.title;
          markup += `<span class="badge" style="font-size:0.72rem; background:var(--card-bg); border:1px solid var(--card-border); border-radius:10px; padding:1px 7px;" contenteditable="false">[[${escH(title)}]]</span>`;
        });
      }
      markup += `</div>`;
    }

    markup += `</div>`;
    container.innerHTML = markup;

    // Populate collaborator pickers for proposed todos
    if (todos.length > 0 && typeof populateCollaboratorPicker === 'function') {
      todos.forEach((todo, idx) => {
        const pickerId = `refactor-todo-owner-picker-${tabKey}-${idx}`;
        const initialOwner = (typeof resolveColleagueId === 'function')
          ? (resolveColleagueId(todo.owner, { allowCreate: false, allowMe: true }) || 'me')
          : (todo.owner || 'me');
        populateCollaboratorPicker(pickerId, initialOwner, {
          allowEmpty: false,
          includeMe: true,
          createOnType: true,
          placeholder: t('todo.todoOwnerPlaceholder') || 'Select collaborator...',
          title: t('todo.clickToTypeOwner') || 'Select collaborator'
        });
      });
    }
  },

  renderScratchpadView() {
    const bridge = typeof window !== 'undefined' ? window.__secretaryRefactorModalBridge : null;
    if (bridge && typeof bridge.syncScratchpad === 'function') {
      const thinkingHtml =
        this.scratchpad && typeof LLMService !== 'undefined' && typeof LLMService.renderThinkingAccordionHTML === 'function'
          ? LLMService.renderThinkingAccordionHTML(this.scratchpad, { isOpen: true, title: t('chat.thinkingProcess') || 'Thought Process' })
          : '';
      const topicMemories = Array.isArray(this.topicMemories)
        ? this.topicMemories.filter(Boolean).map(tm => ({
            majorTopic: tm.majorTopic || '',
            summary: tm.summary || '',
            keyFactsText: Array.isArray(tm.keyFacts)
              ? tm.keyFacts.map(f => (typeof f === 'string' ? f : JSON.stringify(f))).join(' • ')
              : '',
          }))
        : [];
      const logs = Array.isArray(this.scratchpadLog)
        ? this.scratchpadLog.filter(Boolean).map(log => ({
            step: log.step,
            title: log.title || '',
            content: typeof log.content === 'string' ? log.content : JSON.stringify(log.content, null, 2),
          }))
        : [];
      bridge.syncScratchpad({
        thinkingHtml,
        topicMemories,
        logs,
        rawScratchpad: this.scratchpad || '',
      });
      return;
    }

    const container = document.getElementById('refactor-scratchpad-content');
    if (!container) return;

    let markup = '';

    if (this.scratchpad) {
      markup += LLMService.renderThinkingAccordionHTML(this.scratchpad, { isOpen: true, title: t('chat.thinkingProcess') || 'Thought Process' });
    }

    if (this.topicMemories && this.topicMemories.length > 0) {
      const brainIcon = typeof AppIcons !== 'undefined' ? AppIcons.get('brain', { size: 14 }) : '';
      this.topicMemories.forEach(tm => {
        if (!tm) return;
        const facts = Array.isArray(tm.keyFacts) ? tm.keyFacts : [];
        markup += `
          <div class="scratchpad-topic-memory-box">
            <div style="font-weight:700; color:var(--accent); margin-bottom:4px; font-size:0.9rem; display:flex; align-items:center; gap:6px;">${brainIcon} Persistent Major Topic Memory: "${escH(tm.majorTopic || '')}"</div>
            <div style="margin-bottom:4px; font-size:0.84rem;"><strong>Summary:</strong> ${escH(tm.summary || 'No summary recorded')}</div>
            ${facts.length ? `<div style="font-size:0.8rem; color:var(--text-muted);"><strong>Key Facts:</strong> ${escH(facts.map(f => typeof f === 'string' ? f : JSON.stringify(f)).join(' • '))}</div>` : ''}
          </div>
        `;
      });
    }

    if (Array.isArray(this.scratchpadLog) && this.scratchpadLog.length > 0) {
      this.scratchpadLog.forEach(log => {
        if (!log) return;
        markup += `
          <div class="scratchpad-log-entry">
            <div class="scratchpad-log-header">
              <span>Step ${log.step}: ${escH(log.title || '')}</span>
            </div>
            <div style="color:var(--text); font-size:0.83rem; white-space:pre-wrap;">${escH(typeof log.content === 'string' ? log.content : JSON.stringify(log.content, null, 2))}</div>
          </div>
        `;
      });
    }

    if (this.scratchpad) {
      const copyIcon = typeof AppIcons !== 'undefined' ? AppIcons.get('copy', { size: 12 }) : '';
      markup += `
        <div style="margin-top:12px; padding:10px; background:var(--card-bg); border-radius:6px; border:1px solid var(--card-border);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span style="font-weight:700; font-size:0.82rem; color:var(--text-muted);">Current Agent Scratchpad Buffer:</span>
            <button type="button" class="btn" style="padding:2px 8px; font-size:0.75rem; display:inline-flex; align-items:center; gap:4px;" onclick="RefactorModalController.copyScratchpadBuffer()" title="${escA(t('refactor.copyScratchpad') || 'Copy Scratchpad to Clipboard')}">${copyIcon} Copy</button>
          </div>
          <pre id="scratchpad-raw-buffer" style="margin:0; font-size:0.8rem; white-space:pre-wrap; color:var(--text); font-family:monospace; max-height:220px; overflow-y:auto;">${escH(this.scratchpad)}</pre>
        </div>
      `;
    }

    container.innerHTML = markup;
  },

  copyScratchpadBuffer() {
    if (!this.scratchpad) return;
    navigator.clipboard.writeText(this.scratchpad).then(() => {
      toast('📋 Scratchpad buffer copied to clipboard!');
    }).catch(err => {
      console.error('Failed copying scratchpad', err);
    });
  },

  copyCurrentProposal() {
    const htmlContainer = document.getElementById('refactor-proposal-html');
    const html = htmlContainer ? htmlContainer.innerHTML : (this.activeTab === 'A' ? this.proposalA : (this.activeTab === 'B' ? this.proposalB : this.proposalC));
    if (!html) return;

    if (navigator.clipboard && navigator.clipboard.write) {
      const blob = new Blob([html], { type: 'text/html' });
      const textBlob = new Blob([stripCaptionHtml(html)], { type: 'text/plain' });
      const item = new ClipboardItem({ 'text/html': blob, 'text/plain': textBlob });
      navigator.clipboard.write([item]).then(() => {
        toast(t('common.copied') || '📋 Proposal copied to clipboard!');
      }).catch(_e => {
        navigator.clipboard.writeText(html);
        toast(t('common.copied') || '📋 Proposal copied to clipboard!');
      });
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(html);
      toast(t('common.copied') || '📋 Proposal copied to clipboard!');
    }
  },

  toggleFeedbackDrawer(show) {
    const drawer = document.getElementById('refactor-feedback-drawer');
    if (!drawer) return;
    if (show === undefined) {
      const isVisible = drawer.style.display !== 'none';
      drawer.style.display = isVisible ? 'none' : 'flex';
    } else {
      drawer.style.display = show ? 'flex' : 'none';
    }
    if (drawer.style.display !== 'none') {
      const input = document.getElementById('refactor-feedback-input');
      if (input) input.focus();
      const feedbackLabel = document.getElementById('refactor-feedback-label');
      const genCBtn = document.getElementById('btn-generate-option-c');
      if (this.activeTab === 'C') {
        if (feedbackLabel) feedbackLabel.textContent = t('refactor.feedbackTitleC') || 'Option C Refinement:';
        if (genCBtn) {
          genCBtn.textContent = `✨ ${t('refactor.regenerateOptionC') || 'Update Option C'}`;
          genCBtn.title = t('refactor.regenerateOptionCTooltip') || 'Regenerate Option C according to your updated instructions';
        }
      } else {
        if (feedbackLabel) feedbackLabel.textContent = t('refactor.feedbackTitle') || 'Option C Instructions:';
        if (genCBtn) {
          genCBtn.textContent = `✨ ${t('refactor.generateOptionC') || 'Generate Option C'}`;
          genCBtn.title = t('refactor.generateOptionCTooltip') || 'Generate custom Option C according to your instructions';
        }
      }
    }
  },

  onFeedbackPresetSelected(presetValue) {
    if (!presetValue) return;
    const input = document.getElementById('refactor-feedback-input');
    if (!input) return;
    const current = (input.value || '').trim();
    if (!current) {
      input.value = presetValue;
    } else if (!current.includes(presetValue)) {
      input.value = `${current}, ${presetValue}`;
    }
    input.focus();
  },

  async generateOptionC() {
    const input = document.getElementById('refactor-feedback-input');
    const feedback = (input?.value || '').trim();
    if (!feedback) {
      toast(t('refactor.enterFeedbackPrompt') || 'Please enter some feedback or select guidance chips.', true);
      return;
    }

    const genBtn = document.getElementById('btn-generate-option-c');
    const reperfectBtn = document.getElementById('btn-refactor-reperfect');
    const declineBtn = document.getElementById('btn-refactor-decline');
    const applyBtn = document.getElementById('btn-refactor-apply');
    const copyBtn = document.getElementById('btn-refactor-copy');

    if (genBtn) {
      genBtn.disabled = true;
      genBtn.textContent = `⏳ ${t('refactor.generatingOptionC') || 'Generating Option C...'}`;
    }
    if (reperfectBtn) reperfectBtn.disabled = true;
    if (declineBtn) declineBtn.disabled = true;
    if (applyBtn) applyBtn.disabled = true;
    if (copyBtn) copyBtn.disabled = true;

    if (this.currentAbortController) {
      this.currentAbortController.abort();
    }
    this.currentAbortController = new AbortController();

    this.setRefactorLockState(true);
    this.updateRefactorProgress(40, t('refactor.generatingOptionC') || 'Generating Option C...');

    const currentUserName = (typeof settings !== 'undefined' && settings && settings.username) ? settings.username : (typeof getDefaultMeLabel === 'function' ? getDefaultMeLabel() : 'Me');
    try {
      toast(`✨ ${t('refactor.refactoringInProgress') || 'Generating Option C...'}`);
      const result = await LLMService.generateOptionCWithFeedback(
        this.activeNote,
        this.activeNoteContent,
        this.scratchpad,
        feedback,
        { controller: this.currentAbortController }
      );

      const rawC = cleanProposalHtml(result.proposalC);
      const hasImagesC = (this.originalHtmlSnapshot && (this.originalHtmlSnapshot.includes('<img') || this.originalHtmlSnapshot.includes('NIMGTK') || this.originalHtmlSnapshot.includes('!['))) || /\[\s*IMAGE[_\s]\d+/i.test(rawC);
      this.proposalC = hasImagesC
        ? restoreOriginalImagesToProposal(this.originalHtmlSnapshot, rawC)
        : rawC;
      this.meetingSummaryC = cleanMeetingSummaryHtml(result.meetingSummary || this.meetingSummary, currentUserName);
      this.proposalActionsC = extractProposedActionsFromProposal(this.proposalC, { proposed_decisions: result.proposedDecisions, proposed_todos: result.proposedTodos, proposed_colleague_links: result.proposedColleagues, proposed_note_links: result.proposedNotes });
      this.scratchpadLog.push({ step: this.scratchpadLog.length + 1, title: t('refactor.stepOptionC') || 'Option C Generated', content: `Generated custom proposal based on feedback: "${feedback}"` });

      if (this.tabBaselineHtml) {
        this.tabBaselineHtml.C = this.proposalC;
      }

      const tabC = document.getElementById('tab-proposal-c');
      if (tabC) tabC.style.display = 'inline-flex';

      this.toggleFeedbackDrawer(false);
      if (input) input.value = '';
      this.switchTab('C');
      toast('✨ Option C is ready!');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      console.error('Failed generating Option C', err);
      toast(`Failed to generate Option C: ${err.message}`, true);
    } finally {
      this.setRefactorLockState(false);
      this.updateRefactorProgress(false);
      if (genBtn) {
        genBtn.disabled = false;
        if (this.activeTab === 'C') {
          genBtn.textContent = `✨ ${t('refactor.regenerateOptionC') || 'Update Option C'}`;
        } else {
          genBtn.textContent = `✨ ${t('refactor.generateOptionC') || 'Generate Option C'}`;
        }
      }
      if (reperfectBtn) reperfectBtn.disabled = false;
      if (declineBtn) declineBtn.disabled = false;
      if (applyBtn) applyBtn.disabled = false;
      if (copyBtn) copyBtn.disabled = false;
      this.updateReperfectButtonState();
    }
  },

  formatProposal(cmd) {
    const previewPane = document.getElementById('refactor-proposal-preview-pane');
    if (!previewPane) return;
    if (typeof formatRichTextInEditor === 'function') {
      formatRichTextInEditor(previewPane, cmd);
      if (this.hasUserEditedTab && this.activeTab) {
        this.hasUserEditedTab[this.activeTab] = true;
      }
      const htmlContainer = document.getElementById('refactor-proposal-html');
      const html = htmlContainer ? htmlContainer.innerHTML : previewPane.innerHTML;
      if (this.activeTab === 'A') this.proposalA = html;
      else if (this.activeTab === 'B') this.proposalB = html;
      else if (this.activeTab === 'C') this.proposalC = html;
      else if (this.activeTab === 'original') this.originalHtml = html;
      this.updateReperfectButtonState();
      if (this.activeTab === 'original') {
        this.updateApplyButtonState();
      }
    }
  },

  async applyCurrentProposal() {
    let chosenHtml = '';
    const htmlContainer = document.getElementById('refactor-proposal-html');
    if (htmlContainer && htmlContainer.innerHTML) {
      chosenHtml = htmlContainer.innerHTML;
      if (this.activeTab === 'A') this.proposalA = chosenHtml;
      else if (this.activeTab === 'B') this.proposalB = chosenHtml;
      else if (this.activeTab === 'C') this.proposalC = chosenHtml;
      else if (this.activeTab === 'original') this.originalHtml = chosenHtml;
    } else {
      if (this.activeTab === 'A') chosenHtml = this.proposalA;
      else if (this.activeTab === 'B') chosenHtml = this.proposalB;
      else if (this.activeTab === 'C') chosenHtml = this.proposalC;
      else if (this.activeTab === 'original') chosenHtml = this.originalHtml || this.originalHtmlSnapshot;
    }

    if (this.activeTab === 'original') {
      const isModified = (chosenHtml || '').trim() !== (this.originalHtmlSnapshot || '').trim();
      if (!isModified) {
        toast(t('refactor.keptOriginal') || 'Kept original note.');
        this.closeProposalsModal();
        return;
      }
    }

    // Auto-save pre-refactor snapshot in .history/
    if (typeof currentNote !== 'undefined' && currentNote && currentNote.path && typeof StorageAPI !== 'undefined' && StorageAPI.saveSnapshot) {
      try {
        const preContent = this.originalHtmlSnapshot || (currentNote && currentNote.mainHTML) || '';
        if (preContent) {
          await StorageAPI.saveSnapshot(currentNote.path, preContent, 'pre-ai-refactor');
        }
      } catch (e) {}
    }

    if (!chosenHtml || !chosenHtml.trim()) {
      toast(t('refactor.noProposalSelected') || 'No proposal selected.', true);
      return;
    }

    if (this.activeNote?.path && typeof currentNote !== 'undefined' && currentNote?.path && this.activeNote.path !== currentNote.path) {
      toast('Active note changed since refactoring started. Please re-open the note to refactor.', true);
      this.closeProposalsModal();
      return;
    }

    const editor = document.getElementById('edit-textarea');
    if (editor) {
      this.lastAppliedSnapshot = {
        notePath: this.activeNote?.path || (typeof currentNote !== 'undefined' ? currentNote?.path : ''),
        html: editor.innerHTML,
        timestamp: Date.now()
      };

      if ((this.originalHtmlSnapshot && (this.originalHtmlSnapshot.includes('<img') || this.originalHtmlSnapshot.includes('NIMGTK') || this.originalHtmlSnapshot.includes('!['))) || /\[\s*IMAGE[_\s]\d+/i.test(chosenHtml)) {
        chosenHtml = restoreOriginalImagesToProposal(this.originalHtmlSnapshot, chosenHtml);
      }

      if (this.activeTab === 'original') {
        editor.innerHTML = sanitizeHTML(chosenHtml);
        editor.dispatchEvent(new Event('input', { bubbles: true }));

        if (typeof autoSaveNote === 'function') {
          autoSaveNote({ silent: false });
        } else if (typeof saveCurrentNote === 'function') {
          saveCurrentNote();
        }

        if (typeof syncPreview === 'function') {
          syncPreview();
        }

        toast(`🎉 ${t('refactor.originalAppliedWithEdits') || 'Original note applied with edits!'}`);
        this.closeProposalsModal();
        return;
      }

      // Convert decisions and todos into interactive DOM elements inside chosenHtml
      const safeChosenHtml = sanitizeHTML(chosenHtml);
      const parser = new DOMParser();
      const doc = parser.parseFromString(`<div>${safeChosenHtml}</div>`, 'text/html');
      const rootDiv = doc.body.firstElementChild || doc.body;

      // Process user-reviewed Decisions and Todos from current proposal tab
      let createdDecisionsCount = 0;
      let createdTodosCount = 0;

      const noteMajorTags = Array.isArray(this.activeNote?.major_topic_tags) ? this.activeNote.major_topic_tags : (typeof currentNote !== 'undefined' && Array.isArray(currentNote?.major_topic_tags) ? currentNote.major_topic_tags : []);
      const majorAttr = (typeof encodeTagListToStorage === 'function' && noteMajorTags.length) ? encodeTagListToStorage(noteMajorTags) : noteMajorTags.join(', ');
      const primaryTopic = noteMajorTags[0] || (this.topicMemories && this.topicMemories[0]?.majorTopic) || '';

      const decChecks = document.querySelectorAll('#refactor-actions-review-container .refactor-check-dec');
      decChecks.forEach(chk => {
        if (!chk.checked) return;
        const idx = chk.dataset.idx;
        const input = document.querySelector(`#refactor-actions-review-container .refactor-dec-input[data-idx="${idx}"]`);
        const decText = input ? (input.value || '').trim() : '';
        if (decText) {
          createdDecisionsCount++;
          const chipHtml = `<span class="note-decision-wrapper note-decision-draft" data-decision-status="active" data-decision-text="${escA(decText)}"${majorAttr ? ` data-decision-major="${escA(majorAttr)}"` : ''}${primaryTopic ? ` data-decision-topic="${escA(primaryTopic)}"` : ''} contenteditable="false"><strong class="pill-decision pill-decision-active" contenteditable="false">!decision:active</strong> <span class="note-decision-text" contenteditable="true">${escH(decText)}</span></span>`;

          // Check if an existing decision wrapper exists
          const existingWrapper = Array.from(rootDiv.querySelectorAll('.note-decision-wrapper')).find(w => {
            const t = (w.querySelector('.note-decision-text')?.textContent || w.getAttribute('data-decision-text') || '').trim();
            return t === decText || t.toLowerCase() === decText.toLowerCase();
          });

          if (existingWrapper) {
            existingWrapper.outerHTML = chipHtml;
          } else {
            // Find a matching <li> or <p> whose text matches or contains decText
            const allItems = Array.from(rootDiv.querySelectorAll('li, p'));
            const matchingItem = allItems.find(el => {
              const elText = el.textContent.trim();
              return elText === decText || (elText.length < decText.length + 40 && elText.includes(decText));
            });

            if (matchingItem) {
              matchingItem.innerHTML = chipHtml;
            } else {
              // Look for decisions section header
              const headers = Array.from(rootDiv.querySelectorAll('h2, h3, h4'));
              const decHeader = headers.find(h => /decisions|décisions|entscheidungen|decisiones/i.test(h.textContent));
              if (decHeader && decHeader.nextElementSibling && (decHeader.nextElementSibling.tagName === 'UL' || decHeader.nextElementSibling.tagName === 'OL')) {
                const li = doc.createElement('li');
                li.innerHTML = chipHtml;
                decHeader.nextElementSibling.appendChild(li);
              } else {
                const p = doc.createElement('p');
                p.innerHTML = chipHtml;
                rootDiv.appendChild(p);
              }
            }
          }
        }
      });

      const todoChecks = document.querySelectorAll('#refactor-actions-review-container .refactor-check-todo');
      todoChecks.forEach(chk => {
        if (!chk.checked) return;
        const idx = chk.dataset.idx;
        const titleInp = document.querySelector(`#refactor-actions-review-container .refactor-todo-title[data-idx="${idx}"]`);
        const impSel = document.querySelector(`#refactor-actions-review-container .refactor-todo-imp[data-idx="${idx}"]`);
        const urgSel = document.querySelector(`#refactor-actions-review-container .refactor-todo-urg[data-idx="${idx}"]`);

        const pickerContainerId = `refactor-todo-owner-picker-${this.activeTab}-${idx}`;
        const ownerVal = (typeof readCollaboratorPicker === 'function') ? readCollaboratorPicker(pickerContainerId) : '';
        const fallbackOwnerInp = document.querySelector(`#refactor-actions-review-container .refactor-todo-owner[data-idx="${idx}"]`);
        const ownerRaw = ownerVal || (fallbackOwnerInp ? fallbackOwnerInp.value : '') || 'me';

        const rawTitle = titleInp ? (titleInp.value || '').trim() : '';
        if (rawTitle) {
          createdTodosCount++;
          const ownerId = (typeof resolveColleagueId === 'function') ? (resolveColleagueId(ownerRaw, { allowCreate: false, allowMe: true }) || 'me') : ownerRaw;
          const ownerDisplayName = (typeof getColleagueLabelById === 'function') ? getColleagueLabelById(ownerId, ownerId === 'me' ? 'me' : ownerRaw) : (ownerId === 'me' ? 'me' : ownerRaw);
          const ownerBadgeLabel = ownerDisplayName ? (ownerDisplayName === 'me' ? '@me' : `@${ownerDisplayName.replace(/^@/, '')}`) : '';

          const imp = impSel ? impSel.value : 'Medium';
          const urg = urgSel ? urgSel.value : 'Medium';
          const title = formatTodoTitleWithMetadata(rawTitle, ownerDisplayName, urg);
          // Check if an existing open todo already matches by ID or clean title
          let matchedManifestTodo = null;
          if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
            const rawClean = (rawTitle || '').trim().toLowerCase();
            matchedManifestTodo = todosManifest.find(t =>
              t && t.priority !== 'Done' && (
                (t.title && t.title.trim().toLowerCase() === rawClean)
              )
            );
          }
          const todoId = matchedManifestTodo ? matchedManifestTodo.id : `td_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

          const impClass = imp.toLowerCase();
          const urgClass = urg.toLowerCase();

          const todoChipHtml = `<span class="note-todo" data-todo-id="${escA(todoId)}" data-importance="${escA(imp)}" data-urgency="${escA(urg)}" data-owner="${escA(ownerDisplayName)}" data-owner-id="${escA(ownerId)}" data-todo-priority="${escA(imp)}" contenteditable="false">` +
            `<span class="note-todo-badge imp-${escA(impClass)}" contenteditable="false" title="Importance: ${escA(imp)}">⚡ ${escH(imp)}</span> ` +
            `<span class="note-todo-badge urg-${escA(urgClass)}" contenteditable="false" title="Urgency: ${escA(urg)}">⏳ ${escH(urg)}</span> ` +
            (ownerBadgeLabel ? `<span class="note-todo-badge owner-tag inline-reassign-owner" contenteditable="false" title="${escA(t('todo.reassignColleagueTooltip') || 'Click to reassign colleague')}">👤 ${escH(ownerBadgeLabel)}</span> ` : '') +
            `<span class="note-todo-text" contenteditable="true">${escH(title)}</span>` +
            `</span>`;

          // Check if an existing todo element exists with matching ID or text
          const existingTodo = Array.from(rootDiv.querySelectorAll('.note-todo')).find(td => {
            const t = (typeof getTodoMarkerTitleText === 'function') ? getTodoMarkerTitleText(td) : (td.querySelector('.note-todo-text')?.textContent || td.textContent || '').trim();
            return t === title || t.toLowerCase() === title.toLowerCase();
          });

          if (existingTodo) {
            existingTodo.outerHTML = todoChipHtml;
          } else {
            // Find a matching <li> or <p> whose text matches or contains title / owner
            const allItems = Array.from(rootDiv.querySelectorAll('li, p'));
            const matchingItem = allItems.find(el => {
              if (el.querySelector('.note-decision-wrapper')) return false;
              const elText = el.textContent.trim();
              return elText === title || elText.includes(title) || (ownerDisplayName && elText.includes(`@${ownerDisplayName}`) && elText.includes(title.slice(0, 15)));
            });

            if (matchingItem) {
              matchingItem.innerHTML = todoChipHtml;
            } else {
              // Look for Next Steps / Action Items section header
              const headers = Array.from(rootDiv.querySelectorAll('h2, h3, h4'));
              const actionHeader = headers.find(h => /next steps|action items|actions|prochaines étapes|nächste schritte|aufgaben/i.test(h.textContent));
              if (actionHeader && actionHeader.nextElementSibling && (actionHeader.nextElementSibling.tagName === 'UL' || actionHeader.nextElementSibling.tagName === 'OL')) {
                const li = doc.createElement('li');
                li.innerHTML = todoChipHtml;
                actionHeader.nextElementSibling.appendChild(li);
              } else {
                const p = doc.createElement('p');
                p.innerHTML = todoChipHtml;
                rootDiv.appendChild(p);
              }
            }
          }

          if (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) {
            if (matchedManifestTodo) {
              matchedManifestTodo.importance = imp;
              matchedManifestTodo.priority = imp;
              matchedManifestTodo.urgency = urg;
              matchedManifestTodo.owner = ownerDisplayName || matchedManifestTodo.owner || 'me';
              matchedManifestTodo.ownerId = ownerId || matchedManifestTodo.ownerId || 'me';
              matchedManifestTodo.modified = new Date().toISOString().split('T')[0];
              if (typeof saveTodosManifest === 'function') {
                saveTodosManifest();
              }
            } else if (!todosManifest.some(t => t.id === todoId)) {
              todosManifest.push({
                id: todoId,
                title: title,
                owner: ownerDisplayName || 'me',
                ownerId: ownerId || 'me',
                importance: imp,
                urgency: urg,
                priority: imp,
                status: 'Pending',
                date: new Date().toISOString().split('T')[0],
                noteId: this.activeNote?.id || ''
              });
              if (typeof saveTodosManifest === 'function') {
                saveTodosManifest();
              }
            }
          }
        }
      });

      // Unroll any lingering uncertainty spans before saving so note stays clean
      chosenHtml = rootDiv.innerHTML.replace(/<span class="inline-uncertain-text"[^>]*>(.*?)<\/span>/gi, '$1');

      editor.innerHTML = sanitizeHTML(chosenHtml);
      editor.dispatchEvent(new Event('input', { bubbles: true }));

      // Populate meeting summary in the respective field directly from the perfect note agent
      const chosenSummary = (this.activeTab === 'A' ? this.meetingSummaryA : this.activeTab === 'B' ? this.meetingSummaryB : this.activeTab === 'C' ? this.meetingSummaryC : this.meetingSummary) || this.meetingSummary;
      if (chosenSummary) {
        if (typeof writeSummaryMetadataHTML === 'function') {
          writeSummaryMetadataHTML(chosenSummary);
        } else {
          const summaryEl = document.getElementById('edit-summary');
          if (summaryEl) {
            summaryEl.innerHTML = sanitizeHTML(chosenSummary);
            summaryEl.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
        if (this.activeNote) {
          this.activeNote.summary = chosenSummary;
        }
        if (typeof currentNote !== 'undefined' && currentNote) {
          currentNote.summary = chosenSummary;
        }
        const notePath = this.activeNote?.path || (typeof currentNote !== 'undefined' && currentNote?.path) || '';
        if (typeof DailyReviewController !== 'undefined' && typeof DailyReviewController.updateNoteSummaryBadge === 'function') {
          DailyReviewController.updateNoteSummaryBadge(notePath, chosenSummary);
        }
      }

      if (typeof autoSaveNote === 'function') {
        autoSaveNote({ silent: false });
      } else if (typeof saveCurrentNote === 'function') {
        saveCurrentNote();
      }

      if (typeof syncPreview === 'function') {
        syncPreview();
      }

      // Commit Workstream & Tag changes if accepted by the user
      await this.commitWorkstreamAndTagChanges(this.activeNote, this);

      // Commit Workstream Memory updates to disk upon apply
      const majorTags = Array.isArray(this.activeNote?.major_topic_tags) ? this.activeNote.major_topic_tags : [];
      for (const mt of majorTags) {
        if (typeof saveMajorTopicMemory === 'function') {
          await saveMajorTopicMemory(mt, {
            status: 'active',
            lastNoteId: this.activeNote?.id || '',
            lastNoteTitle: this.activeNote?.title || ''
          });
        }
      }

      // Remove the proposal entry and update badges so "Ready" tag is removed
      const notePath = this.activeNote?.path || (typeof currentNote !== 'undefined' && currentNote?.path) || '';
      if (typeof DailyReviewController !== 'undefined') {
        if (DailyReviewController.noteProposals && notePath) {
          delete DailyReviewController.noteProposals[notePath];
        }
        if (typeof DailyReviewController.renderStep3ListBadges === 'function') {
          DailyReviewController.renderStep3ListBadges();
        }
      }

      toast(`🎉 ${(typeof t === 'function' ? t('refactor.successToast') : null) || 'Note successfully refactored!'}${createdDecisionsCount > 0 || createdTodosCount > 0 ? ` (Created ${createdDecisionsCount} decisions, ${createdTodosCount} action items)` : ''}`);
    }

    this.closeProposalsModal();
  },

  revertLastRefactor() {
    if (!this.lastAppliedSnapshot || !this.lastAppliedSnapshot.html) {
      toast(t('refactor.noSnapshotFound') || 'No previous snapshot found to revert.', true);
      return;
    }

    if (this.lastAppliedSnapshot.notePath && typeof currentNote !== 'undefined' && currentNote?.path && this.lastAppliedSnapshot.notePath !== currentNote.path) {
      toast('Cannot revert: snapshot belongs to a different note.', true);
      return;
    }

    const editor = document.getElementById('edit-textarea');
    if (editor) {
      editor.innerHTML = this.lastAppliedSnapshot.html;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
      if (typeof autoSaveNote === 'function') autoSaveNote({ silent: false });
      if (typeof syncPreview === 'function') syncPreview();
      toast(t('refactor.revertedToast') || 'Reverted to previous version before refactoring.');
    }
  }
};

window.RefactorModalController = RefactorModalController;

async function refactorCurrentNoteWithLLM() {
  await RefactorModalController.startRefactor(currentNote);
}
window.refactorCurrentNoteWithLLM = refactorCurrentNoteWithLLM;
window._realRefactorCurrentNoteWithLLM = refactorCurrentNoteWithLLM;
