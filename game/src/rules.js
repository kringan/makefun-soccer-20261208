// The Laws of the Game, arcade edition: the clock and halves, goals, outs (throw-in, goal kick,
// corner), kickoffs and full time. rules.js owns every phase transition; the other modules only
// report facts (ball positions) and read the phase.
import {
  GOAL, HALF_SECONDS, KICKOFF_FREEZE, GOAL_BANNER_SECONDS, HALFTIME_BANNER_SECONDS,
  PHASE, PITCH, PITCH_CX, PITCH_CY, RESTART_FREEZE, SIX_YARD_BOX,
} from './config.js';
import { clamp, dist } from './mathutil.js';
import { nearestPlayers, slotBasePos } from './team.js';
import { FORMATION } from './team.js';

/** A fresh match: score 0-0, first half, waiting at the title screen. */
export function createMatchState() {
  return {
    phase: PHASE.TITLE,
    phaseTimer: 0,
    half: 1,
    clock: 0,
    score: [0, 0],
    halfSeconds: HALF_SECONDS,
    kickoffTeam: 0,
    banner: null,        // { text, sub, kind, timer }
    lastTouchTeam: -1,
  };
}

/** Advance clock and phases for one fixed step. */
export function updateRules(world, dt) {
  const m = world.match;
  if (m.banner) {
    m.banner.timer -= dt;
    if (m.banner.timer <= 0) m.banner = null;
  }

  switch (m.phase) {
    case PHASE.KICKOFF:
      m.phaseTimer -= dt;
      if (m.phaseTimer <= 0) beginPhase(world, PHASE.PLAY);
      break;
    case PHASE.PLAY:
      m.clock += dt;
      checkGoal(world);
      if (m.phase === PHASE.PLAY) checkOut(world);
      if (m.phase === PHASE.PLAY && m.clock >= m.halfSeconds) endOfHalf(world);
      break;
    case PHASE.RESTART:
      m.phaseTimer -= dt;
      if (m.phaseTimer <= 0) beginPhase(world, PHASE.PLAY);
      break;
    case PHASE.GOAL:
      m.phaseTimer -= dt;
      if (m.phaseTimer <= 0) scheduleKickoff(world, concededTeam(world));
      break;
    case PHASE.HALFTIME:
      m.phaseTimer -= dt;
      if (m.phaseTimer <= 0) startSecondHalf(world);
      break;
    default:
      break;
  }
}

function beginPhase(world, phase) {
  world.match.phase = phase;
}

/** Put the ball at the centre and freeze briefly; the kicking team's striker takes it.
 * The half clock is NOT reset here: goals and restarts do not stop the clock. */
export function scheduleKickoff(world, teamIndex) {
  const m = world.match;
  m.phase = PHASE.KICKOFF;
  m.phaseTimer = KICKOFF_FREEZE;
  world.owner = null;
  world.kickoffPending = false;
  resetPositions(world);
  const taker = strikerOf(world.teams[teamIndex]);
  taker.pos.x = PITCH_CX - world.teams[teamIndex].attackDir * 14;
  taker.pos.y = PITCH_CY;
  taker.target = { ...taker.pos };
  world.owner = taker;
  world.kickoffPending = true;
  pickControlledPlayer(world, true);
  world.queueSound('whistle');
}

/** Send everyone back to their formation slots (kickoffs and after goals). */
export function resetPositions(world) {
  for (const team of world.teams) {
    team.players.forEach((p, i) => {
      const base = slotBasePos(team, FORMATION[i]);
      // Kickoff law, arcade edition: everyone in their own half and outside the centre circle
      // until the whistle (the taker is placed afterwards by scheduleKickoff).
      if (p.role !== 'GK') {
        base.x = team.attackDir > 0
          ? Math.min(base.x, PITCH_CX - 84)
          : Math.max(base.x, PITCH_CX + 84);
      }
      p.pos = { ...base };
      p.target = { ...base };
      p.vel = { x: 0, y: 0 };
      p.face = team.attackDir > 0 ? 0 : Math.PI;
      p.kickCooldown = 0;
      p.holdTimer = 0;
    });
  }
  const ball = world.ball;
  ball.pos.x = PITCH_CX;
  ball.pos.y = PITCH_CY;
  ball.vel = { x: 0, y: 0 };
  ball.z = 0;
  ball.zVel = 0;
}

/** The striker is the last slot in the formation. */
function strikerOf(team) {
  return team.players[FORMATION.length - 1];
}

/** A goal: the ball fully past a goal line inside the mouth. */
export function checkGoal(world) {
  const ball = world.ball;
  if (ball.pos.x < PITCH.left - 8 && goalMouthY(ball.pos.y)) {
    awardGoal(world, 1);
  } else if (ball.pos.x > PITCH.right + 8 && goalMouthY(ball.pos.y)) {
    awardGoal(world, 0);
  }
}

function goalMouthY(y) {
  return y > PITCH_CY - GOAL.mouthHalf && y < PITCH_CY + GOAL.mouthHalf;
}

/** Score it, cheer it, banner it, and line up the kickoff for the conceding side. */
export function awardGoal(world, scoringTeam) {
  const m = world.match;
  m.score[scoringTeam] += 1;
  m.phase = PHASE.GOAL;
  m.phaseTimer = GOAL_BANNER_SECONDS;
  world.cheerTimer = 2.2;
  const name = world.teams[scoringTeam].name;
  m.banner = { text: 'GOAL!', sub: name, kind: 'goal', timer: GOAL_BANNER_SECONDS };
  world.queueSound('cheer');
  world.queueSound('whistle');
  world.nextKickoffTeam = 1 - scoringTeam;
}

