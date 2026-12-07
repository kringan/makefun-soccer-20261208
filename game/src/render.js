// All drawing of the match itself: the night stadium (stands, crowd, floodlit striped pitch),
// the marked field, both goals with nets, the twelve players with their shadows, and the ball.
// Rendering is read-only over the world; hud.js paints the scoreboard and banners on top.
import {
  COLORS, CORNER_ARC, CIRCLE_R, FIELD, GOAL, MOW_STRIPES, PENALTY_BOX, PENALTY_SPOT,
  PITCH, PITCH_CY, SIX_YARD_BOX,
} from './config.js';
import { goalMouthTop, goalMouthBottom } from './ball.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  // The bitmap is the fixed logical playfield; CSS scales it to the window (see index.html).
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  // Static crowd dots, generated once so the stands don't shimmer every frame.
  const crowdDots = buildCrowdDots();

  function drawStadium() {
    ctx.fillStyle = COLORS.night;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stands: dark banks around the pitch with speckled crowd dots.
    ctx.fillStyle = COLORS.stand;
    ctx.fillRect(0, 0, FIELD.width, PITCH.top - 10);
    ctx.fillRect(0, PITCH.bottom + 10, FIELD.width, FIELD.height - PITCH.bottom - 10);
    ctx.fillRect(0, 0, PITCH.left - 10, FIELD.height);
    ctx.fillRect(PITCH.right + 10, 0, FIELD.width - PITCH.right - 10, FIELD.height);
    for (const d of crowdDots) {
      ctx.fillStyle = d.c;
      ctx.fillRect(d.x, d.y, 2.4, 2.4);
    }
  }

  function buildCrowdDots() {
    const dots = [];
    let s = 7;
    const rnd = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    for (let i = 0; i < 620; i += 1) {
      const band = rnd();
      let x; let y;
      if (band < 0.34) {
        x = rnd() * FIELD.width;
        y = rnd() * (PITCH.top - 14);
      } else if (band < 0.68) {
        x = rnd() * FIELD.width;
        y = PITCH.bottom + 14 + rnd() * (FIELD.height - PITCH.bottom - 16);
      } else if (band < 0.84) {
        x = rnd() * (PITCH.left - 14);
        y = rnd() * FIELD.height;
      } else {
        x = PITCH.right + 14 + rnd() * (FIELD.width - PITCH.right - 16);
        y = rnd() * FIELD.height;
      }
      dots.push({ x, y, c: COLORS.crowd[Math.floor(rnd() * COLORS.crowd.length)] });
    }
    return dots;
  }

  /** The striped, floodlit pitch with every mark the laws demand. */
  function drawPitch() {
    // Mow stripes: alternating dark/light bands across the width.
    const bandW = (PITCH.right - PITCH.left) / MOW_STRIPES;
    for (let i = 0; i < MOW_STRIPES; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? COLORS.pitchLight : COLORS.pitchDark;
      ctx.fillRect(PITCH.left + i * bandW, PITCH.top, bandW + 1, PITCH.bottom - PITCH.top);
    }
    // Floodlight falloff: subtle brighter centre.
    const glow = ctx.createRadialGradient(PITCH.left + (PITCH.right - PITCH.left) / 2, PITCH_CY, 120,
      PITCH.left + (PITCH.right - PITCH.left) / 2, PITCH_CY, 720);
    glow.addColorStop(0, 'rgba(255,255,240,0.07)');
    glow.addColorStop(1, 'rgba(0,0,20,0.16)');
    ctx.fillStyle = glow;
    ctx.fillRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);

    // Lines: touchlines, halfway line, centre circle and spot.
    ctx.strokeStyle = COLORS.line;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    ctx.beginPath();
    ctx.moveTo((PITCH.left + PITCH.right) / 2, PITCH.top);
    ctx.lineTo((PITCH.left + PITCH.right) / 2, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc((PITCH.left + PITCH.right) / 2, PITCH_CY, CIRCLE_R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc((PITCH.left + PITCH.right) / 2, PITCH_CY, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.line;
    ctx.fill();

    drawPenaltyBox(PITCH.left, 1);
    drawPenaltyBox(PITCH.right, -1);

    // Corner arcs in all four corners.
    cornerArc(PITCH.left, PITCH.top, 0, Math.PI * 0.5);
    cornerArc(PITCH.right, PITCH.top, Math.PI * 0.5, Math.PI);
    cornerArc(PITCH.right, PITCH.bottom, Math.PI, Math.PI * 1.5);
    cornerArc(PITCH.left, PITCH.bottom, Math.PI * 1.5, Math.PI * 2);
  }

  /** Penalty area, six-yard box and penalty spot on one end; dir 1 opens to the right. */
  function drawPenaltyBox(goalLineX, dir) {
    const boxX = dir > 0 ? goalLineX : goalLineX - PENALTY_BOX.depth;
    ctx.strokeRect(boxX, PITCH_CY - PENALTY_BOX.half, PENALTY_BOX.depth, PENALTY_BOX.half * 2);
    const sixX = dir > 0 ? goalLineX : goalLineX - SIX_YARD_BOX.depth;
    ctx.strokeRect(sixX, PITCH_CY - SIX_YARD_BOX.half, SIX_YARD_BOX.depth, SIX_YARD_BOX.half * 2);
    const spotX = goalLineX + dir * PENALTY_SPOT;
    ctx.beginPath();
    ctx.arc(spotX, PITCH_CY, 3, 0, Math.PI * 2);
    ctx.fill();
    // The D: arc of the penalty area beyond the box edge, facing the centre of the pitch.
    ctx.beginPath();
    ctx.arc(spotX, PITCH_CY, 62, dir > 0 ? -Math.PI / 2.6 : Math.PI - Math.PI / 2.6, dir > 0 ? Math.PI / 2.6 : Math.PI + Math.PI / 2.6);
    ctx.stroke();
  }

  function cornerArc(x, y, from, to) {
    ctx.beginPath();
    ctx.arc(x, y, CORNER_ARC, from, to);
    ctx.stroke();
  }

  /** One goal: posts, frame and a simple net grid behind the goal line. */
  function drawGoal(goalLineX, dir) {
    const top = goalMouthTop();
    const bottom = goalMouthBottom();
    const backX = goalLineX + dir * GOAL.depth;
    // Net area.
    ctx.fillStyle = 'rgba(10,14,22,0.55)';
    ctx.fillRect(Math.min(goalLineX, backX), top, GOAL.depth, bottom - top);
    ctx.strokeStyle = COLORS.net;
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= GOAL.depth; gx += 7.5) {
      ctx.beginPath();
      ctx.moveTo(goalLineX + dir * gx, top);
      ctx.lineTo(goalLineX + dir * gx, bottom);
      ctx.stroke();
    }
    for (let gy = top; gy <= bottom; gy += 7.5) {
      ctx.beginPath();
      ctx.moveTo(goalLineX, gy);
      ctx.lineTo(backX, gy);
      ctx.stroke();
    }
    // Posts and crossbar (top-down: the frame).
    ctx.strokeStyle = '#f4f7ff';
    ctx.lineWidth = GOAL.postR * 2;
    ctx.beginPath();
    ctx.moveTo(goalLineX, top);
    ctx.lineTo(backX, top);
    ctx.lineTo(backX, bottom);
    ctx.lineTo(goalLineX, bottom);
    ctx.stroke();
  }

  /** Twelve players: ellipsoid shadow, kit-coloured body, secondary ring, facing nub. */
  function drawPlayers(world) {
    for (const team of world.teams) {
      for (const p of team.players) {
        drawPlayerShadow(p);
      }
    }
    for (const team of world.teams) {
      for (const p of team.players) {
        drawPlayerBody(p, world);
      }
    }
  }

  function drawPlayerShadow(p) {
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(p.pos.x + 3, p.pos.y + 5, 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayerBody(p, world) {
    const bob = 1 + Math.sin(p.bobPhase) * 0.06;
    const r = p.role === 'GK' ? 11.6 : 11;
    const kit = p.team.kit;
    // Keeper wears the secondary as its shell so it never looks like an outfielder.
    const body = p.role === 'GK' ? kit.secondary : kit.primary;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(p.pos.x, p.pos.y, r * bob, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.role === 'GK' ? kit.primary : kit.secondary;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Facing nub: a short limb pointing where the player runs.
    ctx.strokeStyle = kit.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.pos.x + Math.cos(p.face) * r * 0.5, p.pos.y + Math.sin(p.face) * r * 0.5);
    ctx.lineTo(p.pos.x + Math.cos(p.face) * (r + 5), p.pos.y + Math.sin(p.face) * (r + 5));
    ctx.stroke();
    if (p === world.controlled) {
      // The human's man: bright marker ring.
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.pos.x, p.pos.y, r + 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** The ball with its ground shadow; height (z) lifts it off the shadow while a shot flies. */
  function drawBall(world) {
    const ball = world.ball;
    const lift = ball.z * 0.55;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(ball.pos.x + 2, ball.pos.y + 4, 6.5, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7f9ff';
    ctx.beginPath();
    ctx.arc(ball.pos.x, ball.pos.y - lift, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a2f3a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // A little pattern so the spin reads at speed.
    ctx.fillStyle = '#2a2f3a';
    ctx.beginPath();
    ctx.arc(ball.pos.x - 2, ball.pos.y - lift - 1.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Goal flash: white pulses on the stands for a moment after a goal. */
  function drawCrowdCheer(world) {
    if (world.cheerTimer <= 0) return;
    const t = world.cheerTimer;
    const alpha = Math.min(1, t) * 0.35 * (0.5 + 0.5 * Math.sin(t * 22));
    ctx.fillStyle = `rgba(255,236,140,${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, FIELD.width, PITCH.top - 10);
    ctx.fillRect(0, PITCH.bottom + 10, FIELD.width, FIELD.height - PITCH.bottom - 10);
  }

  /** Paint the whole match scene for one frame. */
  function drawWorld(world) {
    drawStadium();
    drawPitch();
    drawGoal(PITCH.left, -1);
    drawGoal(PITCH.right, 1);
    drawPlayers(world);
    drawBall(world);
    drawCrowdCheer(world);
  }

  return { drawWorld, drawPitch, drawGoal };
}
