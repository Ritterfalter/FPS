/**
 * Input.js - Keyboard, mouse, pointer lock, and gamepad input handling
 */

export class Input {
  constructor(element) {
    this.element = element;

    this.keys = {};
    this.mouse = { x: 0, y: 0, dx: 0, dy: 0, locked: false, px: 0, py: 0 };
    this.pointerLocked = false;

    this._onKeyDown = (e) => { this.keys[e.code] = true; };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };
    this._onMouseMove = (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      // Always accumulate delta so look works even when pointer lock is unavailable (e.g. file://).
      this.mouse.dx += e.clientX - this.mouse.px;
      this.mouse.dy += e.clientY - this.mouse.py;
      this.mouse.px = e.clientX;
      this.mouse.py = e.clientY;
      if (this.pointerLocked) {
        this.mouse.dx += e.movementX;
        this.mouse.dy += e.movementY;
      }
    };
    this._onPointerChange = () => {
      this.pointerLocked = document.pointerLockElement === this.element;
      this.mouse.locked = this.pointerLocked;
      if (this.onLockChange) this.onLockChange(this.pointerLocked);
    };

    this._bind();
  }

  _bind() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('mousemove', this._onMouseMove);
    document.addEventListener('pointerlockchange', this._onPointerChange);
    document.addEventListener('pointerlockerror', () => {
      console.warn('Pointer lock failed');
    });
  }

  requestPointerLock() {
    this.element.requestPointerLock();
  }

  exitPointerLock() {
    document.exitPointerLock();
  }

  isPressed(code) {
    return !!this.keys[code];
  }

  wasPressedJust(code) {
    // handled by Game via just-pressed tracking
    return this.keys[code];
  }

  // Consume accumulated mouse deltas (call once per frame)
  takeDelta() {
    const dx = this.mouse.dx;
    const dy = this.mouse.dy;
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    return { dx, dy };
  }

  // Gamepad support
  getGamepad() {
    const gps = navigator.getGamepads ? navigator.getGamepads() : [];
    return gps[0] || null;
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('mousemove', this._onMouseMove);
    document.removeEventListener('pointerlockchange', this._onPointerChange);
  }
}

export const KEY = {
  W: 'KeyW', A: 'KeyA', S: 'KeyS', D: 'KeyD',
  SPACE: 'Space', SHIFT: 'ShiftLeft', CTRL: 'ControlLeft',
  R: 'KeyR', C: 'KeyC', Z: 'KeyZ', V: 'KeyV',
  F: 'KeyF', E: 'KeyE', Q: 'KeyQ', TAB: 'Tab',
  ESC: 'Escape', ONE: 'Digit1', TWO: 'Digit2', THREE: 'Digit3', FOUR: 'Digit4',
  MOUSE1: 'Mouse1', MOUSE2: 'Mouse2',
};
