/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { 
  Entity, 
  EntityState, 
  Difficulty,
  GAME_WIDTH, 
  GAME_HEIGHT, 
  GROUND_Y, 
  GRAVITY, 
  JUMP_FORCE, 
  MOVE_SPEED, 
  ATTACK_RADIUS, 
  ATTACK_DAMAGE 
} from '../types';
import { cn } from '../lib/utils';
import { Trophy, Heart, Timer as TimerIcon, Play, RotateCcw } from 'lucide-react';

const INITIAL_PLAYER: Entity = {
  id: 'player',
  side: 'left',
  pos: { x: 100, y: GROUND_Y },
  vel: { x: 0, y: 0 },
  health: 100,
  maxHealth: 100,
  state: 'idle',
  isPlayer: true,
  facing: 1,
  attackCooldown: 0,
  hitCooldown: 0,
  score: 0,
};

const INITIAL_ENEMY: Entity = {
  id: 'enemy',
  side: 'right',
  pos: { x: 700, y: GROUND_Y },
  vel: { x: 0, y: 0 },
  health: 100,
  maxHealth: 100,
  state: 'idle',
  isPlayer: false,
  facing: -1,
  attackCooldown: 0,
  hitCooldown: 0,
  score: 0,
};

export default function StickmanBrawler() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'gameover'>('menu');
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM');
  const [hudData, setHudData] = useState({
    playerHealth: 100,
    enemyHealth: 100,
    time: 60,
    score: 0
  });

  // Game data in refs for the loop to access current values without stale closures
  const playerRef = useRef<Entity>({ ...INITIAL_PLAYER });
  const enemyRef = useRef<Entity>({ ...INITIAL_ENEMY });
  const gameStateRef = useRef<'menu' | 'playing' | 'gameover'>('menu');
  const difficultyRef = useRef<Difficulty>('MEDIUM');
  const timerRef = useRef<number>(60);
  const scoreRef = useRef<number>(0);
  
  const keys = useRef<{ [key: string]: boolean }>({});
  const requestRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

  const resetGame = useCallback(() => {
    playerRef.current = JSON.parse(JSON.stringify(INITIAL_PLAYER));
    enemyRef.current = JSON.parse(JSON.stringify(INITIAL_ENEMY));
    timerRef.current = 60;
    scoreRef.current = 0;
    gameStateRef.current = 'playing';
    setGameState('playing');
    setHudData({
      playerHealth: 100,
      enemyHealth: 100,
      time: 60,
      score: 0
    });
  }, []);

  useEffect(() => {
    gameStateRef.current = gameState;
    difficultyRef.current = difficulty;
  }, [gameState, difficulty]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keys.current[e.code] = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keys.current[e.code] = false;
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  const drawStickman = (ctx: CanvasRenderingContext2D, entity: Entity) => {
    const { x, y } = entity.pos;
    const f = entity.facing;
    const isHit = entity.hitCooldown > 0;
    
    ctx.save();
    const isPlayer = entity.isPlayer;
    const baseColor = isPlayer ? '#06b6d4' : '#f43f5e';
    ctx.strokeStyle = isHit && Math.floor(Date.now() / 100) % 2 === 0 ? '#ffffff' : baseColor;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    // Shadow glow
    ctx.shadowBlur = 10;
    ctx.shadowColor = baseColor;

    // Animation frames based on state
    let headY = y - 60;
    let bodyY = y - 30;
    let armAngleLeft = 0;
    let armAngleRight = 0;
    let legAngleLeft = 0;
    let legAngleRight = 0;

    const animTime = Date.now() / 100;

    if (entity.state === 'walking') {
      const walkCycle = Math.sin(animTime * 0.8);
      legAngleLeft = walkCycle * 0.5;
      legAngleRight = -walkCycle * 0.5;
      armAngleLeft = -walkCycle * 0.4;
      armAngleRight = walkCycle * 0.4;
      headY += Math.abs(walkCycle) * 2;
    } else if (entity.state === 'attacking') {
      armAngleRight = -1.5 * f;
    } else if (entity.state === 'jumping') {
      legAngleLeft = 0.5;
      legAngleRight = -0.5;
      armAngleLeft = -0.5;
      armAngleRight = 0.5;
    } else if (entity.state === 'hit') {
      headY -= 5;
      bodyY -= 2;
    }

    // Head
    ctx.beginPath();
    ctx.arc(x, headY, 10, 0, Math.PI * 2);
    ctx.stroke();

    // Body
    ctx.beginPath();
    ctx.moveTo(x, headY + 10);
    ctx.lineTo(x, bodyY + 10);
    ctx.stroke();

    // Arms
    ctx.beginPath();
    ctx.moveTo(x, headY + 20);
    ctx.lineTo(x + Math.sin(armAngleLeft - 0.5) * 20 * f, headY + 20 + Math.cos(armAngleLeft - 0.5) * 25);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, headY + 20);
    ctx.lineTo(x + Math.sin(armAngleRight + 0.5) * 20 * f, headY + 20 + Math.cos(armAngleRight + 0.5) * 25);
    ctx.stroke();

    // Legs
    ctx.beginPath();
    ctx.moveTo(x, bodyY + 10);
    ctx.lineTo(x + Math.sin(legAngleLeft - 0.3) * 20 * f, bodyY + 40);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, bodyY + 10);
    ctx.lineTo(x + Math.sin(legAngleRight + 0.3) * 20 * f, bodyY + 40);
    ctx.stroke();

    ctx.restore();
  };

  const updateGame = (dt: number) => {
    if (gameStateRef.current !== 'playing') return;

    // Normalize deltaTime to ~60fps (1.0 = normal speed)
    const factor = Math.min(dt / 16.67, 3); 

    const p = playerRef.current;
    const e = enemyRef.current;
    const diff = difficultyRef.current;

    // Difficulty coefficients
    const aiSpeedMult = diff === 'EASY' ? 0.5 : diff === 'MEDIUM' ? 0.7 : 1.0;
    const aiAttackCooldownMult = diff === 'EASY' ? 1.5 : diff === 'MEDIUM' ? 1.0 : 0.6;
    const aiDamageMult = diff === 'EASY' ? 0.5 : diff === 'MEDIUM' ? 1.0 : 1.5;
    
    // Player Physics (Smoother with acceleration)
    const ACCEL = 1.0;
    const FRICTION = 0.8;

    if (keys.current['ArrowLeft'] || keys.current['KeyA']) {
      p.vel.x -= ACCEL * factor;
      p.facing = -1;
    } else if (keys.current['ArrowRight'] || keys.current['KeyD']) {
      p.vel.x += ACCEL * factor;
      p.facing = 1;
    } else {
      p.vel.x *= Math.pow(FRICTION, factor);
    }

    // Cap horizontal speed
    p.vel.x = Math.max(-MOVE_SPEED, Math.min(MOVE_SPEED, p.vel.x));

    if ((keys.current['ArrowUp'] || keys.current['KeyW'] || keys.current['Space']) && p.pos.y >= GROUND_Y) {
      p.vel.y = JUMP_FORCE;
    }

    p.pos.x += p.vel.x * factor;
    p.pos.y += p.vel.y * factor;
    p.vel.y += GRAVITY * factor;

    if (p.pos.y >= GROUND_Y) {
      p.pos.y = GROUND_Y;
      p.vel.y = 0;
    }
    p.pos.x = Math.max(20, Math.min(GAME_WIDTH - 20, p.pos.x));

    if (keys.current['KeyZ'] || keys.current['KeyJ'] || keys.current['KeyK']) {
      if (p.attackCooldown <= 0) {
        p.state = 'attacking';
        p.attackCooldown = 20;
        
        // Attack logic
        const dist = Math.abs(p.pos.x - e.pos.x);
        if (dist < ATTACK_RADIUS && Math.abs(p.pos.y - e.pos.y) < 50) {
          e.health = Math.max(0, e.health - ATTACK_DAMAGE);
          e.hitCooldown = 15;
          e.vel = { x: p.facing * 8, y: -5 };
          scoreRef.current += 100;
        }
      }
    }

    if (p.attackCooldown > 0) {
      p.attackCooldown -= 1 * factor;
    } else {
      p.state = p.pos.y < GROUND_Y ? 'jumping' : (Math.abs(p.vel.x) > 0.5 ? 'walking' : 'idle');
    }
    if (p.hitCooldown > 0) {
      p.hitCooldown -= 1 * factor;
      p.state = 'hit';
    }

    // Enemy Update (AI with Difficulty scaling)
    const distToPlayer = p.pos.x - e.pos.x;
    const distAbs = Math.abs(distToPlayer);
    
    if (e.hitCooldown <= 0) {
      if (distAbs > 50) {
        // AI Movement
        const targetVelX = (distToPlayer > 0 ? 1 : -1) * (MOVE_SPEED * aiSpeedMult);
        e.vel.x += (targetVelX - e.vel.x) * 0.1 * factor; 
        e.facing = distToPlayer > 0 ? 1 : -1 as (1 | -1);
        e.state = 'walking';
      } else {
        e.vel.x *= Math.pow(FRICTION, factor);
        if (e.attackCooldown <= 0) {
          e.state = 'attacking';
          e.attackCooldown = 40 * aiAttackCooldownMult;
          
          if (distAbs < ATTACK_RADIUS) {
            p.health = Math.max(0, p.health - (5 * aiDamageMult));
            p.hitCooldown = 15;
            p.vel = { x: e.facing * 8, y: -5 };
          }
        }
      }
    }

    e.pos.x += e.vel.x * factor;
    e.pos.y += e.vel.y * factor;
    e.vel.y += GRAVITY * factor;

    if (e.pos.y >= GROUND_Y) {
      e.pos.y = GROUND_Y;
      e.vel.y = 0;
    }
    e.pos.x = Math.max(20, Math.min(GAME_WIDTH - 20, e.pos.x));

    if (e.attackCooldown > 0) e.attackCooldown -= 1 * factor;
    if (e.hitCooldown > 0) e.hitCooldown -= 1 * factor;

    // End conditions
    if (p.health <= 0 || e.health <= 0 || timerRef.current <= 0) {
      gameStateRef.current = 'gameover';
      setGameState('gameover');
    }

    // Sync HUD
    setHudData({
      playerHealth: p.health,
      enemyHealth: e.health,
      time: Math.floor(timerRef.current),
      score: scoreRef.current
    });
  };

  const animate = useCallback((timestamp: number) => {
    if (!lastTimeRef.current) lastTimeRef.current = timestamp;
    const deltaTime = timestamp - lastTimeRef.current;
    lastTimeRef.current = timestamp;

    updateGame(deltaTime);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');

    if (ctx && canvas) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#111115';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Floor
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y + 40);
      ctx.lineTo(GAME_WIDTH, GROUND_Y + 40);
      ctx.stroke();

      // Grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      for (let i = -400; i < GAME_WIDTH + 400; i += 60) {
        ctx.beginPath();
        ctx.moveTo(i, GROUND_Y + 40);
        ctx.lineTo(i - 300, GAME_HEIGHT);
        ctx.stroke();
      }
      for (let j = GROUND_Y + 40; j < GAME_HEIGHT; j += 20) {
        ctx.beginPath();
        ctx.moveTo(0, j);
        ctx.lineTo(GAME_WIDTH, j);
        ctx.stroke();
      }

      drawStickman(ctx, playerRef.current);
      drawStickman(ctx, enemyRef.current);
    }

    requestRef.current = requestAnimationFrame(animate);
  }, []);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(requestRef.current);
  }, [animate]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (gameStateRef.current === 'playing') {
        timerRef.current = Math.max(0, timerRef.current - 1);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-cyber-bg p-8 font-mono">
      {/* HUD */}
      <div className="w-[800px] flex justify-between items-center mb-8 relative">
        <div className="flex flex-col items-start gap-1 w-1/3">
          <div className="text-[10px] tracking-widest text-cyber-cyan font-bold uppercase">PLAYER_01 [STIK_BOI]</div>
          <div className="w-full h-8 bg-neutral-900 border-2 border-cyber-cyan/30 p-1">
            <div 
              className="h-full bg-cyber-cyan transition-all duration-300 shadow-[0_0_10px_rgba(6,182,212,0.5)]" 
              style={{ width: `${hudData.playerHealth}%` }}
            />
          </div>
          <div className="text-[10px] text-neutral-500 uppercase">Energy: {hudData.playerHealth}%</div>
        </div>

        <div className="absolute left-1/2 -translate-x-1/2 flex flex-col items-center">
          <div className="text-4xl font-bold text-cyber-yellow tabular-nums">
            {hudData.time}
          </div>
          <div className="text-[10px] text-neutral-500 mt-1 uppercase tracking-tighter">Round 1</div>
        </div>

        <div className="flex flex-col items-end gap-1 w-1/3 text-right">
          <div className="text-[10px] tracking-widest text-cyber-rose font-bold uppercase">[NIGHT_SHADE] PLAYER_02</div>
          <div className="w-full h-8 bg-neutral-900 border-2 border-cyber-rose/30 p-1 flex justify-end">
            <div 
              className="h-full bg-cyber-rose transition-all duration-300 shadow-[0_0_10px_rgba(244,63,94,0.5)]" 
              style={{ width: `${hudData.enemyHealth}%` }}
            />
          </div>
          <div className="text-[10px] text-neutral-500 uppercase">Energy: {hudData.enemyHealth}%</div>
        </div>
      </div>

      <div className="relative border-y-2 border-neutral-800 bg-[#111115] shadow-2xl">
        <canvas ref={canvasRef} width={GAME_WIDTH} height={GAME_HEIGHT} className="block" />

        {gameState === 'menu' && (
          <div className="absolute inset-0 bg-[#0a0a0c]/90 flex flex-col items-center justify-center z-20">
            <div className="mb-4 text-cyber-cyan text-xs tracking-[0.5em] font-bold uppercase opacity-50 font-mono">INITIALIZING COMBAT...</div>
            <h1 className="text-5xl font-black text-white mb-8 flex flex-col items-center text-center">
              <span className="text-cyber-cyan">STICKMAN</span>
              <span className="text-3xl tracking-widest mt-2 border-y border-white/20 py-2 px-8">GEOMETRIC_BRAWLER</span>
            </h1>

            {/* Difficulty Selector */}
            <div className="flex gap-4 mb-10">
              {(['EASY', 'MEDIUM', 'HARD'] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={cn(
                    "px-4 py-2 text-[10px] font-bold tracking-widest border transition-all",
                    difficulty === d 
                      ? "border-cyber-cyan bg-cyber-cyan text-black" 
                      : "border-neutral-700 text-neutral-500 hover:border-neutral-500"
                  )}
                >
                  {d}
                </button>
              ))}
            </div>

            <button 
              onClick={resetGame}
              className="group relative flex items-center justify-center text-lg font-bold border-2 border-cyber-cyan p-4 w-64 hover:bg-cyber-cyan hover:text-black transition-all overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-2 h-2 bg-cyber-cyan"></div>
              <div className="absolute bottom-0 right-0 w-2 h-2 bg-cyber-cyan"></div>
              START_SIMULATION
            </button>
            <div className="mt-12 grid grid-cols-2 gap-8 text-[10px] text-neutral-500 border-t border-white/10 pt-8 w-96 font-mono text-center">
              <div><span className="text-white font-bold block mb-1">MOVMENT_INT</span>ARROWS / WASD</div>
              <div><span className="text-cyber-cyan font-bold block mb-1">STRIKE_CMD</span>Z / J / K</div>
            </div>
          </div>
        )}

        {gameState === 'gameover' && (
          <div className="absolute inset-0 bg-[#0a0a0c]/95 flex flex-col items-center justify-center z-20">
            <h2 className={cn(
              "text-6xl font-black mb-4",
              hudData.playerHealth > hudData.enemyHealth ? "text-cyber-cyan" : "text-cyber-rose"
            )}>
              {hudData.playerHealth > hudData.enemyHealth ? 'VICTORY' : 'DEFEATED'}
            </h2>
            <div className="text-sm text-neutral-500 mb-12 uppercase tracking-widest">Simulation Results: {hudData.score}</div>
            <button 
              onClick={resetGame}
              className="group relative flex items-center justify-center text-lg font-bold border-2 border-white p-4 w-64 hover:bg-white hover:text-black transition-all"
            >
              <div className="absolute top-0 right-0 w-2 h-2 bg-white"></div>
              <div className="absolute bottom-0 left-0 w-2 h-2 bg-white"></div>
              REBOOT_LEVEL
            </button>
          </div>
        )}
      </div>

      <div className="h-32 w-[800px] flex items-center justify-between mt-4 border-t border-neutral-800">
        <div className="flex gap-12">
          <div className="flex flex-col gap-2">
            <span className="text-[10px] text-neutral-500 uppercase font-bold tracking-widest">Movement</span>
            <div className="flex gap-2">
              {['W','A','S','D'].map(k => (
                <div key={k} className="w-8 h-8 border border-neutral-700 font-bold flex items-center justify-center text-xs text-neutral-400">{k}</div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[10px] text-neutral-500 uppercase font-bold tracking-widest text-cyber-cyan">Attacks</span>
            <div className="px-3 h-8 border border-cyber-cyan text-cyber-cyan font-bold flex items-center justify-center text-xs">[J] PUNCH / [K] KICK</div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-lg font-bold italic text-neutral-400 uppercase">Score: {hudData.score.toString().padStart(6, '0')}</div>
          <div className="text-[10px] text-neutral-600 tracking-tighter uppercase font-mono mt-1">THE_GRID_SIMULATOR_V.02</div>
        </div>
      </div>
    </div>
  );
}
