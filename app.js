(() => {
  const QUESTION_DURATION_SEC = 60;
  const VISIBLE_COUNTDOWN_SEC = 10;

  const allQuestions = Array.isArray(window.EXAM_QUESTIONS) ? window.EXAM_QUESTIONS : [];

  // Screens
  const startScreen = document.getElementById('startScreen');
  const quizScreen = document.getElementById('quizScreen');
  const resultsScreen = document.getElementById('resultsScreen');

  // Start controls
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
  let activeQuestions = [];
  let currentIndex = 0;
  let userAnswers = {}; // questionId -> 'A' | 'B' | 'C' | null
  let selectedOption = null;
  let deadlineMs = 0;
  let lastShownSecond = null;
  let timerInterval = null;
  let transitionTimeout = null;
  let isTransitioning = false;
  let examStartTimeMs = 0;
  let currentFilter = 'all';
  let audioCtx = null;

  if (totalQInfo) {
    totalQInfo.textContent = String(allQuestions.length);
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
  }

  function startExam(questionList) {
    clearTimers();
    activeQuestions = questionList.slice();
    currentIndex = 0;
    userAnswers = {};
    isTransitioning = false;
    examStartTimeMs = Date.now();
    showScreen(quizScreen);
    renderCurrentQuestion();
  }

  function renderCurrentQuestion() {
    clearTimers();
    isTransitioning = false;
    timeoutToastEl.classList.add('hidden');

    const q = activeQuestions[currentIndex];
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
    ['A', 'B', 'C'].forEach((letter) => {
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
    resultsSubtitleEl.textContent = `Toplam ${total} soru değerlendirildi • Süre: ${mins} dk ${secs} sn`;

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
      modalPromptStageEl.classList.remove('hidden');
    } else {
      modalPromptImgEl.removeAttribute('src');
      modalPromptStageEl.classList.add('hidden');
    }

    modalOptionsEl.innerHTML = '';
    ['A', 'B', 'C'].forEach((letter) => {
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
  startBtn.addEventListener('click', () => startExam(allQuestions));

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

  restartBtn.addEventListener('click', () => startExam(allQuestions));

  retryWrongBtn.addEventListener('click', () => {
    const subset = activeQuestions.filter((q) => userAnswers[q.id] !== q.answer);
    if (subset.length > 0) {
      startExam(subset);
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

    const k = e.key.toUpperCase();
    if (k === 'A' || k === '1') handleSelectOption('A');
    else if (k === 'B' || k === '2') handleSelectOption('B');
    else if (k === 'C' || k === '3') handleSelectOption('C');
    else if (e.key === 'Enter' || e.key === 'ArrowRight') {
      e.preventDefault();
      commitAndAdvance(false);
    }
  });
})();
