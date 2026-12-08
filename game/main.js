// Boot and the one loop: fixed-step simulation, canvas rendering of pitch,
// crowd, players and ball, and the DOM scoreboard, clock and stamina bars.
// Screenshot scenes (?shot=cover|attack|goal|end&seed=N) stage the real
// match state, paint twice and set window.__shotReady for the camera.

import { drawBall } from './ball.js';
import { drawCrowd, unlockAudio } from './crowd.js';
import { ACTION_PAUSE, createInput } from './input.js';
import {
  PHASE_COUNTDOWN,
  PHASE_FULLTIME,
  PHASE_GOAL,
  PHASE_PLAY,
  PHASE_TITLE,
  clockText,
  createMatch,
  possessionShare,
  stageShot,
  staminaShare,
  updateMatch,
} from './match.js';
import { VIEW, drawPitch } from './pitch.js';
import { drawPlayers } from './players.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const hud = {
  redScore: document.getElementById('red-score'),
  blueScore: document.getElementById('blue-score'),
  clock: document.getElementById('clock'),
  phase: document.getElementById('phase-label'),
  redStamina: document.getElementById('red-stamina-fill'),
  blueStamina: document.getElementById('blue-stamina-fill'),
  charge: document.getElementById('charge-fill'),
  chargeWrap: document.getElementById('charge-wrap'),
  banner: document.getElementById('banner'),
  panel: document.getElementById('panel'),
  panelTitle: document.getElementById('panel-title'),
  panelBody: document.getElementById('panel-body'),
  status: document.getElementById('status'),
};

const state = createMatch(seed);
let paused = false;
let lastPhase = '';

function phaseLabel() {
  switch (state.phase) {
    case PHASE_TITLE:
      return '待开球';
    case PHASE_COUNTDOWN:
      return '开球';
    case PHASE_GOAL:
      return '进球';
    case PHASE_FULLTIME:
      return '全场结束';
    default:
      return state.goldenGoal ? '金球决胜' : '比赛中';
  }
}

function updateHud(input) {
  hud.redScore.textContent = String(state.score[0]);
  hud.blueScore.textContent = String(state.score[1]);
  hud.clock.textContent = clockText(state);
  hud.phase.textContent = paused ? '已暂停' : phaseLabel();
  const stamina = staminaShare(state);
  hud.redStamina.style.width = `${Math.round(stamina[0] * 100)}%`;
  hud.blueStamina.style.width = `${Math.round(stamina[1] * 100)}%`;
  const charge = input ? input.charge() : 0;
  hud.chargeWrap.style.opacity = charge > 0 ? '1' : '0';
  hud.charge.style.width = `${Math.round(charge * 100)}%`;

  if (state.banner && state.bannerTimer > 0) {
    hud.banner.textContent = state.banner;
    hud.banner.className = state.bannerTeam === 0 ? 'banner banner-red' : state.bannerTeam === 1 ? 'banner banner-blue' : 'banner banner-neutral';
    hud.banner.style.opacity = '1';
  } else {
    hud.banner.style.opacity = '0';
  }

  if (state.phase !== lastPhase) {
    lastPhase = state.phase;
    if (state.phase === PHASE_TITLE) showTitlePanel();
    else if (state.phase === PHASE_FULLTIME) showFulltimePanel();
    else hud.panel.style.display = 'none';
  }
  hud.status.textContent = `烈焰联队 ${state.score[0]} 比 ${state.score[1]} 深海竞技，比赛时钟 ${clockText(state)}`;
}

function showTitlePanel() {
  hud.panel.style.display = 'block';
  hud.panelTitle.textContent = '绿茵对决：烈焰联队 vs 深海竞技';
  hud.panelBody.innerHTML = [
    '11 对 11 完整比赛：传球、逼抢、射门、体力与观众反应，90 秒踢满全场，平局进入金球决胜。',
    '移动 WASD / 方向键 · 疾跑 Shift · 传球 X · 射门按住空格蓄力松开 · 抢断 C · 切换球员 Q · 鼠标瞄准射门角度',
    '按空格或点击球场开球。奖励组织进攻：把球传到空当再射门，比追着球跑更容易破门。',
  ]
    .map((line) => `<p>${line}</p>`)
    .join('');
}

function showFulltimePanel() {
  const [redPossession, bluePossession] = possessionShare(state);
  const winner =
    state.score[0] > state.score[1] ? '烈焰联队获胜！' : state.score[1] > state.score[0] ? '深海竞技获胜' : '双方战平';
  hud.panel.style.display = 'block';
  hud.panelTitle.textContent = `全场结束 ${state.score[0]} - ${state.score[1]} · ${winner}`;
  hud.panelBody.innerHTML = [
    `<p>射门 ${state.stats.shots[0]} - ${state.stats.shots[1]} · 射正 ${state.stats.onTarget[0]} - ${state.stats.onTarget[1]}</p>`,
    `<p>传球 ${state.stats.passes[0]} - ${state.stats.passes[1]} · 控球率 ${redPossession}% - ${bluePossession}%</p>`,
    '<p>按 R 或空格再来一局。</p>',
  ].join('');
}

function drawAimHint(input) {
  if (!input || state.phase !== PHASE_PLAY) return;
  const ball = state.ball;
  if (!ball.owner || ball.owner.team !== 0) return;
  const aim = input.mouseAim();
  if (!aim.inside) return;
  ctx.strokeStyle = 'rgba(255,212,59,0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.moveTo(ball.x, ball.y);
  ctx.lineTo(Math.min(aim.x, ball.x + 190), aim.y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function render(input, time) {
  drawPitch(ctx);
  drawCrowd(ctx, state.crowd, time);
  drawAimHint(input);
  drawPlayers(ctx, state.players, state.controlled, state.ball, time);
  drawBall(ctx, state.ball);
  updateHud(input);
}

function runShot(name) {
  stageShot(state, name);
  let painted = 0;
  function paint() {
    render(null, 12.5);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  canvas.addEventListener('pointerdown', unlockAudio, { once: true });
  window.addEventListener('keydown', unlockAudio, { once: true });
  let accumulator = 0;
  let last = performance.now();
  let time = 0;
  function frame(now) {
    const frameSeconds = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    accumulator += frameSeconds;
    const actionsPeek = input.takeActions();
    if (actionsPeek & ACTION_PAUSE && state.phase === PHASE_PLAY) paused = !paused;
    // Re-queue non-pause actions by handing them to the next update through a
    // one-frame shim: updateMatch reads actions itself, so pause is handled
    // here and the rest are replayed below.
    let firstStep = true;
    while (accumulator >= STEP) {
      if (!paused) {
        if (firstStep && actionsPeek) {
          const shim = {
            takeActions: () => actionsPeek & ~ACTION_PAUSE,
            updateCharge: (dt) => input.updateCharge(dt),
            moveVector: () => input.moveVector(),
            sprinting: () => input.sprinting(),
            charge: () => input.charge(),
            takeShotPower: () => input.takeShotPower(),
            mouseAim: () => input.mouseAim(),
          };
          updateMatch(state, shim, STEP);
        } else {
          updateMatch(state, input, STEP);
        }
      } else {
        input.takeShotPower();
      }
      firstStep = false;
      accumulator -= STEP;
      time += STEP;
    }
    render(input, time);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shotName) runShot(shotName);
else runGame();
