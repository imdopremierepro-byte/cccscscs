import './style.css';
import { ARCHETYPES, CATECHISM, CHARACTER_LOADOUTS, DEFAULT_LOADOUTS, ENEMY_TYPES, UPGRADES, WAVE_DURATION } from './content.js';
import { applyUpgrade, createPlayer, createRng, formatTime, makeRunSave, normalizeCharacterLoadout, rollUpgradeChoices, validateRunSave } from './sim.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
const params = new URLSearchParams(location.search);
const DEBUG = params.get('debug') || '';
const TOUCH_MODE = params.get('touch') === '1' || matchMedia('(pointer: coarse)').matches;
const SAVE_KEY = 'lightfence-run-v1';
const META_KEY = 'lightfence-meta-v1';
const PREF_KEY = 'lightfence-prefs-v1';
const TAU = Math.PI * 2;

const ui = {
  hud: $('hud'), menu: $('menu'), opening: $('opening'), reward: $('reward'), quiz: $('quiz'), pause: $('pause'), result: $('result'), posterPreview: $('posterPreview'),
  classCards: $('classCards'), startBtn: $('startBtn'), dailyBtn: $('dailyBtn'), continueBtn: $('continueBtn'), menuStats: $('menuStats'),
  openingKicker: $('openingKicker'), openingTitle: $('openingTitle'), openingLine: $('openingLine'), openingNext: $('openingNext'), openingSkip: $('openingSkip'),
  className: $('className'), levelText: $('levelText'), healthFill: $('healthFill'), healthText: $('healthText'),
  overdriveFill: $('overdriveFill'), objective: $('objective'), timer: $('timer'), seedText: $('seedText'),
  score: $('score'), combo: $('combo'), bossBar: $('bossBar'), bossFill: $('bossFill'), bossPhase: $('bossPhase'),
  specialName: $('specialName'), specialIcon: $('specialIcon'), specialCooldown: $('specialCooldown'), dashCooldown: $('dashCooldown'),
  truthFill: $('truthFill'), truthText: $('truthText'),
  rewardCards: $('rewardCards'), rerollBtn: $('rerollBtn'), rerollCount: $('rerollCount'),
  quizNumber: $('quizNumber'), quizQuestion: $('quizQuestion'), quizChoices: $('quizChoices'), quizFeedback: $('quizFeedback'),
  quizVerdict: $('quizVerdict'), quizAnswer: $('quizAnswer'), quizInsight: $('quizInsight'), quizVideo: $('quizVideo'), quizContinue: $('quizContinue'),
  resumeBtn: $('resumeBtn'), restartBtn: $('restartBtn'), menuBtn: $('menuBtn'), retryBtn: $('retryBtn'), resultMenuBtn: $('resultMenuBtn'),
  resultKicker: $('resultKicker'), resultTitle: $('resultTitle'), resultLine: $('resultLine'), finalScore: $('finalScore'),
  finalTime: $('finalTime'), finalCombo: $('finalCombo'), finalShards: $('finalShards'), newBest: $('newBest'), runCode: $('runCode'),
  shareBtn: $('shareBtn'), posterBtn: $('posterBtn'),
  posterImage: $('posterImage'), posterDownloadLink: $('posterDownloadLink'), posterCloseBtn: $('posterCloseBtn'),
  audioToggle: $('audioToggle'), motionToggle: $('motionToggle'), toast: $('toast'), touchControls: $('touchControls'),
  joystick: $('joystick'), touchAttack: $('touchAttack'), touchSpecial: $('touchSpecial'), touchDash: $('touchDash'),
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const choose = (rng, list) => list[Math.floor(rng() * list.length)];
const assetPath = path => `${import.meta.env.BASE_URL}${String(path).replace(/^\/+/, '')}`;

function safeParse(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

let meta = { best: 0, shards: 0, clears: 0, questions: 0, ...safeParse(META_KEY, {}) };
let prefs = { audio: true, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, ...safeParse(PREF_KEY, {}) };
if (params.get('motion') === 'reduce') prefs.reducedMotion = true;
let equippedLoadouts = Object.fromEntries(Object.keys(ARCHETYPES).map(id => [id, normalizeCharacterLoadout(id, DEFAULT_LOADOUTS[id])]));

let selectedClass = 'peter';
let mode = 'menu';
let run = null;
let lastTime = performance.now();
let menuTime = 0;
let width = innerWidth;
let height = innerHeight;
let dpr = 1;
let toastTimer = 0;
let entityId = 1;
let lastResult = null;
let openingStep = 0;
let openingSeed = null;

const input = {
  keys: new Set(),
  pointer: { x: innerWidth * .5, y: innerHeight * .5, down: false, active: false },
  touchMove: { x: 0, y: 0 },
  touchAttack: false,
};

const portraits = {};
const actionPortraits = {};
const weminsoLogoImage = new Image();
weminsoLogoImage.decoding = 'async';
weminsoLogoImage.src = assetPath('/brand/weminso-book-logo.png');
const platformIcons = {};
for (const [id, src] of Object.entries({ youtube: '/brands/youtube.svg', instagram: '/brands/instagram.svg', tiktok: '/brands/tiktok.svg' })) {
  const image = new Image(); image.decoding = 'async'; image.src = assetPath(src); platformIcons[id] = image;
}
for (const archetype of Object.values(ARCHETYPES)) {
  const image = new Image();
  image.decoding = 'async';
  image.src = assetPath(archetype.image);
  portraits[archetype.id] = image;
  const actionImage = new Image();
  actionImage.decoding = 'async';
  actionImage.src = assetPath(`/characters/actions/${archetype.id}-attack.png`);
  actionPortraits[archetype.id] = actionImage;
}

class Soundscape {
  constructor() { this.context = null; this.lastHit = 0; this.beat = 0; }
  unlock() {
    if (!prefs.audio) return;
    if (!this.context) this.context = new (window.AudioContext || window.webkitAudioContext)();
    if (this.context.state === 'suspended') this.context.resume();
  }
  tone(freq, duration = .08, type = 'sine', volume = .025, slide = 0, delay = 0) {
    if (!prefs.audio) return;
    this.unlock();
    if (!this.context) return;
    const now = this.context.currentTime + delay;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    osc.connect(gain).connect(this.context.destination);
    osc.start(now); osc.stop(now + duration + .02);
  }
  play(name) {
    const now = performance.now();
    if (name === 'hit' && now - this.lastHit < 32) return;
    if (name === 'hit') { this.lastHit = now; this.tone(170, .045, 'square', .018, -65); }
    if (name === 'attack') this.tone(420, .055, 'triangle', .018, 130);
    if (name === 'note') { this.tone(520, .11, 'sine', .025, 160); this.tone(780, .08, 'triangle', .012, 90, .03); }
    if (name === 'dash') this.tone(260, .12, 'sine', .035, 560);
    if (name === 'hurt') { this.tone(95, .22, 'sawtooth', .045, -35); this.tone(58, .25, 'square', .018, 0); }
    if (name === 'special') [220, 330, 440, 660].forEach((f, i) => this.tone(f, .24, 'triangle', .025, f * .35, i * .035));
    if (name === 'reward') [392, 523, 659].forEach((f, i) => this.tone(f, .25, 'sine', .035, 40, i * .09));
    if (name === 'correct') [523, 659, 784].forEach((f, i) => this.tone(f, .18, 'triangle', .035, 80, i * .08));
    if (name === 'wrong') { this.tone(220, .14, 'sine', .025, -60); this.tone(190, .18, 'triangle', .018, -40, .08); }
    if (name === 'win') [262, 330, 392, 523, 659].forEach((f, i) => this.tone(f, .38, 'triangle', .035, 50, i * .11));
  }
  update(dt) {
    if (!prefs.audio || mode !== 'playing' || !run) return;
    this.beat -= dt;
    if (this.beat <= 0) {
      this.beat = run.phase === 'boss' ? .38 : .55;
      const scale = run.phase === 'boss' ? [110, 130.81, 146.83, 164.81] : [130.81, 164.81, 196, 220];
      this.tone(scale[Math.floor(run.elapsed / this.beat) % scale.length], .22, 'triangle', .007, 4);
    }
  }
}
const audio = new Soundscape();

function resize() {
  width = innerWidth; height = innerHeight;
  dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.floor(width * dpr); canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

function buildClassCards() {
  ui.classCards.innerHTML = Object.values(ARCHETYPES).map((item, index) => `
    <button class="class-card ${item.id === selectedClass ? 'selected' : ''}" data-id="${item.id}" style="--character:${item.color}">
      <span class="class-art"><img src="${assetPath(item.image)}" alt="${item.name}" /></span>
      <span class="class-copy">
        <span class="class-index">0${index + 1} · ${item.englishName}</span>
        <h3>${item.name}</h3>
      </span><span class="selected-mark">✓</span>
    </button>`).join('');
  ui.classCards.querySelectorAll('.class-card').forEach(card => card.addEventListener('click', () => {
    selectedClass = card.dataset.id;
    ui.classCards.querySelectorAll('.class-card').forEach(node => node.classList.toggle('selected', node === card));
    audio.play('note');
  }));
}

function refreshMenu() {
  buildClassCards();
  ui.menuStats.innerHTML = `<span>BEST <b>${String(meta.best).padStart(6, '0')}</b></span><i></i><span>SHARDS <b>${String(meta.shards).padStart(3, '0')}</b></span>`;
  const saved = validateRunSave(safeParse(SAVE_KEY, null));
  ui.continueBtn.classList.toggle('hidden', !saved);
  ui.audioToggle.textContent = prefs.audio ? 'SOUND ON' : 'SOUND OFF';
  ui.motionToggle.textContent = prefs.reducedMotion ? 'MOTION REDUCED' : 'MOTION FULL';
}

function savePrefs() { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); refreshMenu(); }
ui.audioToggle.addEventListener('click', () => { prefs.audio = !prefs.audio; savePrefs(); if (prefs.audio) { audio.unlock(); audio.play('note'); } });
ui.motionToggle.addEventListener('click', () => { prefs.reducedMotion = !prefs.reducedMotion; savePrefs(); });

function runtimePlayer(base) {
  return Object.assign(base, {
    radius: 23, attackCd: 0, specialCd: 0, dashCd: 0, slideTime: 0, slideRecovery: 0, slideTrailTimer: 0, slideDirX: 1, slideDirY: 0, invuln: 0,
    joy: 35, joyTime: 0, hitFlash: 0, ampTime: 0, aim: 0, lastMoveX: 1, lastMoveY: 0,
    attackAnim: 0, attackAnimMax: .25, specialAnim: 0, specialAnimMax: .58, slideAnim: 0, attackSide: 1,
    barrier: base.barrier ?? 0,
  });
}

function makeScenery(rng) {
  const result = [];
  for (let i = 0; i < 48; i++) {
    const angle = rng() * TAU;
    const radius = 190 + rng() * 720;
    result.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, kind: rng() < .5 ? 'clip' : rng() < .78 ? 'comment' : 'signal', size: .7 + rng() * .8, phase: rng() * TAU });
  }
  return result;
}

function createRun(archetypeId, saved = null, seedOverride = null) {
  const requestedSeed = Number(params.get('seed'));
  const seed = saved?.seed ?? seedOverride ?? (requestedSeed > 0 ? requestedSeed : Math.floor(Math.random() * 999999));
  const rng = createRng(seed);
  const loadout = equippedLoadouts[archetypeId] ?? DEFAULT_LOADOUTS[archetypeId];
  let player = runtimePlayer(createPlayer(archetypeId, loadout));
  if (saved?.player) player = runtimePlayer(Object.assign(player, saved.player, { archetypeId: saved.archetypeId, x: 0, y: 130, vx: 0, vy: 0 }));
  else player.y = 130;
  const newRun = {
    seed, rng, player,
    wave: saved?.wave ?? 1,
    waveTime: saved?.waveTime ?? (saved ? WAVE_DURATION : WAVE_DURATION + 8),
    phase: 'wave', score: saved?.score ?? 0, elapsed: saved?.elapsed ?? 0,
    enemies: [], projectiles: [], enemyProjectiles: [], particles: [], effects: [], scenery: makeScenery(rng),
    spawnTimer: 2.6, combo: 1, comboTimer: 0, maxCombo: 1, kills: 0, correctAnswers: 0, rerolls: 1, mercyCharges: 1,
    camera: { x: 0, y: 0, shake: 0, flash: 0, damage: 0 }, boss: null, hitstop: 0,
    truthSignal: { value: saved?.truthSignal ?? 8, max: 100, flash: 0 },
    opening: saved || DEBUG ? null : { target: 3, kills: 0, complete: false },
  };
  return newRun;
}

