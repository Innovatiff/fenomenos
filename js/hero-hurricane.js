/* Random, gently eased motion for the decorative weather system. */
(() => {
  const traveler = document.querySelector('.fc-traveler');
  const spin = document.querySelector('.fc-spin');
  const field = document.querySelector('.fc-drift');
  if (!traveler || !spin || !field) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const random = (min, max) => min + Math.random() * (max - min);
  // It travels along the sides of the hero, not behind the title: a left and
  // a right lane, wider on desktop; now and then it crosses to the other side.
  const mobile = matchMedia('(max-width: 47.99em)');
  const lanes = () => mobile.matches ? [[.22, .42], [.58, .78]] : [[.06, .17], [.83, .94]];
  let side = Math.random() < .5 ? 0 : 1;
  const point = () => {
    if (Math.random() < .15) side = 1 - side;
    const [a, b] = lanes()[side];
    return { x: random(a, b), y: mobile.matches ? random(.17, .44) : random(.25, .8) };
  };
  let position = point(), destination = point(), angle = -360;
  let heading = Math.atan2(destination.y - position.y, destination.x - position.x);
  let travelSpeed = .018, targetTravelSpeed = .018, travelTime = 0;
  let speed = 24, targetSpeed = 24, speedTime = 0, fastSpin = false;
  let previous = null, frame = null;
  // Gusts: when the system spins up, the title lines lean and shiver away from
  // it, like letters pushed by the wind, and settle when it calms down.
  const gustLines = [...document.querySelectorAll('.hero__heading--line, .hero__status, .hero__text')];
  let gust = 0, gusting = false;
  // How visible the system is right now (it forms, shows its eye and fades out
  // on a CSS cycle): gusts only blow while it can be seen.
  const sys = document.querySelector('.fc-sys');
  const eye = document.querySelector('.fc-eye');
  const visible = () => {
    const o = (el) => (el ? parseFloat(getComputedStyle(el).opacity) || 0 : 0);
    // Fully formed = the eye is showing; clouds alone (forming) do not count.
    return o(sys) * Math.min(1, o(eye) / .95);
  };
  let width = field.clientWidth, height = field.clientHeight;
  const resize = new ResizeObserver(() => {
    width = field.clientWidth;
    height = field.clientHeight;
  });
  resize.observe(field);

  function tick(now) {
    const dt = previous === null ? 0 : Math.min((now - previous) / 1000, .05);
    previous = now;
    // Travel steers continuously; it never waits for rotation or stops at a waypoint.
    travelTime -= dt;
    if (travelTime <= 0 || Math.hypot(destination.x - position.x, destination.y - position.y) < .09) {
      destination = point();
      targetTravelSpeed = random(.012, .032);
      travelTime = random(8, 17);
    }
    // Turn toward the interior before reaching an edge, without bouncing.
    if (position.y < .1 || position.y > (mobile.matches ? .52 : .92)) destination = point();
    const desiredHeading = Math.atan2(destination.y - position.y, destination.x - position.x);
    const turn = Math.atan2(Math.sin(desiredHeading - heading), Math.cos(desiredHeading - heading));
    heading += Math.max(-.8 * dt, Math.min(.8 * dt, turn));
    travelSpeed += (targetTravelSpeed - travelSpeed) * (1 - Math.exp(-dt / 3));
    position.x += Math.cos(heading) * travelSpeed * dt;
    position.y += Math.sin(heading) * travelSpeed * dt;
    traveler.style.transform = `translate(${position.x * width}px, ${position.y * height}px)`;
    speedTime -= dt;
    if (speedTime <= 0) {
      // Equal-duration slots keep fast-spin selection near 10% of elapsed time.
      fastSpin = visible() > .85 && Math.random() < .1;
      targetSpeed = fastSpin ? random(240, 360) : random(24, 65);
      speedTime = 10;
    }
    speed += (targetSpeed - speed) * (1 - Math.exp(-dt / (fastSpin ? .8 : 1.4)));
    angle = (angle - speed * dt) % 360;
    spin.style.transform = `rotate(${angle}deg)`;
    const vis = visible();
    const target = vis > .85 ? Math.max(0, Math.min(1, (speed - 60) / 220)) * vis : 0;
    // Rises quickly with the gust, settles slowly and smoothly afterwards.
    gust += (target - gust) * (1 - Math.exp(-dt / (target > gust ? .45 : .9)));
    if (gust > .005) {
      const away = position.x < .5 ? 1 : -1;
      gustLines.forEach((el, i) => {
        // Slow sway only (no fast shiver): big letters read it as a glitch.
        const wob = Math.sin(now / 260 + i * 1.9);
        const big = el.classList.contains('hero__heading--line');
        const dx = away * gust * (big ? 4 + 2 * wob : 5 + 3 * wob);
        const skew = -away * gust * (big ? 3.5 + 1.5 * wob : 5 + 2 * wob);
        el.style.transform = `translateX(${dx.toFixed(2)}px) skewX(${skew.toFixed(2)}deg)`;
      });
      gusting = true;
    } else if (gusting) {
      gustLines.forEach((el) => el.style.removeProperty('transform'));
      gusting = false;
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    cancelAnimationFrame(frame);
    frame = null;
    previous = null;
    if (reduced.matches) {
      field.classList.remove('fc-drift--random');
      traveler.style.removeProperty('transform');
      spin.style.removeProperty('transform');
      return;
    }
    field.classList.add('fc-drift--random');
    traveler.style.transform = `translate(${position.x * width}px, ${position.y * height}px)`;
    if (!document.hidden) frame = requestAnimationFrame(tick);
  }
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
})();
