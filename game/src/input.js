// Keyboard and pointer input for one human: steering keys, one-shot presses queued as flags
// (never lost between frames, never counted twice), a shot charge held across frames, and the
// mouse (position in canvas coordinates, left click to pass, right button held to charge).
import { FIELD, SHOT } from './config.js';

export const ACTION_ENTER = 1;          // start / restart the match
export const ACTION_SWITCH = 2;         // C: take the nearest man to the ball
export const ACTION_HELP = 4;           // H: toggle the control cheatsheet
export const ACTION_PASS = 8;           // Space or X: pass now
export const ACTION_SHOOT_RELEASE = 16; // Z/S or right button: fire the charged shot

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const PASS_KEYS = new Set(['Space', 'KeyX']);
const SHOOT_KEYS = new Set(['KeyZ', 'KeyS']);
const HANDLED = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC', 'KeyH',
  'Space', 'ShiftLeft', 'ShiftRight', 'Enter',
]);

/** Build the input reader for a canvas. Read `.state` each step; takeActions() once per frame. */
export function createInput(canvas) {
  const state = {
    move: { x: 0, y: 0 },
    sprint: false,
    shootHeld: false,
    shootCharge: 0,       // 0..1, grows while the shoot key is held
    mouse: { x: FIELD.width / 2, y: FIELD.height / 2, inside: false },
    held: new Set(),
    actions: 0,
  };

  window.addEventListener('keydown', (event) => {
    if (HANDLED.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    state.held.add(event.code);
    if (event.code === 'Enter') state.actions |= ACTION_ENTER;
    if (event.code === 'KeyC') state.actions |= ACTION_SWITCH;
    if (event.code === 'KeyH') state.actions |= ACTION_HELP;
    if (PASS_KEYS.has(event.code)) state.actions |= ACTION_PASS;
    if (SHOOT_KEYS.has(event.code)) state.shootHeld = true;
  });
  window.addEventListener('keyup', (event) => {
    state.held.delete(event.code);
    if (SHOOT_KEYS.has(event.code)) releaseShoot(state);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    state.held.clear();
    state.shootHeld = false;
    state.move.x = 0;
    state.move.y = 0;
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    state.mouse.x = (event.clientX - rect.left) * (FIELD.width / rect.width);
    state.mouse.y = (event.clientY - rect.top) * (FIELD.height / rect.height);
    state.mouse.inside = true;
  });
  canvas.addEventListener('pointerleave', () => {
    state.mouse.inside = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button === 0) {
      state.actions |= ACTION_PASS;
    } else if (event.button === 2) {
      state.shootHeld = true;
    }
    event.preventDefault();
  });
  canvas.addEventListener('pointerup', (event) => {
    if (event.button === 2) releaseShoot(state);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    state,
    /** Called once per step: refresh steering, sprint and the shot charge. */
    poll(dt) {
      state.move = readMove(state.held);
      state.sprint = state.held.has('ShiftLeft') || state.held.has('ShiftRight');
      if (state.shootHeld) {
        state.shootCharge = Math.min(1, state.shootCharge + dt / SHOT.chargeTime);
      }
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = state.actions;
      state.actions = 0;
      return taken;
    },
  };
}

function releaseShoot(state) {
  if (state.shootHeld) {
    state.shootHeld = false;
    state.actions |= ACTION_SHOOT_RELEASE;
  }
}

/** Current steering direction from the held keys: WASD or the arrow keys, normalised. */
export function readMove(held) {
  const x = (hasAny(held, RIGHT) ? 1 : 0) - (hasAny(held, LEFT) ? 1 : 0);
  const y = (hasAny(held, DOWN) ? 1 : 0) - (hasAny(held, UP) ? 1 : 0);
  const l = Math.hypot(x, y);
  return l > 0 ? { x: x / l, y: y / l } : { x: 0, y: 0 };
}

function hasAny(held, set) {
  for (const code of set) if (held.has(code)) return true;
  return false;
}
