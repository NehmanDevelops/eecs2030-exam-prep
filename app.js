// State
let mode = null, questions = [], currentQ = 0, selected = null, showAnswer = false, score = 0, answered = 0, saUserAnswer = "", finished = false;
// New state for features
let redoSet = new Set();        // indices of questions marked for redo
let answeredMap = {};           // index -> { correct: bool } tracking per-question results
let showRedoModal = false;      // whether to show the redo prompt modal
let inRedoMode = false;         // currently reviewing redo questions
let redoQueue = [];             // list of question indices to redo
let redoQueueIdx = 0;           // current position in redo queue

const app = document.getElementById("app");

function shuffleArray(arr) {
  const s = [...arr]; for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; } return s;
}

function isSMQMode() { return mode === "smq" || mode === "smq1" || mode === "smq2" || mode === "smq3"; }
function isMCQLike() { return mode === "mcq" || mode === "pred_mcq" || isSMQMode(); }
function isSALike() { return mode === "sa" || mode === "pred_sa" || mode === "final_sa" || mode === "recursion_trace" || mode === "learn_recursion" || mode === "sample1_sa"; }

const modeMap = { mcq: () => MCQ_QUESTIONS, sa: () => SHORT_ANSWER_QUESTIONS, smq: () => SMQ_QUESTIONS, smq1: () => SMQ1_QUESTIONS, smq2: () => SMQ2_QUESTIONS, smq3: () => SMQ3_QUESTIONS, pred_mcq: () => PREDICTED_MCQ, pred_sa: () => PREDICTED_SA, output_mcq: () => OUTPUT_MCQ_QUESTIONS, final_mcq: () => FINAL_EXAM_MCQ, final_sa: () => FINAL_EXAM_SA, recursion_trace: () => RECURSION_TRACING_QUESTIONS, pred_recursion: () => PREDICTED_RECURSION, learn_recursion: () => LEARN_RECURSION, sample1_mcq: () => SAMPLE_EXAM_1_MCQ, sample1_sa: () => SAMPLE_EXAM_1_SA };
const labels = { mcq: "MCQ MODE", smq: "SMQ QUIZZES", smq1: "SMQ1 QUIZ", smq2: "SMQ2 QUIZ", smq3: "SMQ3 QUIZ", sa: "SHORT ANSWER", pred_mcq: "🔮 PREDICTED EXAM · PART I", pred_sa: "🔮 PREDICTED EXAM · PART II", output_mcq: "🎯 OUTPUT MCQ", final_mcq: "🏆 FINAL EXAM · PART I (MCQ)", final_sa: "🏆 FINAL EXAM · PART II (SA)", recursion_trace: "🔄 RECURSION TRACING", pred_recursion: "🧠 PREDICTED RECURSION", learn_recursion: "📚 LEARN RECURSION", sample1_mcq: "📝 SAMPLE EXAM 1 · MCQ", sample1_sa: "📝 SAMPLE EXAM 1 · SA" };
const colors = { mcq: "#cc0000", smq: "#8b2500", smq1: "#b35900", smq2: "#7a5c00", smq3: "#2e6b4f", sa: "#cc0000", pred_mcq: "#6a0dad", pred_sa: "#4a0e8f", output_mcq: "#0e7c5a", final_mcq: "#b8860b", final_sa: "#8b6914", recursion_trace: "#2563eb", pred_recursion: "#7c3aed", learn_recursion: "#059669", sample1_mcq: "#1e3a5f", sample1_sa: "#14532d" };

function startMode(m) {
  questions = m === "learn_recursion" ? modeMap[m]() : shuffleArray(modeMap[m]());
  mode = m; currentQ = 0; selected = null; showAnswer = false; score = 0; answered = 0; saUserAnswer = ""; finished = false;
  redoSet = new Set(); answeredMap = {}; showRedoModal = false; inRedoMode = false; redoQueue = []; redoQueueIdx = 0;
  if (m === "smq" || m === "smq1" || m === "smq2" || m === "smq3") selected = new Set();
  render();
}