function beginRun(saved = null, seedOverride = null) {
  audio.unlock();
  selectedClass = saved?.archetypeId || selectedClass;
  run = createRun(selectedClass, saved, seedOverride);
  mode = 'playing';
  hideAllOverlays();
  ui.hud.classList.remove('hidden');
  ui.touchControls.classList.toggle('hidden', !TOUCH_MODE);
  ui.className.textContent = ARCHETYPES[run.player.archetypeId].name;
  const skill = CHARACTER_LOADOUTS[run.player.archetypeId].skills.find(item => item.id === run.player.skillId);
  const equipment = CHARACTER_LOADOUTS[run.player.archetypeId].equipment.find(item => item.id === run.player.equipmentId);
  ui.specialName.textContent = skill?.name ?? ARCHETYPES[run.player.archetypeId].special;
  if (skill?.image) ui.specialIcon.src = assetPath(skill.image);
  run.player.invuln = Math.max(run.player.invuln, 3.4);
  showToast(`STEP 1 · J를 누르고 세 플랫폼 왜곡을 하나씩 해독하세요 · ${equipment?.name ?? ''} 장착`, 3.2);
  if (!DEBUG && !saved) spawnOpeningPack();
  if (DEBUG === 'lowhp') run.player.hp = Math.min(18, run.player.maxHp);
  if (DEBUG === 'boss') startBoss();
  if (DEBUG === 'reward') setTimeout(() => showQuiz(Math.min(run.wave - 1, 2)), 120);
  if (DEBUG === 'result') setTimeout(() => { run.score = 12345; run.correctAnswers = 3; run.maxCombo = 4.2; run.elapsed = 92; finishRun(true); }, 120);
}

const OPENING_STEPS = [
  {
    kicker: 'PROLOGUE · MEMORY BREACH',
    title: '신앙의 기억이\n지워지고 있습니다',
    line: '위험은 거대한 거짓말 하나로 오지 않습니다. 짧고 자극적인 수천 개의 피드가 말씀을 기억할 시간을 조금씩 빼앗습니다.',
    action: '위험 신호 확인',
  },
  {
    kicker: 'YOUTUBE · INSTAGRAM · TIKTOK',
    title: '피드는 멈추지 않고\n마음을 흔듭니다',
    line: '자동 재생은 생각을 끊고, 완벽한 필터는 비교를 키우며, 반복되는 짧은 영상은 질문할 틈을 지웁니다. 세 왜곡이 하나의 알고리즘으로 합쳐졌습니다.',
    action: '왜곡의 정체 보기',
  },
  {
    kicker: 'NOT A BOOK · A LIVING MEMORY',
    title: '지켜야 할 것은\n책 한 권이 아닙니다',
    line: '되찾아야 할 것은 말씀을 기억하고, 질문하고, 삶으로 고백하는 신앙의 기억입니다. 웨스트민스터 소요리문답은 그 기억을 다시 연결하는 진리 신호입니다.',
    action: '진리 신호 연결',
  },
  {
    kicker: 'WEMINSO SIGNAL ONLINE',
    title: '기억하고, 분별하고\n세상에 다시 전하라',
    line: '피터의 지혜, 큐맨의 질문, 기타맨의 찬양을 하나로 모으세요. 왜곡을 해독할수록 진리 신호가 전 세계로 퍼집니다.',
    action: '회복 작전 시작',
  },
];

function showOpening(seedOverride = null) {
  audio.unlock(); openingStep = 0; openingSeed = seedOverride; mode = 'opening';
  hideAllOverlays(); ui.opening.classList.remove('hidden'); ui.hud.classList.add('hidden'); ui.touchControls.classList.add('hidden');
  renderOpening(); audio.play('note');
}

function renderOpening() {
  const step = OPENING_STEPS[openingStep];
  ui.opening.dataset.step = String(openingStep);
  ui.openingKicker.textContent = step.kicker;
  ui.openingTitle.innerHTML = step.title.replace('\n', '<br />');
  ui.openingLine.textContent = step.line;
  ui.openingNext.querySelector('span').textContent = step.action;
  ui.opening.querySelectorAll('.opening-progress i').forEach((item, index) => item.classList.toggle('active', index === openingStep));
}

function advanceOpening() {
  if (openingStep < OPENING_STEPS.length - 1) { openingStep += 1; renderOpening(); audio.play('note'); }
  else beginRun(null, openingSeed);
}

function hideAllOverlays() {
  [ui.menu, ui.opening, ui.reward, ui.quiz, ui.pause, ui.result, ui.posterPreview].forEach(node => node.classList.add('hidden'));
}

function showMenu() {
  mode = 'menu'; run = null;
  hideAllOverlays();
  ui.menu.classList.remove('hidden'); ui.hud.classList.add('hidden'); ui.touchControls.classList.add('hidden');
  refreshMenu();
}

function showToast(message, duration = 2) {
  ui.toast.textContent = message; ui.toast.classList.remove('hidden');
  requestAnimationFrame(() => ui.toast.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast.classList.remove('show'); setTimeout(() => ui.toast.classList.add('hidden'), 260); }, duration * 1000);
}

ui.startBtn.addEventListener('click', () => showOpening());
ui.dailyBtn.addEventListener('click', () => showOpening(dailySeed()));
ui.openingNext.addEventListener('click', advanceOpening);
ui.openingSkip.addEventListener('click', () => beginRun(null, openingSeed));
ui.continueBtn.addEventListener('click', () => {
  const saved = validateRunSave(safeParse(SAVE_KEY, null));
  if (saved) beginRun(saved);
});
ui.resumeBtn.addEventListener('click', togglePause);
ui.restartBtn.addEventListener('click', () => beginRun());
ui.menuBtn.addEventListener('click', showMenu);
ui.retryBtn.addEventListener('click', () => beginRun());
ui.resultMenuBtn.addEventListener('click', showMenu);
ui.shareBtn.addEventListener('click', shareResult);
ui.posterBtn.addEventListener('click', downloadSharePoster);
ui.posterCloseBtn.addEventListener('click', () => ui.posterPreview.classList.add('hidden'));

function dailySeed() {
  const now = new Date();
  return Number(`${String(now.getUTCFullYear()).slice(-2)}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`);
}

function movementVector() {
  let x = 0, y = 0;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y += 1;
  x += input.touchMove.x; y += input.touchMove.y;
  const length = Math.hypot(x, y);
  return length > 1 ? { x: x / length, y: y / length } : { x, y };
}

function pointerWorld() {
  if (!run) return { x: 0, y: 0 };
  return { x: input.pointer.x - width / 2 + run.camera.x, y: input.pointer.y - height / 2 + run.camera.y };
}

function nearestEnemy(maxDistance = Infinity) {
  if (!run || !run.enemies.length) return null;
  let found = null, best = maxDistance;
  for (const enemy of run.enemies) {
    if (enemy.dead) continue;
    const d = dist(run.player, enemy);
    if (d < best) { best = d; found = enemy; }
  }
  return found;
}

addEventListener('keydown', event => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  input.keys.add(event.code);
  if (event.repeat) return;
  if (event.code === 'Escape' && ['playing', 'paused'].includes(mode)) togglePause();
  if ((event.code === 'Space' || event.code === 'ShiftLeft') && mode === 'playing') slide();
  if (event.code === 'KeyJ' && mode === 'playing') playerAttack();
  if (event.code === 'KeyQ' && mode === 'playing') specialAttack();
  if (event.code === 'Enter' && mode === 'menu') showOpening();
  else if (event.code === 'Enter' && mode === 'opening') advanceOpening();
  if (event.code === 'KeyR' && mode === 'result') beginRun();
});
addEventListener('keyup', event => input.keys.delete(event.code));
canvas.addEventListener('pointermove', event => { input.pointer.x = event.clientX; input.pointer.y = event.clientY; input.pointer.active = true; });
canvas.addEventListener('pointerdown', event => { if (event.button === 0) { input.pointer.x = event.clientX; input.pointer.y = event.clientY; input.pointer.down = true; input.pointer.active = true; audio.unlock(); if (mode === 'playing') playerAttack(); } });
addEventListener('pointerup', event => { if (event.button === 0) input.pointer.down = false; });
canvas.addEventListener('contextmenu', event => event.preventDefault());

let joystickPointer = null;
ui.joystick.addEventListener('pointerdown', event => { joystickPointer = event.pointerId; ui.joystick.setPointerCapture(event.pointerId); updateJoystick(event); });
ui.joystick.addEventListener('pointermove', event => { if (event.pointerId === joystickPointer) updateJoystick(event); });
ui.joystick.addEventListener('pointerup', resetJoystick);
ui.joystick.addEventListener('pointercancel', resetJoystick);
function updateJoystick(event) {
  const rect = ui.joystick.getBoundingClientRect();
  let x = event.clientX - (rect.left + rect.width / 2), y = event.clientY - (rect.top + rect.height / 2);
  const length = Math.hypot(x, y), max = rect.width * .32;
  if (length > max) { x = x / length * max; y = y / length * max; }
  input.touchMove.x = x / max; input.touchMove.y = y / max;
  const knob = ui.joystick.firstElementChild; knob.style.transform = `translate(${x}px, ${y}px)`;
}
function resetJoystick() { joystickPointer = null; input.touchMove.x = 0; input.touchMove.y = 0; ui.joystick.firstElementChild.style.transform = ''; }
ui.touchAttack.addEventListener('pointerdown', event => { event.preventDefault(); input.touchAttack = true; if (mode === 'playing') playerAttack(); });
ui.touchAttack.addEventListener('pointerup', () => input.touchAttack = false);
ui.touchAttack.addEventListener('pointercancel', () => input.touchAttack = false);
ui.touchSpecial.addEventListener('pointerdown', event => { event.preventDefault(); specialAttack(); });
ui.touchDash.addEventListener('pointerdown', event => { event.preventDefault(); slide(); });

function togglePause() {
  if (mode === 'playing') { mode = 'paused'; ui.pause.classList.remove('hidden'); ui.touchControls.classList.add('hidden'); }
  else if (mode === 'paused') { mode = 'playing'; ui.pause.classList.add('hidden'); ui.touchControls.classList.toggle('hidden', !TOUCH_MODE); lastTime = performance.now(); }
}

function addParticle(x, y, options = {}) {
  if (!run || run.particles.length > (prefs.reducedMotion ? 160 : 520)) return;
  const angle = options.angle ?? run.rng() * TAU;
  const speed = options.speed ?? 40 + run.rng() * 180;
  run.particles.push({
    x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    life: options.life ?? .35 + run.rng() * .45, maxLife: options.life ?? .35 + run.rng() * .45,
    size: options.size ?? 2 + run.rng() * 4, color: options.color ?? '#fff3b0', gravity: options.gravity ?? 0,
    shape: options.shape ?? 'circle', rotation: run.rng() * TAU,
  });
}

function burst(x, y, color, count = 12, speed = 220) {
  const total = prefs.reducedMotion ? Math.ceil(count * .35) : count;
  for (let i = 0; i < total; i++) addParticle(x, y, { color, speed: speed * (.25 + run.rng() * .75), size: 2 + run.rng() * 5, shape: i % 3 ? 'circle' : 'diamond' });
}

function effect(type, data) { if (run) run.effects.push({ type, life: data.life ?? .4, maxLife: data.life ?? .4, ...data }); }

function spawnEnemy(type) {
  const def = ENEMY_TYPES[type];
  const angle = run.rng() * TAU;
  const distance = 560 + run.rng() * 180;
  const waveScale = .82 + (run.wave - 1) * .2;
  const damageScale = [.55, .76, .96][clamp(run.wave - 1, 0, 2)];
  const enemy = {
    id: entityId++, type, x: run.player.x + Math.cos(angle) * distance, y: run.player.y + Math.sin(angle) * distance,
    vx: 0, vy: 0, radius: def.radius, hp: def.hp * waveScale, maxHp: def.hp * waveScale,
    speed: def.speed * (.88 + (run.wave - 1) * .07), damage: def.damage * damageScale, score: def.score, color: def.color,
    state: 'seek', timer: .3 + run.rng(), attackCd: .4 + run.rng(), flash: 0, dead: false, rotation: run.rng() * TAU,
  };
  run.enemies.push(enemy);
  effect('spawn', { x: enemy.x, y: enemy.y, color: enemy.color, life: .5, radius: enemy.radius * 2.4 });
  return enemy;
}

