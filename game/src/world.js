// The world: the ball, both teams, the match state, and one updateWorld() that advances a fixed
// step through ai -> players -> actions -> ball -> rules and collects sound events. It knows
// nothing about rendering, input devices or audio playback.
import { createBall, updateBall } from './ball.js';
import { buildTeams, slotBasePos } from './team.js';
import { FORMATION } from './team.js';
import { updatePlayer } from './player.js';
import { createMatchState, updateRules, pickControlledPlayer } from './rules.js';
import { updateAI } from './ai.js';

/** Build a fresh match world. seed keeps the AI's rolls repeatable (screenshots, tests). */
export function createWorld(seed) {
  const teams = buildTeams();
  const world = {
    seed,
    rng: seededRng(seed),
    ball: createBall(),
    teams,
    match: createMatchState(),
    owner: null,
    controlled: null,
    controlMove: { x: 0, y: 0 },
    controlSprint: false,
    lastTouchTeam: -1,
    lastKicker: null,
    cheerTimer: 0,
    kickoffPending: false,
    nextKickoffTeam: 0,
    passIntentTarget: null,
    shotTaken: null,
    sounds: [],          // consumed by main.js and played through audio.js
    pitch: { left: 70, right: 1210, top: 140, bottom: 690 },
  };
  world.teams = teams;
  world.queueSound = (name) => world.sounds.push(name);
  world.onPossession = (p) => {
    if (p.team.index === 0) pickControlledPlayer(world);
    if (p.role === 'GK') p.holdTimer = 0.6;
  };
  world.onTackle = () => world.queueSound('pass');
  // Spread every player onto their formation slot so the title screen shows a lined-up pitch.
  for (const team of teams) {
    team.players.forEach((p, i) => {
      const base = slotBasePos(team, FORMATION[i]);
      p.pos = { ...base };
      p.target = { ...base };
      p.face = team.attackDir > 0 ? 0 : Math.PI;
    });
  }
  return world;
}

/** Deterministic 32-bit RNG (mulberry32) so a seed replays the same AI rolls. */
function seededRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Advance the whole simulation one fixed step. Human actions come in through `intent`. */
export function updateWorld(world, dt, intent) {
  // Human intent first: steering and sprint feed the controlled player this step.
  world.controlMove = intent.move;
  world.controlSprint = intent.sprint;

  updateAI(world);
  for (const team of world.teams) {
    for (const p of team.players) {
      updatePlayer(world, p, dt);
    }
  }
  updateBall(world, dt);
  if (world.cheerTimer > 0) world.cheerTimer -= dt;
  updateRules(world, dt);
}