function goHome() { mode = null; finished = false; showRedoModal = false; inRedoMode = false; render(); }

function jumpToQ(idx) {
  if (inRedoMode) return; // don't allow nav during redo mode
  currentQ = idx;
  // Reset answer state for this question if not yet answered
  if (!answeredMap[idx]) {
    selected = isSMQMode() ? new Set() : null;
    showAnswer = false;
    saUserAnswer = "";
  } else {
    // If already answered, show it in answered state
    showAnswer = true;
    selected = answeredMap[idx].selected || null;
  }
  render();
}

function toggleRedo(idx) {
  if (redoSet.has(idx)) redoSet.delete(idx);
  else redoSet.add(idx);
  render();
}

function startRedoReview() {
  showRedoModal = false;
  redoQueue = [...redoSet];
  if (redoQueue.length === 0) { render(); return; }
  inRedoMode = true;
  redoQueueIdx = 0;
  currentQ = redoQueue[0];
  selected = isSMQMode() ? new Set() : null;
  showAnswer = false;
  saUserAnswer = "";
  // Clear answered state for redo questions so they can be re-answered
  redoQueue.forEach(i => delete answeredMap[i]);
  render();
}

function dismissRedoModal() {
  showRedoModal = false;
  render();
}

function esc(s) { const d = document.createElement("div"); d.textContent = s; return d.innerHTML; }

// Build the question navigator bar HTML
function buildNavBar(mc) {
  let html = '<div class="q-nav">';
  for (let i = 0; i < questions.length; i++) {
    let cls = "q-nav-btn";
    if (i === currentQ) cls += " active";
    if (answeredMap[i]) {
      if (isSALike()) cls += " answered-sa";
      else cls += answeredMap[i].correct ? " answered-correct" : " answered-wrong";
    }
    if (redoSet.has(i)) cls += " redo-marked";
    const borderStyle = i === currentQ ? `border-color:${mc};background:rgba(255,255,255,0.1)` : "";
    html += `<button class="${cls}" data-nav="${i}" style="${borderStyle}">${i + 1}</button>`;
  }
  html += '</div>';
  return html;
}

// Build redo button + count HTML
function buildRedoRow(mc) {
  const isMarked = redoSet.has(currentQ);
  const redoCount = redoSet.size;
  return `<div class="redo-row">
    <button class="redo-btn ${isMarked ? 'marked' : ''}" id="redo-toggle">
      ${isMarked ? '🔖 Marked for Redo' : '📌 Mark for Redo'}
    </button>
    ${redoCount > 0 ? `<span class="redo-count">${redoCount} marked for redo</span>` : ''}
  </div>`;
}

// Build redo modal overlay HTML
function buildRedoModal() {
  if (!showRedoModal) return '';
  const count = redoSet.size;
  if (count === 0) return '';
  return `<div class="redo-modal-overlay" id="redo-overlay">
    <div class="redo-modal">
      <h3>🔖 Redo Checkpoint</h3>
      <p>You've answered 5 more questions!<br>You have <strong style="color:#ff6b00">${count}</strong> question${count > 1 ? 's' : ''} marked for redo.<br>Would you like to review them now?</p>
      <div class="redo-modal-btns">
        <button class="redo-modal-btn primary" id="redo-start">Review Now</button>
        <button class="redo-modal-btn secondary" id="redo-dismiss">Later</button>
      </div>
    </div>
  </div>`;
}

function attachNavListeners() {
  app.querySelectorAll(".q-nav-btn").forEach(btn => {
    btn.addEventListener("click", () => jumpToQ(parseInt(btn.dataset.nav)));
  });
  const redoToggle = document.getElementById("redo-toggle");
  if (redoToggle) redoToggle.addEventListener("click", () => toggleRedo(currentQ));
  const redoStart = document.getElementById("redo-start");
  if (redoStart) redoStart.addEventListener("click", startRedoReview);
  const redoDismiss = document.getElementById("redo-dismiss");
  if (redoDismiss) redoDismiss.addEventListener("click", dismissRedoModal);
  const redoOverlay = document.getElementById("redo-overlay");
  if (redoOverlay) redoOverlay.addEventListener("click", (e) => { if (e.target === redoOverlay) dismissRedoModal(); });
}

