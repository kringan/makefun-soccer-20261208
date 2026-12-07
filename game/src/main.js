// Boot and the one loop: input is polled every step, the world advances in fixed 1/60 s chunks,
// and the renderer + HUD paint what is there. The match moves title -> kickoff -> play -> goal /
// restart -> halftime -> fulltime. Human on-ball actions (pass, charged shot, switch) are handled
// here because they belong to the frame, not the simulation.
//
// ?seed=N fixes the AI rolls. ?fast=1 shortens each half (debug). ?shot=kickoff|action|goal|
// fulltime (with &seed=N) stages that scene deterministically for screenshots and sets
// window.__shotReady when the frame is up.
import { FAST_HALF_SECONDS, HALF_SECONDS, PHASE, SHOT, STEP } from './config.js';
import { createWorld, updateWorld } from './world.js';
import { createInput, ACTION_ENTER, ACTION_HELP, ACTION_PASS, ACTION_SHOOT_RELEASE, ACTION_SWITCH } from './input.js';
import { tryPass, tryShoot } from './actions.js';
import { pickControlledPlayer, scheduleKickoff } from './rules.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { norm, sub } from './mathutil.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261208;
const fast = params.get('fast') === '1';

const canvas = document.getElementById('game');
const world = createWorld(seed);
window.__world = world; // debug/verification handle: phase, score, banner readable from tests
if (fast) world.match.halfSeconds = FAST_HALF_SECONDS;
const renderer = createRenderer(canvas);
const hud = createHud(canvas.getContext('2d'));
const audio = createAudio();
const input = createInput(canvas);
window.__input = input;
world.mouseAim = null;

// ---- human actions: pass, charged shot, player switch ----

function handleHumanActions(input) {
  const actions = input.takeActions();

  if (actions & ACTION_ENTER) {
    if (world.match.phase === PHASE.TITLE) {
      audio.resume();
      startMatch();
    } else if (world.match.phase === PHASE.FULLTIME) {
      audio.resume();
      startMatch();
    }
  }
  if (actions & ACTION_HELP) world.helpVisible = !world.helpVisible;
  if (world.match.phase !== PHASE.PLAY && world.match.phase !== PHASE.RESTART) {
    world.shotCharge = 0;
    input.state.shootCharge = 0;
    return;
  }
  if (actions & ACTION_SWITCH) pickControlledPlayer(world, true);

  const me = world.controlled;
  if (!me || world.owner !== me) {
    world.shotCharge = 0;
    input.state.shootCharge = 0;
    return;
  }
  // Pass: Space/X, or a left click toward the cursor.
  if (actions & ACTION_PASS) {
    const dir = input.state.mouse.inside ? cursorDir(me) : null;
    tryPass(world, me, dir);
    world.shotCharge = 0;
    input.state.shootCharge = 0;
  }
  // Charged shot: release of Z/S or the right button. Aim at the cursor when it is on screen.
  if (actions & ACTION_SHOOT_RELEASE) {
    const charge = input.state.shootCharge;
    const aim = input.state.mouse.inside ? cursorDir(me) : null;
    if (charge > 0.12) tryShoot(world, me, charge, aim);
    world.shotCharge = 0;
    input.state.shootCharge = 0;
  }
}

function cursorDir(me) {
  return norm(sub(input.state.mouse, me.pos));
}

function startMatch() {
  world.match.score = [0, 0];
  world.match.half = 1;
  world.match.clock = 0;
  world.helpVisible = false;
  scheduleKickoff(world, 0);
}

// ---- the loop ----

function runGame() {
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    while (accumulator >= STEP) {
      accumulator -= STEP;
      input.poll(STEP);
      world.shotCharge = input.state.shootCharge; // HUD charge bar
      handleHumanActions(input);
      updateWorld(world, STEP, { move: input.state.move, sprint: input.state.sprint });
      playSounds();
    }
    renderer.drawWorld(world);
    hud.drawHud(world);
  }

  function playSounds() {
    while (world.sounds.length) {
      const s = world.sounds.shift();
      if (s === 'kick') audio.kick();
      else if (s === 'pass') audio.pass();
      else if (s === 'whistle') audio.whistle();
      else if (s === 'cheer') audio.cheer();
    }
  }

  world.helpVisible = false;
  requestAnimationFrame(frame);
}

