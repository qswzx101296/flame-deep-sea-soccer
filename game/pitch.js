// Pitch geometry and drawing: striped grass, full markings, goals with nets.
// The canvas is 1280x656; the DOM scoreboard sits above it in index.html.

export const VIEW = { width: 1280, height: 656 };
// Pitch sits between two 44px crowd stands; center stays at y=328.
export const PITCH = { x: 44, y: 44, width: 1192, height: 568 };
export const GOAL = { top: 268, bottom: 388, depth: 26, barHeight: 46 };
export const CENTER = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
export const TEAM_RED = 0;
export const TEAM_BLUE = 1;

/** Attacking direction: red attacks the right goal (+1), blue the left (-1). */
export function attackDir(team) {
  return team === TEAM_RED ? 1 : -1;
}

/** The goal line x a team attacks. */
export function targetGoalX(team) {
  return team === TEAM_RED ? PITCH.x + PITCH.width : PITCH.x;
}

/** The goal line x a team defends. */
export function ownGoalX(team) {
  return team === TEAM_RED ? PITCH.x : PITCH.x + PITCH.width;
}

export function clampToPitch(x, y, margin) {
  return {
    x: Math.min(PITCH.x + PITCH.width - margin, Math.max(PITCH.x + margin, x)),
    y: Math.min(PITCH.y + PITCH.height - margin, Math.max(PITCH.y + margin, y)),
  };
}

function drawStripes(ctx) {
  const stripes = 14;
  const stripeWidth = PITCH.width / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#37b24d';
    ctx.fillRect(PITCH.x + i * stripeWidth, PITCH.y, stripeWidth + 1, PITCH.height);
  }
  // Soft vignette so the ball and shirts stay readable at speed.
  const gradient = ctx.createRadialGradient(CENTER.x, CENTER.y, 180, CENTER.x, CENTER.y, 760);
  gradient.addColorStop(0, 'rgba(255,255,255,0.06)');
  gradient.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = gradient;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawMarkings(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  line(ctx, CENTER.x, PITCH.y, CENTER.x, PITCH.y + PITCH.height);
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, 4, 0, Math.PI * 2);
  ctx.fill();

  const boxW = 176;
  const boxH = 300;
  const sixW = 68;
  const sixH = 168;
  const boxY = CENTER.y - boxH / 2;
  const sixY = CENTER.y - sixH / 2;
  // Left boxes.
  ctx.strokeRect(PITCH.x, boxY, boxW, boxH);
  ctx.strokeRect(PITCH.x, sixY, sixW, sixH);
  // Right boxes.
  ctx.strokeRect(PITCH.x + PITCH.width - boxW, boxY, boxW, boxH);
  ctx.strokeRect(PITCH.x + PITCH.width - sixW, sixY, sixW, sixH);
  // Penalty spots and arcs.
  for (const spotX of [PITCH.x + 118, PITCH.x + PITCH.width - 118]) {
    ctx.beginPath();
    ctx.arc(spotX, CENTER.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(PITCH.x + 118, CENTER.y, 62, -0.93, 0.93);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width - 118, CENTER.y, 62, Math.PI - 0.93, Math.PI + 0.93);
  ctx.stroke();
  // Corner arcs.
  const corners = [
    [PITCH.x, PITCH.y, 0],
    [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
    [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
  ];
  for (const [cx, cy, start] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, start, start + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  const lineX = side < 0 ? PITCH.x : PITCH.x + PITCH.width;
  const netX = side < 0 ? lineX - GOAL.depth : lineX;
  // Net box with a simple mesh.
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.fillRect(netX, GOAL.top, GOAL.depth, GOAL.bottom - GOAL.top);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  for (let x = netX + 6; x < netX + GOAL.depth; x += 6) line(ctx, x, GOAL.top, x, GOAL.bottom);
  for (let y = GOAL.top + 8; y < GOAL.bottom; y += 8) line(ctx, netX, y, netX + GOAL.depth, y);
  // Posts and crossbar.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(lineX - 3, GOAL.top - 3, 6, 6);
  ctx.fillRect(lineX - 3, GOAL.bottom - 3, 6, 6);
  ctx.fillRect(side < 0 ? netX : lineX - 3, GOAL.top - 3, GOAL.depth, 4);
  ctx.fillRect(side < 0 ? netX : lineX - 3, GOAL.bottom - 1, GOAL.depth, 4);
  ctx.fillRect(side < 0 ? netX : netX + GOAL.depth - 4, GOAL.top, 4, GOAL.bottom - GOAL.top);
}

export function drawPitch(ctx) {
  ctx.fillStyle = '#14532d';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawStripes(ctx);
  drawMarkings(ctx);
  drawGoal(ctx, -1);
  drawGoal(ctx, 1);
}

/** True when the ball has crossed a goal line between the posts and under the bar. */
export function goalScored(ball) {
  const inMouth = ball.y > GOAL.top + 4 && ball.y < GOAL.bottom - 4 && ball.z < GOAL.barHeight;
  if (!inMouth) return -1;
  if (ball.x <= PITCH.x - 2) return TEAM_BLUE;
  if (ball.x >= PITCH.x + PITCH.width + 2) return TEAM_RED;
  return -1;
}

/** Bounce the ball off a post; returns true when a post was hit. */
export function bounceOffPosts(ball) {
  const posts = [
    { x: PITCH.x, y: GOAL.top },
    { x: PITCH.x, y: GOAL.bottom },
    { x: PITCH.x + PITCH.width, y: GOAL.top },
    { x: PITCH.x + PITCH.width, y: GOAL.bottom },
  ];
  for (const post of posts) {
    const dx = ball.x - post.x;
    const dy = ball.y - post.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 11 && dist > 0.01 && ball.z < GOAL.barHeight) {
      const nx = dx / dist;
      const ny = dy / dist;
      const dot = ball.vx * nx + ball.vy * ny;
      ball.vx = (ball.vx - 2 * dot * nx) * 0.62;
      ball.vy = (ball.vy - 2 * dot * ny) * 0.62;
      ball.x = post.x + nx * 12;
      ball.y = post.y + ny * 12;
      return true;
    }
  }
  return false;
}