// Check if we should show redo modal (every 5 answers)
function checkRedoPrompt() {
  if (redoSet.size > 0 && answered > 0 && answered % 5 === 0 && !inRedoMode) {
    showRedoModal = true;
  }
}

function render() {
  if (!mode) return renderHome();
  if (finished) return renderFinished();
  if (isMCQLike() || mode === "output_mcq" || mode === "final_mcq" || mode === "pred_recursion" || mode === "sample1_mcq") return renderMCQ();
  return renderSA();
}

function renderHome() {
  const buttons = [
    { label: "🏆 FINAL EXAM MCQ", sub: `${FINAL_EXAM_MCQ.length} Qs · 75% of exam predicted`, mode: "final_mcq", bg: "#b8860b" },
    { label: "🏆 FINAL EXAM SA", sub: `${FINAL_EXAM_SA.length} Qs · 25% code tracing`, mode: "final_sa", bg: "#8b6914" },
    { label: "🔮 PREDICTED EXAM MCQ", sub: `${PREDICTED_MCQ.length} Qs · Part I prediction`, mode: "pred_mcq", bg: "#6a0dad" },
    { label: "🔮 PREDICTED EXAM SA", sub: `${PREDICTED_SA.length} Qs · Part II prediction`, mode: "pred_sa", bg: "#4a0e8f" },
    { label: "🎯 OUTPUT MCQ", sub: `${OUTPUT_MCQ_QUESTIONS.length} Qs · predict the output`, mode: "output_mcq", bg: "#0e7c5a" },
    { label: "🔄 RECURSION TRACING", sub: `${RECURSION_TRACING_QUESTIONS.length} Qs · step-by-step traces`, mode: "recursion_trace", bg: "#2563eb" },
    { label: "🧠 PREDICTED RECURSION", sub: `${PREDICTED_RECURSION.length} Qs · output MCQ`, mode: "pred_recursion", bg: "#7c3aed" },
    { label: "📚 LEARN RECURSION", sub: `${LEARN_RECURSION.length} Qs · easy → hard`, mode: "learn_recursion", bg: "#059669" },
    { label: "MULTIPLE CHOICE", sub: `${MCQ_QUESTIONS.length} Qs · exam-style`, mode: "mcq", bg: "#cc0000" },
    { label: "SHORT ANSWER", sub: `${SHORT_ANSWER_QUESTIONS.length} Qs · code tracing`, mode: "sa", bg: "#8b0000" },
    { label: "SMQ QUIZZES", sub: `${SMQ_QUESTIONS.length} Qs · all SMQs`, mode: "smq", bg: "#8b2500" },
    { label: "SMQ1 QUIZ", sub: `${SMQ1_QUESTIONS.length} Qs · from eClass`, mode: "smq1", bg: "#b35900" },
    { label: "SMQ2 QUIZ", sub: `${SMQ2_QUESTIONS.length} Qs · from eClass`, mode: "smq2", bg: "#7a5c00" },
    { label: "SMQ3 QUIZ", sub: `${SMQ3_QUESTIONS.length} Qs · from eClass`, mode: "smq3", bg: "#2e6b4f" },
    { label: "📝 SAMPLE EXAM 1 MCQ", sub: `${SAMPLE_EXAM_1_MCQ.length} Qs · Fall 2018-19`, mode: "sample1_mcq", bg: "#1e3a5f" },
    { label: "📝 SAMPLE EXAM 1 SA", sub: `${SAMPLE_EXAM_1_SA.length} Qs · Fall 2018-19`, mode: "sample1_sa", bg: "#14532d" }
  ];
  app.innerHTML = `<div class="center"><div class="home">
    <div class="home-label">EECS 2030 — Winter 2026</div>
    <h1>Exam Prep</h1>
    <p class="sub">Wed Apr 22 · 2:00–5:00 PM · TM Tait · Closed Book</p>
    <div class="btn-grid">
      ${buttons.map(b => `<button class="mode-btn" data-mode="${b.mode}" style="background:${b.bg}">${esc(b.label)}<div class="detail">${esc(b.sub)}</div></button>`).join("")}
    </div>
    <div class="topics">
      <div class="topics-title">TOPICS COVERED</div>
      <div class="topics-list">Generics · Collections (List/Set/Map) · Inheritance &amp; Polymorphism · Abstract Classes &amp; Interfaces · Comparable &amp; Comparator · Exceptions · Recursion · Big-O · Overloading vs Overriding · hashCode/equals · JavaDoc · Composition &amp; Aggregation · Privacy Leak · Labs 1–7</div>
    </div>
  </div></div>`;
  app.querySelectorAll(".mode-btn").forEach(btn => btn.addEventListener("click", () => startMode(btn.dataset.mode)));
}

