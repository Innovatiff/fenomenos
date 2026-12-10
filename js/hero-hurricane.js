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
      fastSpin = Math.random() < .1;
      targetSpeed = fastSpin ? random(240, 360) : random(24, 65);
      speedTime = 10;
    }
    speed += (targetSpeed - speed) * (1 - Math.exp(-dt / (fastSpin ? .8 : 1.4)));
    angle = (angle - speed * dt) % 360;
    spin.style.transform = `rotate(${angle}deg)`;
    const target = Math.max(0, Math.min(1, (speed - 60) / 220));
    gust += (target - gust) * (1 - Math.exp(-dt / .5));
    if (gust > .01) {
      const away = position.x < .5 ? 1 : -1;
      gustLines.forEach((el, i) => {
        const wob = Math.sin(now / 85 + i * 1.9) * .5 + Math.sin(now / 37 + i) * .25;
        const dx = away * gust * (5 + 4 * wob);
        const skew = -away * gust * (5 + 3 * wob);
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
