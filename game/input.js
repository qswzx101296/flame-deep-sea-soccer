// Keyboard and mouse input: held movement, one-shot actions, shot charging
// and a mouse aim point the shot and pass direction lean toward.

export const ACTION_PASS = 1;
export const ACTION_TACKLE = 2;
export const ACTION_SWITCH = 4;
export const ACTION_START = 8;
export const ACTION_PAUSE = 16;
export const ACTION_RESTART = 32;

const MOVE_KEYS = {
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let shootHeld = false;
  let shootCharge = 0;
  let shootReleased = -1;
  const mouse = { x: 640, y: 328, inside: false };

  function onKeyDown(event) {
    if (MOVE_KEYS[event.code]) {
      held.add(event.code);
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'ShiftLeft':
      case 'ShiftRight':
        held.add('sprint');
        break;
      case 'KeyX':
      case 'KeyJ':
        actions |= ACTION_PASS;
        event.preventDefault();
        break;
      case 'KeyC':
      case 'KeyL':
        actions |= ACTION_TACKLE;
        event.preventDefault();
        break;
      case 'KeyQ':
      case 'Tab':
        actions |= ACTION_SWITCH;
        event.preventDefault();
        break;
      case 'Space':
      case 'KeyK':
        shootHeld = true;
        actions |= ACTION_START;
        event.preventDefault();
        break;
      case 'Enter':
        actions |= ACTION_START;
        event.preventDefault();
        break;
      case 'KeyP':
      case 'Escape':
        actions |= ACTION_PAUSE;
        break;
      case 'KeyR':
        actions |= ACTION_RESTART;
        break;
      default:
        break;
    }
  }

  function onKeyUp(event) {
    if (MOVE_KEYS[event.code]) held.delete(event.code);
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') held.delete('sprint');
    if (event.code === 'Space' || event.code === 'KeyK') {
      if (shootHeld) shootReleased = Math.max(0.18, shootCharge);
      shootHeld = false;
      shootCharge = 0;
    }
  }

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    mouse.inside = true;
  }

  function onPointerDown(event) {
    onPointerMove(event);
    actions |= ACTION_START;
    shootHeld = true;
  }

  function onPointerUp() {
    if (shootHeld) shootReleased = Math.max(0.22, shootCharge);
    shootHeld = false;
    shootCharge = 0;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    held.clear();
    shootHeld = false;
    shootCharge = 0;
  });
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  return {
    moveVector() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const vector = MOVE_KEYS[code];
        if (vector) {
          x += vector[0];
          y += vector[1];
        }
      }
      return { x, y };
    },
    sprinting() {
      return held.has('sprint');
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Charge builds while shoot is held; takeShotPower returns -1 until release. */
    updateCharge(dt) {
      if (shootHeld) shootCharge = Math.min(1, shootCharge + dt * 1.5);
    },
    charge() {
      return shootCharge;
    },
    takeShotPower() {
      const power = shootReleased;
      shootReleased = -1;
      return power;
    },
    mouseAim() {
      return mouse;
    },
  };
}
