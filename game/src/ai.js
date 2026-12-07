// Team brain: pressing pairs chase the carrier, teammates hold a sliding shape, the carrier
// (CPU) dribbles, passes and shoots, and each keeper guards its six yards. Every player not
// human-controlled gets a fresh target here each decision tick.
import { PITCH, PITCH_CY, PLAYER } from './config.js';
import { add, clamp, dist, norm, scale, sub } from './mathutil.js';
import { goalMouthTop, goalMouthBottom } from './ball.js';
import { homePos, nearestPlayers } from './team.js';
import { kickoffTap, puntClearance, tryPass, tryShoot } from './actions.js';

/** Decide for every AI player once per step (cheap; re-thinks are staggered internally). */
export function updateAI(world) {
  const ball = world.ball;
  const owner = world.owner;

  for (const team of world.teams) {
    const opponentsPressing = owner && owner.team.opponent === team;
    const pressers = owner
      ? nearestPlayers(team, ball.pos, opponentsPressing ? 2 : 1)
      : nearestPlayers(team, ball.pos, 1);

    for (const p of team.players) {
      if (p.controlled || p === owner) continue;
      if (p.decisionTimer > 0) continue;

      if (p.role === 'GK') {
        keeperDecide(world, p);
        p.decisionTimer = PLAYER.decisionInterval;
        continue;
      }
      if (p === owner) continue; // CPU carrier handled below

      if (opponentsPressing && pressers.includes(p)) {
        // Pressing: aim at a point between the ball and our own goal (goal-side), so the
        // presser meets the carrier head-on instead of chasing from behind.
        const ownGoalX = team.attackDir > 0 ? PITCH.left : PITCH.right;
        const goalSide = norm(sub({ x: ownGoalX, y: PITCH_CY }, ball.pos));
        const near = dist(p.pos, ball.pos) < 60;
        p.target = near ? ball.pos : add(ball.pos, scale(goalSide, 46));
        // Sprint all the way in: easing off inside 60 px lets a sprinting carrier escape.
        p.wantSprint = p.stamina > 0.2;
      } else if (team === (owner && owner.team)) {
        // Support: push into space ahead of the carrier, keeping the shape.
        p.target = homePos(world, team, p.slot);
        p.wantSprint = false;
      } else {
        // Defend: slide back into shape, nearest one shades the ball.
        p.target = homePos(world, team, p.slot);
        p.wantSprint = dist(p.pos, p.target) > 130 && p.stamina > 0.3;
      }
      p.decisionTimer = PLAYER.decisionInterval;
    }
  }

  // Loose ball: everyone's nearest man already drifts toward the shape; make the single closest
  // player of each side chase it so play never stalls.
  if (!owner) {
    for (const team of world.teams) {
      const chaser = nearestPlayers(team, ball.pos, 1)[0];
      if (chaser && !chaser.controlled) {
        chaser.target = add(ball.pos, scale(ball.vel, 0.25));
        chaser.wantSprint = dist(chaser.pos, ball.pos) > 70 && chaser.stamina > 0.2;
      }
    }
  }

  // CPU carrier: dribble, pass or shoot.
  if (owner && !owner.controlled && owner.role !== 'GK') carrierDecide(world, owner);
  if (world.kickoffPending && owner) {
    world.kickoffPending = false;
    kickoffTap(world, owner);
  }
}

