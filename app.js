(() => {
  const QUESTION_DURATION_SEC = 60;
  const VISIBLE_COUNTDOWN_SEC = 10;

  const rawExamSets = Array.isArray(window.EXAM_SETS) ? window.EXAM_SETS : [];
  const examSets = rawExamSets.length > 0
    ? rawExamSets
    : (Array.isArray(window.EXAM_QUESTIONS) && window.EXAM_QUESTIONS.length > 0
        ? [{
            id: 'default',
            title: 'BİLSEM Hazırlık Sınavı',
            level: 'Karma',
            description: `${window.EXAM_QUESTIONS.length} Soru`,
            folder: 'default',
            optionCount: 3,
            questions: window.EXAM_QUESTIONS,
          }]
        : []);

  // Header controls
  const headerLevelPillEl = document.getElementById('headerLevelPill');
  const headerExamNameEl = document.getElementById('headerExamName');
  const backToMenuBtn = document.getElementById('backToMenuBtn');

  // Screens
  const startScreen = document.getElementById('startScreen');
  const quizScreen = document.getElementById('quizScreen');
  const resultsScreen = document.getElementById('resultsScreen');

  // Start controls
  const examCountBadgeEl = document.getElementById('examCountBadge');
  const levelFiltersEl = document.getElementById('levelFilters');
  const examGridEl = document.getElementById('examGrid');
  const startSubtitleEl = document.getElementById('startSubtitle');
  const startBtn = document.getElementById('startBtn');
  const soundToggle = document.getElementById('soundToggle');
  const autoAdvanceToggle = document.getElementById('autoAdvanceToggle');
  const totalQInfo = document.getElementById('totalQInfo');

  // Quiz controls
  const qCounterEl = document.getElementById('qCounter');
  const answeredCounterEl = document.getElementById('answeredCounter');
  const progressFillEl = document.getElementById('progressFill');
  const timerCalmEl = document.getElementById('timerCalm');
  const timerUrgentEl = document.getElementById('timerUrgent');
  const timerUrgentNumEl = document.getElementById('timerUrgentNum');
  const qNumBadgeEl = document.getElementById('qNumBadge');
  const qTitleEl = document.getElementById('qTitle');
  const promptStageEl = document.getElementById('promptStage');
  const promptImgEl = document.getElementById('promptImg');
  const optionsGridEl = document.getElementById('optionsGrid');
  const kbdHintEl = document.getElementById('kbdHint');
  const nextBtn = document.getElementById('nextBtn');
  const finishEarlyBtn = document.getElementById('finishEarlyBtn');
  const timeoutToastEl = document.getElementById('timeoutToast');

  // Results controls
  const resCorrectEl = document.getElementById('resCorrect');
  const resWrongEl = document.getElementById('resWrong');
  const resBlankEl = document.getElementById('resBlank');
  const resRateEl = document.getElementById('resRate');
  const resultsSubtitleEl = document.getElementById('resultsSubtitle');
  const restartBtn = document.getElementById('restartBtn');
  const retryWrongBtn = document.getElementById('retryWrongBtn');
  const chooseOtherBtn = document.getElementById('chooseOtherBtn');
  const filterTabsEl = document.getElementById('filterTabs');
  const reviewGridEl = document.getElementById('reviewGrid');

  // Modal controls
  const reviewModalEl = document.getElementById('reviewModal');
  const modalCloseBtn = document.getElementById('modalCloseBtn');
  const modalTitleEl = document.getElementById('modalTitle');
  const modalStatusEl = document.getElementById('modalStatus');
  const modalPromptStageEl = document.getElementById('modalPromptStage');
  const modalPromptImgEl = document.getElementById('modalPromptImg');
  const modalOptionsEl = document.getElementById('modalOptions');

  // State
  let activeLevelFilter = 'all';
  let selectedExamId = examSets.length > 0 ? examSets[0].id : null;
  let currentExam = examSets.length > 0 ? examSets[0] : null;
  let activeQuestions = [];
  let currentIndex = 0;
  let userAnswers = {}; // questionId -> 'A' | 'B' | 'C' | 'D' | 'E' | null
  let selectedOption = null;
  let deadlineMs = 0;
  let lastShownSecond = null;
  let timerInterval = null;
  let transitionTimeout = null;
  let isTransitioning = false;
  let examStartTimeMs = 0;
  let currentFilter = 'all';
  let audioCtx = null;

  function getLevelClass(level) {
    const normalized = String(level || '').toLowerCase();
    if (normalized === 'orta') return 'level-orta';
    if (normalized === 'zor') return 'level-zor';
    if (normalized === 'karma') return 'level-karma';
    return '';
  }

  function getFilteredExams() {
    if (activeLevelFilter === 'all') return examSets;
    return examSets.filter((exam) => exam.level === activeLevelFilter);
  }

  function getSelectedExam() {
    return examSets.find((exam) => exam.id === selectedExamId) || null;
  }

  function getOptionLetters(q) {
    if (!q || !q.options) return ['A', 'B', 'C'];
    return Object.keys(q.options);
  }

  function updateHeaderState(screenName) {
    const exam = screenName === 'start' ? getSelectedExam() : currentExam;

    if (headerLevelPillEl) {
      headerLevelPillEl.className = 'level-pill';
      if (screenName === 'start' && activeLevelFilter === 'all' && !exam) {
        headerLevelPillEl.textContent = 'Tüm Seviyeler';
      } else if (exam) {
        headerLevelPillEl.textContent = exam.level;
        const lvlClass = getLevelClass(exam.level);
        if (lvlClass) headerLevelPillEl.classList.add(lvlClass);
      } else {
        headerLevelPillEl.textContent = 'Tüm Seviyeler';
      }
    }

    if (headerExamNameEl) {
      if (screenName !== 'start' && exam) {
        headerExamNameEl.textContent = exam.title;
        headerExamNameEl.classList.remove('hidden');
      } else {
        headerExamNameEl.textContent = '';
        headerExamNameEl.classList.add('hidden');
      }
    }

    if (backToMenuBtn) {
      backToMenuBtn.classList.toggle('hidden', screenName === 'start');
    }
  }

  function renderExamSelector() {
    const filtered = getFilteredExams();

    if (examCountBadgeEl) {
      examCountBadgeEl.textContent = String(filtered.length);
    }

    if (filtered.length > 0 && !filtered.some((exam) => exam.id === selectedExamId)) {
      selectedExamId = filtered[0].id;
    } else if (filtered.length === 0) {
      selectedExamId = null;
    }

    if (examGridEl) {
      examGridEl.innerHTML = '';

      if (filtered.length === 0) {
        const emptyMsg = document.createElement('div');
        emptyMsg.className = 'exam-meta';
        emptyMsg.textContent = 'Bu seviyede kitapçık bulunamadı.';
        examGridEl.appendChild(emptyMsg);
      } else {
        filtered.forEach((exam) => {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'exam-card';
          if (exam.id === selectedExamId) {
            card.classList.add('selected');
          }
          card.dataset.examId = exam.id;

          const top = document.createElement('div');
          top.className = 'exam-card-top';

          const levelTag = document.createElement('span');
          const lvlClass = getLevelClass(exam.level);
          levelTag.className = `exam-level-tag${lvlClass ? ` ${lvlClass}` : ''}`;
          levelTag.textContent = exam.level;
          top.appendChild(levelTag);

          const folderTag = document.createElement('span');
          folderTag.className = 'exam-folder-tag';
          folderTag.textContent = exam.folder || exam.id;
          top.appendChild(folderTag);

          const titleEl = document.createElement('div');
          titleEl.className = 'exam-title';
          titleEl.textContent = exam.title;

          const metaEl = document.createElement('div');
          metaEl.className = 'exam-meta';
          metaEl.textContent = exam.description || `${exam.questions.length} Soru`;

          card.appendChild(top);
          card.appendChild(titleEl);
          card.appendChild(metaEl);

          card.addEventListener('click', () => {
            selectedExamId = exam.id;
            renderExamSelector();
          });

          examGridEl.appendChild(card);
        });
      }
    }

    const selected = getSelectedExam();
    if (totalQInfo) {
      totalQInfo.textContent = selected ? String(selected.questions.length) : '0';
    }
    if (startBtn) {
      startBtn.disabled = !selected || selected.questions.length === 0;
    }
    if (startSubtitleEl && selected) {
      startSubtitleEl.textContent = `Seçili kitapçık: ${selected.title} (${selected.description || `${selected.questions.length} Soru`})`;
    }
    updateHeaderState('start');
  }

  function playBeep(urgent = false) {
    if (!soundToggle || !soundToggle.checked) return;
    try {
      if (!audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        audioCtx = new AudioCtx();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = urgent ? 880 : 620;
      gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.11);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.12);
    } catch (_) {
      // Ignore audio errors if blocked by browser policy
    }
  }

  function clearTimers() {
    if (timerInterval !== null) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (transitionTimeout !== null) {
      clearTimeout(transitionTimeout);
      transitionTimeout = null;
    }
  }

  function showScreen(screen) {
    startScreen.classList.add('hidden');
    quizScreen.classList.add('hidden');
    resultsScreen.classList.add('hidden');
    screen.classList.remove('hidden');

    if (screen === startScreen) updateHeaderState('start');
    else if (screen === quizScreen) updateHeaderState('quiz');
    else if (screen === resultsScreen) updateHeaderState('results');
  }

  function goToStartScreen() {
    clearTimers();
    isTransitioning = false;
    timeoutToastEl.classList.add('hidden');
    closeModal();
    renderExamSelector();
    showScreen(startScreen);
  }

  function startExam(exam, questionList) {
    if (!exam || !Array.isArray(questionList) || questionList.length === 0) return;
    clearTimers();
    currentExam = exam;
    activeQuestions = questionList.slice();
    currentIndex = 0;
    userAnswers = {};
    isTransitioning = false;
    examStartTimeMs = Date.now();
    showScreen(quizScreen);
    renderCurrentQuestion();
  }

  function configureOptionsGridLayout(gridEl, q, letters) {
    gridEl.className = 'options-grid';
    if (letters.length === 4) {
      gridEl.classList.add('cols-4');
    } else if (letters.length >= 5) {
      gridEl.classList.add('cols-5');
    }
    if (q.verticalOptions) {
      gridEl.classList.add('vertical-options');
    }
  }

  function checkWideOptionImage(img, gridEl) {
    const evaluate = () => {
      if (img.naturalHeight > 0 && img.naturalWidth >= 200 && img.naturalWidth / img.naturalHeight >= 2.2) {
        gridEl.classList.add('vertical-options');
      }
    };
    if (img.complete) {
      evaluate();
    } else {
      img.addEventListener('load', evaluate, { once: true });
    }
  }

  function updateKeyboardHint(letters) {
    if (!kbdHintEl) return;
    const letterHint = letters.join(' / ');
    const numHint = letters.map((_, idx) => idx + 1).join(' / ');
    kbdHintEl.textContent = `Kısayol: ${letterHint} veya ${numHint} • Enter ile geç`;
  }

  function renderCurrentQuestion() {
    clearTimers();
    isTransitioning = false;
    timeoutToastEl.classList.add('hidden');

    const q = activeQuestions[currentIndex];
    const letters = getOptionLetters(q);
    selectedOption = null;

    // Header & progress
    const total = activeQuestions.length;
    const answeredCount = Object.values(userAnswers).filter((v) => v !== null).length;
    qCounterEl.textContent = `Soru ${currentIndex + 1} / ${total}`;
    answeredCounterEl.textContent = `Cevaplanan: ${answeredCount}`;
    progressFillEl.style.width = `${((currentIndex + 1) / total) * 100}%`;

    // Question stem
    qNumBadgeEl.textContent = String(q.id);
    qTitleEl.textContent = q.text;

    if (q.promptImage) {
      promptImgEl.src = q.promptImage;
      promptImgEl.alt = `Soru ${q.id} görseli`;
      promptStageEl.classList.remove('hidden');
    } else {
      promptImgEl.removeAttribute('src');
      promptStageEl.classList.add('hidden');
    }

    // Options
    optionsGridEl.innerHTML = '';
    configureOptionsGridLayout(optionsGridEl, q, letters);

    letters.forEach((letter) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-card';
      btn.dataset.option = letter;

      const badge = document.createElement('span');
      badge.className = 'option-letter';
      badge.textContent = letter;
      btn.appendChild(badge);

      if (q.optionType === 'image') {
        const img = document.createElement('img');
        img.className = 'option-img';
        img.src = q.options[letter];
        img.alt = `Seçenek ${letter}`;
        checkWideOptionImage(img, optionsGridEl);
        btn.appendChild(img);
      } else {
        const val = document.createElement('span');
        val.className = 'option-text-val';
        val.textContent = q.options[letter];
        btn.appendChild(val);
      }

      btn.addEventListener('click', () => handleSelectOption(letter));
      optionsGridEl.appendChild(btn);
    });

    updateKeyboardHint(letters);
    updateNextButtonLabel();
    startQuestionTimer();
  }

  function updateNextButtonLabel() {
    const isLast = currentIndex === activeQuestions.length - 1;
    if (selectedOption) {
      nextBtn.textContent = isLast ? 'Sınavı Tamamla ✓' : 'Sonraki Soru →';
      nextBtn.classList.remove('btn-secondary');
      nextBtn.classList.add('btn-primary');
    } else {
      nextBtn.textContent = isLast ? 'Boş Bırak ve Bitir' : 'Soruyu Atla →';
      nextBtn.classList.remove('btn-primary');
      nextBtn.classList.add('btn-secondary');
    }
  }

  function handleSelectOption(letter) {
    if (isTransitioning) return;
    const q = activeQuestions[currentIndex];
    if (!q || !q.options || !(letter in q.options)) return;

    selectedOption = letter;

    const cards = optionsGridEl.querySelectorAll('.option-card');
    cards.forEach((card) => {
      card.classList.toggle('selected', card.dataset.option === letter);
    });
    updateNextButtonLabel();

    if (autoAdvanceToggle && autoAdvanceToggle.checked) {
      isTransitioning = true;
      clearTimers();
      transitionTimeout = setTimeout(() => {
        commitAndAdvance(false);
      }, 280);
    }
  }

  function startQuestionTimer() {
    deadlineMs = Date.now() + QUESTION_DURATION_SEC * 1000;
    lastShownSecond = null;

    // Reset timer UI: during 60..11s show calm indicator (do not show numeric countdown yet)
    timerCalmEl.classList.remove('hidden');
    timerUrgentEl.classList.add('hidden');
    timerUrgentEl.classList.remove('critical');

    const tick = () => {
      const remainingMs = deadlineMs - Date.now();
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000));

      if (remainingSec <= VISIBLE_COUNTDOWN_SEC && remainingSec > 0) {
        timerCalmEl.classList.add('hidden');
        timerUrgentEl.classList.remove('hidden');
        timerUrgentEl.classList.toggle('critical', remainingSec <= 5);

        if (lastShownSecond !== remainingSec) {
          lastShownSecond = remainingSec;
          timerUrgentNumEl.textContent = String(remainingSec);
          playBeep(remainingSec <= 3);
        }
      } else if (remainingSec > VISIBLE_COUNTDOWN_SEC) {
        timerCalmEl.classList.remove('hidden');
        timerUrgentEl.classList.add('hidden');
      }

      if (remainingSec <= 0) {
        clearTimers();
        handleTimeExpired();
      }
    };

    tick();
    timerInterval = setInterval(tick, 150);
  }

  function handleTimeExpired() {
    if (isTransitioning) return;
    isTransitioning = true;

    if (selectedOption === null) {
      timeoutToastEl.textContent = 'Süre doldu! Soru cevaplanmadığı için otomatik geçiliyor...';
      timeoutToastEl.classList.remove('hidden');
      transitionTimeout = setTimeout(() => {
        timeoutToastEl.classList.add('hidden');
        commitAndAdvance(true);
      }, 750);
    } else {
      commitAndAdvance(false);
    }
  }

  function commitAndAdvance(wasTimeoutBlank) {
    clearTimers();
    const q = activeQuestions[currentIndex];
    userAnswers[q.id] = wasTimeoutBlank ? null : selectedOption;

    if (currentIndex + 1 < activeQuestions.length) {
      currentIndex += 1;
      renderCurrentQuestion();
    } else {
      finishExam();
    }
  }

  function finishExam() {
    clearTimers();
    isTransitioning = false;
    timeoutToastEl.classList.add('hidden');

    // Fill any unvisited questions (e.g., if user clicked "Sınavı Bitir" early) as null
    activeQuestions.forEach((q) => {
      if (!(q.id in userAnswers)) {
        userAnswers[q.id] = null;
      }
    });

    const elapsedSec = Math.max(1, Math.round((Date.now() - examStartTimeMs) / 1000));
    const mins = Math.floor(elapsedSec / 60);
    const secs = elapsedSec % 60;

    let correct = 0;
    let wrong = 0;
    let blank = 0;

    activeQuestions.forEach((q) => {
      const ans = userAnswers[q.id];
      if (ans === null) blank += 1;
      else if (ans === q.answer) correct += 1;
      else wrong += 1;
    });

    const total = activeQuestions.length;
    const rate = total > 0 ? Math.round((correct / total) * 100) : 0;

    resCorrectEl.textContent = `${correct} / ${total}`;
    resWrongEl.textContent = String(wrong);
    resBlankEl.textContent = String(blank);
    resRateEl.textContent = `%${rate}`;
    const examTitlePrefix = currentExam ? `${currentExam.title} • ` : '';
    resultsSubtitleEl.textContent = `${examTitlePrefix}Toplam ${total} soru değerlendirildi • Süre: ${mins} dk ${secs} sn`;

    const wrongOrBlank = activeQuestions.filter((q) => userAnswers[q.id] !== q.answer);
    if (wrongOrBlank.length > 0) {
      retryWrongBtn.classList.remove('hidden');
      retryWrongBtn.textContent = `Yanlış ve Boşları Tekrar Çöz (${wrongOrBlank.length})`;
    } else {
      retryWrongBtn.classList.add('hidden');
    }

    currentFilter = 'all';
    updateFilterTabs(total, correct, wrong, blank);
    renderReviewGrid();
    showScreen(resultsScreen);
  }

  function updateFilterTabs(total, correct, wrong, blank) {
    const labels = {
      all: `Tümü (${total})`,
      correct: `Doğru (${correct})`,
      wrong: `Yanlış (${wrong})`,
      blank: `Boş (${blank})`,
    };
    filterTabsEl.querySelectorAll('.filter-btn').forEach((btn) => {
      const key = btn.dataset.filter;
      btn.textContent = labels[key] || btn.textContent;
      btn.classList.toggle('active', key === currentFilter);
    });
  }

  function renderReviewGrid() {
    reviewGridEl.innerHTML = '';
    activeQuestions.forEach((q) => {
      const ans = userAnswers[q.id];
      const status = ans === null ? 'blank' : ans === q.answer ? 'correct' : 'wrong';

      if (currentFilter !== 'all' && currentFilter !== status) return;

      const item = document.createElement('button');
      item.type = 'button';
      item.className = `review-item status-${status}`;

      const statusText = status === 'correct' ? 'Doğru' : status === 'wrong' ? 'Yanlış' : 'Boş';
      const givenText = ans === null ? 'Boş' : ans;

      item.innerHTML = `
        <div class="review-top">
          <span>Soru ${q.id}</span>
          <span class="review-badge">${statusText}</span>
        </div>
        <div class="review-answers">
          Cevabın: <strong>${givenText}</strong> &bull; Doğru: <strong>${q.answer}</strong>
        </div>
      `;
      item.addEventListener('click', () => openReviewModal(q, ans));
      reviewGridEl.appendChild(item);
    });
  }

  function openReviewModal(q, ans) {
    const letters = getOptionLetters(q);

    modalTitleEl.textContent = `Soru ${q.id}: ${q.text}`;
    if (ans === null) {
      modalStatusEl.textContent = `Cevaplanmadı (Boş) • Doğru Cevap: ${q.answer}`;
    } else if (ans === q.answer) {
      modalStatusEl.textContent = `Doğru Cevapladın (${ans})`;
    } else {
      modalStatusEl.textContent = `Senin Cevabın: ${ans} • Doğru Cevap: ${q.answer}`;
    }

    if (q.promptImage) {
      modalPromptImgEl.src = q.promptImage;
      modalPromptImgEl.alt = `Soru ${q.id} görseli`;
      modalPromptStageEl.classList.remove('hidden');
    } else {
      modalPromptImgEl.removeAttribute('src');
      modalPromptStageEl.classList.add('hidden');
    }

    modalOptionsEl.innerHTML = '';
    configureOptionsGridLayout(modalOptionsEl, q, letters);

    letters.forEach((letter) => {
      const card = document.createElement('div');
      card.className = 'option-card';
      card.style.cursor = 'default';
      if (letter === q.answer) {
        card.classList.add('review-correct');
      } else if (letter === ans && ans !== q.answer) {
        card.classList.add('review-wrong');
      }

      const badge = document.createElement('span');
      badge.className = 'option-letter';
      badge.textContent = letter;
      card.appendChild(badge);

      if (q.optionType === 'image') {
        const img = document.createElement('img');
        img.className = 'option-img';
        img.src = q.options[letter];
        img.alt = `Seçenek ${letter}`;
        checkWideOptionImage(img, modalOptionsEl);
        card.appendChild(img);
      } else {
        const val = document.createElement('span');
        val.className = 'option-text-val';
        val.textContent = q.options[letter];
        card.appendChild(val);
      }

      modalOptionsEl.appendChild(card);
    });

    reviewModalEl.classList.remove('hidden');
  }

  function closeModal() {
    reviewModalEl.classList.add('hidden');
  }

  // Event listeners
  if (levelFiltersEl) {
    levelFiltersEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-btn');
      if (!btn) return;
      activeLevelFilter = btn.dataset.level || 'all';
      levelFiltersEl.querySelectorAll('.filter-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderExamSelector();
    });
  }

  if (backToMenuBtn) {
    backToMenuBtn.addEventListener('click', () => {
      if (!quizScreen.classList.contains('hidden')) {
        if (!confirm('Devam eden sınavdan çıkıp kitapçık seçimine dönmek istiyor musunuz?')) {
          return;
        }
      }
      goToStartScreen();
    });
  }

  if (chooseOtherBtn) {
    chooseOtherBtn.addEventListener('click', goToStartScreen);
  }

  startBtn.addEventListener('click', () => {
    const selected = getSelectedExam();
    if (selected) {
      startExam(selected, selected.questions);
    }
  });

  nextBtn.addEventListener('click', () => {
    if (isTransitioning) return;
    commitAndAdvance(false);
  });

  finishEarlyBtn.addEventListener('click', () => {
    const remaining = activeQuestions.length - currentIndex;
    if (confirm(`Henüz ${remaining} soru kaldı. Sınavı şimdi bitirip sonucu hesaplamak istiyor musunuz?`)) {
      if (selectedOption !== null) {
        userAnswers[activeQuestions[currentIndex].id] = selectedOption;
      }
      finishExam();
    }
  });

  restartBtn.addEventListener('click', () => {
    if (currentExam) {
      startExam(currentExam, currentExam.questions);
    }
  });

  retryWrongBtn.addEventListener('click', () => {
    const subset = activeQuestions.filter((q) => userAnswers[q.id] !== q.answer);
    if (subset.length > 0 && currentExam) {
      startExam(currentExam, subset);
    }
  });

  filterTabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-btn');
    if (!btn) return;
    currentFilter = btn.dataset.filter;
    filterTabsEl.querySelectorAll('.filter-btn').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    renderReviewGrid();
  });

  modalCloseBtn.addEventListener('click', closeModal);
  reviewModalEl.addEventListener('click', (e) => {
    if (e.target === reviewModalEl) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (!reviewModalEl.classList.contains('hidden')) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    if (quizScreen.classList.contains('hidden') || isTransitioning) return;

    const q = activeQuestions[currentIndex];
    const letters = getOptionLetters(q);
    const k = e.key.toUpperCase();

    if (letters.includes(k)) {
      handleSelectOption(k);
    } else if (/^[1-5]$/.test(e.key)) {
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < letters.length) {
        handleSelectOption(letters[idx]);
      }
    } else if (e.key === 'Enter' || e.key === 'ArrowRight') {
      e.preventDefault();
      commitAndAdvance(false);
    }
  });

  // Initial render
  renderExamSelector();
})();
