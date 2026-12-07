// The ball: a disc with ground friction, wall/post bounces and a cosmetic height (z) so shots
// and clearances rise visibly. Possession (dribbling, tackles, who may gather the ball) is also
// resolved here, because the ball is the thing being fought over.
import { BALL, GOAL, PITCH, PITCH_CX, PITCH_CY, PLAYER, PHASE } from './config.js';
import { add, dist, len, norm, scale, sub } from './mathutil.js';

/** A fresh ball at the centre spot. */
export function createBall() {
  return {
    pos: { x: PITCH_CX, y: PITCH_CY },
    vel: { x: 0, y: 0 },
    z: 0,
    zVel: 0,
    lastTouchTeam: -1,
    lastKicker: null,
    outTarget: null,   // set by rules.js when the ball leaves play
  };
}

export function goalMouthTop() {
  return PITCH_CY - GOAL.mouthHalf;
}

export function goalMouthBottom() {
  return PITCH_CY + GOAL.mouthHalf;
}

/** True when the point is between the posts (in either mouth). */
export function insideGoalMouth(y) {
  return y > goalMouthTop() && y < goalMouthBottom();
}

/**
 * Advance the ball one fixed step. When a player owns it the ball is dribbled just ahead of
 * their facing; a free ball decays, arcs and bounces. Touches update world.lastTouchTeam.
 */
export function updateBall(world, dt) {
  const ball = world.ball;
  const owner = world.owner;

  if (owner && phaseIsLive(world)) {
    // Dribble: the ball rides a little ahead of the carrier's facing direction.
    const ahead = PLAYER.r + BALL.r + 4;
    ball.pos.x = owner.pos.x + Math.cos(owner.face) * ahead;
    ball.pos.y = owner.pos.y + Math.sin(owner.face) * ahead;
    ball.vel.x = owner.vel.x;
    ball.vel.y = owner.vel.y;
    ball.z = 0;
    ball.zVel = 0;
    world.lastTouchTeam = owner.team.index;
    resolveSteals(world, owner, dt);
    return;
  }

  // Free ball: integrate motion, friction and the z arc.
  ball.pos.x += ball.vel.x * dt;
  ball.pos.y += ball.vel.y * dt;
  const keep = Math.pow(BALL.friction, dt);
  ball.vel.x *= keep;
  ball.vel.y *= keep;
  if (ball.z > 0 || ball.zVel > 0) {
    ball.zVel -= BALL.gravity * dt;
    ball.z += ball.zVel * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.zVel = 0;
    }
  }

  collidePosts(world);
  collideWalls(world);
  resolvePickup(world);
}

function phaseIsLive(world) {
  return world.match.phase === PHASE.PLAY || world.match.phase === PHASE.RESTART;
}

/** Post circles at each mouth corner deflect the ball back onto the pitch. */
function collidePosts(world) {
  const ball = world.ball;
  const xs = [PITCH.left, PITCH.right];
  const ys = [goalMouthTop(), goalMouthBottom()];
  for (const px of xs) {
    for (const py of ys) {
      const d = dist(ball.pos, { x: px, y: py });
      const minD = GOAL.postR + BALL.r;
      if (d < minD && d > 1e-6) {
        const push = norm(sub(ball.pos, { x: px, y: py }));
        ball.pos.x = px + push.x * minD;
        ball.pos.y = py + push.y * minD;
        const along = ball.vel.x * push.x + ball.vel.y * push.y;
        if (along < 0) {
          ball.vel.x -= 2 * along * push.x * BALL.bounce;
          ball.vel.y -= 2 * along * push.y * BALL.bounce;
        }
      }
    }
  }
}

/**
 * Bounce the ball off the touchlines and the goal-line ends. Inside a goal mouth the ball
 * passes through (rules.js scores it and stops play); the net behind the line catches it.
 */
function collideWalls(world) {
  const ball = world.ball;
  const inMouth = insideGoalMouth(ball.pos.y);
  const inGoalX =
    ball.pos.x < PITCH.left - BALL.r && ball.pos.x > PITCH.left - GOAL.depth - BALL.r;

  if (!inMouth || !inGoalX) {
    if (ball.pos.x < PITCH.left + BALL.r && ball.vel.x < 0 && !inMouth) {
      ball.pos.x = PITCH.left + BALL.r;
      ball.vel.x = -ball.vel.x * BALL.bounce;
    }
    if (ball.pos.x > PITCH.right - BALL.r && ball.vel.x > 0 && !inMouth) {
      ball.pos.x = PITCH.right - BALL.r;
      ball.vel.x = -ball.vel.x * BALL.bounce;
    }
  } else if (ball.pos.x < PITCH.left - GOAL.depth + BALL.r) {
    // Back of the left net: kill the pace, the goal is already being scored.
    ball.pos.x = PITCH.left - GOAL.depth + BALL.r;
    ball.vel.x *= -0.2;
  } else if (ball.pos.x > PITCH.right + GOAL.depth - BALL.r) {
    ball.pos.x = PITCH.right + GOAL.depth - BALL.r;
    ball.vel.x *= -0.2;
  }

  if (ball.pos.y < PITCH.top + BALL.r && ball.vel.y < 0) {
    ball.pos.y = PITCH.top + BALL.r;
    ball.vel.y = -ball.vel.y * BALL.bounce;
  }
  if (ball.pos.y > PITCH.bottom - BALL.r && ball.vel.y > 0) {
    ball.pos.y = PITCH.bottom - BALL.r;
    ball.vel.y = -ball.vel.y * BALL.bounce;
  }
}

/** A free ball slow enough, near a ready player, is gathered by the closest one. */
function resolvePickup(world) {
  const ball = world.ball;
  if (world.match.phase !== PHASE.PLAY && world.match.phase !== PHASE.RESTART) return;
  let best = null;
  let bestDist = PLAYER.controlDist + BALL.r;
  for (const team of world.teams) {
    for (const p of team.players) {
      if (p.kickCooldown > 0) continue;
      const d = dist(p.pos, ball.pos);
      const keeperCatch = p.role === 'GK' && ball.z < 40 && d < 38;
      const ordinary = len(ball.vel) < BALL.pickupSpeed && ball.z < 10;
      if ((ordinary || keeperCatch) && d < bestDist) {
        best = p;
        bestDist = d;
      }
    }
  }
  if (best) {
    world.owner = best;
    ball.z = 0;
    ball.zVel = 0;
    world.lastTouchTeam = best.team.index;
    world.onPossession(best);
  }
}

/** Opponents pressing the carrier can win the ball with a tackle roll (measured on the man). */
function resolveSteals(world, owner) {
  const ball = world.ball;
  for (const p of owner.team.opponent.players) {
    if (p.tackleCooldown > 0 || p.kickCooldown > 0) continue;
    const d = dist(p.pos, owner.pos);
    world.debugMinStealDist = Math.min(world.debugMinStealDist ?? 1e9, d);
    if (d < PLAYER.stealDist + PLAYER.r) {
      p.tackleCooldown = PLAYER.tackleCooldown;
      if (world.rng() < PLAYER.stealChance) {
        // Clean turnover: the tackler gathers the ball straight away.
        world.owner = p;
        ball.z = 0;
        ball.zVel = 0;
        ball.vel = { x: 0, y: 0 };
        world.lastTouchTeam = p.team.index;
        world.onTackle(p);
        world.onPossession(p);
        return;
      }
    }
  }
}