function renderFinished() {
  const total = questions.length;
  const emoji = isSALike() ? "📚" : score >= total * 0.8 ? "🔥" : score >= total * 0.5 ? "💪" : "📚";
  const scoreColor = score >= total * 0.8 ? "#00cc66" : score >= total * 0.5 ? "#ffaa00" : "#cc0000";
  const redoCount = redoSet.size;
  app.innerHTML = `<div class="center"><div class="finish-page">
    <div class="finish-emoji">${emoji}</div>
    <h2>${inRedoMode ? "Redo Complete!" : isSALike() ? "Practice Complete!" : "Quiz Complete!"}</h2>
    ${!isSALike() ? `<div class="finish-score" style="color:${scoreColor}">${score}/${total}</div>` : `<p style="color:#999;font-size:14px">You practiced ${answered} short answer questions.</p>`}
    ${redoCount > 0 && !inRedoMode ? `<p style="color:#ff6b00;font-size:13px;margin-top:12px">📌 ${redoCount} question${redoCount > 1 ? 's' : ''} marked for redo</p>` : ''}
    <div class="finish-btns">
      ${redoCount > 0 && !inRedoMode ? `<button class="action-btn" id="redo-finish-btn" style="background:#ff6b00;padding:14px 28px">REDO MARKED (${redoCount})</button>` : ''}
      <button class="action-btn" id="retry-btn" style="background:#cc0000;padding:14px 28px">TRY AGAIN</button>
      <button class="outline-btn" id="home-btn">HOME</button>
    </div>
  </div></div>`;
  document.getElementById("retry-btn").addEventListener("click", () => startMode(mode));
  document.getElementById("home-btn").addEventListener("click", goHome);
  const redoFinBtn = document.getElementById("redo-finish-btn");
  if (redoFinBtn) redoFinBtn.addEventListener("click", () => { finished = false; startRedoReview(); });
}

