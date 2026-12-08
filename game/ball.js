// Ball physics: ground friction, travelling passes with a lead, shots that
// rise (height z, drawn as scale plus a separating shadow) and interceptions.

import { CENTER, PITCH, bounceOffPosts } from './pitch.js';

export const BALL_RADIUS = 7;
const GROUND_FRICTION = 0.92;
const AIR_FRICTION = 0.12;
const GRAVITY = 505;

export function createBall() {
  return {
    x: CENTER.x,
    y: CENTER.y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null,
    lastTouchTeam: -1,
    passReceiver: null,
    passFromX: CENTER.x,
    passFromY: CENTER.y,
    passTrail: 0,
    shotTeam: -1,
    spin: 0,
  };
}

export function resetBallToCenter(ball) {
  ball.x = CENTER.x;
  ball.y = CENTER.y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.passReceiver = null;
  ball.passTrail = 0;
  ball.shotTeam = -1;
}

export function placeBall(ball, x, y, owner) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = owner;
  ball.passReceiver = null;
  ball.passTrail = 0;
  ball.shotTeam = -1;
  if (owner) ball.lastTouchTeam = owner.team;
}

/** Kick the ball toward a lead point in front of the receiver so the pass travels. */
export function passBall(ball, from, receiver, speed) {
  const dx = receiver.x - ball.x;
  const dy = receiver.y - ball.y;
  const dist = Math.max(24, Math.hypot(dx, dy));
  const travel = dist / speed;
  const leadX = receiver.x + receiver.vx * travel * 0.95;
  const leadY = receiver.y + receiver.vy * travel * 0.95;
  const lx = leadX - ball.x;
  const ly = leadY - ball.y;
  const leadDist = Math.max(24, Math.hypot(lx, ly));
  ball.vx = (lx / leadDist) * speed;
  ball.vy = (ly / leadDist) * speed;
  ball.vz = 0;
  ball.z = 0;
  ball.owner = null;
  ball.passReceiver = receiver;
  ball.passFromX = ball.x;
  ball.passFromY = ball.y;
  ball.passTrail = 1;
  ball.lastTouchTeam = from.team;
  ball.shotTeam = -1;
}

/** Shoot toward an aim point; power 0..1 sets speed and how high the shot rises. */
export function shootBall(ball, from, aimX, aimY, power) {
  const dx = aimX - ball.x;
  const dy = aimY - ball.y;
  const dist = Math.max(30, Math.hypot(dx, dy));
  const speed = 640 + power * 430;
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.vz = 150 + power * 260;
  ball.z = Math.max(ball.z, 2);
  ball.owner = null;
  ball.passReceiver = null;
  ball.passTrail = 0;
  ball.lastTouchTeam = from.team;
  ball.shotTeam = from.team;
  ball.onTargetCounted = false;
}

/** A clearance or goal-kick launch toward a spot, with height. */
export function launchBall(ball, from, targetX, targetY, speed) {
  const dx = targetX - ball.x;
  const dy = targetY - ball.y;
  const dist = Math.max(40, Math.hypot(dx, dy));
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  ball.vz = 190;
  ball.z = 2;
  ball.owner = null;
  ball.passReceiver = null;
  ball.lastTouchTeam = from.team;
  ball.shotTeam = -1;
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

/**
 * Advance the ball one step. Returns 'post' when a post was hit, else ''.
 * Possession changes are decided by the match, which reads the ball after this.
 */
export function stepBall(ball, dt) {
  if (ball.owner) {
    const carrier = ball.owner;
    const ahead = 15;
    ball.x = carrier.x + Math.cos(carrier.facing) * ahead;
    ball.y = carrier.y + Math.sin(carrier.facing) * ahead;
    ball.z = 0;
    ball.vx = carrier.vx;
    ball.vy = carrier.vy;
    ball.spin += dt * 6;
    return '';
  }
  const friction = ball.z > 1 ? AIR_FRICTION : GROUND_FRICTION;
  const damp = Math.exp(-friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= GRAVITY * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 130 ? -ball.vz * 0.34 : 0;
      ball.vx *= 0.82;
      ball.vy *= 0.82;
    }
  }
  ball.spin += dt * ballSpeed(ball) * 0.05;
  if (ball.passTrail > 0) ball.passTrail = Math.max(0, ball.passTrail - dt * 1.4);
  if (bounceOffPosts(ball)) return 'post';
  return '';
}

export function drawBall(ctx, ball) {
  // Pass trail: a fading line from where the pass was struck to the ball.
  if (ball.passTrail > 0 && !ball.owner) {
    ctx.strokeStyle = `rgba(255,255,255,${0.45 * ball.passTrail})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(ball.passFromX, ball.passFromY);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (ball.passReceiver) {
      ctx.strokeStyle = `rgba(255,213,79,${0.8 * ball.passTrail})`;
      ctx.beginPath();
      ctx.arc(ball.passReceiver.x, ball.passReceiver.y, 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const lift = ball.z;
  const scale = 1 + lift * 0.0075;
  // Shadow stays on the grass and separates as the shot rises.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x + lift * 0.45, ball.y + 5 + lift * 0.28, BALL_RADIUS * scale, BALL_RADIUS * 0.55 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  const drawY = ball.y - lift * 0.55;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, drawY, BALL_RADIUS * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#212529';
  for (let i = 0; i < 5; i += 1) {
    const angle = ball.spin + (i * Math.PI * 2) / 5;
    const px = ball.x + Math.cos(angle) * BALL_RADIUS * 0.55 * scale;
    const py = drawY + Math.sin(angle) * BALL_RADIUS * 0.55 * scale;
    ctx.beginPath();
    ctx.arc(px, py, 1.7 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Where the ball left the pitch, for throw-ins, corners and goal kicks. */
export function outOfPlay(ball) {
  if (ball.y < PITCH.y - 4) return 'sideline-top';
  if (ball.y > PITCH.y + PITCH.height + 4) return 'sideline-bottom';
  if (ball.x < PITCH.x - 8) return 'end-left';
  if (ball.x > PITCH.x + PITCH.width + 8) return 'end-right';
  return '';
}
