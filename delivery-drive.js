(() => {
  const dialog = document.getElementById('deliveryGameDialog');
  const canvas = document.getElementById('deliveryGameCanvas');
  if (!dialog || !canvas) return;

  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const scoreLabel = $('deliveryGameScore');
  const parcelLabel = $('deliveryGameParcels');
  const damageLabel = $('deliveryGameDamage');
  const speedLabel = $('deliveryGameSpeed');
  const progressFill = $('deliveryGameProgress');
  const message = $('deliveryGameMessage');
  const startButton = $('deliveryGameStart');
  const overlay = $('deliveryGameOverlay');
  const wheel = $('deliveryGameWheel');
  const W = canvas.width = 900;
  const H = canvas.height = 600;
  const horizon = 108;
  const finishDistance = 720;
  const keys = new Set();
  let player = 0;
  let entities = [];
  let distance = 0;
  let parcels = 0;
  let damage = 0;
  let speed = 0;
  let throttlePressed = false;
  let brakePressed = false;
  let steering = 0;
  let parcelSequence = 0;
  let pedalTimer = 0;
  let roadPhase = 0;
  let spawn = 0;
  let lastTime = 0;
  let raf = 0;
  let running = false;
  let flash = 0;
  let lastObjectLane = -1;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const lerp = (a, b, t) => a + (b - a) * t;

  function road(t) {
    const curve = Math.sin(distance * .0021) * 28;
    const center = 450 + curve * t;
    const half = lerp(61, 318, t);
    return { center, half, lane: half * .59 };
  }
  function project(entity) {
    const t = clamp(entity.z, 0, 1.08);
    const p = road(t);
    return { x: p.center + entity.lane * p.lane, y: horizon + (H - horizon) * t * t, scale: .16 + t * .95, t };
  }
  function rounded(x, y, w, h, r, fill) {
    ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  }
  function drawCar(x, y, scale, color, isPlayer = false) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.fillStyle = '#0b1610a0'; ctx.beginPath(); ctx.ellipse(0, 28, 39, 10, 0, 0, Math.PI * 2); ctx.fill();
    // Wide rear tyres and sidewalls give the car a low, planted stance.
    const wheel = ctx.createLinearGradient(-37, 0, -24, 0); wheel.addColorStop(0, '#101613'); wheel.addColorStop(.55, '#39433f'); wheel.addColorStop(1, '#101613');
    rounded(-39, -11, 13, 39, 4, wheel); rounded(26, -11, 13, 39, 4, wheel);
    ctx.fillStyle = '#202925'; ctx.fillRect(-37, 6, 3, 13); ctx.fillRect(34, 6, 3, 13);
    const paint = ctx.createLinearGradient(-36, -44, 36, 26);
    paint.addColorStop(0, isPlayer ? '#38a96a' : color); paint.addColorStop(.35, color); paint.addColorStop(.72, isPlayer ? '#17633d' : '#58615e'); paint.addColorStop(1, isPlayer ? '#0e462c' : '#262e2b');
    ctx.shadowColor = '#06110c88'; ctx.shadowBlur = isPlayer ? 15 : 8; ctx.shadowOffsetY = 5;
    ctx.beginPath(); ctx.moveTo(-24, -48); ctx.quadraticCurveTo(-30, -46, -33, -32); ctx.lineTo(-37, 9); ctx.quadraticCurveTo(-37, 22, -27, 26); ctx.quadraticCurveTo(0, 31, 27, 26); ctx.quadraticCurveTo(37, 22, 37, 9); ctx.lineTo(33, -32); ctx.quadraticCurveTo(30, -46, 24, -48); ctx.quadraticCurveTo(0, -54, -24, -48); ctx.closePath(); ctx.fillStyle = paint; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // Roof glass, pillars, rear deck and metallic bumper catch the road light.
    const glass = ctx.createLinearGradient(0, -43, 0, 3); glass.addColorStop(0, '#9ebbb8'); glass.addColorStop(.45, '#29423f'); glass.addColorStop(1, '#152822');
    ctx.beginPath(); ctx.moveTo(-20, -42); ctx.quadraticCurveTo(0, -48, 20, -42); ctx.lineTo(25, -12); ctx.quadraticCurveTo(0, -18, -25, -12); ctx.closePath(); ctx.fillStyle = glass; ctx.fill();
    ctx.strokeStyle = '#e2eee377'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-16, -41); ctx.quadraticCurveTo(0, -44, 16, -41); ctx.stroke();
    ctx.fillStyle = '#172b25'; ctx.beginPath(); ctx.moveTo(-26, -9); ctx.quadraticCurveTo(0, -15, 26, -9); ctx.lineTo(29, 9); ctx.quadraticCurveTo(0, 14, -29, 9); ctx.closePath(); ctx.fill();
    const deck = ctx.createLinearGradient(0, 2, 0, 24); deck.addColorStop(0, isPlayer ? '#258b53' : '#818986'); deck.addColorStop(1, isPlayer ? '#135733' : '#414845');
    ctx.fillStyle = deck; ctx.beginPath(); ctx.moveTo(-30, 7); ctx.quadraticCurveTo(0, 12, 30, 7); ctx.lineTo(27, 24); ctx.quadraticCurveTo(0, 29, -27, 24); ctx.closePath(); ctx.fill();
    rounded(-29, 19, 13, 6, 2, '#ff5546'); rounded(16, 19, 13, 6, 2, '#ff5546');
    rounded(-30, 25, 60, 4, 2, '#a8b0aa'); rounded(-13, 26, 26, 3, 2, '#242d29');
    ctx.strokeStyle = '#edfff622'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-32, -28); ctx.quadraticCurveTo(-37, -6, -32, 12); ctx.moveTo(32, -28); ctx.quadraticCurveTo(37, -6, 32, 12); ctx.stroke();
    if (isPlayer) {
      ctx.fillStyle = '#fff'; ctx.font = '800 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FRESH', 0, 3);
    }
    ctx.restore();
  }
  function drawPackage(x, y, scale) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
    ctx.shadowColor = '#16251b66'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5;
    rounded(-19, -20, 38, 40, 10, '#f7c95f'); ctx.shadowColor = 'transparent';
    rounded(-14, -10, 28, 25, 7, '#fff8e8');
    ctx.fillStyle = '#246d42'; ctx.font = '900 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FRESH', 0, 1);
    ctx.fillStyle = '#e68b35'; ctx.beginPath(); ctx.arc(0, -14, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#528c49'; ctx.beginPath(); ctx.ellipse(5, -21, 6, 3, -.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function drawCrate(x, y, scale) {
    ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.shadowColor = '#17251a66'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
    rounded(-24, -24, 48, 48, 7, '#ae6736'); ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#e1a365'; ctx.lineWidth = 4; ctx.strokeRect(-17, -17, 34, 34); ctx.beginPath(); ctx.moveTo(-18, -18); ctx.lineTo(18, 18); ctx.moveTo(18, -18); ctx.lineTo(-18, 18); ctx.stroke();
    ctx.restore();
  }
  function drawScenery() {
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#8fd0d1'); sky.addColorStop(.45, '#e5d8a7'); sky.addColorStop(.46, '#70854f'); sky.addColorStop(1, '#294a39');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f4d78b'; ctx.beginPath(); ctx.arc(750, 72, 30, 0, Math.PI * 2); ctx.fill();
    const glow = ctx.createRadialGradient(750, 72, 12, 750, 72, 125); glow.addColorStop(0, '#f7d68e55'); glow.addColorStop(1, '#f7d68e00'); ctx.fillStyle = glow; ctx.fillRect(620, 0, 260, 200);
    ctx.fillStyle = '#d5e6d633'; ctx.beginPath(); ctx.ellipse(172, 68, 54, 12, -.08, 0, Math.PI * 2); ctx.ellipse(582, 84, 70, 14, .05, 0, Math.PI * 2); ctx.fill();
    const fields = ctx.createLinearGradient(0, horizon, 0, H); fields.addColorStop(0, '#81946a'); fields.addColorStop(.45, '#526f4b'); fields.addColorStop(1, '#263f30'); ctx.fillStyle = fields; ctx.fillRect(0, horizon, W, H - horizon);
    // Distant ridgelines use soft curves and atmospheric layers for depth.
    ctx.beginPath(); ctx.moveTo(0, horizon + 11); ctx.bezierCurveTo(104, 76, 149, 139, 252, 102); ctx.bezierCurveTo(324, 76, 355, 127, 446, 97); ctx.bezierCurveTo(548, 65, 592, 142, 690, 101); ctx.bezierCurveTo(772, 68, 817, 99, 900, 82); ctx.lineTo(900, H); ctx.lineTo(0, H); ctx.closePath();
    const ridge = ctx.createLinearGradient(0, 72, 0, 260); ridge.addColorStop(0, '#9aab89'); ridge.addColorStop(1, '#576e50'); ctx.fillStyle = ridge; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, horizon + 60); ctx.bezierCurveTo(90, 118, 163, 198, 278, 137); ctx.bezierCurveTo(376, 91, 438, 180, 532, 137); ctx.bezierCurveTo(667, 76, 730, 180, 900, 126); ctx.lineTo(900, H); ctx.lineTo(0, H); ctx.closePath();
    const nearRidge = ctx.createLinearGradient(0, 110, 0, 300); nearRidge.addColorStop(0, '#748b62'); nearRidge.addColorStop(1, '#425d43'); ctx.fillStyle = nearRidge; ctx.fill();
    // Speckled grass and sunlit crop rows drift by under the road.
    for (let i = 0; i < 280; i++) {
      const q = (i * .754877666 + roadPhase * .006) % 1, t = .08 + q * .91, y = horizon + (H - horizon) * t * t;
      const side = i % 2 ? 1 : -1, x = 450 + side * (road(t).half + 12 + ((i * 47) % 170) * t);
      ctx.strokeStyle = i % 4 ? '#d2dc9a27' : '#f4d99530'; ctx.lineWidth = .5 + t;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + side * (3 + t * 8), y - (2 + t * 7)); ctx.stroke();
    }
    // Orchard trees and village stores gain layered foliage, roof planes and windows.
    for (let i = 0; i < 12; i++) {
      const q = (i / 12 + roadPhase * .12) % 1;
      const t = .08 + q * .9, y = horizon + (H - horizon) * t * t;
      const p = road(t), size = .25 + t * .9;
      for (const side of [-1, 1]) {
        const x = p.center + side * (p.half + 24 + 110 * t);
        if (i % 3 === 0) {
          ctx.fillStyle = '#17261a44'; ctx.beginPath(); ctx.ellipse(x + 6 * size, y - 2 * size, 26 * size, 7 * size, 0, 0, Math.PI * 2); ctx.fill();
          const wall = ctx.createLinearGradient(x - 20 * size, 0, x + 20 * size, 0); wall.addColorStop(0, '#9d8563'); wall.addColorStop(.48, '#d7c49b'); wall.addColorStop(1, '#8e765b');
          rounded(x - 18 * size, y - 40 * size, 36 * size, 39 * size, 2 * size, wall);
          ctx.fillStyle = '#855c44'; ctx.beginPath(); ctx.moveTo(x - 24 * size, y - 39 * size); ctx.lineTo(x - 3 * size, y - 60 * size); ctx.lineTo(x + 25 * size, y - 40 * size); ctx.lineTo(x + 18 * size, y - 44 * size); ctx.lineTo(x - 3 * size, y - 55 * size); ctx.lineTo(x - 18 * size, y - 40 * size); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#5b4b3c'; ctx.fillRect(x - 5 * size, y - 24 * size, 10 * size, 23 * size);
          rounded(x - 15 * size, y - 31 * size, 7 * size, 8 * size, 1, '#a9c0b3'); rounded(x + 8 * size, y - 31 * size, 7 * size, 8 * size, 1, '#a9c0b3');
          ctx.fillStyle = '#e6d4a477'; ctx.fillRect(x - 14 * size, y - 30 * size, 1.5 * size, 6 * size); ctx.fillRect(x + 9 * size, y - 30 * size, 1.5 * size, 6 * size);
        } else {
          ctx.fillStyle = '#17261a44'; ctx.beginPath(); ctx.ellipse(x + 3 * size, y, 23 * size, 6 * size, 0, 0, Math.PI * 2); ctx.fill();
          const trunk = ctx.createLinearGradient(x - 5 * size, 0, x + 5 * size, 0); trunk.addColorStop(0, '#584a36'); trunk.addColorStop(.5, '#9b8057'); trunk.addColorStop(1, '#51412e');
          ctx.fillStyle = trunk; ctx.fillRect(x - 4 * size, y - 29 * size, 8 * size, 30 * size);
          const leaf = ctx.createRadialGradient(x - 6 * size, y - 39 * size, 2 * size, x, y - 28 * size, 24 * size); leaf.addColorStop(0, '#9eae6c'); leaf.addColorStop(.55, '#55784d'); leaf.addColorStop(1, '#294a38');
          ctx.fillStyle = leaf; ctx.beginPath(); ctx.arc(x, y - 31 * size, 20 * size, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#9daf6b'; ctx.beginPath(); ctx.arc(x - 7 * size, y - 39 * size, 7 * size, 0, Math.PI * 2); ctx.arc(x + 8 * size, y - 33 * size, 8 * size, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#315c43'; ctx.beginPath(); ctx.arc(x + 1 * size, y - 24 * size, 8 * size, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
  function drawRoad() {
    const asphalt = ctx.createLinearGradient(450, horizon, 450, H); asphalt.addColorStop(0, '#515a57'); asphalt.addColorStop(.55, '#353c3a'); asphalt.addColorStop(1, '#272f2d');
    ctx.beginPath(); ctx.moveTo(450 - 61, horizon); ctx.lineTo(450 + 61, horizon); ctx.lineTo(768, H); ctx.lineTo(132, H); ctx.closePath(); ctx.fillStyle = asphalt; ctx.fill();
    // Fine aggregate and faint tyre sheen keep the asphalt from reading as a flat fill.
    for (let i = 0; i < 320; i++) {
      const q = (i * 0.61803398875 + roadPhase * .014) % 1, t = .03 + q * .96, p = road(t);
      const hash = (i * 7919) % 997 / 997, x = p.center + (hash * 1.72 - .86) * p.half, y = horizon + (H - horizon) * t * t;
      ctx.fillStyle = i % 3 ? '#e2dfca12' : '#d2c48a22'; ctx.fillRect(x, y, 1 + t * 1.4, 1 + t * .5);
    }
    const sheen = ctx.createLinearGradient(300, 0, 650, 0); sheen.addColorStop(0, '#ffffff00'); sheen.addColorStop(.5, '#ffffff08'); sheen.addColorStop(1, '#ffffff00'); ctx.fillStyle = sheen; ctx.beginPath(); ctx.moveTo(450 - 28, horizon); ctx.lineTo(450 + 28, horizon); ctx.lineTo(585, H); ctx.lineTo(325, H); ctx.closePath(); ctx.fill();
    // shoulder and road edge stripes
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#e8d092'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(450 + side * 52, horizon); ctx.lineTo(450 + side * 307, H); ctx.stroke();
      ctx.strokeStyle = '#f5f0d9'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(450 + side * 57, horizon); ctx.lineTo(450 + side * 315, H); ctx.stroke();
    }
    for (let lane = -1; lane <= 1; lane++) {
      const a = road(.08), b = road(1);
      const xa = a.center + lane * a.lane, xb = b.center + lane * b.lane;
      for (let i = 0; i < 10; i++) {
        const q = (i / 10 + roadPhase * .17) % 1, t = .05 + q * .95;
        const p = road(t), x = p.center + lane * p.lane, y = horizon + (H - horizon) * t * t;
        const length = 4 + t * 29, width = 2 + t * 4;
        rounded(x - width / 2, y, width, length, width, '#f4f0dbd9');
      }
    }
    // roadside barriers follow road perspective
    for (const side of [-1, 1]) for (let i = 0; i < 14; i++) {
      const t = (i / 14 + roadPhase * .11) % 1, p = road(t), y = horizon + (H - horizon) * t * t;
      const x = p.center + side * (p.half + 13);
      rounded(x - 2 - t * 2, y, 4 + t * 7, 3 + t * 8, 2, i % 2 ? '#e6e0c5' : '#d0b967');
    }
  }
  function draw() {
    drawScenery(); drawRoad();
    const sorted = [...entities].sort((a, b) => a.z - b.z);
    for (const e of sorted) {
      const p = project(e);
      if (e.type === 'parcel') drawPackage(p.x, p.y, p.scale * .72);
      else if (e.type === 'crate') drawCrate(p.x, p.y, p.scale * .78);
      else drawCar(p.x, p.y - 8 * p.scale, p.scale * .68, e.color);
    }
    const p = road(.88); drawCar(p.center + player * p.lane, H - 89, 1.02, '#19804a', true);
    if (flash > 0) { ctx.fillStyle = `rgba(255,72,53,${flash * .16})`; ctx.fillRect(0, 0, W, H); }
  }
  function hud() {
    scoreLabel.textContent = `${Math.floor(distance)} m`;
    parcelLabel.textContent = `${parcels} / 5`;
    damageLabel.textContent = `${'♥'.repeat(3 - damage)}${'♡'.repeat(damage)}`;
    speedLabel.textContent = `${Math.round(speed)} km/h`;
    progressFill.style.width = `${Math.min(100, distance / finishDistance * 100)}%`;
  }
  function showOverlay(title, text, button) {
    $('deliveryGameOverlayTitle').textContent = title;
    $('deliveryGameOverlayText').textContent = text;
    startButton.textContent = button;
    overlay.hidden = false;
  }
  function reset() {
    player = 0; entities = []; distance = 0; parcels = 0; damage = 0; speed = 0; throttlePressed = false; brakePressed = false; steering = 0; roadPhase = 0; spawn = 0; lastTime = 0; flash = 0; lastObjectLane = -1; parcelSequence = 0;
    wheel.style.setProperty('--wheel-turn', '0deg');
    hud(); draw();
  }
  function closeRun() { running = false; cancelAnimationFrame(raf); keys.clear(); throttlePressed = false; brakePressed = false; steering = 0; clearTimeout(pedalTimer); }
  function finish(won) {
    running = false; cancelAnimationFrame(raf); throttlePressed = false; brakePressed = false;
    const title = won ? 'Delivery complete!' : (distance >= finishDistance ? 'More parcels needed' : 'Run ended');
    const result = won ? `Fresh Adat made it home with all five parcels. ${Math.floor(distance)} m driven!` : (distance >= finishDistance ? `You reached the finish with ${parcels} of 5 parcels. Race again and collect them all.` : `${Math.floor(distance)} m driven · ${parcels} of 5 parcels collected. Take another run?`);
    showOverlay(title, result, 'Race again');
  }
  function spawnEntity() {
    const parcel = parcels < 5 && Math.random() < .32;
    const type = parcel ? 'parcel' : (Math.random() < .42 ? 'crate' : 'traffic');
    let lane = Math.floor(Math.random() * 3) - 1;
    if (parcel) { lane = [-1, 0, 1][(parcelSequence + Math.floor(Math.random() * 3)) % 3]; parcelSequence++; }
    if (lane === lastObjectLane && Math.random() < .68) lane = lane === 1 ? -1 : lane + 1;
    lastObjectLane = lane;
    const colors = ['#e8713f', '#e4b13c', '#637fbd', '#f0eee1'];
    entities.push({ type, lane, z: .04, color: colors[Math.floor(Math.random() * colors.length)] });
  }
  function tick(now) {
    if (!running) return;
    const dt = Math.min(34, now - (lastTime || now)); lastTime = now;
    const accelerating = throttlePressed || keys.has('w') || keys.has('W');
    const braking = brakePressed || keys.has('s') || keys.has('S') || keys.has('x') || keys.has('X');
    if (braking) speed = Math.max(0, speed - dt * .11);
    else if (accelerating) speed = Math.min(170, speed + dt * .039);
    else speed = Math.max(0, speed - dt * .008);
    let steer = steering;
    if (keys.has('a') || keys.has('A')) steer -= .7;
    if (keys.has('d') || keys.has('D')) steer += .7;
    player += steer * dt * .0024 * clamp(speed / 60, 0, 1);
    player = clamp(player, -1.19, 1.19);
    const motion = speed / 140;
    distance += speed * dt / 5600;
    roadPhase += dt * speed / 90;
    spawn += dt * Math.min(1.2, motion);
    if (speed > 12 && spawn > 820) { spawn = 0; spawnEntity(); }
    for (const e of entities) e.z += motion * dt * .00043;
    const playerLane = player;
    entities = entities.filter(e => {
      if (e.z > .83 && e.z < .94 && Math.abs(e.lane - playerLane) < .53) {
        if (e.type === 'parcel') { parcels++; message.textContent = `Parcel secured! ${parcels} of 5 on board.`; }
        else { damage++; flash = 1; message.textContent = e.type === 'crate' ? 'Crate hit! Find a clear lane.' : 'Traffic bump! Steady the wheel.'; }
        return false;
      }
      return e.z < 1.12;
    });
    flash = Math.max(0, flash - dt / 380);
    hud(); draw();
    if (damage >= 3) finish(false); else if (distance >= finishDistance) finish(parcels >= 5); else raf = requestAnimationFrame(tick);
  }
  function start() {
    closeRun(); reset(); overlay.hidden = true; message.textContent = 'Wheel + pedals · W go · S brake · A / D steer';
    running = true; $('closeDeliveryGame').focus(); raf = requestAnimationFrame(tick);
  }
  function open() {
    closeRun(); reset(); showOverlay('Fresh Rally', 'Collect 5 parcels in 720 m. Touch: wheel + pedal. Keyboard: W go, S brake, A / D steer.', 'Start race');
    message.textContent = 'Touch: wheel + pedal · W go · S brake · A / D steer'; dialog.showModal(); startButton.focus();
  }
  $('openDeliveryGame').addEventListener('click', open);
  $('closeDeliveryGame').addEventListener('click', () => { closeRun(); dialog.close(); });
  dialog.addEventListener('close', closeRun);
  dialog.addEventListener('click', e => { if (e.target === dialog) { closeRun(); dialog.close(); } });
  startButton.addEventListener('click', start);
  wheel.addEventListener('pointerdown', e => {
    e.preventDefault(); wheel.setPointerCapture(e.pointerId);
    const r = wheel.getBoundingClientRect(); steering = clamp((e.clientX - (r.left + r.width / 2)) / (r.width * .36), -1, 1);
    wheel.style.setProperty('--wheel-turn', `${steering * 150}deg`);
  });
  wheel.addEventListener('pointermove', e => {
    if (!wheel.hasPointerCapture(e.pointerId)) return;
    const r = wheel.getBoundingClientRect(); steering = clamp((e.clientX - (r.left + r.width / 2)) / (r.width * .36), -1, 1);
    wheel.style.setProperty('--wheel-turn', `${steering * 150}deg`);
  });
  function releaseWheel() { steering = 0; wheel.style.setProperty('--wheel-turn', '0deg'); }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) wheel.addEventListener(type, releaseWheel);
  const accelerator = $('deliveryGameAccelerator');
  const brake = $('deliveryGameBrake');
  function pedal(button, which) {
    const set = value => { if (which === 'accelerate') throttlePressed = value; else brakePressed = value; button.classList.toggle('is-pressed', value); };
    button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); set(true); });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, () => set(false));
    button.addEventListener('click', () => { set(true); clearTimeout(pedalTimer); pedalTimer = setTimeout(() => set(false), 520); });
  }
  pedal(accelerator, 'accelerate'); pedal(brake, 'brake');
  dialog.addEventListener('keydown', e => {
    if (['w', 'W', 's', 'S', 'a', 'A', 'd', 'D', 'x', 'X'].includes(e.key)) e.preventDefault();
    keys.add(e.key);
  });
  dialog.addEventListener('keyup', e => { keys.delete(e.key); });
  window.addEventListener('blur', () => { keys.clear(); throttlePressed = false; brakePressed = false; steering = 0; });
  draw(); hud();
})();
