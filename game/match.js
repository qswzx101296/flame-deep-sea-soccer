// Match state machine: title, countdown, open play, goal celebration,
// restarts for throw-ins, corners and goal kicks, golden goal and full time.

import { createBall, launchBall, outOfPlay, passBall, placeBall, resetBallToCenter, shootBall, stepBall, ballSpeed } from './ball.js';
import { createCrowd, exciteCrowd, playCheer, playKick, playPost, playSave, playWhistle, spawnConfetti, updateCrowd } from './crowd.js';
import { ACTION_PASS, ACTION_RESTART, ACTION_START, ACTION_SWITCH, ACTION_TACKLE } from './input.js';
import { CENTER, GOAL, PITCH, TEAM_BLUE, TEAM_RED, attackDir, goalScored, ownGoalX, targetGoalX } from './pitch.js';
import { ROLE_GK, choosePassTarget, createTeams, moveControlled, resetFormation, teamStamina, updatePlayers } from './players.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

const MATCH_SECONDS = 90;
const GOAL_PAUSE = 3.2;

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createMatch(seed) {
  const rng = createRandom(seed);
  const players = createTeams();
  const ball = createBall();
  const crowd = createCrowd(rng);
  const state = {
    rng,
    players,
    ball,
    crowd,
    phase: PHASE_TITLE,
    phaseTimer: 0,
    clock: 0,
    score: [0, 0],
    controlled: null,
    banner: '',
    bannerTeam: -1,
    bannerTimer: 0,
    stats: {
      shots: [0, 0],
      onTarget: [0, 0],
      passes: [0, 0],
      possessionTime: [0, 0],
    },
    goldenGoal: false,
    lastScorer: null,
    restartNote: '',
  };
  const carrier = resetFormation(players, TEAM_RED);
  placeBall(ball, CENTER.x, CENTER.y, carrier);
  state.controlled = carrier;
  return state;
}

function setBanner(state, text, team, seconds) {
  state.banner = text;
  state.bannerTeam = team;
  state.bannerTimer = seconds;
}

function nearestToBall(state, team, excludeGk) {
  let best = null;
  let bestDist = Infinity;
  for (const player of state.players) {
    if (player.team !== team) continue;
    if (excludeGk && player.role === ROLE_GK) continue;
    const dist = Math.hypot(player.x - state.ball.x, player.y - state.ball.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = player;
    }
  }
  return best;
}

function switchControl(state) {
  const ball = state.ball;
  if (ball.owner && ball.owner.team === TEAM_RED) {
    state.controlled = ball.owner;
    return;
  }
  state.controlled = nearestToBall(state, TEAM_RED, true) ?? state.controlled;
}

function kickoff(state, team) {
  const carrier = resetFormation(state.players, team);
  resetBallToCenter(state.ball);
  placeBall(state.ball, CENTER.x, CENTER.y, carrier);
  state.ball.lastTouchTeam = team;
  switchControl(state);
  state.phase = PHASE_COUNTDOWN;
  state.phaseTimer = 1.6;
  setBanner(state, team === TEAM_RED ? '烈焰联队开球' : '深海竞技开球', team, 1.6);
}

export function startMatch(state) {
  state.score = [0, 0];
  state.clock = 0;
  state.goldenGoal = false;
  state.stats = { shots: [0, 0], onTarget: [0, 0], passes: [0, 0], possessionTime: [0, 0] };
  for (const player of state.players) player.stamina = 1;
  kickoff(state, TEAM_RED);
  playWhistle(false);
}

