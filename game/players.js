// Players: 11v11 formations, team shape that shifts with the ball, pressing,
// support runs, goalkeeper positioning, tackling and stamina.

import { CENTER, GOAL, PITCH, TEAM_BLUE, TEAM_RED, attackDir, clampToPitch, ownGoalX, targetGoalX } from './pitch.js';

export const PLAYER_RADIUS = 11;
export const ROLE_GK = 'GK';

// Formation in pitch fractions (x from own goal, y across), a 4-4-2.
const FORMATION = [
  { role: 'GK', fx: 0.03, fy: 0.5, number: 1 },
  { role: 'LB', fx: 0.18, fy: 0.14, number: 3 },
  { role: 'LCB', fx: 0.14, fy: 0.38, number: 4 },
  { role: 'RCB', fx: 0.14, fy: 0.62, number: 5 },
  { role: 'RB', fx: 0.18, fy: 0.86, number: 2 },
  { role: 'LM', fx: 0.42, fy: 0.13, number: 11 },
  { role: 'LCM', fx: 0.38, fy: 0.38, number: 8 },
  { role: 'RCM', fx: 0.38, fy: 0.62, number: 6 },
  { role: 'RM', fx: 0.42, fy: 0.87, number: 7 },
  { role: 'LS', fx: 0.66, fy: 0.38, number: 9 },
  { role: 'RS', fx: 0.66, fy: 0.62, number: 10 },
];

const TEAM_STYLE = [
  { shirt: '#e03131', trim: '#ffffff', name: '烈焰联队', short: '烈焰' },
  { shirt: '#1971c2', trim: '#ffffff', name: '深海竞技', short: '深海' },
];

export function teamStyle(team) {
  return TEAM_STYLE[team];
}

function homePosition(team, slot) {
  const dir = attackDir(team);
  const ownX = ownGoalX(team);
  return {
    x: ownX + dir * slot.fx * PITCH.width,
    y: PITCH.y + slot.fy * PITCH.height,
  };
}

export function createTeams() {
  const players = [];
  for (const team of [TEAM_RED, TEAM_BLUE]) {
    for (const slot of FORMATION) {
      const home = homePosition(team, slot);
      players.push({
        team,
        role: slot.role,
        number: slot.number,
        homeX: home.x,
        homeY: home.y,
        x: home.x,
        y: home.y,
        vx: 0,
        vy: 0,
        facing: team === TEAM_RED ? 0 : Math.PI,
        stamina: 1,
        tackleCooldown: 0,
        stumble: 0,
        celebrate: 0,
        baseSpeed: slot.role === 'GK' ? 235 : 205 + ((slot.number * 37) % 40),
      });
    }
  }
  return players;
}

export function resetFormation(players, kickoffTeam) {
  for (const player of players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.facing = player.team === TEAM_RED ? 0 : Math.PI;
    player.stumble = 0;
    player.celebrate = 0;
  }
  // The kickoff team's two strikers stand at the centre spot.
  const strikers = players.filter((p) => p.team === kickoffTeam && (p.role === 'LS' || p.role === 'RS'));
  if (strikers[0]) {
    strikers[0].x = CENTER.x - attackDir(kickoffTeam) * 14;
    strikers[0].y = CENTER.y - 12;
  }
  if (strikers[1]) {
    strikers[1].x = CENTER.x - attackDir(kickoffTeam) * 26;
    strikers[1].y = CENTER.y + 16;
  }
  return strikers[0] ?? null;
}

function moveToward(player, targetX, targetY, dt, speedScale, sprint) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  const staminaFactor = 0.72 + player.stamina * 0.34;
  let speed = player.baseSpeed * speedScale * staminaFactor;
  if (sprint && player.stamina > 0.04) {
    speed *= 1.42;
    player.stamina = Math.max(0, player.stamina - dt * 0.16);
  } else {
    player.stamina = Math.min(1, player.stamina + dt * 0.045);
  }
  if (player.stumble > 0) speed *= 0.35;
  if (dist < 3) {
    player.vx *= 0.7;
    player.vy *= 0.7;
    return dist;
  }
  const step = Math.min(dist, speed * dt);
  player.vx = (dx / dist) * (step / dt);
  player.vy = (dy / dist) * (step / dt);
  player.x += (dx / dist) * step;
  player.y += (dy / dist) * step;
  player.facing = Math.atan2(dy, dx);
  const clamped = clampToPitch(player.x, player.y, 8);
  player.x = clamped.x;
  player.y = clamped.y;
  return dist;
}

