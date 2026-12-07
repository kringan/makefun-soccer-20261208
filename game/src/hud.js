// Overlays: the broadcast scoreboard, the stamina and shot-charge bars, the GOAL / HALF TIME
// banners, the title and full-time screens, and the H cheatsheet. Drawn after the pitch so it
// all sits on top.
import { COLORS, FIELD, FONT, PHASE, SHOT, TEAMS } from './config.js';

const SCOREBOARD = { w: 560, h: 52, top: 14 };

export function createHud(ctx) {
  function panel(x, y, w, h, alpha = 0.92) {
    ctx.fillStyle = `rgba(10,14,22,${alpha})`;
    roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, 10);
    ctx.stroke();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function text(str, x, y, size, color, align = 'center', weight = 700) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function clockLabel(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  /** Broadcast panel: both clubs, the score, the running clock and the half. */
  function drawScoreboard(world) {
    const m = world.match;
    const x = (FIELD.width - SCOREBOARD.w) / 2;
    const y = SCOREBOARD.top;
    panel(x, y, SCOREBOARD.w, SCOREBOARD.h);
    const cy = y + SCOREBOARD.h / 2;
    // Team names flank the score; the clock sits in its own dark well.
    text(TEAMS[0].short, x + 66, cy, 26, TEAMS[0].text, 'center', 800);
    text(TEAMS[1].short, x + SCOREBOARD.w - 66, cy, 26, TEAMS[1].text, 'center', 800);
    text(`${m.score[0]} - ${m.score[1]}`, x + SCOREBOARD.w / 2 - 60, cy, 30, COLORS.hudText, 'center', 800);
    // Clock well.
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(x + SCOREBOARD.w - 190, y + 8, 120, SCOREBOARD.h - 16, 7);
    ctx.fill();
    text(clockLabel(m.clock), x + SCOREBOARD.w - 130, cy - 4, 24, '#9ff59f', 'center', 800);
    text(m.half === 1 ? '1ST HALF' : '2ND HALF', x + SCOREBOARD.w - 130, cy + 13, 10, 'rgba(240,246,255,0.75)', 'center', 600);
  }

  /** Stamina under the controlled player plus the shot charge above them. */
  function drawPlayerBars(world) {
    const p = world.controlled;
    if (!p || world.match.phase === PHASE.TITLE) return;
    // Stamina: a slim bar just below the player.
    const w = 34;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.pos.x - w / 2, p.pos.y + 18, w, 5);
    ctx.fillStyle = p.stamina > 0.35 ? '#5df07a' : p.stamina > 0.15 ? '#f0c33d' : '#f05d5d';
    ctx.fillRect(p.pos.x - w / 2 + 1, p.pos.y + 19, (w - 2) * p.stamina, 3);
    // Shot charge: grows while Z/S or right mouse is held.
    if (world.shotCharge > 0) {
      const c = Math.min(1, world.shotCharge / SHOT.chargeTime);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.pos.x - w / 2, p.pos.y - 26, w, 5);
      ctx.fillStyle = c > 0.9 ? '#ffd23f' : '#ffffff';
      ctx.fillRect(p.pos.x - w / 2 + 1, p.pos.y - 25, (w - 2) * c, 3);
    }
  }

  /** Big centre banner: GOAL!, HALF TIME, restart labels. */
  function drawBanner(world) {
    const b = world.match.banner;
    if (!b) return;
    const grow = Math.min(1, (b.kind === 'goal' ? 1.6 : 0.85) - b.timer + 0.15);
    const scale = 0.7 + 0.3 * Math.min(1, grow * 3);
    ctx.save();
    ctx.translate(FIELD.width / 2, FIELD.height / 2 - 40);
    ctx.scale(scale, scale);
    text(b.text, 0, 0, b.kind === 'goal' ? 96 : 64, '#ffffff', 'center', 900);
    ctx.restore();
    if (b.sub) text(b.sub, FIELD.width / 2, FIELD.height / 2 + 26, 26, 'rgba(255,255,255,0.85)');
  }

  /** The attract screen: title, controls, the invitation to play. */
  function drawTitleScreen() {
    ctx.fillStyle = 'rgba(5,8,14,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('GALAXY KICKABOUT', FIELD.width / 2, 200, 72, '#ffd23f', 'center', 900);
    text('ARCADE NIGHT FOOTBALL - 5 A SIDE', FIELD.width / 2, 252, 20, 'rgba(242,246,255,0.8)');
    const lines = [
      'MOVE      W A S D / ARROWS',
      'PASS      SPACE or X  (or click toward the cursor)',
      'SHOOT     Z or S held to charge, release to fire',
      '          (or hold the right mouse button)',
      'SPRINT    SHIFT     SWITCH PLAYER   C',
      'HELP      H toggles this sheet',
    ];
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, 330 + i * 30, 19, 'rgba(242,246,255,0.9)', 'center', i === 0 ? 800 : 500);
    });
    const teams = `${TEAMS[0].name}  vs  ${TEAMS[1].name}`;
    text(teams, FIELD.width / 2, 540, 22, COLORS.hudText, 'center', 800);
    text('TWO HALVES OF 1:30 - SUDDEN PRIDE AT STAKE', FIELD.width / 2, 570, 15, 'rgba(242,246,255,0.6)');
    const blink = Math.sin(performance.now() / 350) > -0.3;
    if (blink) text('PRESS ENTER TO KICK OFF', FIELD.width / 2, 632, 26, '#9ff59f', 'center', 800);
  }

  /** Full-time screen: final score, winner, and the way back in. */
  function drawFullTimeScreen(world) {
    const m = world.match;
    ctx.fillStyle = 'rgba(5,8,14,0.8)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('FULL TIME', FIELD.width / 2, 220, 64, '#ffffff', 'center', 900);
    const s0 = m.score[0];
    const s1 = m.score[1];
    text(`${TEAMS[0].name}  ${s0} - ${s1}  ${TEAMS[1].name}`, FIELD.width / 2, 320, 34, COLORS.hudText, 'center', 800);
    let verdict;
    if (s0 === s1) verdict = 'HONOURS SHARED';
    else if (s0 > s1) verdict = `${TEAMS[0].name} WIN`;
    else verdict = `${TEAMS[1].name} WIN`;
    text(verdict, FIELD.width / 2, 380, 26, '#ffd23f', 'center', 800);
    const blink = Math.sin(performance.now() / 350) > -0.3;
    if (blink) text('PRESS ENTER TO PLAY AGAIN', FIELD.width / 2, 480, 24, '#9ff59f', 'center', 800);
  }

  /** The H cheatsheet: a small panel in the corner, always one toggle away. */
  function drawHelp(world) {
    if (!world.helpVisible) return;
    const x = 18;
    const y = FIELD.height - 190;
    panel(x, y, 300, 168, 0.85);
    const lines = [
      'WASD / ARROWS  move',
      'SPACE / X / click   pass',
      'Z / S / right-drag   shoot',
      'SHIFT  sprint    C  switch',
      'H  hide help',
    ];
    lines.forEach((line, i) => {
      text(line, x + 16, y + 26 + i * 28, 16, 'rgba(242,246,255,0.92)', 'left', 600);
    });
  }

  /** Paint all overlays for one frame, in order. */
  function drawHud(world) {
    if (world.match.phase === PHASE.TITLE) {
      drawTitleScreen();
      return;
    }
    drawScoreboard(world);
    drawPlayerBars(world);
    drawBanner(world);
    drawHelp(world);
    if (world.match.phase === PHASE.FULLTIME) drawFullTimeScreen(world);
  }

  return { drawHud, drawScoreboard, drawBanner };
}
