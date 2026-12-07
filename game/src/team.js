// Teams and their shape: kits from config, the 1-2-2-1 arcade formation, and the dynamic home
// positions that slide toward the ball so the whole side keeps its shape while attacking.
import { PITCH, PITCH_CY, TEAMS } from './config.js';
import { clamp, dist } from './mathutil.js';
import { createPlayer } from './player.js';

/** Formation slots as fractions of the team's own half: x along the attack axis, y across. */
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.5 },
  { role: 'DF', x: 0.22, y: 0.28 },
  { role: 'DF', x: 0.22, y: 0.72 },
  { role: 'MF', x: 0.46, y: 0.36 },
  { role: 'MF', x: 0.46, y: 0.64 },
  { role: 'FW', x: 0.70, y: 0.5 },
];

/** Build both clubs, wire their rivalry, and give every player a home slot. */
export function buildTeams() {
  const teams = TEAMS.map((kit, index) => ({
    index,
    kit,
    name: kit.name,
    // Team 0 defends the left goal and attacks right; team 1 mirrors it.
    attackDir: index === 0 ? 1 : -1,
    players: [],
  }));
  teams[0].opponent = teams[1];
  teams[1].opponent = teams[0];
  for (const team of teams) {
    FORMATION.forEach((slot, i) => {
      team.players.push(createPlayer(team, slot.role, i));
    });
  }
  return teams;
}

/** Resolve a slot given either the FORMATION object or its index. */
function slotObj(slot) {
  return typeof slot === 'number' ? FORMATION[slot] : slot;
}

/** The slot's base position on the pitch, mirrored per side. */
export function slotBasePos(team, slotRef) {
  const slot = slotObj(slotRef);
  // The slot's x fraction is measured from the team's own goal line across the pitch;
  // GK (0.04) sits on its line, FW (0.70) pushes deep.
  const x = team.attackDir > 0
    ? PITCH.left + slot.x * (PITCH.right - PITCH.left)
    : PITCH.right - slot.x * (PITCH.right - PITCH.left);
  const y = PITCH.top + slot.y * (PITCH.bottom - PITCH.top);
  return { x, y: clamp(y, PITCH.top, PITCH.bottom) };
}

/**
 * The dynamic home position for a slot: the formation slides toward the ball (more across than
 * along) and stretches toward the opponent goal when the team has the ball.
 */
export function homePos(world, team, slotRef) {
  const slot = slotObj(slotRef);
  const base = slotBasePos(team, slot);
  const ball = world.ball;
  const towardBallX = (ball.pos.x - base.x) * 0.22;
  const towardBallY = (ball.pos.y - PITCH_CY) * 0.28;
  const attacking = world.owner && world.owner.team === team;
  const push = attacking ? team.attackDir * 60 : -team.attackDir * 24;
  const isGK = slot.role === 'GK';
  return {
    x: clamp(base.x + towardBallX + (isGK ? 0 : push), PITCH.left + 20, PITCH.right - 20),
    y: clamp(base.y + towardBallY, PITCH.top + 14, PITCH.bottom - 14),
  };
}

/** The n players of a team closest to a point (for pressing pairs and restarts). */
export function nearestPlayers(team, point, n, excludeGK = true) {
  const pool = excludeGK ? team.players.filter((p) => p.role !== 'GK') : team.players.slice();
  pool.sort((a, b) => dist(a.pos, point) - dist(b.pos, point));
  return pool.slice(0, n);
}

/** The team's striker slot (used for kickoffs and staged shots). */
export function striker(team) {
  return team.players[FORMATION.length - 1];
}