/** Keeper: hold the line, meet shots on the projected path, rush short balls, hold then punt. */
function keeperDecide(world, keeper) {
  const ball = world.ball;
  const lineX = keeper.team.attackDir > 0 ? PITCH.left + 16 : PITCH.right - 16;
  const inOwnEnd = (ball.pos.x - lineX) * keeper.team.attackDir < 220;
  let ty = clamp(ball.pos.y, goalMouthTop() - 8, goalMouthBottom() + 8);
  // A ball flying toward the goal is met where its path crosses the keeper's line.
  const towardGoal = ball.vel.x * -keeper.team.attackDir > 120;
  if (towardGoal && Math.abs(ball.vel.x) > 1) {
    const t = (lineX - ball.pos.x) / ball.vel.x;
    if (t > 0 && t < 1.2) ty = clamp(ball.pos.y + ball.vel.y * t, goalMouthTop() - 14, goalMouthBottom() + 14);
  }
  const rush = inOwnEnd && dist(keeper.pos, ball.pos) < 120 && !world.owner;
  keeper.target = {
    x: rush ? ball.pos.x : lineX,
    y: rush ? ball.pos.y : ty,
  };
  keeper.wantSprint = rush || towardGoal || (inOwnEnd && Math.abs(ball.pos.y - keeper.pos.y) > 60);
  if (world.owner === keeper && keeper.holdTimer <= 0) puntClearance(world, keeper);
}

/** The CPU's on-ball decisions: weave at the goal, release a pass under pressure, shoot in range. */
function carrierDecide(world, p) {
  const ball = world.ball;
  const goalX = p.team.attackDir > 0 ? PITCH.right : PITCH.left;
  const goal = { x: goalX, y: clamp(ball.pos.y, goalMouthTop(), goalMouthBottom()) };
  const goalDist = dist(p.pos, goal);
  const nearestOpp = nearestPlayers(p.team.opponent, p.pos, 1)[0];
  const pressure = nearestOpp ? dist(nearestOpp.pos, p.pos) : 999;

  // Carry: run at the goal, drifting away from the nearest presser.
  let run = norm(sub(goal, p.pos));
  if (nearestOpp && pressure < 70) {
    const away = norm(sub(p.pos, nearestOpp.pos));
    run = norm(add(run, scale(away, 0.7)));
  }
  p.target = add(p.pos, scale(run, 90));
  p.wantSprint = pressure < 120 && p.stamina > 0.25;

  // Act: shoot in range; otherwise pass only under real pressure or to a clearly better
  // placed mate — a CPU that gives the ball away backwards never threatens.
  if (p.decisionTimer <= 0) {
    p.decisionTimer = PLAYER.decisionInterval;
    if (goalDist < 175 && Math.abs(p.pos.y - PITCH_CY) < 240) {
      tryShoot(world, p, 0.55 + world.rng() * 0.4);
      return;
    }
    if (pressure < 50) {
      const mate = bestSupport(world, p);
      if (mate && (mate.pos.x - p.pos.x) * p.team.attackDir > 40
        && !passLaneBlocked(p, mate, p.team.opponent.players)) {
        tryPass(world, p, norm(sub(mate.pos, p.pos)));
        return;
      }
    }
    if (pressure < 26 && world.rng() < 0.5) {
      // Desperate ball out of trouble.
      tryPass(world, p, { x: p.team.attackDir, y: world.rng() - 0.5 });
    }
  }
}

function passLaneBlocked(from, to, opponents) {
  for (const o of opponents) {
    if (segmentNear(from.pos, to.pos, o.pos, 16)) return true;
  }
  return false;
}

function segmentNear(a, b, p, r) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lSq = abx * abx + aby * aby;
  if (lSq < 1e-6) return dist(a, p) <= r;
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / lSq;
  t = clamp(t, 0, 1);
  const cx = a.x + abx * t;
  const cy = a.y + aby * t;
  return dist({ x: cx, y: cy }, p) <= r;
}

/** The teammate most worth passing to: ahead of the carrier, reasonably close, lane clear. */
function bestSupport(world, p) {
  let best = null;
  let bestScore = -Infinity;
  for (const m of p.team.players) {
    if (m === p || m.role === 'GK') continue;
    const d = dist(p.pos, m.pos);
    if (d < 60 || d > 420) continue;
    const ahead = (m.pos.x - p.pos.x) * p.team.attackDir;
    const score = ahead / 100 - d / 400;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}