function renderMCQ() {
  const q = questions[currentQ];
  const mc = colors[mode];
  const ml = labels[mode];
  const isMulti = isSMQMode() && q.multi;
  const correctSet = isSMQMode() ? new Set(q.correct) : new Set([q.correct]);
  const alreadyAnswered = !!answeredMap[currentQ];

  const isSel = (i) => isSMQMode() ? (selected && selected.has(i)) : selected === i;
  const hasSel = isSMQMode() ? (selected && selected.size > 0) : selected !== null;

  let optionsHtml = q.options.map((opt, idx) => {
    let cls = "opt-btn";
    const sel = isSel(idx), isCorr = correctSet.has(idx);
    if (showAnswer) {
      if (isCorr) cls += " correct";
      else if (sel && !isCorr) cls += " wrong";
    } else if (sel) cls += " selected";

    const prefix = isMulti ? (sel ? "☑" : "☐") : String.fromCharCode(65 + idx) + ".";
    return `<button class="${cls}" data-idx="${idx}" ${showAnswer ? 'style="cursor:default"' : ""}><span class="lbl">${prefix}</span><span>${esc(opt)}</span></button>`;
  }).join("");

  let extraHtml = "";
  if (showAnswer && (mode === "mcq" || mode === "pred_mcq" || mode === "output_mcq" || mode === "final_mcq" || mode === "pred_recursion" || mode === "sample1_mcq") && q.explanation) {
    extraHtml += `<div class="explanation"><span class="tag">EXPLANATION:</span>${esc(q.explanation)}</div>`;
  }
  if (showAnswer && isSMQMode()) {
    extraHtml += `<div class="correct-box"><span class="tag">CORRECT:</span>${q.correct.map(i => esc(q.options[i])).join(" · ")}</div>`;
  }

  const redoLabel = inRedoMode ? `REDO ${redoQueueIdx + 1}/${redoQueue.length}` : "";

  app.innerHTML = `<div class="quiz-page"><div class="quiz-inner">
    <div class="quiz-header">
      <button class="back-btn" id="back-btn">← Back</button>
      <div class="mode-tag" style="color:${mc}">${inRedoMode ? `🔖 ${redoLabel}` : ml}</div>
      <div class="score-tag">${score}/${answered}</div>
    </div>
    <div class="progress-bar"><div class="progress-fill" style="width:${((currentQ + 1) / questions.length) * 100}%;background:${mc}"></div></div>
    ${!inRedoMode ? buildNavBar(mc) : ''}
    ${buildRedoRow(mc)}
    <div class="q-meta">
      <div class="q-num">Q ${currentQ + 1} / ${questions.length}</div>
      ${isSMQMode() && q.source ? `<div class="q-source">${esc(q.source)}</div>` : ""}
    </div>
    ${isMulti && !showAnswer ? `<div class="multi-hint" style="color:${mc}">Select one or more answers</div>` : ""}
    <div class="q-text">${esc(q.question)}</div>
    <div class="options">${optionsHtml}</div>
    ${extraHtml}
    <div class="action-row">
      ${!showAnswer && !alreadyAnswered
        ? `<button class="action-btn ${hasSel ? "" : "disabled"}" id="check-btn" style="${hasSel ? "background:" + mc : ""}">CHECK</button>`
        : showAnswer
          ? `<button class="action-btn" id="next-btn" style="background:${mc}">${inRedoMode ? (redoQueueIdx + 1 >= redoQueue.length ? "FINISH REDO" : "NEXT REDO →") : (currentQ + 1 >= questions.length ? "FINISH" : "NEXT →")}</button>`
          : ''
      }
    </div>
  </div></div>
  ${buildRedoModal()}`;

  app.querySelectorAll(".opt-btn.selected").forEach(btn => { btn.style.borderColor = mc; });

  document.getElementById("back-btn").addEventListener("click", () => {
    if (inRedoMode) { inRedoMode = false; render(); return; }
    goHome();
  });

  attachNavListeners();

  app.querySelectorAll(".opt-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      if (showAnswer || alreadyAnswered) return;
      const idx = parseInt(btn.dataset.idx);
      if (isSMQMode()) {
        if (q.multi) { selected.has(idx) ? selected.delete(idx) : selected.add(idx); }
        else { selected = new Set([idx]); }
      } else { selected = idx; }
      render();
    });
  });

  const checkBtn = document.getElementById("check-btn");
  if (checkBtn) checkBtn.addEventListener("click", () => {
    if (isSMQMode() ? (!selected || selected.size === 0) : selected === null) return;
    showAnswer = true; answered++;
    let isCorrect = false;
    if (isSMQMode()) {
      const cs = new Set(q.correct);
      isCorrect = selected.size === cs.size && [...selected].every(i => cs.has(i));
    } else { isCorrect = selected === q.correct; }
    if (isCorrect) score++;
    answeredMap[currentQ] = { correct: isCorrect, selected: isSMQMode() ? new Set(selected) : selected };
    checkRedoPrompt();
    render();
  });

  const nextBtn = document.getElementById("next-btn");
  if (nextBtn) nextBtn.addEventListener("click", () => {
    if (inRedoMode) {
      // Remove from redo set since we've re-done it
      redoSet.delete(currentQ);
      redoQueueIdx++;
      if (redoQueueIdx >= redoQueue.length) { inRedoMode = false; finished = true; }
      else { currentQ = redoQueue[redoQueueIdx]; selected = isSMQMode() ? new Set() : null; showAnswer = false; delete answeredMap[currentQ]; }
    } else {
      if (currentQ + 1 >= questions.length) { finished = true; }
      else { currentQ++; selected = isSMQMode() ? new Set() : null; showAnswer = false; }
    }
    render();
  });
}