function spawnOpeningPack() {
  const pattern = [
    { a: -.18, d: 138, type: 'husk' },
    { a: 1.85, d: 245, type: 'fang' },
    { a: -2.25, d: 275, type: 'seer' },
  ];
  for (const slot of pattern) {
    const enemy = spawnEnemy(slot.type);
    enemy.x = run.player.x + Math.cos(slot.a) * slot.d;
    enemy.y = run.player.y + Math.sin(slot.a) * slot.d;
    enemy.hp *= .38; enemy.maxHp = enemy.hp; enemy.speed *= .58; enemy.damage *= .18; enemy.attackCd += 1.4;
    const spawnFx = run.effects.at(-1);
    if (spawnFx?.type === 'spawn') { spawnFx.x = enemy.x; spawnFx.y = enemy.y; spawnFx.radius = enemy.radius * 1.8; }
  }
  run.spawnTimer = 2.8;
  effect('ring', { x: run.player.x, y: run.player.y, radius: 150, color: run.player.auraColor, life: .85, thick: true });
  audio.play('reward');
}

function startBoss() {
  const def = ENEMY_TYPES.archon;
  const boss = {
    id: entityId++, type: 'archon', x: run.player.x, y: run.player.y - 190, vx: 0, vy: 0,
    radius: def.radius, hp: def.hp, maxHp: def.hp, speed: def.speed, damage: def.damage, score: def.score, color: def.color,
    state: 'intro', timer: 1.5, attackCd: 1.5, flash: 0, dead: false, phase: 1, pattern: 0, rotation: 0,
  };
  run.enemies = [boss]; run.enemyProjectiles = []; run.boss = boss; run.phase = 'boss'; run.waveTime = 0;
  effect('spawn', { x: boss.x, y: boss.y, color: '#fff4b4', life: 1.4, radius: 180 });
  showToast('왜곡 알고리즘이 웨민소 신호를 차단합니다!', 2.5);
  audio.play('special');
}

function playerAttack() {
  if (!run || mode !== 'playing') return;
  const player = run.player;
  if (player.attackCd > 0 || player.slideTime > 0 || player.slideRecovery > .09) return;
  let target = pointerWorld();
  if (input.keys.has('KeyJ') || input.touchAttack || !input.pointer.active) {
    const enemy = nearestEnemy();
    if (enemy) target = enemy;
    else target = { x: player.x + player.lastMoveX * 100, y: player.y + player.lastMoveY * 100 };
  }
  const angle = Math.atan2(target.y - player.y, target.x - player.x);
  player.aim = angle;
  const amp = player.ampTime > 0 ? 1.35 : 1;
  const joyRate = player.joyTime > 0 ? .72 : 1;
  player.attackCd = player.attackRate * joyRate;
  const openingAmp = run.opening && !run.opening.complete ? 1.35 : 1;
  const baseDamage = player.damage * amp * openingAmp;
  const archetype = player.archetypeId;
  player.attackAnimMax = archetype === 'qman' ? .18 : archetype === 'guitarman' ? .32 : .27;
  player.attackAnim = player.attackAnimMax;
  player.attackSide *= -1;
  if (archetype === 'peter') {
    const swings = 1 + player.multishot;
    for (let swing = 0; swing < swings; swing++) {
      const swingAngle = angle + (swing - (swings - 1) / 2) * .23;
      for (const enemy of run.enemies) {
        const d = dist(player, enemy);
        const enemyAngle = Math.atan2(enemy.y - player.y, enemy.x - player.x);
        if (d < player.range * player.area && Math.abs(angleDelta(enemyAngle, swingAngle)) < .78) {
          const result = damageRoll(baseDamage, player);
          damageEnemy(enemy, result.amount, result.critical, 220);
        }
      }
      effect('slash', { x: player.x, y: player.y, angle: swingAngle, radius: player.range * player.area, color: ARCHETYPES.peter.color, life: .22 });
    }
    audio.play('attack');
  } else {
    const count = 1 + player.multishot;
    for (let i = 0; i < count; i++) {
      const shotAngle = angle + (i - (count - 1) / 2) * .12;
      run.projectiles.push({
        id: entityId++, x: player.x + Math.cos(shotAngle) * 28, y: player.y + Math.sin(shotAngle) * 28,
        vx: Math.cos(shotAngle) * (archetype === 'qman' ? 840 : 650), vy: Math.sin(shotAngle) * (archetype === 'qman' ? 840 : 650),
        radius: archetype === 'qman' ? 8 : 11, damage: baseDamage, life: player.range / (archetype === 'qman' ? 840 : 650),
        color: player.auraColor ?? ARCHETYPES[archetype].color, kind: archetype === 'qman' ? 'qball' : 'note',
        pierce: archetype === 'qman' ? (player.joyTime > 0 ? 1 : 0) + (player.projectilePierce ?? 0) : 0,
        chain: archetype === 'guitarman' ? 2 + (player.extraChain ?? 0) : 0,
      });
    }
    audio.play(archetype === 'guitarman' ? 'note' : 'attack');
  }
}

function damageRoll(base, player) {
  const critical = run.rng() < player.crit;
  return { amount: Math.round(base * (critical ? player.critDamage : 1)), critical };
}

function damageEnemy(enemy, amount, critical = false, knockback = 0) {
  if (!enemy || enemy.dead) return;
  enemy.hp -= amount; enemy.flash = .1;
  const angle = Math.atan2(enemy.y - run.player.y, enemy.x - run.player.x);
  enemy.vx += Math.cos(angle) * knockback; enemy.vy += Math.sin(angle) * knockback;
  run.score += Math.round(amount * .35 * run.combo);
  run.combo = clamp(run.combo + (critical ? .085 : .035), 1, 9.9); run.comboTimer = 1.65; run.maxCombo = Math.max(run.maxCombo, run.combo);
  run.player.joy = clamp(run.player.joy + (critical ? 8 : 3), 0, 100);
  if (run.player.joy >= 100 && run.player.joyTime <= 0) {
    run.player.joy = 0; run.player.joyTime = 5;
    showToast('JOY FLOW! 기쁨의 울림이 폭발합니다', 1.5); audio.play('reward');
    effect('ring', { x: run.player.x, y: run.player.y, radius: 210, color: '#ffd45f', life: .7 });
  }
  burst(enemy.x, enemy.y, critical ? '#fff4a9' : enemy.color, critical ? 10 : 5, 160);
  effect('text', { x: enemy.x, y: enemy.y - enemy.radius, text: `${critical ? '빛! ' : ''}${Math.round(amount)}`, color: critical ? '#fff3a3' : '#ffffff', life: .55, critical });
  run.hitstop = Math.max(run.hitstop, critical ? .045 : .018);
  run.camera.shake = Math.max(run.camera.shake, critical ? 8 : 3);
  audio.play('hit');
  if (enemy.hp <= 0) defeatEnemy(enemy);
}

function defeatEnemy(enemy) {
  if (enemy.dead) return;
  enemy.dead = true;
  run.score += Math.round(enemy.score * run.combo); run.kills += 1; run.combo = clamp(run.combo + .12, 1, 9.9); run.comboTimer = 2;
  run.player.joy = clamp(run.player.joy + (enemy.type === 'archon' ? 100 : 9), 0, 100);
  boostTruthSignal(enemy.type === 'archon' ? 100 : 1.4, enemy.type === 'archon');
  if (run.player.killJoy) run.player.joy = clamp(run.player.joy + run.player.killJoy, 0, 100);
  if (run.opening && !run.opening.complete && enemy.type !== 'archon') {
    run.opening.kills += 1;
    if (run.opening.kills >= run.opening.target) {
      run.opening.complete = true; run.player.joy = 0; run.player.joyTime = 5;
      run.score += 750; run.combo = Math.max(run.combo, 2.2); run.comboTimer = 2.5;
      boostTruthSignal(10, true);
      showToast('STEP 2 · 좋아요! SPACE 슬라이드로 피하고 Q 특수기로 반격하세요', 3);
      effect('ring', { x: run.player.x, y: run.player.y, radius: 280, color: '#ffd45f', life: .9, thick: true });
      burst(run.player.x, run.player.y, '#fff0a0', 34, 330); audio.play('reward');
    }
  }
  if (run.player.leech) run.player.hp = Math.min(run.player.maxHp, run.player.hp + run.player.leech);
  burst(enemy.x, enemy.y, enemy.color, enemy.type === 'archon' ? 80 : 18, enemy.type === 'archon' ? 420 : 250);
  effect('ring', { x: enemy.x, y: enemy.y, radius: enemy.radius * 3.4, color: enemy.color, life: enemy.type === 'archon' ? 1.2 : .45 });
  if (enemy.type === 'archon') finishRun(true);
}

function damagePlayer(amount, source) {
  const player = run.player;
  if (player.invuln > 0 || mode !== 'playing') return;
  if (player.hp - amount <= player.maxHp * .18 && run.mercyCharges > 0) {
    run.mercyCharges -= 1; player.hp = Math.max(player.hp, player.maxHp * .42); player.invuln = 2.2;
    effect('ring', { x: player.x, y: player.y, radius: 130, color: '#b8f7ff', life: .8, thick: true });
    burst(player.x, player.y, '#b8f7ff', 22, 250); showToast('말씀의 숨 고르기 · 체력 회복 + 2초 보호', 2); audio.play('reward'); return;
  }
  if (player.barrier > 0) {
    const absorbed = Math.min(player.barrier, amount);
    player.barrier -= absorbed; amount -= absorbed;
    effect('text', { x: player.x, y: player.y - 70, text: `보호 ${Math.round(absorbed)}`, color: '#b8f7ff', life: .55, critical: false });
    effect('ring', { x: player.x, y: player.y, radius: 72, color: '#b8f7ff', life: .35 });
    if (amount <= 0) { player.invuln = .22; audio.play('note'); return; }
  }
  player.hp -= amount; player.invuln = .72; player.hitFlash = .24; run.combo = 1; run.comboTimer = 0;
  const angle = Math.atan2(player.y - source.y, player.x - source.x);
  player.vx += Math.cos(angle) * 360; player.vy += Math.sin(angle) * 360;
  run.camera.damage = .55; run.camera.shake = 14; run.hitstop = .08;
  burst(player.x, player.y, '#ff557f', 16, 270); audio.play('hurt');
  if (player.hp <= 0) { player.hp = 0; finishRun(false); }
}

function boostTruthSignal(amount, announce = false) {
  if (!run?.truthSignal) return;
  const signal = run.truthSignal;
  const previous = signal.value;
  signal.value = Math.min(signal.max, signal.value + amount);
  signal.flash = .45;
  if (announce && signal.value > previous) {
    effect('text', { x: run.player.x, y: run.player.y - 86, text: `진리 신호 +${Math.round(signal.value - previous)}`, color: '#baffd2', life: .8, critical: true });
    effect('ring', { x: run.player.x, y: run.player.y, radius: 115, color: '#86f0b2', life: .65, thick: true });
  }
}

function slide() {
  if (!run || mode !== 'playing' || run.player.dashCd > 0) return;
  const player = run.player;
  let move = movementVector();
  if (Math.hypot(move.x, move.y) < .1) { move = { x: Math.cos(player.aim), y: Math.sin(player.aim) }; }
  const length = Math.max(.001, Math.hypot(move.x, move.y));
  player.slideDirX = move.x / length; player.slideDirY = move.y / length;
  player.slideTime = .18; player.slideRecovery = .12; player.slideAnim = .3; player.slideTrailTimer = 0;
  player.vx = player.slideDirX * 760; player.vy = player.slideDirY * 760;
  player.invuln = .32; player.dashCd = player.dashCooldown;
  if (player.dashAmp) player.ampTime = 1;
  effect('afterimage', { x: player.x, y: player.y, archetypeId: player.archetypeId, skinId: player.skinId, life: .24 });
  burst(player.x, player.y, ARCHETYPES[player.archetypeId].color, 7, 150); audio.play('dash');
}