// ---- screenshot staging: deterministic scenes for the contact sheet ----

/** Run n fixed steps with optional per-step intent. */
function simulate(worldRef, steps, intentProvider = null) {
  for (let i = 0; i < steps; i += 1) {
    const intent = intentProvider ? intentProvider(i) : { move: { x: 0, y: 0 }, sprint: false };
    updateWorld(worldRef, STEP, intent);
  }
}

function runShot(mode) {
  world.helpVisible = false;
  startMatch();

  if (mode === 'kickoff') {
    // Straight from the whistle: 0-0, clock just started, everyone on the shape.
    simulate(world, 150);
  } else if (mode === 'action') {
    // Stage a midfield carry under pressure: give the home striker the ball, park two
    // defenders on him, then let both brains play so the shot catches the lunge.
    simulate(world, 120);
    const home = world.teams[0];
    const away = world.teams[1];
    const carrier = home.players[5];
    carrier.pos.x = 760; carrier.pos.y = 420;
    world.owner = carrier;
    world.lastTouchTeam = 0;
    away.players[3].pos.x = 700; away.players[3].pos.y = 380;
    away.players[2].pos.x = 700; away.players[2].pos.y = 470;
    simulate(world, 25, (i) => ({
      move: { x: 0.85, y: 0.2 },
      sprint: i % 12 < 8,
    }));
    // Snap the pressers back onto the carrier so the frame shows real pressure.
    const pressers = [away.players[3], away.players[2]];
    pressers[0].pos.x = carrier.pos.x - 40; pressers[0].pos.y = carrier.pos.y - 26;
    pressers[1].pos.x = carrier.pos.x - 34; pressers[1].pos.y = carrier.pos.y + 30;
    simulate(world, 12, () => ({ move: { x: 0.85, y: 0.2 }, sprint: true }));
  } else if (mode === 'goal') {
    // Stage a strike: striker on the edge of the box, shoots for the top corner.
    simulate(world, 30);
    const home = world.teams[0];
    const striker = home.players[5];
    striker.pos.x = 1010; striker.pos.y = 470;
    world.owner = striker;
    world.lastTouchTeam = 0;
    striker.face = 0.2;
    // Charge and release through the real action path so the goal is a real goal.
    simulate(world, 5, () => ({ move: { x: 1, y: 0 }, sprint: false }));
    tryShoot(world, striker, 0.85, null);
    let guard = 0;
    while (world.match.phase !== PHASE.GOAL && guard < 600) {
      simulate(world, 1);
      guard += 1;
    }
    simulate(world, 20);
  } else if (mode === 'fulltime') {
    // A goal first (so the final score reads 1-0), then run the second half down to the whistle.
    simulate(world, 30);
    const home = world.teams[0];
    const striker = home.players[5];
    striker.pos.x = 1010; striker.pos.y = 470;
    world.owner = striker;
    world.lastTouchTeam = 0;
    striker.face = 0.2;
    simulate(world, 5, () => ({ move: { x: 1, y: 0 }, sprint: false }));
    tryShoot(world, striker, 0.85, null);
    let guard = 0;
    while (world.match.phase !== PHASE.GOAL && guard < 600) {
      simulate(world, 1);
      guard += 1;
    }
    // Let the banner and kickoff play out into the second half.
    world.match.half = 2;
    world.nextKickoffTeam = 1;
    guard = 0;
    while (world.match.phase !== PHASE.PLAY && guard < 600) {
      simulate(world, 1);
      guard += 1;
    }
    world.match.clock = world.match.halfSeconds - 1.2;
    guard = 0;
    while (world.match.phase !== PHASE.FULLTIME && guard < 600) {
      simulate(world, 1);
      guard += 1;
    }
  }

  // Paint one settled frame, then signal the screenshot harness. __repaint lets the harness
  // force a fresh paint (and checksum the canvas) right before it captures.
  renderer.drawWorld(world);
  hud.drawHud(world);
  window.__repaint = () => {
    renderer.drawWorld(world);
    hud.drawHud(world);
    return canvas.toDataURL('image/png').length;
  };
  requestAnimationFrame(() => {
    renderer.drawWorld(world);
    hud.drawHud(world);
    window.__shotReady = true;
  });
}

if (shotMode) {
  runShot(shotMode);
} else {
  world.match.phase = PHASE.TITLE;
  runGame();
}
