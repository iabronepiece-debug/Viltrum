/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type EntityState = 'idle' | 'walking' | 'jumping' | 'attacking' | 'hit' | 'dead';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

export interface Position {
  x: number;
  y: number;
}

export interface Velocity {
  x: number;
  y: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Entity {
  id: string;
  side: 'left' | 'right';
  pos: Position;
  vel: Velocity;
  health: number;
  maxHealth: number;
  state: EntityState;
  isPlayer: boolean;
  facing: 1 | -1; // 1 for right, -1 for left
  attackCooldown: number;
  hitCooldown: number;
  score: number;
}

export const GAME_WIDTH = 800;
export const GAME_HEIGHT = 450;
export const GRAVITY = 0.6;
export const GROUND_Y = GAME_HEIGHT - 50;
export const JUMP_FORCE = -15;
export const MOVE_SPEED = 5;
export const ATTACK_RADIUS = 60;
export const ATTACK_DAMAGE = 10;
