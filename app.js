const concepts = [
  { id: 'standard', title: 'The standard form', detail: 'Know the pieces of a quadratic', icon: '▤', mastery: 92 },
  { id: 'factoring', title: 'Factoring trinomials', detail: 'Find factors that fit together', icon: '⊞', mastery: 54 },
  { id: 'roots', title: 'Finding the roots', detail: 'Connect factors to solutions', icon: '⌁', mastery: 35 },
  { id: 'formula', title: 'The quadratic formula', detail: 'Solve any quadratic equation', icon: 'ƒ', mastery: 20 },
];
const questions = [
  { concept: 'standard', prompt: 'Which equation is written in standard quadratic form?', options: ['y = 2x + 5', 'y = 2x² − 3x + 1', 'y = 2/x + 5'], answer: 1, explain: 'A quadratic in standard form looks like ax² + bx + c = 0. The x² term is what makes it quadratic.', hint: 'Look for the term with x².' },
  { concept: 'standard', prompt: 'In 3x² + 2x − 8 = 0, what is the value of b?', options: ['3', '2', '−8'], answer: 1, explain: 'Match the equation to ax² + bx + c = 0. The coefficient beside x is b, so b = 2.', hint: 'The standard form is ax² + bx + c = 0.' },
  { concept: 'factoring', prompt: 'Which expression is the factored form of x² + 5x + 6?', options: ['(x + 2)(x + 3)', '(x + 1)(x + 6)', '(x − 2)(x − 3)'], answer: 0, explain: 'Look for two numbers that multiply to 6 and add to 5: 2 and 3. So x² + 5x + 6 = (x + 2)(x + 3).', hint: 'Find two numbers that multiply to 6 and add to 5.' },
  { concept: 'factoring', prompt: 'Factor x² − 7x + 12.', options: ['(x − 3)(x − 4)', '(x + 3)(x + 4)', '(x − 2)(x − 6)'], answer: 0, explain: 'We need factors of 12 that add to −7. Those are −3 and −4, giving (x − 3)(x − 4).', hint: 'Both numbers must multiply to 12 and add to −7.' },
  { concept: 'roots', prompt: 'If (x − 4)(x + 2) = 0, what are the roots?', options: ['4 and −2', '−4 and 2', '4 and 2'], answer: 0, explain: 'When a product equals zero, at least one factor is zero. Set x − 4 = 0 and x + 2 = 0 to get x = 4 or x = −2.', hint: 'Set each factor equal to zero, one at a time.' },
  { concept: 'roots', prompt: 'A factored equation is (x + 5)(x − 1) = 0. Which value is a root?', options: ['x = 5', 'x = −5', 'x = 1 and −1'], answer: 1, explain: 'Set x + 5 = 0 to get x = −5, and x − 1 = 0 to get x = 1.', hint: 'Solve x + 5 = 0 and x − 1 = 0.' },
  { concept: 'formula', prompt: 'In the quadratic formula, what is under the square root?', options: ['b² − 4ac', 'b² + 4ac', '4ac − b'], answer: 0, explain: 'The discriminant b² − 4ac sits under the square root. It tells us how many real solutions the equation has.', hint: 'It is called the discriminant.' },
  { concept: 'formula', prompt: 'For x² + 2x − 3 = 0, what is the discriminant?', options: ['8', '16', '−8'], answer: 1, explain: 'Here a = 1, b = 2 and c = −3. So b² − 4ac = 4 − 4(1)(−3) = 16.', hint: 'Substitute a = 1, b = 2 and c = −3 into b² − 4ac.' },
];
const defaults = Object.fromEntries(concepts.map(c => [c.id, c.mastery]));
let profile = null;
let authMode = 'login';
let state = { mastery: { ...defaults }, sessions: 0, question: 0, score: 0, selected: null, answered: false, mode: 'diagnostic', queue: [], results: [] };
const $ = selector => document.querySelector(selector);
function setAuthMode(mode) {
  authMode = mode;
  const registering = mode === 'register';
  $('#registerFields').hidden = !registering;
  $('#studentName').required = registering;
  $('#studentGrade').required = registering;
  $('#authTitle').textContent = registering ? 'Create your student account' : 'Welcome back';
  $('#authIntro').textContent = registering ? 'Create an account to save your own progress and subjects.' : 'Sign in to continue your personalized learning path.';
  $('#authSubmit').innerHTML = `${registering ? 'Create account' : 'Sign in'} <span>→</span>`;
  $('#studentPassword').autocomplete = registering ? 'new-password' : 'current-password';
  $('#signInTab').classList.toggle('active', !registering);
  $('#createAccountTab').classList.toggle('active', registering);
  $('#authError').textContent = '';
}
function showLogin() {
  profile = null;
  $('#loginScreen').hidden = false;
  document.body.classList.add('show-login');
  $('#studentEmail').value = '';
  $('#studentPassword').value = '';
  $('#studentName').value = '';
  $('#studentGrade').selectedIndex = 0;
  document.querySelectorAll('input[name="subjects"]').forEach(input => { input.checked = input.value === 'Mathematics'; });
  setAuthMode('login');
}
function showDashboard() {
  if (!profile) return showLogin();
  $('#loginScreen').hidden = true;
  document.body.classList.remove('show-login');
  const firstName = profile.name.trim().split(/\s+/)[0];
  const heading = $('.greeting-row h1');
  heading.firstChild.textContent = `Good morning, ${firstName} `;
  $('.profile b').textContent = profile.name;
  $('.profile small').textContent = `${profile.grade} · Learner`;
  $('.profile .avatar').textContent = firstName.charAt(0).toUpperCase();
  $('.avatar.small').textContent = firstName.charAt(0).toUpperCase();
  const chips = $('#subjectChips'); chips.replaceChildren();
  (profile.subjects || []).forEach(subject => { const chip = document.createElement('span'); chip.className = 'subject-chip'; chip.textContent = subject; chips.append(chip); });
}
$('#loginForm').addEventListener('submit', event => {
  event.preventDefault();
  if (!event.currentTarget.reportValidity()) return;
  const subjects = Array.from(document.querySelectorAll('input[name="subjects"]:checked'), input => input.value);
  if (authMode === 'register' && !subjects.length) { $('#subjectError').textContent = 'Choose at least one subject to continue.'; return; }
  $('#subjectError').textContent = ''; $('#authError').textContent = ''; $('#authSubmit').disabled = true;
  const payload = { email: $('#studentEmail').value.trim(), password: $('#studentPassword').value };
  if (authMode === 'register') Object.assign(payload, { name: $('#studentName').value.trim(), grade: $('#studentGrade').value, subjects });
  fetch(authMode === 'register' ? '/api/auth/register' : '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    .then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not sign in.');
      profile = data.student; state.mastery = { ...defaults, ...data.progress.mastery }; state.sessions = Number(data.progress.sessions) || 0;
      $('#studentPassword').value = ''; showDashboard(); renderPath(); setBackendStatus('Synced');
    })
    .catch(error => { $('#authError').textContent = error.message.includes('Failed to fetch') ? 'Could not reach the learning server. Start server.ps1 and try again.' : error.message; })
    .finally(() => { $('#authSubmit').disabled = false; });
});
$('#signInTab').addEventListener('click', () => setAuthMode('login'));
$('#createAccountTab').addEventListener('click', () => setAuthMode('register'));
$('#editSubjects').innerHTML = 'Switch student <span>→</span>';
$('#editSubjects').addEventListener('click', signOut);
$('.profile').addEventListener('click', signOut);
async function signOut() {
  try { await fetch('/api/auth/logout', { method: 'POST' }); } catch { }
  state = { mastery: { ...defaults }, sessions: 0, question: 0, score: 0, selected: null, answered: false, mode: 'diagnostic', queue: [], results: [] };
  showLogin();
}
function setBackendStatus(message, offline = false) {
  const status = $('#backendStatus');
  if (!status) return;
  status.textContent = message;
  status.dataset.state = offline ? 'offline' : 'online';
}
function persist() {
  if (!profile) return;
  const progress = { mastery: state.mastery, sessions: state.sessions };
  setBackendStatus('Saving…');
  fetch('/api/progress', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(progress) })
    .then(response => { if (response.status === 401) { signOut(); throw new Error('Sign in required'); } if (!response.ok) throw new Error('Progress save failed'); setBackendStatus('Synced'); })
    .catch(error => { if (error.message !== 'Sign in required') setBackendStatus('Save failed', true); });
}
async function connectBackend() {
  try {
    const health = await fetch('/api/status');
    if (!health.ok) throw new Error('Backend unavailable');
    const { llmReady, model } = await health.json();
    setLlmStatus(llmReady ? `AI key set · ${model}` : 'AI setup needed', !llmReady);
    const response = await fetch('/api/me');
    if (response.status === 401) { setBackendStatus('Sign in to sync'); showLogin(); return; }
    if (!response.ok) throw new Error('Could not load student account');
    const data = await response.json();
    profile = data.student;
    state.mastery = { ...defaults, ...data.progress.mastery };
    state.sessions = Number(data.progress.sessions) || 0;
    renderPath(); showDashboard(); setBackendStatus('Synced');
  } catch {
    setBackendStatus('Server offline', true);
    setLlmStatus('AI offline', true);
    $('#authError').textContent = 'Could not reach the learning server. Start server.ps1 and try again.';
  }
}
function setLlmStatus(message, offline = false) {
  const status = $('#llmStatus');
  if (!status) return;
  status.textContent = message;
  status.dataset.state = offline ? 'offline' : 'online';
}
function statusFor(concept) { const mastery = state.mastery[concept.id]; return mastery >= 80 ? 'Mastered' : mastery >= 50 ? 'Up next' : mastery >= 35 ? 'In progress' : 'Coming up'; }
function renderPath() {
  const list = $('#pathList'); list.innerHTML = '';
  concepts.forEach(concept => {
    const status = statusFor(concept); const item = document.createElement('button'); item.className = 'path-item'; item.type = 'button';
    item.innerHTML = `<span class="path-icon ${concept.id === 'factoring' ? 'warm' : ''}">${concept.icon}</span><span class="path-copy"><b>${concept.title}</b><small>${concept.detail} · ${state.mastery[concept.id]}% mastery</small></span><span class="path-status ${status === 'Up next' || status === 'In progress' ? 'current' : status === 'Mastered' ? 'done' : ''}">${status}</span>`;
    item.addEventListener('click', () => startPractice(concept.id)); list.append(item);
  });
  const values = concepts.map(c => state.mastery[c.id]); const avg = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  $('#overallScore').textContent = avg; $('#confidentCount').textContent = values.filter(v => v >= 80).length; $('#buildingCount').textContent = values.filter(v => v >= 45 && v < 80).length; $('#revisitCount').textContent = values.filter(v => v < 45).length;
  $('.donut').style.background = `conic-gradient(#a7cb7e 0 ${avg}%, #e4edd8 ${avg}% ${Math.min(avg + 18, 100)}%, #f5e6d7 ${Math.min(avg + 18, 100)}% 100%)`;
  $('.progress-line i').style.width = `${avg}%`; $('.hero-progress b').textContent = `${avg}%`;
  const next = [...concepts].sort((a, b) => state.mastery[a.id] - state.mastery[b.id])[0];
  $('.hero-card h2').innerHTML = `Build your confidence<br />with <em>${next.title.toLowerCase()}</em>`;
  const topicName = next.title.replace(/^The /, '').toLowerCase();
  $('.hero-card p').textContent = `Your ${topicName} skills are at ${state.mastery[next.id]}%. Let’s work on the next step together.`;
  const advice = [...concepts].sort((a, b) => state.mastery[a.id] - state.mastery[b.id])[0];
  $('.insight-note p').innerHTML = `<b>Your next focus</b> A short practice round on <span>${advice.title.toLowerCase()}</span> can help strengthen this skill.`;
  $('#heroPractice').onclick = () => startPractice(next.id);
}
function openModal() { $('#modalBackdrop').hidden = false; document.body.style.overflow = 'hidden'; $('#closeModal').focus(); }
function closeModal() { $('#modalBackdrop').hidden = true; document.body.style.overflow = ''; }
function begin(mode, ids) {
  state.mode = mode; state.queue = ids; state.question = 0; state.score = 0; state.results = []; state.selected = null; state.answered = false;
  $('#modalKicker').textContent = mode === 'diagnostic' ? 'QUICK CHECK-IN' : 'PERSONALIZED PRACTICE'; renderQuestion(); openModal();
}
function startDiagnostic() {
  // Begin with the least certain concepts, then broaden the check-in if answers are strong.
  const ordered = [...questions.keys()].sort((a, b) => state.mastery[questions[a].concept] - state.mastery[questions[b].concept]);
  begin('diagnostic', ordered.slice(0, 5));
}
function startPractice(conceptId) { begin('practice', questions.map((q, i) => q.concept === conceptId ? i : -1).filter(i => i >= 0)); }
function currentQuestion() { return questions[state.queue[state.question]]; }
function renderQuestion() {
  const q = currentQuestion(); state.selected = null; state.answered = false;
  const total = state.queue.length;
  $('#modalProgress').style.width = `${state.question / total * 100}%`;
  $('#modalBody').innerHTML = `<div class="question-number">QUESTION ${state.question + 1} OF ${total} · ${concepts.find(c => c.id === q.concept).title.toUpperCase()}</div><h2 id="modalTitle">${q.prompt}</h2><p class="modal-sub">Take your time. I’ll use your answer to choose what will help next.</p><div class="answer-list">${q.options.map((option, i) => `<button class="answer-option" data-index="${i}"><span><span class="option-letter">${'ABC'[i]}</span>${option}</span><span class="feedback-mark"></span></button>`).join('')}</div><div class="hint-container"></div><div class="explanation-container"></div><div class="modal-actions"><button class="hint-button">Need a hint?</button><button class="button button-dark modal-next" disabled>Check answer <span>→</span></button></div>`;
  document.querySelectorAll('.answer-option').forEach(button => button.addEventListener('click', () => { if (state.answered) return; document.querySelectorAll('.answer-option').forEach(item => item.classList.remove('selected')); button.classList.add('selected'); state.selected = Number(button.dataset.index); $('.modal-next').disabled = false; }));
  $('.hint-button').addEventListener('click', showHint); $('.modal-next').addEventListener('click', advance);
}
function showHint() { const hint = $('.hint-container'); hint.innerHTML = hint.innerHTML ? '' : `<div class="hint-box">✦ ${currentQuestion().hint}</div>`; }
function advance() {
  const q = currentQuestion();
  if (!state.answered) {
    if (state.selected === null) return;
    state.answered = true; const right = state.selected === q.answer; if (right) state.score++;
    state.results.push({ concept: q.concept, correct: right });
    if (!right) {
      const extra = questions.findIndex((candidate, index) => candidate.concept === q.concept && index !== state.queue[state.question] && !state.queue.includes(index));
      if (extra >= 0) state.queue.splice(state.question + 1, 0, extra);
    }
    document.querySelectorAll('.answer-option').forEach((button, index) => { button.disabled = true; if (index === q.answer) { button.classList.add('correct'); button.querySelector('.feedback-mark').textContent = '✓'; } else if (index === state.selected) { button.classList.add('incorrect'); button.querySelector('.feedback-mark').textContent = '↺'; } });
    $('.explanation-container').innerHTML = `<div class="explanation-box"><b>${right ? 'That’s right!' : 'Let’s unpack it.'}</b> ${q.explain}</div>`;
    requestTutorFeedback(q, state.selected, right);
    $('.modal-next').innerHTML = (state.question === state.queue.length - 1 ? 'See my results' : 'Next question') + ' <span>→</span>'; return;
  }
  if (state.question < state.queue.length - 1) { state.question++; renderQuestion(); } else showResults();
}
async function requestTutorFeedback(question, selectedIndex, isCorrect) {
  try {
    const response = await fetch('/api/tutor', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic: concepts.find(concept => concept.id === question.concept).title,
        prompt: question.prompt,
        options: question.options,
        selectedAnswer: question.options[selectedIndex],
        correctAnswer: question.options[question.answer],
        isCorrect
      })
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => ({}));
      const message = failure.error || 'AI feedback is unavailable. The built-in explanation is shown.';
      setLlmStatus(failure.code === 'invalid_api_key' ? 'Check API key' : 'AI unavailable', true);
      toast(message);
      return;
    }
    const { feedback } = await response.json();
    if (!feedback || !document.querySelector('.explanation-container')) return;
    const explanation = document.createElement('div'); explanation.className = 'explanation-box';
    const heading = document.createElement('b'); heading.textContent = isCorrect ? 'That’s right!' : 'Let’s unpack it.';
    explanation.append(heading, document.createTextNode(` ${feedback}`));
    $('.explanation-container').replaceChildren(explanation);
  } catch {
    // Keep the built-in explanation available if the LLM is not configured.
  }
}
function showResults() {
  const total = state.queue.length; const pct = Math.round(state.score / total * 100);
  const byConcept = new Map(); state.results.forEach(result => { const stats = byConcept.get(result.concept) || { correct: 0, total: 0 }; stats.total++; if (result.correct) stats.correct++; byConcept.set(result.concept, stats); });
  byConcept.forEach((stats, id) => {
    const ratio = stats.correct / stats.total; const delta = ratio >= .75 ? 12 : ratio >= .5 ? 4 : -6;
    state.mastery[id] = Math.max(10, Math.min(100, state.mastery[id] + delta));
  });
  state.sessions++; persist(); renderPath();
  const weakest = [...concepts].sort((a, b) => state.mastery[a.id] - state.mastery[b.id])[0];
  const heading = pct >= 80 ? 'You’re on a roll!' : pct >= 50 ? 'Nice work. You’re learning.' : 'Good effort. Now we know what to focus on.';
  const advice = pct >= 80 ? `You’re ready to build on this. Next, try ${weakest.title.toLowerCase()}.` : `We found a good next step: ${weakest.title.toLowerCase()}. Your path now gives it more attention.`;
  $('#modalProgress').style.width = '100%';
  $('#modalBody').innerHTML = `<div class="question-number">YOUR LEARNING CHECK-IN</div><h2 id="modalTitle">${heading}</h2><div class="result-score">${state.score}<span style="font-size:19px;color:#9aa394"> / ${total}</span></div><div class="result-label">QUESTIONS ANSWERED CORRECTLY</div><div class="result-grid">${concepts.filter(c => byConcept.has(c.id)).slice(0, 3).map(c => `<div class="result-cell"><b>${state.mastery[c.id]}%</b><span>${c.title.replace('The ', '')}</span></div>`).join('')}</div><div class="result-advice"><b>Your next step:</b> ${advice}</div><div class="modal-actions"><button class="hint-button" id="resultClose">Back to overview</button><button class="button button-dark modal-next" id="resultPractice">Practice ${weakest.title.replace('The ', '')} <span>→</span></button></div>`;
  $('#resultClose').addEventListener('click', closeModal); $('#resultPractice').addEventListener('click', () => startPractice(weakest.id));
}
function toast(message) { const element = $('#toast'); element.textContent = message; element.classList.add('show'); setTimeout(() => element.classList.remove('show'), 2300); }
$('#startLearning').addEventListener('click', startDiagnostic);
$('#viewPath').addEventListener('click', () => { $('#path').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Your learning path adapts as you practice.'); });
$('#coachBtn').addEventListener('click', startDiagnostic); $('#closeModal').addEventListener('click', closeModal);
$('#modalBackdrop').addEventListener('click', event => { if (event.target === $('#modalBackdrop')) closeModal(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('#modalBackdrop').hidden) closeModal(); });
renderPath();
connectBackend();
const today = new Date();
$('.eyebrow').lastChild.textContent = ` ${today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}`;
showDashboard();