function onGoal(state, team) {
  state.score[team] += 1;
  if (state.ball.shotTeam === team && !state.ball.onTargetCounted) {
    state.stats.onTarget[team] += 1;
    state.ball.onTargetCounted = true;
  }
  const scorer = state.ball.owner ?? state.players.find((p) => p.team === team && p.role === 'LS');
  state.lastScorer = scorer;
  for (const player of state.players) {
    if (player.team === team) player.celebrate = GOAL_PAUSE;
  }
  exciteCrowd(state.crowd, 0.75);
  spawnConfetti(state.crowd, state.rng, team);
  playCheer();
  setBanner(state, team === TEAM_RED ? '进球！烈焰联队' : '进球！深海竞技', team, GOAL_PAUSE);
  state.phase = PHASE_GOAL;
  state.phaseTimer = GOAL_PAUSE;
  state.ball.owner = null;
  state.ball.vx *= 0.2;
  state.ball.vy *= 0.2;
  if (state.goldenGoal) {
    state.phase = PHASE_FULLTIME;
    playWhistle(true);
    setBanner(state, '金球制胜！全场结束', team, 99);
  }
}

function restartFromOut(state, kind) {
  const ball = state.ball;
  const lastTeam = ball.lastTouchTeam;
  if (kind === 'sideline-top' || kind === 'sideline-bottom') {
    const team = lastTeam === TEAM_RED ? TEAM_BLUE : TEAM_RED;
    const x = Math.min(PITCH.x + PITCH.width - 20, Math.max(PITCH.x + 20, ball.x));
    const y = kind === 'sideline-top' ? PITCH.y + 14 : PITCH.y + PITCH.height - 14;
    const taker = nearestToBall(state, team, true);
    placeBall(ball, x, y, taker);
    setBanner(state, '界外球', team, 1.1);
  } else {
    const attackingTeam = kind === 'end-right' ? TEAM_RED : TEAM_BLUE;
    const defendingTeam = attackingTeam === TEAM_RED ? TEAM_BLUE : TEAM_RED;
    if (lastTeam === defendingTeam) {
      // Corner: attacking team takes it from the nearest corner.
      const cornerX = kind === 'end-right' ? PITCH.x + PITCH.width - 16 : PITCH.x + 16;
      const cornerY = ball.y < CENTER.y ? PITCH.y + 16 : PITCH.y + PITCH.height - 16;
      const taker = nearestToBall(state, attackingTeam, true);
      placeBall(ball, cornerX, cornerY, taker);
      setBanner(state, '角球！', attackingTeam, 1.3);
    } else {
      // Goal kick: defending goalkeeper launches it upfield.
      const gk = state.players.find((p) => p.team === defendingTeam && p.role === ROLE_GK);
      placeBall(ball, ownGoalX(defendingTeam) + attackDir(defendingTeam) * 40, CENTER.y, gk);
      setBanner(state, '球门球', defendingTeam, 1.1);
    }
  }
  switchControl(state);
}

function tryTackle(state, tackler) {
  const ball = state.ball;
  if (!ball.owner || ball.owner.team === tackler.team) return;
  const dist = Math.hypot(ball.x - tackler.x, ball.y - tackler.y);
  tackler.tackleCooldown = 1.1;
  if (dist < 34) {
    const carrier = ball.owner;
    carrier.stumble = 0.5;
    placeBall(ball, ball.x, ball.y, tackler);
    exciteCrowd(state.crowd, 0.12);
    playKick(0.3);
    switchControl(state);
  } else {
    tackler.stumble = 0.55;
  }
}

function aiShoot(state, player) {
  const ball = state.ball;
  const goalX = targetGoalX(player.team);
  const aimY = CENTER.y + (state.rng() < 0.5 ? -42 : 42) + (state.rng() - 0.5) * 24;
  state.stats.shots[player.team] += 1;
  shootBall(ball, player, goalX, aimY, 0.55 + state.rng() * 0.35);
  playKick(0.7);
}

function aiPass(state, player, target) {
  state.stats.passes[player.team] += 1;
  passBall(state.ball, player, target, 500);
  playKick(0.4);
}

function handleDecisions(state, decisions) {
  for (const decision of decisions) {
    if (state.phase !== PHASE_PLAY) return;
    if (decision.type === 'pass') aiPass(state, decision.player, decision.target);
    else if (decision.type === 'shoot') aiShoot(state, decision.player);
    else if (decision.type === 'tackle') tryTackle(state, decision.player);
    else if (decision.type === 'launch') {
      const target = decision.target;
      launchBall(state.ball, decision.player, target.x + attackDir(target.team) * 60, target.y, 560);
      state.ball.passReceiver = target;
      playKick(0.8);
    }
  }
}