function specialAttack() {
  if (!run || mode !== 'playing' || run.player.specialCd > 0) return;
  const player = run.player, archetype = player.archetypeId, skillId = player.skillId;
  player.specialCd = player.specialCooldown; player.invuln = .3; run.camera.shake = 16;
  player.specialAnimMax = archetype === 'qman' ? .48 : .64; player.specialAnim = player.specialAnimMax;
  if (player.barrierOnSpecial) player.barrier = Math.min(100, player.barrier + player.barrierOnSpecial);
  if (skillId === 'peter-wisdom-lantern') {
    const radius = 320 * player.area;
    for (const enemy of run.enemies) if (dist(player, enemy) < radius) damageEnemy(enemy, player.damage * 2.35, true, 520);
    run.enemyProjectiles = run.enemyProjectiles.filter(projectile => dist(player, projectile) > radius);
    effect('ring', { x: player.x, y: player.y, radius, color: '#b8f7ff', life: .7, thick: true });
    boostTruthSignal(4, true);
  } else if (skillId === 'peter-covenant-fence') {
    const radius = 245 * player.area;
    player.barrier = Math.min(100, player.barrier + 45); player.invuln = .65;
    for (const enemy of run.enemies) if (dist(player, enemy) < radius) damageEnemy(enemy, player.damage * 1.65, false, 680);
    run.enemyProjectiles = run.enemyProjectiles.filter(projectile => dist(player, projectile) > radius);
    effect('ring', { x: player.x, y: player.y, radius, color: '#79e7ff', life: 1, thick: true });
    boostTruthSignal(6, true);
  } else if (skillId === 'peter-path-of-light') {
    const aim = player.aim, range = 650 * player.area, width = 105 * player.area;
    for (const enemy of run.enemies) {
      const dx = enemy.x - player.x, dy = enemy.y - player.y;
      const along = dx * Math.cos(aim) + dy * Math.sin(aim);
      const side = Math.abs(-dx * Math.sin(aim) + dy * Math.cos(aim));
      if (along > 0 && along < range && side < width + enemy.radius) damageEnemy(enemy, player.damage * 3.1, true, 380);
    }
    effect('beam', { x: player.x, y: player.y, x2: player.x + Math.cos(aim) * range, y2: player.y + Math.sin(aim) * range, color: '#c5fbff', life: .55, wide: true });
    boostTruthSignal(3, true);
  } else if (skillId === 'qman-one-answer') {
    const aim = player.aim;
    for (let i = -6; i <= 6; i++) {
      const angle = aim + i * .105;
      run.projectiles.push({ id: entityId++, x: player.x, y: player.y, vx: Math.cos(angle) * 920, vy: Math.sin(angle) * 920, radius: 10, damage: player.damage * 1.45, life: .9, color: '#ffb15e', kind: 'qball', pierce: 2 + (player.projectilePierce ?? 0), chain: 0 });
    }
    effect('cone', { x: player.x, y: player.y, angle: aim, radius: 420, color: '#ff9b52', life: .34 });
  } else if (skillId === 'qman-why-rush') {
    const aim = player.aim, range = 520, width = 78;
    for (const enemy of run.enemies) {
      const dx = enemy.x - player.x, dy = enemy.y - player.y;
      const along = dx * Math.cos(aim) + dy * Math.sin(aim);
      const side = Math.abs(-dx * Math.sin(aim) + dy * Math.cos(aim));
      if (along > 0 && along < range && side < width + enemy.radius) damageEnemy(enemy, player.damage * 2.5, true, 260);
    }
    effect('beam', { x: player.x, y: player.y, x2: player.x + Math.cos(aim) * range, y2: player.y + Math.sin(aim) * range, color: '#ff9b52', life: .42, wide: true });
    player.slideDirX = Math.cos(aim); player.slideDirY = Math.sin(aim); player.slideTime = .25; player.slideRecovery = .1; player.slideAnim = .38; player.slideTrailTimer = 0; player.vx = player.slideDirX * 980; player.vy = player.slideDirY * 980; player.invuln = .58;
  } else if (skillId === 'qman-question-chain') {
    for (let i = 0; i < 10; i++) {
      const angle = i / 10 * TAU;
      run.projectiles.push({ id: entityId++, x: player.x, y: player.y, vx: Math.cos(angle) * 620, vy: Math.sin(angle) * 620, radius: 10, damage: player.damage * 1.75, life: 1.45, color: player.auraColor, kind: 'qball', pierce: 1 + (player.projectilePierce ?? 0), chain: 0, homing: true });
    }
    effect('ring', { x: player.x, y: player.y, radius: 260, color: player.auraColor, life: .62, thick: true });
  } else if (skillId === 'guitar-joy-chorus') {
    const targets = run.enemies.filter(enemy => dist(player, enemy) < 500 * player.area).sort((a, b) => dist(player, a) - dist(player, b)).slice(0, 12);
    let from = player;
    for (const target of targets) {
      damageEnemy(target, player.damage * 2.15, false, 180);
      effect('beam', { x: from.x, y: from.y, x2: target.x, y2: target.y, color: '#ffd45f', life: .32 });
      from = target;
    }
    effect('ring', { x: player.x, y: player.y, radius: 500 * player.area, color: '#d34b43', life: .75 });
  } else if (skillId === 'guitar-truth-solo') {
    const aim = player.aim;
    for (let i = -2; i <= 2; i++) {
      const angle = aim + i * .12;
      run.projectiles.push({ id: entityId++, x: player.x, y: player.y, vx: Math.cos(angle) * 760, vy: Math.sin(angle) * 760, radius: 13, damage: player.damage * 2.2, life: 1.05, color: '#ffd45f', kind: 'note', pierce: 4, chain: 1 + (player.extraChain ?? 0) });
    }
    effect('cone', { x: player.x, y: player.y, angle: aim, radius: 520, color: '#ffd45f', life: .52 });
  } else if (skillId === 'guitar-healing-chorus') {
    const radius = 370 * player.area;
    for (const enemy of run.enemies) if (dist(player, enemy) < radius) { damageEnemy(enemy, player.damage * 1.45, false, 250); enemy.slowTime = 3; }
    player.hp = Math.min(player.maxHp, player.hp + player.maxHp * .3);
    boostTruthSignal(8, true);
    effect('ring', { x: player.x, y: player.y, radius, color: '#86f0b2', life: 1, thick: true });
    effect('text', { x: player.x, y: player.y - 90, text: '마음 회복', color: '#baffd2', life: .8, critical: true });
  }
  audio.play('special');
}

function chainHit(origin, sourceEnemy, damage, chains) {
  let from = sourceEnemy;
  const hit = new Set([sourceEnemy.id]);
  for (let i = 0; i < chains; i++) {
    const next = run.enemies.filter(enemy => !enemy.dead && !hit.has(enemy.id) && dist(from, enemy) < 230).sort((a, b) => dist(from, a) - dist(from, b))[0];
    if (!next) break;
    hit.add(next.id); damageEnemy(next, damage * Math.pow(.72, i + 1), false, 80);
    effect('beam', { x: from.x, y: from.y, x2: next.x, y2: next.y, color: '#ffd45f', life: .23 });
    from = next;
  }
}

function enemyShoot(enemy, angle, speed = 300, count = 1, spread = .18, platform = 'noise') {
  for (let i = 0; i < count; i++) {
    const shotAngle = angle + (i - (count - 1) / 2) * spread;
    run.enemyProjectiles.push({ x: enemy.x, y: enemy.y, vx: Math.cos(shotAngle) * speed, vy: Math.sin(shotAngle) * speed, radius: enemy.type === 'archon' ? 10 : 7, damage: enemy.damage, life: 5, color: platform === 'youtube' ? '#ff1744' : platform === 'tiktok' ? '#76f7ef' : platform === 'instagram' ? '#e94b86' : enemy.type === 'archon' ? '#ffcf67' : '#ff6484', platform, echoTimer: platform === 'tiktok' ? .42 : 0, echoed: false });
  }
}

function updatePlayer(dt) {
  const player = run.player;
  player.attackCd -= dt; player.specialCd -= dt; player.dashCd -= dt; player.invuln -= dt; player.hitFlash -= dt; player.ampTime -= dt; player.joyTime -= dt;
  player.attackAnim = Math.max(0, player.attackAnim - dt); player.specialAnim = Math.max(0, player.specialAnim - dt); player.slideAnim = Math.max(0, player.slideAnim - dt);
  const move = movementVector();
  if (Math.hypot(move.x, move.y) > .08) { player.lastMoveX = move.x; player.lastMoveY = move.y; }
  if (player.slideTime > 0) {
    player.slideTime = Math.max(0, player.slideTime - dt);
    player.vx = player.slideDirX * 760; player.vy = player.slideDirY * 760;
    player.slideTrailTimer -= dt;
    if (!prefs.reducedMotion && player.slideTrailTimer <= 0) {
      player.slideTrailTimer = .065;
      effect('afterimage', { x: player.x, y: player.y, archetypeId: player.archetypeId, skinId: player.skinId, life: .18 });
    }
  } else if (player.slideRecovery > 0) {
    player.slideRecovery = Math.max(0, player.slideRecovery - dt);
    const braking = 1 - Math.exp(-dt * 19);
    player.vx = lerp(player.vx, move.x * player.speed, braking);
    player.vy = lerp(player.vy, move.y * player.speed, braking);
  } else {
    const acceleration = 1 - Math.exp(-dt * 13);
    player.vx = lerp(player.vx, move.x * player.speed, acceleration);
    player.vy = lerp(player.vy, move.y * player.speed, acceleration);
  }
  player.x += player.vx * dt; player.y += player.vy * dt;
  const arenaDistance = Math.hypot(player.x, player.y);
  if (arenaDistance > 820) { player.x = player.x / arenaDistance * 820; player.y = player.y / arenaDistance * 820; player.vx *= .35; player.vy *= .35; }
  let target = pointerWorld();
  if (input.touchAttack) { const enemy = nearestEnemy(); if (enemy) target = enemy; }
  player.aim = Math.atan2(target.y - player.y, target.x - player.x);
  if (input.pointer.down || input.keys.has('KeyJ') || input.touchAttack) playerAttack();
}

function updateEnemy(enemy, dt) {
  if (enemy.dead) return;
  enemy.flash -= dt; enemy.attackCd -= dt; enemy.timer -= dt; enemy.rotation += dt * .7;
  enemy.slowTime = Math.max(0, (enemy.slowTime ?? 0) - dt);
  if (enemy.type === 'archon') return updateBoss(enemy, dt);
  const player = run.player;
  const target = player;
  const dx = target.x - enemy.x, dy = target.y - enemy.y, distance = Math.max(1, Math.hypot(dx, dy));
  const nx = dx / distance, ny = dy / distance, speed = enemy.speed * (enemy.slowTime > 0 ? .55 : 1);
  if (enemy.type === 'husk') {
    enemy.vx = lerp(enemy.vx, nx * speed, 1 - Math.exp(-dt * 5));
    enemy.vy = lerp(enemy.vy, ny * speed, 1 - Math.exp(-dt * 5));
    if (enemy.state === 'seek' && distance < 315 && enemy.attackCd <= 0) { enemy.state = 'windup'; enemy.timer = .42; enemy.vx *= .2; enemy.vy *= .2; }
    if (enemy.state === 'windup') {
      enemy.vx *= .88; enemy.vy *= .88;
      if (enemy.timer <= 0) { enemyShoot(enemy, Math.atan2(dy, dx), 365, 3, .17, 'youtube'); effect('cone', { x: enemy.x, y: enemy.y, angle: Math.atan2(dy, dx), radius: 150, color: '#ff1744', life: .3 }); enemy.state = 'seek'; enemy.attackCd = 2.15; }
    }
  } else if (enemy.type === 'fang') {
    if (enemy.state === 'seek') {
      enemy.vx = lerp(enemy.vx, nx * speed, 1 - Math.exp(-dt * 5)); enemy.vy = lerp(enemy.vy, ny * speed, 1 - Math.exp(-dt * 5));
      if (distance < 340 && enemy.attackCd <= 0) { enemy.state = 'windup'; enemy.timer = .7; enemy.chargeAngle = Math.atan2(dy, dx); enemy.vx *= .15; enemy.vy *= .15; }
    } else if (enemy.state === 'windup') {
      enemy.vx *= .9; enemy.vy *= .9;
      if (enemy.timer <= 0) { enemy.state = 'charge'; enemy.timer = .32; enemy.vx = Math.cos(enemy.chargeAngle) * 620; enemy.vy = Math.sin(enemy.chargeAngle) * 620; }
    } else if (enemy.state === 'charge') {
      if (!prefs.reducedMotion && run.rng() < .55) addParticle(enemy.x, enemy.y, { color: run.rng() < .5 ? '#e94b86' : '#ffd45f', speed: 25, size: 4, life: .28, shape: 'diamond' });
      if (enemy.timer <= 0) { effect('filterPulse', { x: enemy.x, y: enemy.y, radius: 112, color: '#e94b86', life: .58, trigger: enemy }); enemy.state = 'seek'; enemy.attackCd = 2.1; }
    }
  } else if (enemy.type === 'seer') {
    const desired = distance < 300 ? -1 : distance > 440 ? 1 : 0;
    enemy.vx = lerp(enemy.vx, nx * speed * desired + -ny * 42, 1 - Math.exp(-dt * 4));
    enemy.vy = lerp(enemy.vy, ny * speed * desired + nx * 42, 1 - Math.exp(-dt * 4));
    if (enemy.state === 'seek' && enemy.attackCd <= 0) { enemy.state = 'windup'; enemy.timer = .62; enemy.chargeAngle = Math.atan2(dy, dx); }
    if (enemy.state === 'windup') {
      enemy.vx *= .92; enemy.vy *= .92;
      if (enemy.timer <= 0) { enemyShoot(enemy, enemy.chargeAngle, 330, run.wave >= 2 ? 3 : 2, .18, 'tiktok'); enemy.state = 'seek'; enemy.attackCd = 2.4; }
    }
  } else if (enemy.type === 'titan') {
    enemy.vx = lerp(enemy.vx, nx * speed, 1 - Math.exp(-dt * 3)); enemy.vy = lerp(enemy.vy, ny * speed, 1 - Math.exp(-dt * 3));
    if (distance < 250 && enemy.attackCd <= 0) {
      const sideX = -ny * 68, sideY = nx * 68;
      for (let i = -1; i <= 1; i++) effect('feedDrop', { x: target.x + sideX * i, y: target.y + sideY * i, radius: 54, color: i ? '#ff1744' : '#ffd45f', life: .72 + Math.abs(i) * .12, trigger: enemy });
      enemy.attackCd = 2.8;
    }
  }
  enemy.x += enemy.vx * dt; enemy.y += enemy.vy * dt;
  enemy.vx *= Math.pow(.93, dt * 60); enemy.vy *= Math.pow(.93, dt * 60);
  const targetRadius = player.radius;
  if (distance < enemy.radius + targetRadius + 2 && enemy.attackCd <= 0) {
    damagePlayer(enemy.damage, enemy);
    enemy.attackCd = enemy.type === 'husk' ? 1.1 : 1.5;
  }
}