function nearestOpponent(players, player) {
  let best = null;
  let bestDist = Infinity;
  for (const other of players) {
    if (other.team === player.team || other.role === ROLE_GK) continue;
    const dist = Math.hypot(other.x - player.x, other.y - player.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = other;
    }
  }
  return { player: best, dist: bestDist };
}

/** Best pass option: open, forward when possible, not the goalkeeper unless pressed. */
export function choosePassTarget(players, carrier, preferForward) {
  let best = null;
  let bestScore = -Infinity;
  const dir = attackDir(carrier.team);
  for (const mate of players) {
    if (mate.team !== carrier.team || mate === carrier) continue;
    if (mate.role === ROLE_GK && !preferForward) continue;
    const dist = Math.hypot(mate.x - carrier.x, mate.y - carrier.y);
    if (dist < 46) continue;
    const openness = nearestOpponent(players, mate).dist;
    const forward = (mate.x - carrier.x) * dir;
    const score = openness * 1.15 + forward * (preferForward ? 0.55 : 0.12) - dist * 0.22;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function goalkeeperTarget(player, ball) {
  const lineX = ownGoalX(player.team) + attackDir(player.team) * 20;
  const ballDist = Math.abs(ball.x - ownGoalX(player.team));
  const rush = ball.owner === null && ballDist < 130;
  const targetX = rush ? ball.x : lineX;
  const targetY = Math.min(GOAL.bottom - 14, Math.max(GOAL.top + 14, ball.y));
  return { x: targetX, y: rush ? ball.y : targetY };
}

/**
 * Update every AI player. The user's controlled red player is moved by input
 * in match.js; everyone else follows shape, pressing and support rules here.
 * Returns a list of AI decisions: {type:'pass'|'shoot'|'tackle', player, target?}.
 */
export function updatePlayers(players, ball, dt, controlled, rng) {
  const decisions = [];
  const possessionTeam = ball.owner ? ball.owner.team : ball.lastTouchTeam;
  for (const player of players) {
    if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
    if (player.stumble > 0) player.stumble -= dt;
    if (player.celebrate > 0) player.celebrate -= dt;
  }

  for (const player of players) {
    if (player === controlled) continue;
    const dir = attackDir(player.team);
    const hasBall = ball.owner === player;
    const teamHasBall = possessionTeam === player.team;

    if (player.role === ROLE_GK) {
      if (hasBall) {
        // Distribute to a full-back after a short hold.
        const target = choosePassTarget(players, player, false);
        if (target && rng() < dt * 0.9) decisions.push({ type: 'launch', player, target });
      } else {
        const target = goalkeeperTarget(player, ball);
        moveToward(player, target.x, target.y, dt, 1.05, false);
      }
      continue;
    }

    if (hasBall) {
      const goalX = targetGoalX(player.team);
      const distToGoal = Math.abs(goalX - player.x);
      const pressure = nearestOpponent(players, player);
      const laneY = CENTER.y + (player.y < CENTER.y ? -46 : 46);
      if (distToGoal < 270 && Math.abs(player.y - CENTER.y) < 190 && rng() < dt * 2.4) {
        decisions.push({ type: 'shoot', player });
      } else if (pressure.dist < 62 && rng() < dt * 3.2) {
        const target = choosePassTarget(players, player, true);
        if (target) decisions.push({ type: 'pass', player, target });
      } else {
        // Dribble toward goal, veering away from the nearest presser.
        let targetX = goalX - dir * 30;
        let targetY = laneY;
        if (pressure.player && pressure.dist < 110) {
          targetY = player.y + (player.y < pressure.player.y ? -90 : 90);
        }
        moveToward(player, targetX, targetY, dt, 0.94, pressure.dist < 80);
      }
      continue;
    }

    // Team shape: home shifted toward the ball so the side stays compact.
    const shiftX = (ball.x - CENTER.x) * 0.22;
    const shiftY = (ball.y - CENTER.y) * 0.16;
    let targetX = player.homeX + shiftX;
    let targetY = player.homeY + shiftY;
    let speedScale = 0.86;
    let sprint = false;

    if (teamHasBall && ball.owner) {
      // Support runs: get open ahead of or beside the carrier.
      const ahead = player.role.endsWith('S') || player.role.endsWith('M');
      targetX += dir * (ahead ? 130 : 40);
      targetY += player.homeY < CENTER.y ? -34 : 34;
      speedScale = 0.95;
    } else if (ball.owner && ball.owner.team !== player.team) {
      const carrier = ball.owner;
      const myDist = Math.hypot(carrier.x - player.x, carrier.y - player.y);
      const matesCloser = players.filter(
        (p) => p.team === player.team && p.role !== ROLE_GK && p !== player && Math.hypot(carrier.x - p.x, carrier.y - p.y) < myDist,
      ).length;
      if (matesCloser === 0) {
        // First defender presses the carrier and tackles in range.
        targetX = carrier.x;
        targetY = carrier.y;
        speedScale = 1.08;
        sprint = myDist > 90;
        if (myDist < 30 && player.tackleCooldown <= 0) decisions.push({ type: 'tackle', player });
      } else if (matesCloser === 1) {
        // Second defender contains, goal-side of the carrier.
        targetX = carrier.x - dir * 60;
        targetY = carrier.y + (player.homeY < CENTER.y ? -30 : 30);
        speedScale = 1.0;
      }
    } else if (!ball.owner) {
      // Loose ball: the closest two from each side chase it, others hold shape.
      const myDist = Math.hypot(ball.x - player.x, ball.y - player.y);
      const matesCloser = players.filter(
        (p) => p.team === player.team && p.role !== ROLE_GK && p !== player && Math.hypot(ball.x - p.x, ball.y - p.y) < myDist,
      ).length;
      if (matesCloser < 2) {
        targetX = ball.x;
        targetY = ball.y;
        speedScale = 1.1;
        sprint = myDist > 120;
      }
    }

    if (ball.passReceiver === player) {
      targetX = ball.x;
      targetY = ball.y;
      speedScale = 1.08;
    }
    moveToward(player, targetX, targetY, dt, speedScale, sprint);
  }

  // Keep players from stacking on one spot.
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.01 && dist < PLAYER_RADIUS * 1.7) {
        const push = (PLAYER_RADIUS * 1.7 - dist) / 2;
        a.x -= (dx / dist) * push;
        a.y -= (dy / dist) * push;
        b.x += (dx / dist) * push;
        b.y += (dy / dist) * push;
      }
    }
  }
  return decisions;
}

