
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Trophy, Play, RotateCcw, AlertTriangle, Keyboard, Maximize, Shield, Heart } from 'lucide-react';
import { GameState, Entity, Ring, Star, Particle, Projectile, ObstacleType, Point } from '../types';

const SHIP_SIZE = 20;
const BASE_SPEED = 4;
const ACCELERATION = 0.001; // Global game speed acceleration
const FIRE_RATE = 150; // ms between shots

// Player Movement Physics
const SHIP_ACCEL = 0.9;
const SHIP_FRICTION = 0.92;
const SHIP_MAX_SPEED = 12;

export const GameEngine: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // UI State
  const [gameState, setGameState] = useState<GameState>(GameState.START);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [canRestart, setCanRestart] = useState(false);
  
  // Game Engine State
  const gameStateRef = useRef<GameState>(GameState.START);
  const requestRef = useRef<number>(0);
  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const speedRef = useRef(BASE_SPEED);
  
  // Vertical Mode: Ship stays at bottom, moves left/right
  const shipPos = useRef<Point>({ x: 150, y: 0 }); 
  const shipVelocity = useRef<Point>({ x: 0, y: 0 });
  const isInvulnerable = useRef(false);
  const invulnerabilityTimer = useRef(0);

  const asteroids = useRef<Entity[]>([]);
  const rings = useRef<Ring[]>([]);
  const projectiles = useRef<Projectile[]>([]); // Player projectiles
  const enemyProjectiles = useRef<Projectile[]>([]); // Shrapnel/Enemy shots
  const stars = useRef<Star[]>([]);
  const particles = useRef<Particle[]>([]);
  
  const lastTime = useRef<number>(0);
  const lastShotTime = useRef<number>(0);
  const isShooting = useRef<boolean>(false);
  const keysPressed = useRef<Set<string>>(new Set());
  const gameOverTimeRef = useRef<number>(0);

  const asteroidSpawnTimer = useRef(0);
  const ringSpawnTimer = useRef(0);

  // Initialize Stars - Performance optimized (fewer stars)
  const initStars = (width: number, height: number) => {
    stars.current = [];
    for (let i = 0; i < 60; i++) { 
      stars.current.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: Math.random() * 2 + 1,
        speed: Math.random() * 3 + 0.5,
        brightness: Math.random()
      });
    }
  };

  const initGame = () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    
    scoreRef.current = 0;
    setScore(0);
    
    livesRef.current = 3;
    setLives(3);
    isInvulnerable.current = false;
    
    speedRef.current = BASE_SPEED;
    
    // Position ship at bottom center
    shipPos.current = { x: width / 2, y: height - 120 };
    shipVelocity.current = { x: 0, y: 0 };
    
    asteroids.current = [];
    rings.current = [];
    projectiles.current = [];
    enemyProjectiles.current = [];
    particles.current = [];
    
    asteroidSpawnTimer.current = 0;
    ringSpawnTimer.current = 0;
    lastTime.current = performance.now();
    
    isShooting.current = false;
    setCanRestart(false);
  };

  const startGame = () => {
    initGame();
    setGameState(GameState.PLAYING);
    gameStateRef.current = GameState.PLAYING;
  };

  const handlePlayerHit = () => {
    if (isInvulnerable.current) return;

    livesRef.current -= 1;
    setLives(livesRef.current);
    spawnParticle(shipPos.current.x, shipPos.current.y, '#ef4444', 15);

    if (livesRef.current <= 0) {
        gameOver();
    } else {
        // Invulnerability logic
        isInvulnerable.current = true;
        invulnerabilityTimer.current = performance.now() + 2000; // 2 seconds invulnerability
    }
  };

  const gameOver = () => {
    setGameState(GameState.GAME_OVER);
    gameStateRef.current = GameState.GAME_OVER;
    gameOverTimeRef.current = Date.now();
    setCanRestart(false);
    
    // Enable restart after 1 second to prevent accidental skips
    setTimeout(() => {
        if (gameStateRef.current === GameState.GAME_OVER) {
            setCanRestart(true);
        }
    }, 1000);

    if (scoreRef.current > highScore) {
      setHighScore(scoreRef.current);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(console.error);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  const handleResize = useCallback(() => {
    if (canvasRef.current) {
      canvasRef.current.width = window.innerWidth;
      canvasRef.current.height = window.innerHeight;
      if (gameStateRef.current === GameState.START) {
        initStars(window.innerWidth, window.innerHeight);
      } else {
        shipPos.current.y = window.innerHeight - 120;
      }
    }
  }, []);

  useEffect(() => {
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, [handleResize]);

  // Input handling
  useEffect(() => {
    const handleMouseDown = () => { 
        if (gameStateRef.current === GameState.PLAYING) {
            isShooting.current = true; 
        }
    };
    const handleMouseUp = () => { isShooting.current = false; };

    // Touch Move for steering on Pi Touchscreen
    const handleTouchMove = (e: TouchEvent) => {
        if (gameStateRef.current === GameState.PLAYING && e.touches.length > 0) {
            e.preventDefault(); // Prevent scrolling
            const touchX = e.touches[0].clientX;
            const width = canvasRef.current?.width || window.innerWidth;
            // Direct control override for responsive touch
            const targetX = Math.max(SHIP_SIZE, Math.min(width - SHIP_SIZE, touchX));
            
            shipPos.current.x = targetX;
            shipVelocity.current.x = 0;
        }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // Prevent scrolling/default browser actions for game keys
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }

      keysPressed.current.add(e.code);
      
      // Global Game State Control
      if (gameStateRef.current === GameState.START) {
          if (e.code === 'Space' || e.code === 'Enter') {
              startGame();
          }
      } else if (gameStateRef.current === GameState.GAME_OVER) {
          if (Date.now() - gameOverTimeRef.current > 1000) {
               if (e.code === 'Space' || e.code === 'Enter') {
                  startGame();
              }
          }
      } else {
          if (e.code === 'Space') isShooting.current = true;
      }

      if (e.code === 'KeyF') {
        toggleFullscreen();
      }
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.code);
      if (e.code === 'Space') isShooting.current = false;
    };

    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    
    // Touch events
    window.addEventListener('touchstart', handleMouseDown, { passive: false });
    window.addEventListener('touchend', handleMouseUp);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });

    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('touchstart', handleMouseDown);
      window.removeEventListener('touchend', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
    }
  }, []);

  const spawnParticle = (x: number, y: number, color: string, count: number = 3, speedMod: number = 1) => {
    // Reduced particle count for performance
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (Math.random() * 3 + 1) * speedMod;
      particles.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed + speedRef.current * 0.5,
        life: 0.8, // Shorter life
        maxLife: 0.8,
        color: color,
        size: Math.random() * 3 + 1
      });
    }
  };

  const spawnMineShrapnel = (x: number, y: number) => {
    const count = 8;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 / count) * i;
      const speed = 4;
      enemyProjectiles.current.push({
        id: Date.now() + i,
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 4,
        color: '#fca5a5', // light red
        active: true
      });
    }
  };

  const spawnObstacle = (width: number, height: number) => {
    const rand = Math.random();
    let type = ObstacleType.ASTEROID;
    let color = '#94a3b8';
    let health = 1;
    let size = Math.random() * 30 + 20;
    
    // Adjusted Spawn Rates: More Enemies!
    if (rand < 0.5) {
       // Standard Asteroid (50%)
       type = ObstacleType.ASTEROID;
       color = '#94a3b8';
    } 
    else if (rand < 0.7) {
       // Iron Asteroid (20%)
       type = ObstacleType.IRON;
       color = '#475569';
       health = 3;
       size = Math.random() * 40 + 30;
    }
    else if (rand < 0.8) {
       // Mine (10%)
       type = ObstacleType.MINE;
       color = '#ef4444';
       health = 1;
       size = 25;
    }
    else if (rand < 0.90) {
       // Enemy Scout (10%) - MEDIUM DIFFICULTY
       type = ObstacleType.ENEMY_SCOUT;
       color = '#4ade80';
       health = 2; // Request: Medium = 2 Life
       size = 18;
    }
    else if (rand < 0.96) {
       // Standard Enemy (6%) - EASY DIFFICULTY
       type = ObstacleType.ENEMY;
       color = '#a855f7';
       health = 1; // Request: Simple = 1 Life
       size = 25;
    }
    else {
       // Heavy Enemy (4%) - HARD DIFFICULTY
       type = ObstacleType.ENEMY_HEAVY;
       color = '#f43f5e';
       health = 3; // Request: Heavy = 3 Life
       size = 35;
    }

    asteroids.current.push({
      id: Date.now() + Math.random(),
      x: Math.random() * (width - size * 2) + size,
      y: -size - 50,
      radius: size,
      speed: speedRef.current * (Math.random() * 0.5 + 0.8),
      rotation: 0,
      rotationSpeed: (Math.random() - 0.5) * 0.1,
      color: color,
      active: true,
      type: type,
      health: health,
      maxHealth: health,
      lastShot: 0,
      vx: 0,
      vy: 0,
      wobbleOffset: Math.random() * Math.PI * 2
    });
  };

  const spawnRing = (width: number, height: number) => {
    const size = 45;
    rings.current.push({
      id: Date.now() + Math.random(),
      x: Math.random() * (width - size * 2) + size,
      y: -size - 50,
      radius: size,
      speed: speedRef.current,
      rotation: 0,
      rotationSpeed: 0.02,
      color: '#22d3ee',
      active: true,
      collected: false,
      pulse: 0
    });
  };

  const fireProjectile = () => {
    const now = performance.now();
    if (now - lastShotTime.current > FIRE_RATE) {
      projectiles.current.push({
        id: now,
        x: shipPos.current.x,
        y: shipPos.current.y - 20,
        vx: 0, 
        vy: -15,
        radius: 3,
        color: '#bef264',
        active: true
      });
      lastShotTime.current = now;
    }
  };

  const drawShip = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    // Blinking effect if invulnerable
    if (isInvulnerable.current && Math.floor(performance.now() / 100) % 2 === 0) {
       return; 
    }

    ctx.save();
    ctx.translate(x, y);
    
    // Tilt
    const tilt = Math.max(Math.min(shipVelocity.current.x * 0.05, 0.5), -0.5);
    ctx.rotate(-Math.PI / 2 + tilt);

    // Engine Trail
    ctx.beginPath();
    const trailLength = 40;
    ctx.moveTo(-15, -8);
    ctx.lineTo(-trailLength - Math.random() * 20, 0);
    ctx.lineTo(-15, 8);
    ctx.fillStyle = `rgba(56, 189, 248, ${Math.random() * 0.5 + 0.5})`; 
    ctx.fill();

    // Ship Body
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(10, 15);
    ctx.lineTo(-15, 18);
    ctx.lineTo(-20, 25);
    ctx.lineTo(-25, 25);
    ctx.lineTo(-20, 10);
    ctx.lineTo(-20, -10);
    ctx.lineTo(-25, -25);
    ctx.lineTo(-20, -25);
    ctx.lineTo(-15, -18);
    ctx.lineTo(10, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    
    // Cockpit
    ctx.beginPath();
    // PERFORMANCE: Optimization, replaced ellipse with rect or simplified arc if needed, 
    // but keeping ellipse as it is single instance per frame.
    ctx.ellipse(-5, 0, 10, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Wing Details
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.rect(-20, 15, 5, 5);
    ctx.rect(-20, -20, 5, 5);
    ctx.fill();

    ctx.restore();
  };

  const gameLoop = (time: number) => {
    const deltaTime = time - lastTime.current;
    lastTime.current = time;
    
    const canvas = canvasRef.current;
    if (!canvas) {
      requestRef.current = requestAnimationFrame(gameLoop);
      return;
    }
    
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      requestRef.current = requestAnimationFrame(gameLoop);
      return;
    }

    // Check invulnerability timer
    if (isInvulnerable.current && time > invulnerabilityTimer.current) {
        isInvulnerable.current = false;
    }

    const width = canvas.width;
    const height = canvas.height;

    // Clear - Opaque fill is fastest
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    // Stars - Optimized: Use fillRect instead of arc
    ctx.fillStyle = 'white';
    stars.current.forEach(star => {
      star.y += star.speed + (speedRef.current * 0.1);
      if (star.y > height) star.y = 0;
      // PERFORMANCE: Round coordinates
      const sSize = Math.floor(star.size);
      ctx.globalAlpha = star.brightness; // This is okay
      ctx.fillRect(Math.floor(star.x), Math.floor(star.y), sSize, sSize);
    });
    ctx.globalAlpha = 1.0; // Reset alpha

    if (gameStateRef.current === GameState.PLAYING) {
      speedRef.current += ACCELERATION;

      // --- PLAYER MOVEMENT (Keyboard) ---
      if (keysPressed.current.has('ArrowLeft')) {
        shipVelocity.current.x -= SHIP_ACCEL;
      }
      if (keysPressed.current.has('ArrowRight')) {
        shipVelocity.current.x += SHIP_ACCEL;
      }

      // Apply Friction & Caps
      shipVelocity.current.x *= SHIP_FRICTION;
      
      let maxSpeed = SHIP_MAX_SPEED;
      if (shipVelocity.current.x > maxSpeed) shipVelocity.current.x = maxSpeed;
      if (shipVelocity.current.x < -maxSpeed) shipVelocity.current.x = -maxSpeed;

      // Apply Velocity
      shipPos.current.x += shipVelocity.current.x;

      // Wall Collision
      if (shipPos.current.x < SHIP_SIZE) {
          shipPos.current.x = SHIP_SIZE;
          shipVelocity.current.x *= -0.5;
      } else if (shipPos.current.x > width - SHIP_SIZE) {
          shipPos.current.x = width - SHIP_SIZE;
          shipVelocity.current.x *= -0.5;
      }

      if (isShooting.current) {
        fireProjectile();
      }

      // Spawning
      asteroidSpawnTimer.current += deltaTime;
      const spawnRate = Math.max(400, 1800 - (speedRef.current * 100)); 
      if (asteroidSpawnTimer.current > spawnRate) {
        spawnObstacle(width, height);
        asteroidSpawnTimer.current = 0;
      }

      ringSpawnTimer.current += deltaTime;
      if (ringSpawnTimer.current > 1200) {
        if (Math.random() > 0.6) spawnRing(width, height);
        ringSpawnTimer.current = 0;
      }

      // Projectiles
      projectiles.current = projectiles.current.filter(p => p.y > -50 && p.active);
      projectiles.current.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
      });

      // Enemy Projectiles
      enemyProjectiles.current = enemyProjectiles.current.filter(p => 
        p.x > -50 && p.x < width + 50 && p.y > -50 && p.y < height + 50 && p.active
      );
      enemyProjectiles.current.forEach(p => {
        p.x += p.vx;
        p.y += p.vy + (speedRef.current * 0.2);
        
        const dx = p.x - shipPos.current.x;
        const dy = p.y - shipPos.current.y;
        if (p.active && Math.sqrt(dx * dx + dy * dy) < SHIP_SIZE - 5) {
              p.active = false; // Remove bullet
              handlePlayerHit();
        }
      });

      // Rings
      rings.current = rings.current.filter(ring => ring.y < height + 100);
      rings.current.forEach(ring => {
        ring.y += ring.speed;
        ring.rotation += ring.rotationSpeed;
        ring.pulse += 0.1;

        const dx = ring.x - shipPos.current.x;
        const dy = ring.y - shipPos.current.y;
        if (!ring.collected && Math.sqrt(dx * dx + dy * dy) < ring.radius) {
          ring.collected = true;
          scoreRef.current += 100;
          setScore(scoreRef.current);
          spawnParticle(ring.x, ring.y, '#22d3ee', 15);
        }
      });

      // Obstacles Update & Logic
      asteroids.current = asteroids.current.filter(ast => {
        if (!ast.active) return false;
        // IMPORTANT: Filter out EVERYTHING that goes off screen at bottom,
        // BUT we need to allow enemies to stay on screen.
        // Just filtering really far down ensures rocks die but enemies (hovering at top) live.
        if (ast.y > height + 100) return false;
        return true;
      });

      asteroids.current.forEach(ast => {
          const isEnemy = ast.type === ObstacleType.ENEMY || 
                          ast.type === ObstacleType.ENEMY_SCOUT || 
                          ast.type === ObstacleType.ENEMY_HEAVY;

          if (isEnemy) {
             // --- ENEMY MOVEMENT AI ---
             
             // 1. Vertical Entry: Fly down to a target zone, then hover
             // Target Y is based on ID to give them different "lanes" or heights
             const targetY = 80 + (ast.id % 150); 
             
             if (ast.y < targetY) {
                 // Still flying in
                 ast.y += ast.speed;
             } else {
                 // Hovering mode: Bob slightly
                 ast.y += Math.sin(time * 0.002 + (ast.wobbleOffset || 0)) * 0.5;
             }

             // 2. Horizontal Combat Movement
             const timeScale = time * 0.001;
             
             if (ast.type === ObstacleType.ENEMY_SCOUT) {
                 // Scout: Fast figure-8 or zig-zag
                 ast.x += Math.sin(timeScale * 3 + (ast.wobbleOffset || 0)) * 4;
             } else if (ast.type === ObstacleType.ENEMY_HEAVY) {
                 // Heavy: Very slow, tracks player slightly
                 // Move towards player X slowly
                 const dx = shipPos.current.x - ast.x;
                 ast.x += Math.sign(dx) * 0.5; 
             } else {
                 // Standard Enemy: Wide sine wave strafing
                 ast.x += Math.sin(timeScale * 1.5 + (ast.wobbleOffset || 0)) * 2;
             }

             // 3. Keep enemies within screen bounds (Horizontal bounce)
             if (ast.x < 20) ast.x = 20;
             if (ast.x > width - 20) ast.x = width - 20;

             // --- ENEMY SHOOTING ---
             if (!ast.lastShot) ast.lastShot = 0;
             // Shoot if on screen and time has passed
             const shootInterval = ast.type === ObstacleType.ENEMY_SCOUT ? 1500 : 2500;
             
             if (time - ast.lastShot > shootInterval && ast.y > 0) {
                 const angle = Math.atan2(shipPos.current.y - ast.y, shipPos.current.x - ast.x);
                 const bulletSpeed = ast.type === ObstacleType.ENEMY_HEAVY ? 3 : 5;
                 
                 // Heavy shoots 3 bullets
                 if (ast.type === ObstacleType.ENEMY_HEAVY) {
                    for(let i = -1; i <= 1; i++) {
                        enemyProjectiles.current.push({
                             id: Date.now() + Math.random(),
                             x: ast.x,
                             y: ast.y + 20,
                             vx: Math.cos(angle + i*0.2) * bulletSpeed,
                             vy: Math.sin(angle + i*0.2) * bulletSpeed,
                             radius: 6,
                             color: '#f43f5e',
                             active: true
                         });
                    }
                 } else {
                     // Others shoot 1
                     enemyProjectiles.current.push({
                         id: Date.now() + Math.random(),
                         x: ast.x,
                         y: ast.y + 20,
                         vx: Math.cos(angle) * bulletSpeed,
                         vy: Math.sin(angle) * bulletSpeed,
                         radius: 5,
                         color: '#d8b4fe',
                         active: true
                     });
                 }
                 ast.lastShot = time;
             }
          } else {
              // Normal Rocks / Mines fall down
              ast.y += ast.speed;
              ast.rotation += ast.rotationSpeed;
          }

          // Collision: Projectile -> Obstacle
          projectiles.current.forEach(p => {
             if (!p.active || !ast.active) return;
             const dx = p.x - ast.x;
             const dy = p.y - ast.y;
             if (Math.sqrt(dx*dx + dy*dy) < ast.radius) {
                 p.active = false;
                 if (ast.health) {
                     ast.health -= 1;
                     spawnParticle(p.x, p.y, '#fff', 2);
                     
                     if (ast.health <= 0) {
                         ast.active = false;
                         
                         // MINE EXPLOSION LOGIC
                         if (ast.type === ObstacleType.MINE) {
                             spawnMineShrapnel(ast.x, ast.y);
                             spawnParticle(ast.x, ast.y, '#ef4444', 20); // Big explosion
                         } else {
                             spawnParticle(ast.x, ast.y, ast.color, 15);
                         }
                         
                         scoreRef.current += 50;
                         if (ast.type === ObstacleType.ENEMY_HEAVY) scoreRef.current += 100;
                         
                         setScore(scoreRef.current);
                     }
                 }
             }
          });

          // Collision: Ship -> Obstacle
          if (ast.active) {
             const dx = ast.x - shipPos.current.x;
             const dy = ast.y - shipPos.current.y;
             // Hitbox size
             if (Math.sqrt(dx*dx + dy*dy) < ast.radius + 15) {
                 // If it's a mine, it explodes in your face
                 if (ast.type === ObstacleType.MINE) {
                      spawnMineShrapnel(ast.x, ast.y);
                 }
                 
                 // Not instant death anymore
                 if (ast.type === ObstacleType.MINE || !isInvulnerable.current) {
                    // If we ram an enemy, we destroy them too (optional mechanic, feels good)
                    ast.active = false; 
                    spawnParticle(ast.x, ast.y, ast.color, 10);
                    handlePlayerHit();
                 }
             }
          }
      });
    }

    // DRAWING
    
    // Projectiles - PERFORMANCE: Removed shadowBlur
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    projectiles.current.forEach(p => {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 10);
      ctx.lineTo(p.x, p.y - 10);
      ctx.strokeStyle = p.color;
      ctx.stroke();
    });

    enemyProjectiles.current.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    });

    // Rings - PERFORMANCE: Removed shadowBlur
    rings.current.forEach(ring => {
      ctx.save();
      ctx.translate(ring.x, ring.y);
      ctx.rotate(ring.rotation);
      
      ctx.beginPath();
      ctx.arc(0, 0, ring.radius, 0, Math.PI * 2);
      ctx.strokeStyle = ring.collected ? '#bef264' : ring.color;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    });

    // Obstacles
    asteroids.current.forEach(ast => {
      ctx.save();
      ctx.translate(ast.x, ast.y);
      
      if (ast.type === ObstacleType.MINE) {
          // MINE
          ctx.rotate(ast.rotation);
          ctx.fillStyle = '#7f1d1d';
          ctx.beginPath(); ctx.arc(0, 0, ast.radius * 0.6, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3;
          for(let i=0; i<8; i++) {
              ctx.rotate(Math.PI / 4);
              ctx.beginPath(); ctx.moveTo(ast.radius * 0.6, 0); ctx.lineTo(ast.radius, 0); ctx.stroke();
          }
      } else if (ast.type === ObstacleType.ENEMY_SCOUT) {
          // ENEMY: SCOUT (Fast, triangular)
          // No rotation for ships, they face down
          ctx.fillStyle = ast.color;
          ctx.strokeStyle = '#166534'; // Dark green
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, ast.radius); // Nose down
          ctx.lineTo(ast.radius * 0.8, -ast.radius * 0.8);
          ctx.lineTo(0, -ast.radius * 0.2);
          ctx.lineTo(-ast.radius * 0.8, -ast.radius * 0.8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Engine glow
          ctx.fillStyle = '#fff';
          ctx.fillRect(-2, -ast.radius * 0.8, 4, 5);
      } else if (ast.type === ObstacleType.ENEMY) {
          // ENEMY: STANDARD (Winged)
          ctx.fillStyle = ast.color;
          ctx.strokeStyle = '#581c87'; // Dark purple
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, ast.radius);
          ctx.lineTo(ast.radius, -ast.radius * 0.5);
          ctx.lineTo(ast.radius * 0.5, -ast.radius);
          ctx.lineTo(-ast.radius * 0.5, -ast.radius);
          ctx.lineTo(-ast.radius, -ast.radius * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
      } else if (ast.type === ObstacleType.ENEMY_HEAVY) {
          // ENEMY: HEAVY (Big blocky)
          ctx.fillStyle = ast.color;
          ctx.strokeStyle = '#9f1239'; // Dark red
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, ast.radius);
          ctx.lineTo(ast.radius * 0.8, 0);
          ctx.lineTo(ast.radius, -ast.radius);
          ctx.lineTo(-ast.radius, -ast.radius);
          ctx.lineTo(-ast.radius * 0.8, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Detail
          ctx.fillStyle = '#000';
          ctx.beginPath(); ctx.rect(-5, -10, 10, 15); ctx.fill();
      } else {
          // ASTEROID
          ctx.rotate(ast.rotation);
          ctx.fillStyle = ast.color;
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 2;
          ctx.beginPath();
          const sides = 7;
          for (let i = 0; i < sides; i++) {
            const angle = (i / sides) * Math.PI * 2;
            const rad = ast.radius * (0.8 + Math.sin(angle * 3 + ast.id) * 0.2); 
            const x = Math.cos(angle) * rad;
            const y = Math.sin(angle) * rad;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
      }
      ctx.restore();
    });

    // Particles
    particles.current = particles.current.filter(p => p.life > 0);
    particles.current.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.04; // Faster fade
      // PERFORMANCE: Avoid globalAlpha if life is nearly done
      if (p.life > 0.1) {
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(Math.floor(p.x), Math.floor(p.y), p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
      }
    });

    if (gameStateRef.current !== GameState.GAME_OVER) {
      drawShip(ctx, shipPos.current.x, shipPos.current.y);
    }

    requestRef.current = requestAnimationFrame(gameLoop);
  };

  useEffect(() => {
    if (canvasRef.current) {
        initStars(window.innerWidth, window.innerHeight);
    }
    requestRef.current = requestAnimationFrame(gameLoop);
    return () => cancelAnimationFrame(requestRef.current);
  }, []);

  return (
    <>
      <canvas 
        ref={canvasRef} 
        className="block w-full h-full touch-none"
      />
      
      {/* HUD */}
      {gameState === GameState.PLAYING && (
        <>
            <div className="absolute top-4 left-4 flex flex-col gap-2 select-none pointer-events-none">
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 bg-slate-800/80 border border-slate-700 px-4 py-2 rounded-full text-white backdrop-blur-sm shadow-lg">
                        <Trophy className="w-5 h-5 text-yellow-400" />
                        <span className="font-bold font-mono text-xl">{score}</span>
                    </div>
                </div>
            </div>

            {/* Lives Display - Top Right (Next to fullscreen button) */}
            <div className="absolute top-4 right-20 flex items-center gap-2 bg-slate-800/80 border border-slate-700 px-4 py-2 rounded-full backdrop-blur-sm shadow-lg pointer-events-none select-none">
                <span className="text-slate-400 font-bold text-sm mr-1">RUMPF:</span>
                <div className="flex gap-1">
                    {[...Array(3)].map((_, i) => (
                        <Heart 
                            key={i} 
                            className={`w-5 h-5 transition-all ${i < lives ? 'text-red-500 fill-red-500' : 'text-slate-600 fill-slate-900'}`} 
                        />
                    ))}
                </div>
            </div>
        </>
      )}
      
      {/* Touch Fullscreen Button */}
      <div className="absolute top-4 right-4 z-20">
         <button onClick={toggleFullscreen} className="p-4 bg-slate-800/50 text-slate-400 hover:text-white rounded-xl hover:bg-slate-700 border border-slate-700/50 shadow-lg active:scale-95 transition-transform">
            <Maximize className="w-8 h-8" />
         </button>
      </div>

      {/* Start Screen */}
      {gameState === GameState.START && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-[2px] z-10">
          <div className="bg-slate-900/95 p-8 rounded-2xl border border-blue-500/50 shadow-2xl shadow-blue-500/20 max-w-md text-center animate-in fade-in zoom-in duration-500">
            <div className="flex justify-center mb-6">
              <div className="p-4 bg-blue-500/10 rounded-full ring-1 ring-blue-500/50">
                <Shield className="w-12 h-12 text-blue-400" />
              </div>
            </div>
            <h1 className="text-4xl font-bold text-white mb-1 tracking-tight">Ramschiff</h1>
            <p className="text-slate-400 mb-8 text-lg">Pi Arcade Edition</p>
            
            <div className="space-y-3 mb-8 text-left bg-slate-800/50 p-5 rounded-xl border border-slate-700/50">
              <div className="flex items-center gap-3 text-slate-300">
                <Keyboard className="w-4 h-4 text-cyan-400" />
                <span>Lenken: <b className="text-cyan-300">Pfeile</b> oder <b className="text-cyan-300">Touch</b></span>
              </div>
              <div className="flex items-center gap-3 text-slate-300">
                <div className="w-2 h-2 bg-white rounded-full"></div>
                <span>Feuern: <b className="text-white">Leertaste</b></span>
              </div>
            </div>

            <button 
              onClick={startGame}
              className="w-full group relative px-6 py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-all transform hover:scale-[1.02] active:scale-[0.98] shadow-lg hover:shadow-blue-500/25"
            >
              <div className="flex items-center justify-center gap-2">
                <Play className="w-5 h-5 fill-current" />
                <span>Starten (Leertaste)</span>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Game Over Screen */}
      {gameState === GameState.GAME_OVER && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-950/60 backdrop-blur-sm z-10">
          <div className="bg-slate-900/95 p-8 rounded-2xl border border-red-500/50 shadow-2xl shadow-red-500/20 max-w-md text-center animate-in fade-in zoom-in duration-300">
            <div className="flex justify-center mb-4">
              <AlertTriangle className="w-16 h-16 text-red-500 animate-pulse" />
            </div>
            <h2 className="text-3xl font-bold text-white mb-1">GAME OVER</h2>
            <p className="text-red-400 mb-6 font-mono tracking-widest">SYSTEM FAILURE</p>
            
            <div className="grid grid-cols-2 gap-4 mb-8">
              <div className="bg-slate-800/80 p-4 rounded-xl border border-slate-700">
                <p className="text-xs text-slate-400 uppercase mb-1 font-semibold">Score</p>
                <p className="text-3xl font-mono text-white">{score}</p>
              </div>
              <div className="bg-slate-800/80 p-4 rounded-xl border border-yellow-500/30">
                <p className="text-xs text-yellow-500/80 uppercase mb-1 font-semibold">Highscore</p>
                <p className="text-3xl font-mono text-yellow-400">{highScore}</p>
              </div>
            </div>

            <button 
              onClick={canRestart ? startGame : undefined}
              className={`w-full px-6 py-4 font-bold rounded-xl transition-all flex items-center justify-center gap-2 
                ${canRestart 
                  ? 'bg-slate-700 hover:bg-slate-600 text-white hover:shadow-lg transform hover:scale-[1.02]' 
                  : 'bg-slate-800 text-slate-500 cursor-wait'
                }`}
            >
              <RotateCcw className={`w-5 h-5 ${!canRestart ? 'animate-spin opacity-50' : ''}`} />
              <span>{canRestart ? 'Neustart (Leertaste)' : 'Lade Waffen nach...'}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
