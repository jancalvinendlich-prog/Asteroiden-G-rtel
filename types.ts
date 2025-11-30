
export enum GameState {
  START = 'START',
  PLAYING = 'PLAYING',
  GAME_OVER = 'GAME_OVER'
}

export enum ObstacleType {
  ASTEROID = 'ASTEROID',
  IRON = 'IRON',
  MINE = 'MINE',
  ENEMY = 'ENEMY',
  ENEMY_SCOUT = 'ENEMY_SCOUT',
  ENEMY_HEAVY = 'ENEMY_HEAVY'
}

export interface Point {
  x: number;
  y: number;
}

export interface Entity {
  id: number;
  x: number;
  y: number;
  radius: number;
  speed: number;
  rotation: number;
  rotationSpeed: number;
  color: string;
  active: boolean;
  // Properties needed for enemies/combat
  type?: ObstacleType;
  health?: number;
  maxHealth?: number;
  lastShot?: number; 
  // Physics for smooth movement
  vx?: number;
  vy?: number;
  wobbleOffset?: number; // Random seed for movement patterns
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  active: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  brightness: number;
}

export interface Ring extends Entity {
  collected: boolean;
  pulse: number;
}