function renderSA() {
  const q = questions[currentQ];
  const mc = colors[mode];
  const ml = labels[mode];
  const alreadyAnswered = !!answeredMap[currentQ];

  const redoLabel = inRedoMode ? `REDO ${redoQueueIdx + 1}/${redoQueue.length}` : "";

  app.innerHTML = `<div class="quiz-page"><div class="quiz-inner">
    <div class="quiz-header">
      <button class="back-btn" id="back-btn">← Back</button>
      <div class="mode-tag" style="color:${mc}">${inRedoMode ? `🔖 ${redoLabel}` : ml}</div>
      <div class="score-tag">${currentQ + 1}/${questions.length}</div>
    </div>
    <div class="progress-bar"><div class="progress-fill" style="width:${((currentQ + 1) / questions.length) * 100}%;background:#cc0000"></div></div>
    ${!inRedoMode ? buildNavBar(mc) : ''}
    ${buildRedoRow(mc)}
    <div class="q-num" style="margin-bottom:8px">Q ${currentQ + 1} / ${questions.length}</div>
    <div class="q-text">${esc(q.question)}</div>
    <div style="margin-bottom:20px">
      <div class="sa-label">YOUR ANSWER</div>
      <textarea class="sa-area" id="sa-input" placeholder="Write your answer here before revealing...">${esc(saUserAnswer)}</textarea>
    </div>
    ${!showAnswer
      ? `<button class="action-btn" id="reveal-btn" style="background:#cc0000">REVEAL ANSWER</button>`
      : `<div class="model-answer">
           <div class="tag">MODEL ANSWER</div>
           <div class="body">${esc(q.answer)}</div>
         </div>
         <div class="action-row">
           <button class="action-btn" id="sa-next-btn" style="background:#cc0000">${inRedoMode ? (redoQueueIdx + 1 >= redoQueue.length ? "FINISH REDO" : "NEXT REDO →") : (currentQ + 1 >= questions.length ? "FINISH" : "NEXT →")}</button>
         </div>`
    }
  </div></div>
  ${buildRedoModal()}`;

  document.getElementById("back-btn").addEventListener("click", () => {
    if (inRedoMode) { inRedoMode = false; render(); return; }
    goHome();
  });

  attachNavListeners();

  const saInput = document.getElementById("sa-input");
  if (saInput) saInput.addEventListener("input", (e) => { saUserAnswer = e.target.value; });

  const revealBtn = document.getElementById("reveal-btn");
  if (revealBtn) revealBtn.addEventListener("click", () => {
    showAnswer = true;
    answered++;
    answeredMap[currentQ] = { correct: true, selected: null };
    checkRedoPrompt();
    render();
  });

  const saNextBtn = document.getElementById("sa-next-btn");
  if (saNextBtn) saNextBtn.addEventListener("click", () => {
    if (inRedoMode) {
      redoSet.delete(currentQ);
      redoQueueIdx++;
      if (redoQueueIdx >= redoQueue.length) { inRedoMode = false; finished = true; }
      else { currentQ = redoQueue[redoQueueIdx]; showAnswer = false; saUserAnswer = ""; delete answeredMap[currentQ]; }
    } else {
      if (currentQ + 1 >= questions.length) { finished = true; }
      else { currentQ++; showAnswer = false; saUserAnswer = ""; }
    }
    render();
  });
}

// Initial render
render();