function resolvePossession(state) {
  const ball = state.ball;
  if (ball.owner) return;
  const speed = ballSpeed(ball);
  for (const player of state.players) {
    const dist = Math.hypot(player.x - ball.x, player.y - ball.y);
    const reach = player.role === ROLE_GK ? 26 : 17;
    if (dist > reach) continue;
    if (player.role === ROLE_GK && ball.shotTeam !== -1 && ball.shotTeam !== player.team) {
      // Save: parry wide or gather, by shot speed and height.
      const saveChance = ball.z > 34 ? 0.45 : 0.78;
      if (state.rng() < saveChance) {
        if (!ball.onTargetCounted) {
          state.stats.onTarget[ball.shotTeam] += 1;
          ball.onTargetCounted = true;
        }
        playSave();
        exciteCrowd(state.crowd, 0.2);
        if (speed > 620) {
          const side = ball.y < CENTER.y ? -1 : 1;
          ball.vx = -ball.vx * 0.28;
          ball.vy = side * 300;
          ball.vz = 90;
          ball.z = 4;
          ball.lastTouchTeam = player.team;
          ball.shotTeam = -1;
          setBanner(state, '门将扑救！', player.team, 1.2);
        } else {
          placeBall(ball, player.x + attackDir(player.team) * 16, player.y, player);
          setBanner(state, '门将没收', player.team, 1.0);
        }
        switchControl(state);
        return;
      }
      continue;
    }
    if (ball.z > 30) continue;
    // A shot cannot be gathered by the shooting team while it is still flying:
    // teammates let it pass, so rebounds are chased rather than instantly re-shot.
    if (ball.shotTeam === player.team && speed > 240) continue;
    if (speed > 560 && ball.passReceiver !== player) {
      // A fast ball deflects off a player who is not its target.
      ball.vx *= 0.45;
      ball.vy = (ball.vy + (state.rng() - 0.5) * 220) * 0.6;
      ball.lastTouchTeam = player.team;
      ball.shotTeam = -1;
      return;
    }
    placeBall(ball, ball.x, ball.y, player);
    switchControl(state);
    return;
  }
}

function userActions(state, input, actions) {
  const ball = state.ball;
  const controlled = state.controlled;
  if (!controlled) return;
  const move = input.moveVector();
  moveControlled(controlled, move.x, move.y, state.lastDt, input.sprinting(), ball.owner === controlled);

  if (actions & ACTION_SWITCH) {
    const candidates = state.players
      .filter((p) => p.team === TEAM_RED && p.role !== ROLE_GK)
      .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
    const next = candidates.find((p) => p !== controlled) ?? controlled;
    state.controlled = ball.owner && ball.owner.team === TEAM_RED ? ball.owner : next;
  }

  if (ball.owner === controlled) {
    if (actions & ACTION_PASS) {
      const aim = input.mouseAim();
      let target = choosePassTarget(state.players, controlled, true);
      if (aim.inside) {
        // Prefer the teammate nearest the mouse aim when it is a sane option.
        let bestDist = Infinity;
        for (const mate of state.players) {
          if (mate.team !== TEAM_RED || mate === controlled || mate.role === ROLE_GK) continue;
          const dist = Math.hypot(mate.x - aim.x, mate.y - aim.y);
          if (dist < bestDist) {
            bestDist = dist;
            if (dist < 260) target = mate;
          }
        }
      }
      if (target) aiPass(state, controlled, target);
    }
    const shotPower = input.takeShotPower();
    if (shotPower >= 0) {
      const aim = input.mouseAim();
      const goalX = targetGoalX(TEAM_RED);
      let aimY = CENTER.y + (controlled.y < CENTER.y ? 40 : -40);
      if (aim.inside) {
        aimY = Math.min(GOAL.bottom - 12, Math.max(GOAL.top + 12, aim.y));
      }
      state.stats.shots[TEAM_RED] += 1;
      shootBall(ball, controlled, goalX, aimY, shotPower);
      playKick(shotPower);
      exciteCrowd(state.crowd, 0.15);
    }
  } else {
    input.takeShotPower();
    if (actions & ACTION_TACKLE) tryTackle(state, controlled);
    if (actions & ACTION_PASS && ball.owner && ball.owner.team === TEAM_RED) {
      // Call for the ball: the red carrier plays it to the controlled player.
      aiPass(state, ball.owner, controlled);
    }
  }
}

