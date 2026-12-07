// A footballer: movement toward an AI target (or direct joystick control), sprint with stamina,
// and a little running bob so legs feel alive. No decisions here — ai.js and actions.js decide,
// this file executes the body.
import { PITCH, PLAYER, STAMINA } from './config.js';
import { clamp, dist, norm, scale, sub } from './mathutil.js';

/**
 * One player. role is 'GK' | 'DF' | 'MF' | 'FW'; slot is the formation index from team.js.
 * The home team's players carry controlled (human) flags set by main.js each frame.
 */
export function createPlayer(team, role, slot) {
  return {
    id: `${team.index}-${role}-${slot}`,
    team,
    role,
    slot,
    pos: { x: 0, y: 0 },
    vel: { x: 0, y: 0 },
    target: { x: 0, y: 0 },
    face: team.attackDir > 0 ? 0 : Math.PI,
    stamina: 1,
    sprintLocked: false,
    bobPhase: Math.random() * Math.PI * 2,
    kickCooldown: 0,
    tackleCooldown: 0,
    holdTimer: 0,        // keeper holding the ball before a punt
    decisionTimer: 0,    // AI re-think stagger
    controlled: false,
  };
}

/**
 * Move one player for dt seconds. Human-controlled players steer directly from world.controlMove;
 * everyone else runs toward p.target. Stamina drains on sprint, recovers otherwise.
 */
export function updatePlayer(world, p, dt) {
  let desired;
  // Keepers are quick across their line: a flat speed bonus.
  const roleMult = p.role === 'GK' ? 1.22 : 1;
  if (p.controlled && world.controlMove) {
    const speed = PLAYER.maxSpeed * (world.controlSprint && canSprint(p) ? PLAYER.sprintMult : 1) * roleMult;
    desired = scale(world.controlMove, speed);
  } else {
    const to = sub(p.target, p.pos);
    const d = dist(p.pos, p.target);
    const speed = PLAYER.maxSpeed * (p.wantSprint && canSprint(p) ? PLAYER.sprintMult : 1) * roleMult;
    // Arrive: ease off inside 24 px so players settle on their spot instead of orbiting it.
    desired = d < 24 ? scale(norm(to), speed * (d / 24)) : scale(norm(to), speed);
  }

  const dvx = desired.x - p.vel.x;
  const dvy = desired.y - p.vel.y;
  const maxDelta = PLAYER.accel * dt;
  const dl = Math.hypot(dvx, dvy);
  if (dl > maxDelta) {
    p.vel.x += (dvx / dl) * maxDelta;
    p.vel.y += (dvy / dl) * maxDelta;
  } else {
    p.vel.x = desired.x;
    p.vel.y = desired.y;
  }

  p.pos.x = clamp(p.pos.x + p.vel.x * dt, PITCH.left - 6, PITCH.right + 6);
  p.pos.y = clamp(p.pos.y + p.vel.y * dt, PITCH.top - 6, PITCH.bottom + 6);

  const speedNow = Math.hypot(p.vel.x, p.vel.y);
  if (speedNow > 8) p.face = Math.atan2(p.vel.y, p.vel.x);
  p.bobPhase += speedNow * dt * 0.12;

  updateStamina(p, dt);
  if (p.kickCooldown > 0) p.kickCooldown -= dt;
  if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
  if (p.holdTimer > 0) p.holdTimer -= dt;
  if (p.decisionTimer > 0) p.decisionTimer -= dt;
}

function canSprint(p) {
  return !(p.sprintLocked || p.stamina < STAMINA.emptyLock);
}

/** Sprint drain and recovery with a little hysteresis so an empty tank is not flickery. */
export function updateStamina(p, dt) {
  const sprinting = Math.hypot(p.vel.x, p.vel.y) > PLAYER.maxSpeed * 1.15;
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - STAMINA.drain * dt);
    if (p.stamina <= STAMINA.emptyLock) p.sprintLocked = true;
  } else {
    p.stamina = Math.min(1, p.stamina + STAMINA.regen * dt);
    if (p.stamina >= STAMINA.refillUnlock) p.sprintLocked = false;
  }
}
