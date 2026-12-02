// Keyboard and mouse input. Arrows / WASD drive, Space is the handbrake (drift),
// R restarts, P pauses, Enter starts. Mouse clicks the on-screen buttons; the game
// never needs the mouse to drive, but every menu action is clickable.

export class Input {
  constructor() {
    this.keys = new Set();
    this.throttle = 0;
    this.brake = 0;
    this.steer = 0;
    this.drift = false;
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, clicked: false };
    this.onKey = this.onKey.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onMouseMove = this.onMouseMove.bind(this);
    this.onMouseDown = this.onMouseDown.bind(this);
  }

  attach() {
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
  }

  onKey(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) this.pressed.add(e.key.toLowerCase());
    this.keys.add(e.key.toLowerCase());
    this.refresh();
  }

  onKeyUp(e) {
    this.keys.delete(e.key.toLowerCase());
    this.refresh();
  }

  onMouseMove(e) {
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
  }

  onMouseDown(e) {
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    this.mouse.clicked = true;
  }

  refresh() {
    const k = this.keys;
    this.throttle = k.has('arrowup') || k.has('w') ? 1 : 0;
    this.brake = k.has('arrowdown') || k.has('s') ? 1 : 0;
    this.steer = (k.has('arrowleft') || k.has('a') ? -1 : 0) + (k.has('arrowright') || k.has('d') ? 1 : 0);
    this.drift = k.has(' ');
  }

  // Drive state shaped exactly like the AI's return value, so race.step takes either.
  drive() {
    return { throttle: this.throttle, brake: this.brake, steer: this.steer, drift: this.drift };
  }

  wasPressed(key) {
    return this.pressed.has(key);
  }

  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }
}