export function updateMatch(state, input, dt) {
  state.lastDt = dt;
  const actions = input.takeActions();
  input.updateCharge(dt);
  updateCrowd(state.crowd, dt);
  if (state.bannerTimer > 0 && state.phase !== PHASE_FULLTIME) state.bannerTimer -= dt;

  if (state.phase === PHASE_TITLE) {
    if (actions & ACTION_START) startMatch(state);
    return;
  }
  if (state.phase === PHASE_FULLTIME) {
    if (actions & (ACTION_RESTART | ACTION_START)) startMatch(state);
    return;
  }
  if (state.phase === PHASE_COUNTDOWN) {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.phase = PHASE_PLAY;
      playWhistle(false);
    }
    return;
  }
  if (state.phase === PHASE_GOAL) {
    state.phaseTimer -= dt;
    stepBall(state.ball, dt);
    for (const player of state.players) {
      if (player.celebrate > 0) player.celebrate -= dt;
    }
    if (state.phaseTimer <= 0) {
      kickoff(state, state.ball.lastTouchTeam === TEAM_RED ? TEAM_BLUE : TEAM_RED);
    }
    return;
  }

  // Open play.
  state.clock += dt;
  if (state.ball.owner) state.stats.possessionTime[state.ball.owner.team] += dt;

  userActions(state, input, actions);
  const decisions = updatePlayers(state.players, state.ball, dt, state.controlled, state.rng);
  handleDecisions(state, decisions);
  const ballEvent = stepBall(state.ball, dt);
  if (ballEvent === 'post') {
    playPost();
    exciteCrowd(state.crowd, 0.2);
    setBanner(state, '打中门柱！', state.ball.lastTouchTeam, 1.2);
  }
  resolvePossession(state);

  const scorer = goalScored(state.ball);
  if (scorer !== -1) {
    onGoal(state, scorer);
    return;
  }
  const out = outOfPlay(state.ball);
  if (out) {
    restartFromOut(state, out);
    return;
  }

  if (state.clock >= MATCH_SECONDS && !state.goldenGoal) {
    if (state.score[0] === state.score[1]) {
      state.goldenGoal = true;
      setBanner(state, '平局！金球决胜', -1, 2.2);
      playWhistle(false);
    } else {
      state.phase = PHASE_FULLTIME;
      playWhistle(true);
      setBanner(state, '全场结束', state.score[0] > state.score[1] ? TEAM_RED : TEAM_BLUE, 99);
    }
  }
}

export function clockText(state) {
  const total = Math.min(state.clock, MATCH_SECONDS);
  const minute = Math.floor(total);
  const second = Math.floor((total - minute) * 60);
  const mm = String(minute).padStart(2, '0');
  const ss = String(second).padStart(2, '0');
  return state.goldenGoal ? `${mm}:${ss} 金球` : `${mm}:${ss}`;
}

export function possessionShare(state) {
  const total = state.stats.possessionTime[0] + state.stats.possessionTime[1];
  if (total <= 0) return [50, 50];
  const red = Math.round((state.stats.possessionTime[0] / total) * 100);
  return [red, 100 - red];
}

export function staminaShare(state) {
  return [teamStamina(state.players, TEAM_RED), teamStamina(state.players, TEAM_BLUE)];
}

// --- Screenshot staging: deterministic scenes rendered by the real game. ---

function stageBase(state, score, clock) {
  state.score = [...score];
  state.clock = clock;
  state.phase = PHASE_PLAY;
  state.banner = '';
  state.bannerTimer = 0;
  state.stats = { shots: [6, 5], onTarget: [3, 2], passes: [48, 44], possessionTime: [52, 48] };
}

