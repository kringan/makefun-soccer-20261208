// Ball-striking decisions: passes with lead, charged shots toward goal, keeper punts and
// kickoffs. Every function kicks the ball through kickBall, which centralises cooldowns,
// last-touch bookkeeping and the sound event.
import { PASS, PLAYER, SHOT } from './config.js';
import { add, clamp, dist, norm, scale, sub, segmentNearPoint } from './mathutil.js';
import { goalMouthTop, goalMouthBottom } from './ball.js';

/** Put the ball in flight from a player's foot: shared exit path for pass, shot and clearance. */
export function kickBall(world, p, vel, zVel = 0) {
  const ball = world.ball;
  ball.pos.x = p.pos.x + Math.cos(p.face) * PLAYER.r * 1.2;
  ball.pos.y = p.pos.y + Math.sin(p.face) * PLAYER.r * 1.2;
  ball.vel = { ...vel };
  ball.z = 1;
  ball.zVel = zVel;
  world.owner = null;
  world.lastTouchTeam = p.team.index;
  world.lastKicker = p;
  p.kickCooldown = 0.32;
  p.holdTimer = 0;
  world.queueSound(p.kickKind === 'pass' ? 'pass' : 'kick');
  p.kickKind = null;
}

/**
 * Pass to the teammate best matching the wanted direction (or the most advanced one when no
 * direction is given). The pass leads the receiver: it aims where they will be.
 */
export function tryPass(world, p, wantDir = null) {
  const mates = p.team.players.filter((m) => m !== p);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const to = sub(m.pos, p.pos);
    const d = dist(p.pos, m.pos);
    if (d < 20) continue;
    let score = 0;
    if (wantDir) {
      const dot = (to.x * wantDir.x + to.y * wantDir.y) / (d || 1);
      if (dot < 0.2) continue; // roughly the wanted direction or nothing
      score = dot * 2 - d / 600;
    } else {
      // No direction: favour the most advanced open teammate.
      score = (m.pos.x - p.pos.x) * p.team.attackDir / 300 - d / 700;
    }
    if (passLaneBlocked(p, m, p.team.opponent.players)) score -= 1.2;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  if (!best) return false;

  const flight = dist(p.pos, best.pos) / PASS.baseSpeed;
  const lead = add(best.pos, scale(best.vel, flight * PASS.leadFactor));
  const dir = norm(sub(lead, p.pos));
  const d = dist(p.pos, lead);
  const speed = clamp(PASS.baseSpeed + d * 0.9, PASS.baseSpeed, PASS.maxSpeed);
  p.face = Math.atan2(dir.y, dir.x);
  p.kickKind = 'pass';
  kickBall(world, p, scale(dir, speed), 0);
  world.passIntentTarget = best; // main.js hands control to the receiver
  return true;
}

/** True when an opponent stands in the passing lane (small lane corridor). */
function passLaneBlocked(from, to, opponents) {
  for (const o of opponents) {
    if (segmentNearPoint(from.pos, to.pos, o.pos, 16)) return true;
  }
  return false;
}

/**
 * Shoot toward the opponent goal. aimDir (a unit vector) overrides the default aim at the goal
 * mouth, so mouse aiming works. charge 0..1 sets pace and arc.
 */
export function tryShoot(world, p, charge, aimDir = null) {
  const power = clamp(charge, 0, 1);
  let dir;
  if (aimDir) {
    dir = aimDir;
  } else {
    const goalX = p.team.attackDir > 0 ? world.pitch.right : world.pitch.left;
    const aimY = goalMouthTop() + (world.rng() * 0.6 + 0.2) * (goalMouthBottom() - goalMouthTop());
    dir = norm(sub({ x: goalX, y: aimY }, p.pos));
  }
  const speed = SHOT.minSpeed + (SHOT.maxSpeed - SHOT.minSpeed) * power;
  p.face = Math.atan2(dir.y, dir.x);
  p.kickKind = 'kick';
  kickBall(world, p, scale(dir, speed), SHOT.zVel * (0.4 + 0.6 * power));
  world.shotTaken = { player: p, power };
  return true;
}

/** The keeper's long clearance up the pitch with a high arc. */
export function puntClearance(world, keeper) {
  const dir = { x: keeper.team.attackDir, y: (world.rng() - 0.5) * 0.5 };
  const n = norm(dir);
  p_face(keeper, n);
  keeper.kickKind = 'kick';
  kickBall(world, keeper, scale(n, 430), 210);
  return true;
}

function p_face(p, dir) {
  p.face = Math.atan2(dir.y, dir.x);
}

/** Kickoff touch: the kicking striker taps the ball backward to a nearby midfielder. */
export function kickoffTap(world, striker) {
  const mates = striker.team.players.filter(
    (m) => m !== striker && m.role !== 'GK' && dist(m.pos, striker.pos) < 260,
  );
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const backward = (m.pos.x - striker.pos.x) * -striker.team.attackDir;
    const score = backward - Math.abs(m.pos.y - striker.pos.y) / 200;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  if (!best) return false;
  const dir = norm(sub(best.pos, striker.pos));
  striker.face = Math.atan2(dir.y, dir.x);
  striker.kickKind = 'pass';
  kickBall(world, striker, scale(dir, 260), 0);
  return true;
}