function updateBoss(boss, dt) {
  const player = run.player;
  const dx = player.x - boss.x, dy = player.y - boss.y, distance = Math.max(1, Math.hypot(dx, dy));
  const nx = dx / distance, ny = dy / distance;
  const hpRatio = boss.hp / boss.maxHp;
  boss.phase = hpRatio < .42 ? 3 : hpRatio < .72 ? 2 : 1;
  if (boss.state === 'intro') { boss.vx *= .9; boss.vy *= .9; if (boss.timer <= 0) { boss.state = 'seek'; boss.attackCd = .5; } }
  else if (boss.state === 'seek') {
    const desired = distance > 330 ? 1 : distance < 210 ? -1 : 0;
    boss.vx = lerp(boss.vx, nx * boss.speed * desired + -ny * 35, 1 - Math.exp(-dt * 2.5));
    boss.vy = lerp(boss.vy, ny * boss.speed * desired + nx * 35, 1 - Math.exp(-dt * 2.5));
    if (boss.attackCd <= 0) {
      boss.pattern = (boss.pattern + 1) % 3;
      if (boss.pattern === 0) { boss.state = 'novaWindup'; boss.timer = .9; }
      if (boss.pattern === 1) { boss.state = 'dashWindup'; boss.timer = .8; boss.chargeAngle = Math.atan2(dy, dx); }
      if (boss.pattern === 2) { boss.state = 'summon'; boss.timer = .75; }
      boss.vx *= .2; boss.vy *= .2;
    }
  } else if (boss.state === 'novaWindup' && boss.timer <= 0) {
    const count = 12 + boss.phase * 4;
    const platforms = ['youtube', 'instagram', 'tiktok'];
    for (let i = 0; i < count; i++) enemyShoot(boss, i / count * TAU + boss.rotation, 220 + boss.phase * 28, 1, .18, platforms[i % platforms.length]);
    effect('ring', { x: boss.x, y: boss.y, radius: 250, color: '#ffcf67', life: .55 });
    boss.state = 'seek'; boss.attackCd = 1.5;
  } else if (boss.state === 'dashWindup' && boss.timer <= 0) {
    boss.state = 'dash'; boss.timer = .45; boss.vx = Math.cos(boss.chargeAngle) * 660; boss.vy = Math.sin(boss.chargeAngle) * 660;
  } else if (boss.state === 'dash' && boss.timer <= 0) { boss.state = 'seek'; boss.attackCd = 1.1; }
  else if (boss.state === 'summon' && boss.timer <= 0) {
    for (let i = 0; i < boss.phase; i++) { const minion = spawnEnemy(i % 2 ? 'fang' : 'husk'); minion.x = boss.x + (run.rng() - .5) * 190; minion.y = boss.y + (run.rng() - .5) * 190; }
    boss.state = 'seek'; boss.attackCd = 1.8;
  }
  boss.x += boss.vx * dt; boss.y += boss.vy * dt;
  boss.vx *= Math.pow(.965, dt * 60); boss.vy *= Math.pow(.965, dt * 60);
  if (distance < boss.radius + player.radius && boss.attackCd <= .2) damagePlayer(boss.damage, boss);
}

function updateProjectiles(dt) {
  for (const projectile of run.projectiles) {
    if (projectile.homing) {
      const target = run.enemies.filter(enemy => !enemy.dead).sort((a, b) => Math.hypot(projectile.x - a.x, projectile.y - a.y) - Math.hypot(projectile.x - b.x, projectile.y - b.y))[0];
      if (target) {
        const current = Math.atan2(projectile.vy, projectile.vx), desired = Math.atan2(target.y - projectile.y, target.x - projectile.x);
        const angle = current + angleDelta(desired, current) * Math.min(1, dt * 5.8), speed = Math.hypot(projectile.vx, projectile.vy);
        projectile.vx = Math.cos(angle) * speed; projectile.vy = Math.sin(angle) * speed;
      }
    }
    projectile.x += projectile.vx * dt; projectile.y += projectile.vy * dt; projectile.life -= dt;
    if (!prefs.reducedMotion && run.rng() < .5) addParticle(projectile.x, projectile.y, { color: projectile.color, speed: 20, size: 2, life: .18 });
    for (const enemy of run.enemies) {
      if (enemy.dead || projectile.life <= 0) continue;
      if (Math.hypot(projectile.x - enemy.x, projectile.y - enemy.y) < projectile.radius + enemy.radius) {
        const result = damageRoll(projectile.damage, run.player); damageEnemy(enemy, result.amount, result.critical, 100);
        if (projectile.chain) chainHit(projectile, enemy, projectile.damage, projectile.chain);
        if (projectile.pierce > 0) { projectile.pierce -= 1; projectile.x += projectile.vx * .02; projectile.y += projectile.vy * .02; }
        else projectile.life = 0;
      }
    }
  }
  run.projectiles = run.projectiles.filter(projectile => projectile.life > 0);
  const echoShots = [];
  for (const projectile of run.enemyProjectiles) {
    projectile.echoTimer -= dt;
    projectile.x += projectile.vx * dt; projectile.y += projectile.vy * dt; projectile.life -= dt;
    if (projectile.platform === 'tiktok' && !projectile.echoed && projectile.echoTimer <= 0) {
      projectile.echoed = true;
      const angle = Math.atan2(projectile.vy, projectile.vx), speed = Math.hypot(projectile.vx, projectile.vy) * .82;
      for (const offset of [-.22, .22]) echoShots.push({ ...projectile, x: projectile.x, y: projectile.y, vx: Math.cos(angle + offset) * speed, vy: Math.sin(angle + offset) * speed, damage: projectile.damage * .62, life: Math.min(2.7, projectile.life), radius: projectile.radius * .84, color: offset < 0 ? '#61f5ee' : '#ff5aa5', echoed: true, echoTimer: -1 });
      effect('ring', { x: projectile.x, y: projectile.y, radius: 42, color: '#61f5ee', life: .32 });
    }
    const projectileTarget = run.player;
    const projectileTargetRadius = run.player.radius;
    if (Math.hypot(projectile.x - projectileTarget.x, projectile.y - projectileTarget.y) < projectile.radius + projectileTargetRadius) {
      damagePlayer(projectile.damage, projectile); projectile.life = 0;
    }
  }
  run.enemyProjectiles.push(...echoShots);
  run.enemyProjectiles = run.enemyProjectiles.filter(projectile => projectile.life > 0 && Math.hypot(projectile.x, projectile.y) < 1300);
}

function updateParticles(dt) {
  for (const particle of run.particles) {
    particle.life -= dt; particle.vy += particle.gravity * dt; particle.x += particle.vx * dt; particle.y += particle.vy * dt;
    particle.vx *= Math.pow(.96, dt * 60); particle.vy *= Math.pow(.96, dt * 60); particle.rotation += dt * 2;
  }
  run.particles = run.particles.filter(particle => particle.life > 0);
  for (const fx of run.effects) {
    fx.life -= dt;
    if (['dangerRing', 'filterPulse', 'feedDrop'].includes(fx.type) && fx.life <= 0 && !fx.trigger.dead) {
      const target = run.player;
      const origin = fx.type === 'dangerRing' ? fx.trigger : fx;
      if (dist(origin, target) < fx.radius) {
        damagePlayer(fx.trigger.damage * (fx.type === 'filterPulse' ? .72 : 1), fx.trigger); if (fx.type === 'filterPulse') { run.player.vx *= .25; run.player.vy *= .25; }
      }
      fx.type = 'resolved';
    }
  }
  run.effects = run.effects.filter(fx => fx.life > 0);
}

function updateWave(dt) {
  if (run.opening && !run.opening.complete) return;
  if (run.phase === 'wave') {
    run.waveTime -= dt; run.spawnTimer -= dt;
    if (run.spawnTimer <= 0 && run.waveTime > 0) {
      const pool = run.wave === 1 ? ['husk', 'fang', 'seer'] : run.wave === 2 ? ['husk', 'fang', 'seer', 'fang', 'seer'] : ['husk', 'fang', 'seer', 'titan'];
      spawnEnemy(choose(run.rng, pool));
      if (run.wave >= 3 && run.rng() < .14) spawnEnemy(choose(run.rng, pool));
      const interval = [1.62, 1.24, .94][clamp(run.wave - 1, 0, 2)];
      run.spawnTimer = Math.max(.7, interval - run.elapsed * .0008);
    }
    if (run.waveTime <= 0) run.phase = 'cleanup';
  }
  if (run.phase === 'cleanup' && run.enemies.every(enemy => enemy.dead)) {
    run.enemies = [];
    showQuiz(run.wave - 1);
  }
}

function update(dt) {
  menuTime += dt;
  if (mode !== 'playing' || !run) return;
  if (run.hitstop > 0) { run.hitstop -= dt; updateParticles(dt * .25); return; }
  run.elapsed += dt;
  run.truthSignal.flash = Math.max(0, run.truthSignal.flash - dt);
  updatePlayer(dt);
  for (const enemy of run.enemies) updateEnemy(enemy, dt);
  updateProjectiles(dt); updateParticles(dt); updateWave(dt); audio.update(dt);
  run.enemies = run.enemies.filter(enemy => !enemy.dead);
  if (run.comboTimer > 0) run.comboTimer -= dt; else run.combo = lerp(run.combo, 1, 1 - Math.exp(-dt * 3.5));
  run.camera.x = lerp(run.camera.x, run.player.x, 1 - Math.exp(-dt * 5));
  run.camera.y = lerp(run.camera.y, run.player.y, 1 - Math.exp(-dt * 5));
  run.camera.shake = Math.max(0, run.camera.shake - dt * 32); run.camera.flash = Math.max(0, run.camera.flash - dt * 3); run.camera.damage = Math.max(0, run.camera.damage - dt * 2.4);
  updateHud();
}