/** The team that just conceded (kicks off next). */
function concededTeam(world) {
  return world.nextKickoffTeam ?? 0;
}

/** Ball out over a touchline or goal line: throw-in, goal kick or corner. */
export function checkOut(world) {
  const ball = world.ball;
  const mouthY = goalMouthY(ball.pos.y);
  if (ball.pos.y < PITCH.top - 12 || ball.pos.y > PITCH.bottom + 12) {
    scheduleRestart(world, 'throw-in', { x: clamp(ball.pos.x, PITCH.left + 16, PITCH.right - 16), y: ball.pos.y < PITCH.top ? PITCH.top + 10 : PITCH.bottom - 10 });
    return;
  }
  if (ball.pos.x < PITCH.left - 14 && !mouthY) {
    outOverGoalLine(world, 0);
  } else if (ball.pos.x > PITCH.right + 14 && !mouthY) {
    outOverGoalLine(world, 1);
  }
}

/** Goal line crossed outside the mouth: corner for the attackers or a goal kick. */
function outOverGoalLine(world, goalSide) {
  const defendingTeam = world.teams[goalSide];
  const lastTouch = world.lastTouchTeam >= 0 ? world.lastTouchTeam : defendingTeam.index;
  if (lastTouch === defendingTeam.index) {
    // Corner for the attacking side, taken from the nearer flag.
    const cornerY = world.ball.pos.y < PITCH_CY ? PITCH.top + 12 : PITCH.bottom - 12;
    scheduleRestart(world, 'corner', { x: goalSide === 0 ? PITCH.left + 12 : PITCH.right - 12, y: cornerY }, defendingTeam.opponent.index);
  } else {
    // Goal kick: the keeper restarts from the six-yard box.
    const x = goalSide === 0 ? PITCH.left + SIX_YARD_BOX.depth * 0.6 : PITCH.right - SIX_YARD_BOX.depth * 0.6;
    scheduleRestart(world, 'goal-kick', { x, y: PITCH_CY }, goalSide);
  }
}

/** Freeze play, put the ball on its spot, and hand it to the restarting team's nearest player. */
export function scheduleRestart(world, type, pos, teamIndex = null) {
  const m = world.match;
  m.phase = PHASE.RESTART;
  m.phaseTimer = RESTART_FREEZE;
  const team = teamIndex === null
    ? world.teams[1 - (world.lastTouchTeam >= 0 ? world.lastTouchTeam : 0)]
    : world.teams[teamIndex];
  world.ball.pos = { ...pos };
  world.ball.vel = { x: 0, y: 0 };
  world.ball.z = 0;
  world.ball.zVel = 0;
  world.owner = null;
  resetPositionsPartial(world, pos, team);
  const taker = nearestPlayers(team, pos, 1)[0];
  taker.pos.x = pos.x - team.attackDir * 16;
  taker.pos.y = pos.y;
  taker.target = { ...taker.pos };
  world.owner = taker;
  m.banner = { text: restartLabel(type), sub: team.name, kind: 'restart', timer: RESTART_FREEZE };
}

function restartLabel(type) {
  if (type === 'throw-in') return 'THROW IN';
  if (type === 'corner') return 'CORNER';
  return 'GOAL KICK';
}

/** During restarts the shape snaps back; the taker is placed by scheduleRestart. */
function resetPositionsPartial(world, keepPos, keepTeam) {
  for (const team of world.teams) {
    if (team === keepTeam) continue;
    team.players.forEach((p, i) => {
      const base = slotBasePos(team, FORMATION[i]);
      p.target = { ...base };
    });
  }
}

/** Half time: whistle, banner, then the second half kicks off with the other team. */
export function endOfHalf(world) {
  const m = world.match;
  if (m.half === 1) {
    m.phase = PHASE.HALFTIME;
    m.phaseTimer = HALFTIME_BANNER_SECONDS;
    m.banner = { text: 'HALF TIME', sub: `${world.teams[0].kit.short} ${m.score[0]} - ${m.score[1]} ${world.teams[1].kit.short}`, kind: 'halftime', timer: HALFTIME_BANNER_SECONDS };
    world.nextKickoffTeam = 1;
    world.queueSound('whistle');
  } else {
    m.phase = PHASE.FULLTIME;
    m.banner = { text: 'FULL TIME', sub: '', kind: 'fulltime', timer: 0 };
    world.queueSound('whistle');
    world.queueSound('whistle');
  }
}

/** Second half: swap the kickoff, reset the clock, play on. */
export function startSecondHalf(world) {
  const m = world.match;
  m.half = 2;
  m.clock = 0;
  scheduleKickoff(world, m.kickoffTeam === 0 ? 1 : 0);
}

/** The human's man of the moment: the home outfielder closest to the ball. */
export function pickControlledPlayer(world, force = false) {
  const home = world.teams[0];
  const current = world.controlled;
  if (!force && current && current.role !== 'GK' && dist(current.pos, world.ball.pos) < 130) return current;
  const cands = home.players.filter((p) => p.role !== 'GK');
  let best = cands[0];
  let bestD = Infinity;
  for (const p of cands) {
    const d = dist(p.pos, world.ball.pos);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  for (const p of home.players) p.controlled = false;
  best.controlled = true;
  world.controlled = best;
  return best;
}
