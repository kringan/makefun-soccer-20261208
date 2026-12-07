// Every tuning number and colour in one place for GALAXY KICKABOUT: pitch geometry, kits,
// clock durations and physics. The playfield is a fixed 1280x720 logical area; the renderer
// scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

// Pitch rectangle in canvas pixels (a night pitch under floodlights, scoreboard above it).
export const PITCH = { left: 70, right: 1210, top: 140, bottom: 690 };
export const PITCH_CX = (PITCH.left + PITCH.right) / 2;
export const PITCH_CY = (PITCH.top + PITCH.bottom) / 2;

// Goals sit on the left/right goal lines; the mouth is the opening between the two posts.
export const GOAL = {
  mouthHalf: 78,          // half-height of the mouth
  depth: 30,              // net depth beyond the goal line
  postR: 4,               // post radius (the ball can bounce off a post)
};

// Ball: ground physics plus a cosmetic z (height) so shots rise visually.
export const BALL = {
  r: 7,
  friction: 0.45,         // velocity kept per second (exponential decay)
  bounce: 0.62,           // wall restitution
  gravity: 300,           // z falls back to ground at this px/s^2
  pickupSpeed: 260,       // a player can only gather a ball slower than this
};

// Players.
export const PLAYER = {
  r: 11,
  maxSpeed: 158,
  sprintMult: 1.5,
  accel: 950,
  controlDist: 17,        // ball pickup radius
  stealDist: 18,          // tackle contact radius
  kickCooldown: 0.32,     // s before the kicker may regain the ball
  tackleCooldown: 0.65,   // s between tackle attempts by one player
  stealChance: 0.45,
  decisionInterval: 0.15, // s between AI re-thinks (staggered per player)
};

export const STAMINA = {
  drain: 0.26,            // per second while sprinting
  regen: 0.15,            // per second while not sprinting
  emptyLock: 0.05,        // sprint disabled below this
  refillUnlock: 0.22,     // sprint re-enabled above this
};

export const SHOT = {
  chargeTime: 0.85,       // s from tap to full power
  minSpeed: 270,
  maxSpeed: 540,
  zVel: 150,              // upward arc at full charge
};

export const PASS = {
  baseSpeed: 300,
  maxSpeed: 520,
  leadFactor: 0.55,       // how far ahead of the receiver the pass is aimed
};

// Match flow: two halves of HALF_SECONDS each (the ?fast=1 debug flag shortens them).
export const HALF_SECONDS = 90;
export const FAST_HALF_SECONDS = 10;
export const KICKOFF_FREEZE = 1.0;
export const GOAL_BANNER_SECONDS = 1.6;
export const HALFTIME_BANNER_SECONDS = 2.2;
export const RESTART_FREEZE = 0.85;

/** The match phases the rules engine moves between. */
export const PHASE = {
  TITLE: 'title',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  RESTART: 'restart',
  HALFTIME: 'halftime',
  FULLTIME: 'fulltime',
};

// Original clubs (no real names or licences): home kit red/white, away kit blue/yellow.
export const TEAMS = [
  {
    name: 'KIRANA FC',
    short: 'KIR',
    primary: '#e23b3b',
    secondary: '#ffffff',
    trim: '#5c1010',
    text: '#ff8a8a',
  },
  {
    name: 'NEON WANDERERS',
    short: 'NEO',
    primary: '#2f6bff',
    secondary: '#ffd23f',
    trim: '#0c2a6e',
    text: '#8ab2ff',
  },
];

// Palette for the night-stadium look.
export const COLORS = {
  night: '#0b0e14',
  stand: '#141a24',
  crowd: ['#3b4658', '#56617a', '#2c3444', '#6b5a7a', '#4a5a6e'],
  pitchDark: '#0f3d22',
  pitchLight: '#135028',
  line: 'rgba(240,248,255,0.85)',
  net: 'rgba(220,230,245,0.4)',
  hudPanel: '#0c1119',
  hudText: '#f2f6ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const MOW_STRIPES = 10;   // vertical mow bands
export const CIRCLE_R = 74;      // centre circle
export const PENALTY_BOX = { depth: 170, half: 160 };
export const SIX_YARD_BOX = { depth: 66, half: 118 };
export const PENALTY_SPOT = 118; // distance from the goal line
export const CORNER_ARC = 13;