function updateHud() {
  const player = run.player;
  ui.healthFill.style.width = `${clamp(player.hp / player.maxHp * 100, 0, 100)}%`;
  ui.healthText.textContent = `${Math.ceil(player.hp)} / ${Math.ceil(player.maxHp)}${player.barrier > 0 ? `  +${Math.ceil(player.barrier)}` : ''}`;
  ui.overdriveFill.style.width = `${player.joyTime > 0 ? 100 : player.joy}%`;
  ui.levelText.textContent = `LV.${String(player.level).padStart(2, '0')}`;
  ui.score.textContent = String(Math.round(run.score)).padStart(6, '0');
  ui.combo.textContent = `×${run.combo.toFixed(1)} JOY`;
  ui.combo.style.transform = `scale(${1 + Math.min(.18, (run.combo - 1) * .025)})`;
  ui.timer.textContent = run.phase === 'boss' ? 'BOSS' : run.phase === 'cleanup' ? 'CLEAR' : formatTime(run.waveTime);
  const chapterNames = ['SHORTS FEED', 'REELS STREAM', 'LIVE SIGNAL'];
  ui.objective.textContent = run.opening && !run.opening.complete ? `STEP 1 · J 사격 연습 ${run.opening.kills}/${run.opening.target}` : run.phase === 'boss' ? 'FINAL · 왜곡 알고리즘' : run.phase === 'cleanup' ? '남은 왜곡 정리' : `CHAPTER 0${run.wave} · ${chapterNames[run.wave - 1]}`;
  ui.seedText.textContent = `SEED ${String(run.seed).padStart(6, '0')}`;
  ui.specialCooldown.style.width = `${clamp(1 - player.specialCd / player.specialCooldown, 0, 1) * 100}%`;
  ui.dashCooldown.style.width = `${clamp(1 - player.dashCd / player.dashCooldown, 0, 1) * 100}%`;
  ui.truthFill.style.width = `${clamp(run.truthSignal.value / run.truthSignal.max * 100, 0, 100)}%`;
  ui.truthText.textContent = `${Math.ceil(run.truthSignal.value)}% 연결`;
  const boss = run.boss;
  ui.bossBar.classList.toggle('hidden', !boss || boss.dead);
  if (boss && !boss.dead) { ui.bossFill.style.width = `${clamp(boss.hp / boss.maxHp * 100, 0, 100)}%`; ui.bossPhase.textContent = `PHASE ${['I','II','III'][boss.phase - 1]}`; }
}

function showQuiz(index) {
  const item = CATECHISM[clamp(index, 0, CATECHISM.length - 1)];
  mode = 'quiz'; ui.quiz.classList.remove('hidden'); ui.touchControls.classList.add('hidden');
  ui.quizNumber.textContent = `QUESTION ${String(item.number).padStart(2, '0')}`;
  ui.quizQuestion.textContent = item.question; ui.quizFeedback.classList.add('hidden');
  ui.quizChoices.classList.remove('hidden');
  ui.quizChoices.innerHTML = item.choices.map((choice, choiceIndex) => `<button class="quiz-choice" data-index="${choiceIndex}"><span>${choiceIndex + 1}</span>${choice}</button>`).join('');
  ui.quizChoices.querySelectorAll('button').forEach(button => button.addEventListener('click', () => answerQuiz(item, Number(button.dataset.index))));
  ui.quizContinue.onclick = () => { ui.quiz.classList.add('hidden'); showRewards(); };
}

function answerQuiz(item, answer) {
  const correct = answer === item.correct;
  ui.quizChoices.querySelectorAll('button').forEach((button, index) => {
    button.disabled = true;
    if (index === item.correct) button.classList.add('correct');
    if (index === answer && !correct) button.classList.add('wrong');
  });
  if (correct) { run.score += 750 * run.wave; run.correctAnswers += 1; meta.questions += 1; boostTruthSignal(22, true); audio.play('correct'); }
  else audio.play('wrong');
  ui.quizVerdict.textContent = correct ? '정답 · 진리 신호 회복' : '괜찮아요 · 이제 함께 기억해요';
  ui.quizVerdict.classList.toggle('wrong', !correct);
  ui.quizAnswer.textContent = item.shortAnswer; ui.quizInsight.textContent = item.insight;
  ui.quizVideo.textContent = `${item.episode} ↗`; ui.quizVideo.href = item.video;
  ui.quizFeedback.classList.remove('hidden');
  localStorage.setItem(META_KEY, JSON.stringify(meta));
}

function showRewards() {
  mode = 'reward'; ui.reward.classList.remove('hidden'); ui.quiz.classList.add('hidden');
  run.rerolls = Math.max(0, run.rerolls); renderRewardChoices(); audio.play('reward');
}

function renderRewardChoices() {
  const choices = rollUpgradeChoices(run.rng, run.player.upgrades, 3);
  const rarityColors = { COMMON: '#78d6df', RARE: '#ffd45f', MYTHIC: '#ff77a0' };
  ui.rewardCards.innerHTML = choices.map(item => `<button class="reward-card" data-id="${item.id}" style="--rarity:${rarityColors[item.rarity]}"><span class="reward-icon">${item.icon}</span><span class="reward-rarity">${item.rarity}</span><h3>${item.name}</h3><p>${item.desc}</p></button>`).join('');
  ui.rewardCards.querySelectorAll('.reward-card').forEach(card => card.addEventListener('click', () => selectReward(card.dataset.id)));
  ui.rerollCount.textContent = run.rerolls;
  ui.rerollBtn.disabled = run.rerolls <= 0; ui.rerollBtn.style.opacity = run.rerolls <= 0 ? '.4' : '1';
}
ui.rerollBtn.addEventListener('click', () => { if (run?.rerolls > 0) { run.rerolls -= 1; renderRewardChoices(); audio.play('note'); } });

function selectReward(id) {
  applyUpgrade(run.player, id); audio.play('reward'); ui.reward.classList.add('hidden');
  if (run.wave < 3) {
    run.wave += 1; run.waveTime = WAVE_DURATION; run.phase = 'wave'; run.spawnTimer = 1.5; run.rerolls = 1; run.mercyCharges = Math.max(1, run.mercyCharges); run.player.hp = Math.min(run.player.maxHp, run.player.hp + run.player.maxHp * .24); boostTruthSignal(7, true);
    localStorage.setItem(SAVE_KEY, JSON.stringify(makeRunSave(run)));
    mode = 'playing'; ui.touchControls.classList.toggle('hidden', !TOUCH_MODE); lastTime = performance.now();
    showToast(`문답 ${run.wave - 1}의 빛이 웨민소 신호에 이어졌습니다`, 1.8);
  } else {
    localStorage.removeItem(SAVE_KEY); mode = 'playing'; ui.touchControls.classList.toggle('hidden', !TOUCH_MODE);
    run.player.hp = Math.min(run.player.maxHp, run.player.hp + run.player.maxHp * .28); startBoss(); lastTime = performance.now();
  }
}

function finishRun(victory) {
  if (mode === 'result') return;
  mode = 'result'; localStorage.removeItem(SAVE_KEY); ui.touchControls.classList.add('hidden'); ui.result.classList.remove('hidden');
  const score = Math.round(run.score + (victory ? 4000 : 0) + run.correctAnswers * 500);
  const earned = Math.max(1, Math.floor(score / 1200) + run.correctAnswers * 2 + (victory ? 8 : 0));
  const isBest = score > meta.best;
  meta.best = Math.max(meta.best, score); meta.shards += earned; if (victory) meta.clears += 1;
  localStorage.setItem(META_KEY, JSON.stringify(meta));
  ui.resultKicker.textContent = victory ? 'THE TRUTH SIGNAL RETURNS' : 'THE LIGHT STILL REMAINS';
  ui.resultTitle.textContent = victory ? '진리 신호 전 세계 연결' : '다시 기억할 시간';
  ui.resultLine.textContent = victory ? `세 문답 중 ${run.correctAnswers}개의 빛을 바로 찾고 신앙의 기억을 다시 연결했습니다.` : '실패는 끝이 아니라, 말씀을 더 분명히 기억하는 시작입니다.';
  ui.finalScore.textContent = String(score).padStart(6, '0'); ui.finalTime.textContent = formatTime(run.elapsed);
  ui.finalCombo.textContent = `×${run.maxCombo.toFixed(1)}`; ui.finalShards.textContent = `+${String(earned).padStart(2, '0')}`;
  const classCode = { peter: 'P', qman: 'Q', guitarman: 'G' }[run.player.archetypeId];
  const challengeCode = `WQ-${String(run.seed).padStart(6, '0')}-${classCode}-${String(score).padStart(6, '0')}`;
  lastResult = { victory, score, earned, time: run.elapsed, combo: run.maxCombo, seed: run.seed, character: run.player.archetypeId, correct: run.correctAnswers, code: challengeCode };
  ui.runCode.textContent = `CHALLENGE CODE · ${challengeCode}`;
  ui.newBest.classList.toggle('hidden', !isBest); audio.play(victory ? 'win' : 'wrong');
}

async function shareResult() {
  if (!lastResult) return;
  const character = ARCHETYPES[lastResult.character].name;
  const text = `웨민소 진리 신호 챌린지 · ${character} · ${String(lastResult.score).padStart(6, '0')}점 · 문답 ${lastResult.correct}/3 정답 · ${lastResult.code} #웨민소 #웨민소퀘스트`;
  const shareData = { title: '웨민소: 진리 신호 수호대', text, url: `${location.origin}${location.pathname}?seed=${lastResult.seed}` };
  try {
    if (navigator.share) await navigator.share(shareData);
    else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(`${text}\n${shareData.url}`); showToast('챌린지 문구와 링크를 복사했습니다', 2); }
    else copyTextFallback(`${text}\n${shareData.url}`);
  } catch (error) {
    if (error?.name !== 'AbortError') { copyTextFallback(`${text}\n${shareData.url}`); }
  }
}

function copyTextFallback(text) {
  const area = document.createElement('textarea'); area.value = text; area.style.position = 'fixed'; area.style.opacity = '0';
  document.body.appendChild(area); area.select(); document.execCommand('copy'); area.remove();
  showToast('챌린지 문구와 링크를 복사했습니다', 2);
}

function posterText(context, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' '); let line = '', row = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (context.measureText(test).width > maxWidth && line) { context.fillText(line, x, y + row * lineHeight); line = word; row += 1; }
    else line = test;
  }
  context.fillText(line, x, y + row * lineHeight);
  return y + (row + 1) * lineHeight;
}

function downloadSharePoster() {
  if (!lastResult) return;
  const poster = document.createElement('canvas'); poster.width = 1080; poster.height = 1920;
  const paint = poster.getContext('2d');
  const archetype = ARCHETYPES[lastResult.character];
  const gradient = paint.createLinearGradient(0, 0, 1080, 1920);
  gradient.addColorStop(0, '#77d5de'); gradient.addColorStop(.5, '#b7e6d7'); gradient.addColorStop(1, '#ffe4a2');
  paint.fillStyle = gradient; paint.fillRect(0, 0, 1080, 1920);
  paint.globalAlpha = .1; paint.strokeStyle = '#10294a'; paint.lineWidth = 4;
  for (let i = -900; i < 1900; i += 110) { paint.beginPath(); paint.moveTo(0, i); paint.lineTo(1080, i + 1080); paint.stroke(); paint.beginPath(); paint.moveTo(1080, i); paint.lineTo(0, i + 1080); paint.stroke(); }
  paint.globalAlpha = 1;
  if (weminsoLogoImage.complete && weminsoLogoImage.naturalWidth) paint.drawImage(weminsoLogoImage, 68, 74, 650, 650 * weminsoLogoImage.naturalHeight / weminsoLogoImage.naturalWidth);
  paint.textAlign = 'left'; paint.fillStyle = '#10294a'; paint.font = '900 26px Noto Sans KR'; paint.fillText('DAILY TRUTH SIGNAL CHALLENGE', 72, 246);
  paint.font = '900 104px Black Han Sans, Noto Sans KR'; paint.fillText('진리 신호 수호대', 66, 390);
  paint.fillStyle = '#ffffff'; paint.fillText('QUEST 01', 66, 495);
  paint.save(); paint.translate(540, 940); paint.fillStyle = 'rgba(255,255,255,.5)'; paint.beginPath(); paint.arc(0, 0, 320, 0, TAU); paint.fill(); paint.clip();
  const image = portraits[lastResult.character];
  if (image?.complete) {
    const ratio = Math.max(650 / image.naturalWidth, 700 / image.naturalHeight);
    const drawW = image.naturalWidth * ratio, drawH = image.naturalHeight * ratio;
    paint.drawImage(image, -drawW / 2, -drawH * .34, drawW, drawH);
  }
  paint.restore();
  paint.strokeStyle = archetype.color; paint.lineWidth = 22; paint.beginPath(); paint.arc(540, 940, 320, 0, TAU); paint.stroke();
  paint.fillStyle = '#10294a'; paint.textAlign = 'center'; paint.font = '900 42px Noto Sans KR'; paint.fillText(archetype.name, 540, 1325);
  paint.font = '800 24px Noto Sans KR'; paint.globalAlpha = .65; paint.fillText(archetype.role, 540, 1370); paint.globalAlpha = 1;
  paint.textAlign = 'left'; paint.fillStyle = '#10294a'; paint.font = '900 32px Noto Sans KR'; paint.fillText('SCORE', 74, 1490);
  paint.font = '900 100px Noto Sans KR'; paint.fillText(String(lastResult.score).padStart(6, '0'), 68, 1590);
  paint.font = '800 28px Noto Sans KR'; paint.fillText(`문답 ${lastResult.correct}/3  ·  MAX JOY ×${lastResult.combo.toFixed(1)}  ·  ${formatTime(lastResult.time)}`, 74, 1660);
  paint.fillStyle = '#10294a'; paint.globalAlpha = .12; paint.beginPath(); paint.roundRect(62, 1718, 956, 126, 28); paint.fill(); paint.globalAlpha = 1;
  paint.fillStyle = '#10294a'; paint.font = '900 25px Noto Sans KR'; posterText(paint, '사람의 제일 되는 목적은 하나님을 영화롭게 하고 영원토록 그분을 즐거워하는 것입니다.', 94, 1765, 880, 37);
  paint.font = '800 21px Noto Sans KR'; paint.fillText(`#웨민소  #웨민소퀘스트  ·  ${lastResult.code}`, 74, 1890);
  const dataUrl = poster.toDataURL('image/png');
  ui.posterImage.src = dataUrl; ui.posterDownloadLink.href = dataUrl;
  ui.posterDownloadLink.download = `weminso-${lastResult.code}.png`;
  ui.posterPreview.classList.remove('hidden');
}

