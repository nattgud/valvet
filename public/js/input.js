// Styrning: flytande joystick för pekskärm, tangentbord och mus.
export class Input {
  constructor(canvas, joyEl) {
    this.canvas = canvas;
    this.joy = joyEl;
    this.base = joyEl.querySelector('.base');
    this.knob = joyEl.querySelector('.knob');
    this.keys = new Set();
    this.stick = null; // { id, x0, y0, dx, dy }
    this.vec = [0, 0];
    this.handlers = {};
    this.enabled = false;
    this.mouse = null;
    this.longPress = null;

    canvas.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.emit('pingAt', ...this.at(e));
    });
    canvas.addEventListener('mousemove', (e) => { this.mouse = this.at(e); });
    canvas.addEventListener('mouseleave', () => { this.mouse = null; });

    window.addEventListener('keydown', (e) => {
      if (e.target?.closest?.('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k) && this.enabled) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (!this.enabled) return;
      if (k === 'e' || k === ' ' || k === 'enter') this.emit('interact');
      else if (k >= '1' && k <= '3') this.emit('ability', +k - 1);
      else if (k >= '4' && k <= '6') this.emit('botAbility', +k - 4);
      else if (k === 'f') this.emit('botFollow');
      else if (k === 'r') this.emit('botUse');
      else if (k === 'q') this.mouse ? this.emit('pingAt', ...this.mouse) : this.emit('ping');
      else if (k === 'tab') this.emit('switch');
      else if (k === 'z') this.emit('zoom');
      else if (k === 'escape') this.emit('menu');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.release(); });
  }

  // Pekarens läge i spelvyn, även om telefonen har zoomat sidan (sätts av main.js)
  at(e) { const z = this.zoom; return z ? [(e.clientX - z.x) * z.s, (e.clientY - z.y) * z.s] : [e.clientX, e.clientY]; }

  on(ev, fn) { this.handlers[ev] = fn; }
  emit(ev, ...a) { this.handlers[ev]?.(...a); }

  down(e) {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const touchLike = e.pointerType !== 'mouse';
    // Vänstra delen av skärmen styr. På högra delen ger ett långt tryck en ping.
    if (!this.stick && (this.at(e)[0] < this.canvas.clientWidth * 0.6 || !touchLike)) {
      this.stick = { id: e.pointerId, x0: this.at(e)[0], y0: this.at(e)[1], dx: 0, dy: 0 };
      this.joy.style.left = this.at(e)[0] + 'px';
      this.joy.style.top = this.at(e)[1] + 'px';
      this.joy.classList.add('on');
      this.knob.style.transform = 'translate(-50%,-50%)';
      this.startLong(e);
      try { this.canvas.setPointerCapture(e.pointerId); } catch {}
      e.preventDefault();
      return;
    }
    this.startLong(e);
  }

  startLong(e) {
    clearTimeout(this.longPress?.timer);
    this.longPress = {
      id: e.pointerId, x: this.at(e)[0], y: this.at(e)[1],
      timer: setTimeout(() => {
        if (this.longPress?.id === e.pointerId) {
          this.emit('pingAt', this.longPress.x, this.longPress.y);
          navigator.vibrate?.(20);
          if (this.stick?.id === e.pointerId && Math.hypot(this.stick.dx, this.stick.dy) < 10) this.release();
          this.longPress = null;
        }
      }, 550),
    };
  }

  move(e) {
    if (this.longPress?.id === e.pointerId && Math.hypot(this.at(e)[0] - this.longPress.x, this.at(e)[1] - this.longPress.y) > 12) {
      clearTimeout(this.longPress.timer);
      this.longPress = null;
    }
    if (!this.stick || e.pointerId !== this.stick.id) return;
    const R = 56;
    let dx = this.at(e)[0] - this.stick.x0, dy = this.at(e)[1] - this.stick.y0;
    const d = Math.hypot(dx, dy);
    // Joysticken följer med om fingret drar långt utanför
    if (d > R * 1.6) {
      this.stick.x0 += (dx / d) * (d - R * 1.6);
      this.stick.y0 += (dy / d) * (d - R * 1.6);
      this.joy.style.left = this.stick.x0 + 'px';
      this.joy.style.top = this.stick.y0 + 'px';
      dx = this.at(e)[0] - this.stick.x0; dy = this.at(e)[1] - this.stick.y0;
    }
    this.stick.dx = dx; this.stick.dy = dy;
    const k = Math.min(1, Math.hypot(dx, dy) / R);
    const a = Math.atan2(dy, dx);
    this.knob.style.transform = `translate(calc(-50% + ${Math.cos(a) * k * R}px), calc(-50% + ${Math.sin(a) * k * R}px))`;
  }

  up(e) {
    if (this.longPress?.id === e.pointerId) { clearTimeout(this.longPress.timer); this.longPress = null; }
    if (this.stick && e.pointerId === this.stick.id) this.release();
  }

  release() {
    this.stick = null;
    this.joy.classList.remove('on');
  }

  vector() {
    if (!this.enabled) return [0, 0];
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has('a') || k.has('arrowleft')) x -= 1;
    if (k.has('d') || k.has('arrowright')) x += 1;
    if (k.has('w') || k.has('arrowup')) y -= 1;
    if (k.has('s') || k.has('arrowdown')) y += 1;
    if (this.stick) {
      const R = 56, d = Math.hypot(this.stick.dx, this.stick.dy);
      if (d > R * 0.18) {
        const m = Math.min(1, (d - R * 0.18) / (R * 0.6));
        x = (this.stick.dx / d) * m; y = (this.stick.dy / d) * m;
      }
    }
    const l = Math.hypot(x, y);
    return l > 1 ? [x / l, y / l] : [x, y];
  }
}