export function stageShot(state, name) {
  const { players, ball } = state;
  if (name === 'cover') {
    stageBase(state, [0, 0], 0);
    const carrier = resetFormation(players, TEAM_RED);
    // Pull the wide midfielders in a little so the kickoff banner hides nobody.
    for (const player of players) {
      if (player.role === 'LM') player.y = PITCH.y + PITCH.height * 0.24;
      if (player.role === 'RM') player.y = PITCH.y + PITCH.height * 0.76;
    }
    placeBall(ball, CENTER.x, CENTER.y, carrier);
    state.controlled = carrier;
    state.phase = PHASE_COUNTDOWN;
    setBanner(state, '烈焰联队 vs 深海竞技 · 开球', -1, 99);
    state.crowd.excitement = 0.55;
    return;
  }
  if (name === 'attack') {
    stageBase(state, [1, 1], 57.2);
    resetFormation(players, TEAM_RED);
    // Red build-up on the right flank: a pass travels toward the winger.
    const carrier = players.find((p) => p.team === TEAM_RED && p.role === 'RCM');
    const winger = players.find((p) => p.team === TEAM_RED && p.role === 'RM');
    const striker = players.find((p) => p.team === TEAM_RED && p.role === 'RS');
    carrier.x = 880;
    carrier.y = 400;
    winger.x = 1030;
    winger.y = 180;
    winger.vx = 120;
    winger.vy = 40;
    striker.x = 1060;
    striker.y = 350;
    for (const player of players) {
      if (player.team === TEAM_BLUE && player.role !== ROLE_GK) {
        player.x -= 60;
        player.y += player.y < CENTER.y ? 24 : -24;
      }
    }
    placeBall(ball, carrier.x + 16, carrier.y, carrier);
    passBall(ball, carrier, winger, 520);
    ball.x = 950;
    ball.y = 300;
    ball.passTrail = 1;
    state.controlled = carrier;
    setBanner(state, '烈焰联队右路推进', TEAM_RED, 99);
    state.crowd.excitement = 0.6;
    return;
  }
  if (name === 'goal') {
    stageBase(state, [2, 1], 73.6);
    resetFormation(players, TEAM_RED);
    const scorer = players.find((p) => p.team === TEAM_RED && p.role === 'LS');
    scorer.x = 1085;
    scorer.y = 300;
    scorer.celebrate = 3;
    const partner = players.find((p) => p.team === TEAM_RED && p.role === 'RS');
    partner.x = 1010;
    partner.y = 390;
    const winger = players.find((p) => p.team === TEAM_RED && p.role === 'RM');
    winger.x = 980;
    winger.y = 170;
    for (const player of players) {
      if (player.team === TEAM_BLUE && (player.role === 'LCB' || player.role === 'RCB')) {
        player.x = 1095;
        player.y = player.role === 'LCB' ? 270 : 390;
      }
      if (player.team === TEAM_RED) player.celebrate = 3;
    }
    placeBall(ball, PITCH.x + PITCH.width + 12, CENTER.y - 18, null);
    ball.lastTouchTeam = TEAM_RED;
    state.controlled = scorer;
    spawnConfetti(state.crowd, state.rng, TEAM_RED);
    for (const piece of state.crowd.confetti) {
      piece.y = 40 + state.rng() * 380;
      piece.life = 4;
    }
    state.crowd.excitement = 1;
    state.phase = PHASE_GOAL;
    setBanner(state, '进球！烈焰联队 2-1', TEAM_RED, 99);
    return;
  }
  // end
  stageBase(state, [3, 2], 90);
  resetFormation(players, TEAM_RED);
  placeBall(ball, CENTER.x, CENTER.y, null);
  state.phase = PHASE_FULLTIME;
  state.stats = { shots: [11, 9], onTarget: [6, 5], passes: [96, 88], possessionTime: [54, 46] };
  state.crowd.excitement = 0.8;
  setBanner(state, '全场结束', TEAM_RED, 99);
}