function drawMenuBackground(time) {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#75d2dc'); gradient.addColorStop(.55, '#a6e3df'); gradient.addColorStop(1, '#f8eabb');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = .2;
  for (let i = 0; i < 14; i++) {
    const x = (i * 173 + time * (8 + i % 4)) % (width + 200) - 100;
    const y = (i * 97 + Math.sin(time * .3 + i) * 50) % (height + 200) - 100;
    ctx.fillStyle = i % 3 ? '#ffffff' : '#ffcf67'; ctx.beginPath(); ctx.arc(x, y, 3 + i % 5, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWorld(time) {
  if (!run) return drawMenuBackground(time);
  const camera = run.camera;
  const shakeX = prefs.reducedMotion ? 0 : (run.rng() - .5) * camera.shake;
  const shakeY = prefs.reducedMotion ? 0 : (run.rng() - .5) * camera.shake;
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#0d4262'); bg.addColorStop(1, '#092b4c'); ctx.fillStyle = bg; ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2 - camera.x + shakeX, height / 2 - camera.y + shakeY);
  drawArena(time);
  drawScenery(time);
  drawEffects('below');
  const enemies = run.enemies.filter(enemy => !enemy.dead).sort((a, b) => a.y - b.y);
  for (const enemy of enemies) drawEnemy(enemy, time);
  drawProjectiles(); drawParticles(); drawEffects('above');
  // Keep the selected hero fully readable above scenery, enemies and combat VFX.
  drawPlayer(run.player, time);
  ctx.restore();
  if (camera.damage > 0) {
    const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * .15, width / 2, height / 2, Math.max(width, height) * .65);
    vignette.addColorStop(0, 'rgba(255,40,85,0)'); vignette.addColorStop(1, `rgba(255,35,80,${camera.damage * .45})`);
    ctx.fillStyle = vignette; ctx.fillRect(0, 0, width, height);
  }
}

function drawArena(time) {
  ctx.save();
  const arena = ctx.createRadialGradient(0, 0, 100, 0, 0, 940);
  arena.addColorStop(0, '#176888'); arena.addColorStop(.72, '#105574'); arena.addColorStop(1, '#0a3857');
  ctx.fillStyle = arena; ctx.beginPath(); ctx.arc(0, 0, 920, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(205,249,240,.09)'; ctx.lineWidth = 1;
  ctx.save(); ctx.rotate(Math.PI / 4);
  for (let i = -1120; i <= 1120; i += 80) { ctx.beginPath(); ctx.moveTo(i, -1120); ctx.lineTo(i, 1120); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-1120, i); ctx.lineTo(1120, i); ctx.stroke(); }
  ctx.restore();
  ctx.setLineDash([26, 12]); ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(255,255,255,.15)'; ctx.beginPath(); ctx.arc(0, 0, 860, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  const lit = run.phase === 'boss' ? 3 : Math.max(0, run.wave - 1);
  const colors = ['#78d6df', '#ffd45f', '#ff779e'];
  for (let i = 0; i < 3; i++) {
    const start = -Math.PI / 2 + i * TAU / 3 + .08;
    ctx.strokeStyle = i < lit ? colors[i] : 'rgba(255,255,255,.1)'; ctx.lineWidth = i < lit ? 11 : 5;
    ctx.shadowColor = colors[i]; ctx.shadowBlur = i < lit ? 18 : 0;
    ctx.beginPath(); ctx.arc(0, 0, 875, start, start + TAU / 3 - .16); ctx.stroke();
  }
  ctx.shadowBlur = 0;
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + i * TAU / 3;
    const x = Math.cos(a) * 875, y = Math.sin(a) * 875;
    ctx.fillStyle = i < lit ? colors[i] : '#315f76'; ctx.beginPath(); ctx.arc(x, y, 22 + Math.sin(time * 3 + i) * 2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#0a3555'; ctx.font = '900 13px Noto Sans KR'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), x, y);
  }
  ctx.restore();
}

function drawScenery(time) {
  for (const item of run.scenery) {
    ctx.save(); ctx.translate(item.x, item.y); ctx.scale(item.size, item.size);
    if (item.kind === 'clip') {
      ctx.rotate(Math.sin(item.phase) * .18);
      ctx.fillStyle = 'rgba(7,29,53,.34)'; ctx.strokeStyle = 'rgba(143,238,255,.22)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(-17, -29, 34, 58, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(8, 0); ctx.lineTo(-4, 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,106,142,.34)'; ctx.beginPath(); ctx.arc(-9, 21, 2.5, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(-3, 19, 12, 4);
    } else if (item.kind === 'comment') {
      ctx.rotate(Math.sin(item.phase) * .12); ctx.fillStyle = 'rgba(255,255,255,.1)';
      ctx.beginPath(); ctx.roundRect(-23, -10, 46, 20, 8); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-9, 9); ctx.lineTo(-15, 17); ctx.lineTo(-3, 10); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.19)'; ctx.fillRect(-14, -3, 19, 3); ctx.fillRect(-14, 3, 28, 3);
    } else {
      const pulse = .45 + Math.sin(time * 2 + item.phase) * .16; ctx.strokeStyle = `rgba(120,231,255,${pulse})`; ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 6, 6 + i * 7, Math.PI * 1.17, Math.PI * 1.83); ctx.stroke(); }
      ctx.fillStyle = '#ffd45f'; ctx.shadowColor = '#ffd45f'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(0, 6, 3, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
}

function drawPortraitToken(archetypeId, x, y, radius, alpha = 1) {
  const image = portraits[archetypeId], archetype = ARCHETYPES[archetypeId];
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x, y);
  ctx.shadowColor = archetype.color; ctx.shadowBlur = 18;
  ctx.fillStyle = archetype.color; ctx.beginPath(); ctx.arc(0, 0, radius + 4, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.arc(0, 0, radius, 0, TAU); ctx.clip(); ctx.fillStyle = '#fffaf0'; ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  if (image?.complete && image.naturalWidth) {
    const portraitCrop = {
      peter: [.29, .015, .42, .34],
      qman: [.27, .015, .46, .47],
      guitarman: [.26, .015, .48, .43],
    }[archetypeId] ?? [0, 0, 1, .55];
    const [cx, cy, cw, ch] = portraitCrop;
    ctx.drawImage(
      image,
      image.naturalWidth * cx, image.naturalHeight * cy,
      image.naturalWidth * cw, image.naturalHeight * ch,
      -radius, -radius, radius * 2, radius * 2.12,
    );
  } else { ctx.fillStyle = archetype.color; ctx.fillRect(-radius, -radius, radius * 2, radius * 2); }
  ctx.restore();
}

function drawFullBodyCharacter(archetypeId, x, groundY, heightPx, alpha = 1, aim = 0, pose = {}) {
  const image = pose.image ?? portraits[archetypeId];
  if (!image?.complete || !image.naturalWidth) return false;
  const widthPx = heightPx * image.naturalWidth / image.naturalHeight;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, groundY);
  ctx.translate(pose.offsetX ?? 0, pose.offsetY ?? 0);
  ctx.rotate((pose.rotation ?? 0) + clamp(Math.cos(aim) * .025, -.025, .025));
  ctx.scale(pose.scaleX ?? 1, pose.scaleY ?? 1);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.shadowColor = 'rgba(3,16,34,.46)';
  ctx.shadowBlur = 10;
  ctx.filter = `${pose.filter ?? 'brightness(1)'} drop-shadow(0 0 ${pose.glow ?? 0}px ${pose.aura ?? 'transparent'})`;
  ctx.drawImage(image, -widthPx / 2, -heightPx, widthPx, heightPx);
  ctx.restore();
  return true;
}

function drawPlayer(player, time) {
  ctx.save(); ctx.translate(player.x, player.y);
  const archetype = ARCHETYPES[player.archetypeId];
  const moving = Math.hypot(player.vx, player.vy) > 20;
  const bob = prefs.reducedMotion ? 0 : moving ? Math.sin(time * 11) * 2 : Math.sin(time * 3) * 1.3;
  ctx.globalAlpha = player.invuln > 0 && Math.floor(time * 18) % 2 ? .45 : 1;
  const characterHeight = player.archetypeId === 'peter' ? 136 : player.archetypeId === 'qman' ? 124 : 130;
  const groundY = 27 + bob;
  let pose = { filter: player.skinFilter, aura: player.auraColor, glow: player.specialAnim > 0 ? 14 : 0 };
  let actionProgress = 0;
  if (!prefs.reducedMotion && player.attackAnim > 0) {
    const progress = 1 - player.attackAnim / player.attackAnimMax;
    actionProgress = progress;
    const strike = Math.sin(progress * Math.PI);
    if (player.archetypeId === 'peter') pose = { ...pose, rotation: player.attackSide * (-.12 + progress * .24), offsetX: Math.cos(player.aim) * strike * 15, scaleX: 1 + strike * .08, scaleY: 1 - strike * .06 };
    if (player.archetypeId === 'qman') pose = { ...pose, rotation: player.attackSide * strike * .12, offsetX: Math.cos(player.aim) * strike * 19, offsetY: -strike * 6, scaleX: 1 + strike * .12, scaleY: 1 - strike * .08 };
    if (player.archetypeId === 'guitarman') pose = { ...pose, rotation: player.attackSide * (-.06 + progress * .12), offsetY: -strike * 7, scaleX: 1 + strike * .06, scaleY: 1 + strike * .05 };
  }
  if (!prefs.reducedMotion && player.specialAnim > 0) {
    const progress = 1 - player.specialAnim / player.specialAnimMax, pulse = Math.sin(progress * Math.PI);
    actionProgress = progress;
    pose = { ...pose, rotation: player.archetypeId === 'qman' ? progress * TAU * .92 : Math.sin(progress * TAU) * .08, offsetY: -pulse * 14, scaleX: 1 + pulse * .17, scaleY: 1 + pulse * .17, glow: 24 };
  }
  if (!prefs.reducedMotion && player.slideAnim > 0) {
    const slideProgress = 1 - player.slideAnim / .3;
    const settle = Math.sin(clamp(slideProgress, 0, 1) * Math.PI);
    pose = { ...pose, rotation: clamp(player.slideDirX * .055, -.055, .055), offsetX: player.slideDirX * settle * 6, offsetY: 2 + settle * 3 };
  }
  ctx.fillStyle = 'rgba(3,20,35,.34)'; ctx.beginPath(); ctx.ellipse(0, groundY + 1, 30, 9, 0, 0, TAU); ctx.fill();
  if (player.barrier > 0) { ctx.strokeStyle = '#b8f7ff'; ctx.lineWidth = 3; ctx.globalAlpha *= .72; ctx.beginPath(); ctx.ellipse(0, groundY - 42, 45, 66, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
  if (player.joyTime > 0) { ctx.strokeStyle = '#ffd45f'; ctx.lineWidth = 3; ctx.shadowColor = '#ffd45f'; ctx.shadowBlur = 22; ctx.beginPath(); ctx.ellipse(0, groundY, 37 + Math.sin(time * 6) * 4, 14, 0, 0, TAU); ctx.stroke(); ctx.shadowBlur = 0; }
  const actionActive = player.attackAnim > 0 || player.specialAnim > 0;
  const actionImage = actionPortraits[player.archetypeId];
  const actionBlend = actionActive && actionImage?.complete ? (prefs.reducedMotion ? 1 : clamp(Math.sin(actionProgress * Math.PI) * 1.65, 0, 1)) : 0;
  if (actionBlend < 1) drawFullBodyCharacter(player.archetypeId, 0, groundY, characterHeight, 1 - actionBlend, player.aim, pose);
  if (actionBlend > 0) drawFullBodyCharacter(player.archetypeId, 0, groundY, characterHeight * (player.archetypeId === 'qman' ? 1.04 : 1.08), actionBlend, player.aim, { ...pose, image: actionImage });
  if (!portraits[player.archetypeId]?.complete && !actionImage?.complete) drawPortraitToken(player.archetypeId, 0, bob - 3, 25, 1);
  ctx.strokeStyle = archetype.accent; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(Math.cos(player.aim) * 26, Math.sin(player.aim) * 12 + 2); ctx.lineTo(Math.cos(player.aim) * 41, Math.sin(player.aim) * 18 + 2); ctx.stroke();
  ctx.restore();
}

function drawPlatformMark(platform, size, alpha = 1) {
  const image = platformIcons[platform];
  if (!image?.complete || !image.naturalWidth) return false;
  ctx.save(); ctx.globalAlpha *= alpha;
  if (platform === 'tiktok') ctx.filter = 'drop-shadow(-3px 0 0 #25f4ee) drop-shadow(3px 0 0 #fe2c55)';
  else ctx.filter = `drop-shadow(0 0 ${Math.max(4, size * .2)}px ${platform === 'youtube' ? '#ff1744' : '#e94b86'})`;
  ctx.drawImage(image, -size / 2, -size / 2, size, size);
  ctx.restore(); return true;
}

function drawEnemy(enemy, time) {
  ctx.save(); ctx.translate(enemy.x, enemy.y);
  const pulse = 1 + Math.sin(time * 4 + enemy.id) * .035;
  ctx.scale(pulse, pulse); ctx.globalAlpha = enemy.flash > 0 ? .65 : 1;
  ctx.fillStyle = 'rgba(3,20,35,.3)'; ctx.beginPath(); ctx.ellipse(0, enemy.radius * .72, enemy.radius * 1.05, enemy.radius * .34, 0, 0, TAU); ctx.fill();
  if (enemy.state?.includes('windup') || enemy.state === 'novaWindup' || enemy.state === 'dashWindup') {
    ctx.strokeStyle = '#ffd45f'; ctx.lineWidth = 3; ctx.globalAlpha = .75; ctx.beginPath(); ctx.arc(0, 0, enemy.radius + 12 + Math.sin(time * 12) * 4, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.shadowColor = enemy.color; ctx.shadowBlur = enemy.type === 'archon' ? 28 : 13;
  if (enemy.type === 'husk') {
    ctx.fillStyle = '#563a73'; ctx.beginPath(); ctx.moveTo(0, -enemy.radius); ctx.quadraticCurveTo(enemy.radius * 1.25, -enemy.radius * .4, enemy.radius, enemy.radius); ctx.quadraticCurveTo(0, enemy.radius * .55, -enemy.radius, enemy.radius); ctx.quadraticCurveTo(-enemy.radius * 1.25, -enemy.radius * .4, 0, -enemy.radius); ctx.fill();
  } else if (enemy.type === 'fang') {
    ctx.rotate(enemy.rotation); ctx.fillStyle = '#80434e'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r = i % 2 ? enemy.radius * .75 : enemy.radius * 1.15; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.rotate(-enemy.rotation);
  } else if (enemy.type === 'seer') {
    ctx.fillStyle = '#4b3b76'; ctx.beginPath(); ctx.arc(0, 0, enemy.radius, 0, TAU); ctx.fill(); ctx.strokeStyle = enemy.color; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, enemy.radius * .72, 0, TAU); ctx.stroke();
  } else if (enemy.type === 'titan') {
    ctx.fillStyle = '#695142'; ctx.beginPath(); ctx.roundRect(-enemy.radius, -enemy.radius * .85, enemy.radius * 2, enemy.radius * 1.7, 7); ctx.fill(); ctx.strokeStyle = enemy.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -enemy.radius * .7); ctx.lineTo(0, enemy.radius * .7); ctx.stroke();
  } else if (enemy.type === 'archon') {
    ctx.fillStyle = '#302e54'; ctx.beginPath();
    for (let i = 0; i <= 16; i++) { const a = i / 16 * TAU, r = enemy.radius * (1 + Math.sin(a * 5 + time * 2) * .13); const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.closePath(); ctx.fill();
    const orbit = 31;
    ['youtube', 'instagram', 'tiktok'].forEach((platform, index) => {
      const angle = time * .6 + index / 3 * TAU;
      ctx.save(); ctx.translate(Math.cos(angle) * orbit, Math.sin(angle) * orbit); drawPlatformMark(platform, 27, .95); ctx.restore();
    });
  }
  ctx.shadowBlur = 0;
  if (enemy.type !== 'archon') {
    const platform = enemy.type === 'husk' ? 'youtube' : enemy.type === 'fang' ? 'instagram' : enemy.type === 'seer' ? 'tiktok' : 'youtube';
    if (!drawPlatformMark(platform, enemy.radius * (enemy.type === 'titan' ? 1.15 : 1.25), .96)) {
      ctx.fillStyle = '#fff8df'; ctx.beginPath(); ctx.ellipse(0, -2, enemy.radius * .48, enemy.radius * .32, 0, 0, TAU); ctx.fill();
      const gaze = run.player;
      ctx.fillStyle = '#10294a'; ctx.beginPath(); ctx.arc(Math.cos(Math.atan2(gaze.y - enemy.y, gaze.x - enemy.x)) * 4, Math.sin(Math.atan2(gaze.y - enemy.y, gaze.x - enemy.x)) * 3 - 2, 4, 0, TAU); ctx.fill();
    }
  }
  if (enemy.hp < enemy.maxHp && enemy.type !== 'archon') {
    ctx.fillStyle = 'rgba(5,20,39,.55)'; ctx.fillRect(-enemy.radius, -enemy.radius - 12, enemy.radius * 2, 4);
    ctx.fillStyle = enemy.color; ctx.fillRect(-enemy.radius, -enemy.radius - 12, enemy.radius * 2 * clamp(enemy.hp / enemy.maxHp, 0, 1), 4);
  }
  if (enemy.type === 'fang' && enemy.state === 'windup') {
    ctx.strokeStyle = 'rgba(255,212,95,.7)'; ctx.lineWidth = 2; ctx.setLineDash([8, 7]); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(enemy.chargeAngle) * 430, Math.sin(enemy.chargeAngle) * 430); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}

function drawProjectiles() {
  for (const projectile of run.projectiles) {
    ctx.save(); ctx.translate(projectile.x, projectile.y); ctx.shadowColor = projectile.color; ctx.shadowBlur = 15;
    ctx.fillStyle = projectile.color; ctx.beginPath(); ctx.arc(0, 0, projectile.radius, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#10294a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 ${projectile.radius + 4}px Noto Sans KR`; ctx.fillText(projectile.kind === 'qball' ? 'Q' : '♪', 0, 0); ctx.restore();
  }
  for (const projectile of run.enemyProjectiles) {
    ctx.save(); ctx.translate(projectile.x, projectile.y); ctx.rotate(Math.atan2(projectile.vy, projectile.vx));
    if (!drawPlatformMark(projectile.platform, projectile.radius * 2.8, .96)) {
      ctx.fillStyle = projectile.color; ctx.shadowColor = projectile.color; ctx.shadowBlur = 12; ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-7, 6); ctx.lineTo(-4, 0); ctx.lineTo(-7, -6); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles() {
  for (const particle of run.particles) {
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(particle.x, particle.y); ctx.rotate(particle.rotation); ctx.fillStyle = particle.color;
    if (particle.shape === 'diamond') ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size); else { ctx.beginPath(); ctx.arc(0, 0, particle.size, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
}

function drawEffects(layer) {
  for (const fx of run.effects) {
    const above = ['text', 'beam', 'slash', 'cone'].includes(fx.type);
    if ((layer === 'above') !== above) continue;
    const progress = 1 - fx.life / fx.maxLife;
    ctx.save(); ctx.globalAlpha = clamp(fx.life / fx.maxLife, 0, 1);
    if (fx.type === 'ring' || fx.type === 'spawn' || fx.type === 'dangerRing') {
      const radius = fx.type === 'dangerRing' ? fx.radius * clamp(progress * 1.3, 0, 1) : lerp(fx.radius * .2, fx.radius, progress);
      ctx.strokeStyle = fx.color; ctx.lineWidth = fx.thick ? 12 * (1 - progress) + 2 : 5 * (1 - progress) + 1;
      if (fx.type === 'dangerRing') ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.arc(fx.x, fx.y, radius, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    } else if (fx.type === 'filterPulse') {
      ctx.translate(fx.x, fx.y); ctx.rotate(progress * TAU * .7); ctx.strokeStyle = '#e94b86'; ctx.lineWidth = 6 * (1 - progress) + 2; ctx.shadowColor = '#e94b86'; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.roundRect(-fx.radius * progress, -fx.radius * progress, fx.radius * 2 * progress, fx.radius * 2 * progress, 28); ctx.stroke();
      ctx.rotate(-progress * TAU * 1.4); ctx.strokeStyle = '#ffd45f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, fx.radius * progress * .72, 0, TAU); ctx.stroke();
    } else if (fx.type === 'feedDrop') {
      const dropY = fx.y - (1 - progress) * 170;
      ctx.translate(fx.x, dropY); ctx.fillStyle = 'rgba(9,25,48,.88)'; ctx.strokeStyle = fx.color; ctx.lineWidth = 3; ctx.shadowColor = fx.color; ctx.shadowBlur = 20;
      ctx.beginPath(); ctx.roundRect(-32, -48, 64, 96, 11); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0; drawPlatformMark('youtube', 36, .95);
      ctx.strokeStyle = `rgba(255,23,68,${.8 * progress})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, fx.y - dropY, fx.radius * progress, 0, TAU); ctx.stroke();
    } else if (fx.type === 'slash') {
      ctx.strokeStyle = fx.color; ctx.lineWidth = 12 * (1 - progress) + 2; ctx.shadowColor = fx.color; ctx.shadowBlur = 15;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.radius * (.75 + progress * .25), fx.angle - .78, fx.angle + .78); ctx.stroke();
    } else if (fx.type === 'beam') {
      ctx.strokeStyle = fx.color; ctx.lineWidth = (fx.wide ? 28 : 7) * (1 - progress) + 1; ctx.shadowColor = fx.color; ctx.shadowBlur = fx.wide ? 28 : 13;
      ctx.beginPath(); ctx.moveTo(fx.x, fx.y); ctx.lineTo(fx.x2, fx.y2); ctx.stroke();
    } else if (fx.type === 'cone') {
      ctx.fillStyle = fx.color; ctx.globalAlpha *= .18; ctx.beginPath(); ctx.moveTo(fx.x, fx.y); ctx.arc(fx.x, fx.y, fx.radius * progress, fx.angle - .7, fx.angle + .7); ctx.closePath(); ctx.fill();
    } else if (fx.type === 'text') {
      ctx.fillStyle = fx.color; ctx.font = `${fx.critical ? 900 : 800} ${fx.critical ? 20 : 13}px Noto Sans KR`; ctx.textAlign = 'center'; ctx.shadowColor = '#071b35'; ctx.shadowBlur = 5; ctx.fillText(fx.text, fx.x, fx.y - progress * 35);
    } else if (fx.type === 'afterimage') {
      const skin = CHARACTER_LOADOUTS[fx.archetypeId]?.skins.find(item => item.id === fx.skinId);
      drawFullBodyCharacter(fx.archetypeId, fx.x, fx.y + 27 - progress * 5, fx.archetypeId === 'peter' ? 136 : fx.archetypeId === 'qman' ? 124 : 130, fx.life / fx.maxLife * .22, 0, { filter: skin?.filter });
    }
    ctx.restore();
  }
}

function render(time) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  if (mode === 'menu' || !run) drawMenuBackground(time); else drawWorld(time);
}

function frame(now) {
  const dt = Math.min(.033, Math.max(0, (now - lastTime) / 1000)); lastTime = now;
  update(dt); render(now / 1000); requestAnimationFrame(frame);
}

refreshMenu();
requestAnimationFrame(frame);