export function moveControlled(player, moveX, moveY, dt, sprint, hasBall) {
  if (moveX === 0 && moveY === 0) {
    player.vx *= 0.75;
    player.vy *= 0.75;
    player.stamina = Math.min(1, player.stamina + dt * 0.06);
    return;
  }
  const len = Math.hypot(moveX, moveY);
  const targetX = player.x + (moveX / len) * 120;
  const targetY = player.y + (moveY / len) * 120;
  moveToward(player, targetX, targetY, dt, hasBall ? 0.96 : 1.04, sprint);
}

export function teamStamina(players, team) {
  const side = players.filter((p) => p.team === team && p.role !== ROLE_GK);
  return side.reduce((sum, p) => sum + p.stamina, 0) / side.length;
}

export function drawPlayers(ctx, players, controlled, ball, time) {
  const sorted = [...players].sort((a, b) => a.y - b.y);
  for (const player of sorted) {
    const style = teamStyle(player.team);
    const bounce = player.celebrate > 0 ? Math.abs(Math.sin(time * 10 + player.number)) * 5 : 0;
    const y = player.y - bounce;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 8, PLAYER_RADIUS, PLAYER_RADIUS * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled marker.
    if (player === controlled) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, y, PLAYER_RADIUS + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd43b';
      ctx.beginPath();
      ctx.moveTo(player.x, y - PLAYER_RADIUS - 14);
      ctx.lineTo(player.x - 6, y - PLAYER_RADIUS - 22);
      ctx.lineTo(player.x + 6, y - PLAYER_RADIUS - 22);
      ctx.closePath();
      ctx.fill();
    }
    // Body: shirt circle, white trim arc, facing tick, readable number.
    ctx.fillStyle = style.shirt;
    ctx.beginPath();
    ctx.arc(player.x, y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = style.trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(player.x, y, PLAYER_RADIUS - 2, player.facing - 0.7, player.facing + 0.7);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, y + 0.5);
    if (ball.owner === player) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(player.x, y - PLAYER_RADIUS - 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
