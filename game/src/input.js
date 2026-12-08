// Keyboard and mouse input. The game reads a held-direction vector, a sprint flag and a
// set of one-frame actions (pass, shoot pressed/released, switch, pause, confirm). Mouse
// position and clicks are tracked for the menu buttons. Game keys are swallowed so the
// page never scrolls or triggers a browser shortcut mid-match.

export const ACTION_PASS = 1;
export const ACTION_SHOOT_DOWN = 2;
export const ACTION_SHOOT_UP = 4;
export const ACTION_SWITCH = 8;
export const ACTION_PAUSE = 16;
export const ACTION_CONFIRM = 32;

const KEYMAP = {
  KeyJ: ACTION_PASS,
  KeyX: ACTION_PASS,
  KeyK: ACTION_SHOOT_DOWN,
  KeyC: ACTION_SHOOT_DOWN,
  KeyL: ACTION_SWITCH,
  KeyV: ACTION_SWITCH,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
  Space: ACTION_CONFIRM,
};

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyJ', 'KeyK', 'KeyL', 'KeyX', 'KeyC', 'KeyV',
  'ShiftLeft', 'ShiftRight',
]);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let shootHeld = false;
  const mouse = { x: 0, y: 0, clicked: false };

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    const action = KEYMAP[event.code];
    if (action === ACTION_SHOOT_DOWN) {
      shootHeld = true;
      actions |= ACTION_SHOOT_DOWN;
    } else if (action) {
      actions |= action;
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (KEYMAP[event.code] === ACTION_SHOOT_DOWN) {
      shootHeld = false;
      actions |= ACTION_SHOOT_UP;
    }
  });
  window.addEventListener('blur', () => {
    held.clear();
    shootHeld = false;
  });

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  canvas.addEventListener('mousemove', (event) => {
    const point = toCanvas(event);
    mouse.x = point.x;
    mouse.y = point.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = toCanvas(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.clicked = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The held movement direction as a unit-ish vector {x, y} (not normalised on diagonals' behalf — the caller normalises). */
    direction() {
      let x = 0;
      let y = 0;
      if (held.has('ArrowLeft') || held.has('KeyA')) x -= 1;
      if (held.has('ArrowRight') || held.has('KeyD')) x += 1;
      if (held.has('ArrowUp') || held.has('KeyW')) y -= 1;
      if (held.has('ArrowDown') || held.has('KeyS')) y += 1;
      return { x, y };
    },
    sprinting() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    shootHeld() {
      return shootHeld;
    },
    /** The actions pressed since the last call; reading them clears them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The mouse state; reading `clicked` through here clears it. */
    takeMouse() {
      const taken = { x: mouse.x, y: mouse.y, clicked: mouse.clicked };
      mouse.clicked = false;
      return taken;
    },
  };
}
