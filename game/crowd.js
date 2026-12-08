// Crowd stands, goal confetti and synthesized WebAudio sound (no audio files).

import { VIEW } from './pitch.js';

const STAND_TOP = { y: 0, height: 26 };
const STAND_BOTTOM = { y: VIEW.height - 26, height: 26 };

export function createCrowd(random) {
  const dots = [];
  const colors = ['#f1f3f5', '#ffd43b', '#ff8787', '#74c0fc', '#b2f2bb', '#e599f7', '#ffa94d'];
  for (const stand of [STAND_TOP, STAND_BOTTOM]) {
    for (let row = 0; row < 3; row += 1) {
      for (let x = 8; x < VIEW.width - 8; x += 11) {
        const teamBias = x < VIEW.width / 2 ? '#ff8787' : '#74c0fc';
        dots.push({
          x: x + random() * 5,
          y: stand.y + 5 + row * 8 + random() * 3,
          color: random() < 0.34 ? teamBias : colors[Math.floor(random() * colors.length)],
          phase: random() * Math.PI * 2,
        });
      }
    }
  }
  return { dots, excitement: 0.25, confetti: [] };
}

export function exciteCrowd(crowd, amount) {
  crowd.excitement = Math.min(1, crowd.excitement + amount);
}

export function spawnConfetti(crowd, random, team) {
  const colors = team === 0 ? ['#e03131', '#ffd43b', '#ffffff'] : ['#1971c2', '#ffd43b', '#ffffff'];
  for (let i = 0; i < 130; i += 1) {
    crowd.confetti.push({
      x: random() * VIEW.width,
      y: -10 - random() * 120,
      vx: (random() - 0.5) * 60,
      vy: 60 + random() * 130,
      size: 3 + random() * 5,
      color: colors[Math.floor(random() * colors.length)],
      spin: random() * Math.PI * 2,
      life: 2.6 + random(),
    });
  }
}

export function updateCrowd(crowd, dt) {
  crowd.excitement = Math.max(0.22, crowd.excitement - dt * 0.12);
  for (const piece of crowd.confetti) {
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.spin += dt * 7;
    piece.life -= dt;
  }
  crowd.confetti = crowd.confetti.filter((piece) => piece.life > 0 && piece.y < VIEW.height + 16);
}

export function drawCrowd(ctx, crowd, time) {
  ctx.fillStyle = '#1b263b';
  ctx.fillRect(0, STAND_TOP.y, VIEW.width, STAND_TOP.height);
  ctx.fillRect(0, STAND_BOTTOM.y, VIEW.width, STAND_BOTTOM.height);
  const jump = crowd.excitement * 4;
  for (const dot of crowd.dots) {
    const offset = Math.abs(Math.sin(time * (3 + crowd.excitement * 6) + dot.phase)) * jump;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - offset, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const piece of crowd.confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.spin);
    ctx.fillStyle = piece.color;
    ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    ctx.restore();
  }
}

// --- Synthesized sound: short oscillator and noise bursts, created lazily. ---

let audioContext = null;

export function unlockAudio() {
  if (audioContext) return;
  try {
    audioContext = new window.AudioContext();
  } catch {
    audioContext = null;
  }
}

function tone(freqFrom, freqTo, seconds, type, gainValue) {
  if (!audioContext) return;
  const now = audioContext.currentTime;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), now + seconds);
  gain.gain.setValueAtTime(gainValue, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  osc.connect(gain).connect(audioContext.destination);
  osc.start(now);
  osc.stop(now + seconds);
}

function noiseBurst(seconds, gainValue, filterFreq) {
  if (!audioContext) return;
  const now = audioContext.currentTime;
  const buffer = audioContext.createBuffer(1, audioContext.sampleRate * seconds, audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  const filter = audioContext.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(gainValue, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  source.connect(filter).connect(gain).connect(audioContext.destination);
  source.start(now);
}

export function playKick(power) {
  tone(150 + power * 60, 55, 0.12, 'sine', 0.24);
}

export function playWhistle(long) {
  tone(2350, 2250, long ? 0.65 : 0.22, 'square', 0.06);
  if (long) window.setTimeout(() => tone(2350, 2250, 0.5, 'square', 0.06), 240);
}

export function playCheer() {
  noiseBurst(1.5, 0.22, 900);
  tone(523, 784, 0.35, 'triangle', 0.08);
  window.setTimeout(() => tone(659, 988, 0.4, 'triangle', 0.08), 140);
}

export function playPost() {
  tone(1180, 900, 0.28, 'triangle', 0.16);
}

export function playSave() {
  noiseBurst(0.18, 0.14, 500);
  tone(300, 160, 0.12, 'sine', 0.14);
}
