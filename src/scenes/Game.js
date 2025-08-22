import { Scene } from 'phaser';

const WIDTH = 1024;
const HEIGHT = 768;

export class Game extends Scene {
    constructor() {
        super('Game');
        this.ball = null;
        this.leftPaddle = null;
        this.rightPaddle = null;
        this.ballInMotion = false;
        this.cursors = null;
        this.wasd = null;
        this.leftScore = 0;
        this.rightScore = 0;
        this.leftScoreText = null;
        this.rightScoreText = null;
        
        // New game features
        this.powerUps = null;
        this.particles = null;
        this.ballTrail = [];
        this.leftPaddleSpeed = 8;
        this.rightPaddleSpeed = 8;
        this.baseballSpeed = 300;
        this.currentBallSpeed = 300;
        this.speedIncrement = 0;
        this.leftPaddleSize = 1;
        this.rightPaddleSize = 1;
        this.freezeTime = 0;
        this.gameStartTime = 0;
        this.lastPowerUpSpawn = 0;
        
        // Game mode and AI
        this.gameMode = 'menu'; // 'menu', 'singleplayer', 'multiplayer'
        this.aiDifficulty = 0.5; // AI reaction speed (0.5 = easy, 1.0 = perfect)
        this.aiTargetY = 384;
        this.aiReactionDelay = 10; // milliseconds
        this.lastAiUpdate = 0;
        
        // Menu elements
        this.menuTitle = null;
        this.singlePlayerButton = null;
        this.multiPlayerButton = null;
        this.backButton = null;
        
        // Background effect
        this.backgroundImage = null;
        this.originalBackgroundTint = 0xffffff;
        this.ballFlashing = false; // Track if ball is currently flashing
        
        // Enhanced color chaos system
        this.lastColorChange = 0;
        this.colorChangeInterval = 200; // Change color every 200ms
        this.rapidColorMode = false;
        this.colorCycleIndex = 0;
        this.lastBounceTime = 0;
    }

    preload() {
        this.load.image('background', 'assets/background.png');
        this.load.image('ball', 'assets/ball.png');
        this.load.image('paddle', 'assets/paddle.png');
        
        // Create power-up graphics programmatically
        this.load.image('powerup-speed', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==');
    }

    create() {
        this.gameStartTime = this.time.now;
        
        this.backgroundImage = this.add.image(WIDTH/2, HEIGHT/2, 'background').setScale(0.8, 0.8);
        
        // Create ball as a white circle instead of using the image
        this.ball = this.add.circle(WIDTH/2, HEIGHT/2, 12, 0xffffff);
        this.physics.add.existing(this.ball);
        this.ball.body.setCollideWorldBounds(true);
        this.ball.body.setBounce(1, 1);
        this.ball.body.setCircle(12);
        
        // Add glow effect to the circle - store reference for dynamic color updates
        this.ballGlow = this.ball.postFX.addGlow(0xffffff, 4, 0, false, 0.1, 32);
        
        this.leftPaddle = this.physics.add.image(50, 384, "paddle");
        this.leftPaddle.setImmovable(true);
        this.rightPaddle = this.physics.add.image(974, 384, "paddle");
        this.rightPaddle.setImmovable(true);

        this.physics.add.collider(this.ball, this.leftPaddle, this.hitPaddle, null, this);
        this.physics.add.collider(this.ball, this.rightPaddle, this.hitPaddle, null, this);

        this.cursors = this.input.keyboard.createCursorKeys();

        this.wasd = this.input.keyboard.addKeys({
            'up': Phaser.Input.Keyboard.KeyCodes.W,
            'down': Phaser.Input.Keyboard.KeyCodes.S,
        })

        // Enhanced UI
        this.leftScoreText = this.add.text(100, 50, '0', { 
            fontSize: '50px', 
            fill: '#00ff00',
            fontFamily: 'monospace',
            stroke: '#000000',
            strokeThickness: 2
        });
        this.rightScoreText = this.add.text(924, 50, '0', { 
            fontSize: '50px', 
            fill: '#00ff00',
            fontFamily: 'monospace',
            stroke: '#000000',
            strokeThickness: 2
        });
        
        // Speed indicator
        this.speedText = this.add.text(WIDTH/2, 50, 'Speed: 1x', {
            fontSize: '20px',
            fill: '#ffffff',
            fontFamily: 'monospace'
        }).setOrigin(0.5);

        // Create power-ups group
        this.powerUps = this.physics.add.group();
        this.physics.add.overlap(this.ball, this.powerUps, this.collectPowerUp, null, this);
        
        // Create particle system
        this.particles = this.add.particles(0, 0, 'ball', {
            scale: { start: 0.1, end: 0 },
            speed: { min: 50, max: 150 },
            lifespan: 300,
            quantity: 0
        });
        
        this.createPowerUpGraphics();
        this.showMenu();
    }

    update() {
        // Show menu if in menu mode
        if (this.gameMode === 'menu') {
            return;
        }
        
        // Handle freeze effect
        if (this.freezeTime > 0) {
            this.freezeTime -= this.game.loop.delta;
            return;
        }
        
        // Left paddle movement (always player controlled)
        if (this.wasd.up.isDown && this.leftPaddle.y > 0) {
            this.leftPaddle.y -= this.leftPaddleSpeed;
        } else if (this.wasd.down.isDown && this.leftPaddle.y < HEIGHT) {
            this.leftPaddle.y += this.leftPaddleSpeed;
        }
        
        // Right paddle movement (player vs AI)
        if (this.gameMode === 'multiplayer') {
            // Human player controls
            if (this.cursors.up.isDown && this.rightPaddle.y > 0) {
                this.rightPaddle.y -= this.rightPaddleSpeed;
            } else if (this.cursors.down.isDown && this.rightPaddle.y < HEIGHT) {
                this.rightPaddle.y += this.rightPaddleSpeed;
            }
        } else if (this.gameMode === 'singleplayer') {
            // AI controls
            this.updateAI();
        }

        // Dynamic ball trail effect
        if (this.ballInMotion) {
            this.ballTrail.push({ x: this.ball.x, y: this.ball.y, alpha: 1 });
            if (this.ballTrail.length > 10) {
                this.ballTrail.shift();
            }
            
            // Continuous color chaos system - make ball harder to follow
            this.updateBallColorChaos();
        }

        // Spawn power-ups randomly
        if (this.ballInMotion && this.time.now - this.lastPowerUpSpawn > 15000 + Math.random() * 10000) {
            this.spawnPowerUp();
            this.lastPowerUpSpawn = this.time.now;
        }

        // Update speed indicator
        const currentSpeedMultiplier = Math.round((this.currentBallSpeed / this.baseballSpeed) * 10) / 10;
        this.speedText.setText(`Speed: ${currentSpeedMultiplier}x`);

        const margin = 30;
        if (this.ball.x < margin) {
            this.rightScore += 1;
            this.rightScoreText.setText(this.rightScore);
            this.scoreEffect(this.rightScoreText);
            this.resetBall();
        } else if (this.ball.x > WIDTH - margin) {
            this.leftScore += 1;
            this.leftScoreText.setText(this.leftScore);
            this.scoreEffect(this.leftScoreText);
            this.resetBall();
        }
    }

    startBall() {
        if (!this.ballInMotion) { // checks flag to determine if ball is NOT in motion
            // Ensure more horizontal movement with bias
            let initialVelocityX = Phaser.Math.Between(200, 400) * (Phaser.Math.Between(0, 1) ? 1 : -1); // 200-400 horizontal
            let initialVelocityY = Phaser.Math.Between(-150, 150); // Limited vertical range
            this.ball.body.setVelocity(initialVelocityX, initialVelocityY); // sets ball to biased velocity
            this.ballInMotion = true; // sets flag to ball is in motion
        }
    }

    resetBall() {
        this.ball.setPosition(WIDTH/2, HEIGHT/2);
        this.ball.body.setVelocity(0, 0);
        this.ballInMotion = false;
        
        // Reset ball effects and color chaos
        this.ball.setFillStyle(0xffffff);
        
        // Reset glow to white
        if (this.ballGlow) {
            this.ballGlow.color = 0xffffff;
        }
        
        this.ballTrail = [];
        this.currentBallSpeed = this.baseballSpeed;
        this.ballFlashing = false;
        this.rapidColorMode = false;
        this.colorCycleIndex = 0;
        this.lastColorChange = 0;
        this.lastBounceTime = 0;
        this.colorChangeInterval = 200;
        
        // Reset paddle sizes and speeds
        this.leftPaddle.setScale(1, this.leftPaddleSize);
        this.rightPaddle.setScale(1, this.rightPaddleSize);
        this.leftPaddleSpeed = 8;
        this.rightPaddleSpeed = 8;
    }

    hitPaddle(ball, paddle) {
        // Screen shake effect (with safety check)
        if (this.cameras && this.cameras.main) {
            this.cameras.main.shake(100, 0.01);
        }
        
        // Enhanced color chaos on paddle hit
        this.triggerColorChaos();
        this.lastBounceTime = this.time.now;
        
        // Particle burst at collision point
        this.particles.emitParticleAt(ball.x, ball.y, 5);
        
        let velocityFactor = 1.1;
        let newVelocityX = ball.body.velocity.x * velocityFactor;
        let newVelocityY = ball.body.velocity.y * velocityFactor;

        // Add horizontal bias - ensure X velocity is strong enough
        if (Math.abs(newVelocityX) < 150) {
            newVelocityX = newVelocityX > 0 ? 150 : -150;
        }
        
        // Limit vertical velocity to prevent pure vertical bouncing
        if (Math.abs(newVelocityY) > Math.abs(newVelocityX) * 0.8) {
            newVelocityY = newVelocityY > 0 ? Math.abs(newVelocityX) * 0.8 : -Math.abs(newVelocityX) * 0.8;
        }

        let angleDeviationInDeg = Phaser.Math.Between(-20, 20); // Reduced angle deviation
        let angleDeviationInRad = Phaser.Math.DegToRad(angleDeviationInDeg)
        let newVelocity = new Phaser.Math.Vector2(newVelocityX, newVelocityY).rotate(angleDeviationInRad);
        
        // Final check to ensure horizontal bias
        if (Math.abs(newVelocity.x) < 120) {
            newVelocity.x = newVelocity.x > 0 ? 120 : -120;
        }
        
        ball.body.setVelocity(newVelocity.x, newVelocity.y);
        
        // Update current ball speed for tracking
        this.currentBallSpeed = Math.sqrt(newVelocity.x * newVelocity.x + newVelocity.y * newVelocity.y);
    }

    createPowerUpGraphics() {
        // Create different colored circles for power-ups
        const graphics = this.add.graphics();
        
        // Speed boost - red circle
        graphics.fillStyle(0xff0000);
        graphics.fillCircle(16, 16, 16);
        graphics.generateTexture('powerup-speed', 32, 32);
        
        // Paddle size - blue circle
        graphics.clear();
        graphics.fillStyle(0x0000ff);
        graphics.fillCircle(16, 16, 16);
        graphics.generateTexture('powerup-size', 32, 32);
        
        // Freeze - cyan circle
        graphics.clear();
        graphics.fillStyle(0x00ffff);
        graphics.fillCircle(16, 16, 16);
        graphics.generateTexture('powerup-freeze', 32, 32);
        
        graphics.destroy();
    }
    
    spawnPowerUp() {
        const powerUpTypes = ['speed', 'size', 'freeze'];
        const type = Phaser.Utils.Array.GetRandom(powerUpTypes);
        
        const x = Phaser.Math.Between(200, WIDTH - 200);
        const y = Phaser.Math.Between(100, HEIGHT - 100);
        
        const powerUp = this.physics.add.image(x, y, `powerup-${type}`);
        powerUp.setScale(0.5);
        powerUp.powerType = type;
        
        // Add floating animation
        this.tweens.add({
            targets: powerUp,
            y: y - 20,
            duration: 2000,
            yoyo: true,
            repeat: -1,
            ease: 'Sine.easeInOut'
        });
        
        // Add rotation
        this.tweens.add({
            targets: powerUp,
            rotation: Math.PI * 2,
            duration: 3000,
            repeat: -1
        });
        
        this.powerUps.add(powerUp);
        
        // Auto-destroy after 10 seconds
        this.time.delayedCall(10000, () => {
            if (powerUp.active) {
                powerUp.destroy();
            }
        });
    }
    
    collectPowerUp(ball, powerUp) {
        // Particle burst effect
        this.particles.emitParticleAt(powerUp.x, powerUp.y, 10);
        
        // Apply power-up effect
        switch(powerUp.powerType) {
            case 'speed':
                this.leftPaddleSpeed = 12;
                this.rightPaddleSpeed = 12;
                this.time.delayedCall(5000, () => {
                    this.leftPaddleSpeed = 8;
                    this.rightPaddleSpeed = 8;
                });
                this.showPowerUpText('SPEED BOOST!', 0xff0000);
                break;
                
            case 'size':
                // Determine which paddle gets the boost based on ball direction
                if (ball.body.velocity.x > 0) {
                    // Ball going right, boost right paddle
                    this.rightPaddleSize = 1.5;
                    this.rightPaddle.setScale(1, 1.5);
                } else {
                    // Ball going left, boost left paddle
                    this.leftPaddleSize = 1.5;
                    this.leftPaddle.setScale(1, 1.5);
                }
                this.showPowerUpText('BIGGER PADDLE!', 0x0000ff);
                break;
                
            case 'freeze':
                this.freezeTime = 2000; // 2 seconds
                this.showPowerUpText('TIME FREEZE!', 0x00ffff);
                break;
        }
        
        powerUp.destroy();
    }
    
    showPowerUpText(text, color) {
        const powerUpText = this.add.text(WIDTH/2, HEIGHT/2 - 100, text, {
            fontSize: '32px',
            fill: `#${color.toString(16).padStart(6, '0')}`,
            fontFamily: 'monospace',
            stroke: '#000000',
            strokeThickness: 2
        }).setOrigin(0.5);
        
        // Animate the text
        this.tweens.add({
            targets: powerUpText,
            y: powerUpText.y - 50,
            alpha: 0,
            duration: 2000,
            onComplete: () => powerUpText.destroy()
        });
    }
    
    scoreEffect(scoreText) {
        // Scale animation for score
        this.tweens.add({
            targets: scoreText,
            scaleX: 1.5,
            scaleY: 1.5,
            duration: 200,
            yoyo: true,
            ease: 'Power2'
        });
        
        // Flash effect
        this.tweens.add({
            targets: scoreText,
            alpha: 0.5,
            duration: 100,
            yoyo: true,
            repeat: 2
        });
    }

    showMenu() {
        this.gameMode = 'menu';
        this.ball.setVisible(false);
        this.leftPaddle.setVisible(false);
        this.rightPaddle.setVisible(false);
        this.speedText.setVisible(false);
        
        // Menu title
        this.menuTitle = this.add.text(WIDTH/2, HEIGHT/2 - 150, 'SUPER PONG', {
            fontSize: '64px',
            fill: '#00ff00',
            fontFamily: 'monospace',
            stroke: '#000000',
            strokeThickness: 3
        }).setOrigin(0.5);
        
        // Single player button
        this.singlePlayerButton = this.add.text(WIDTH/2, HEIGHT/2 - 50, 'SINGLE PLAYER', {
            fontSize: '32px',
            fill: '#ffffff',
            fontFamily: 'monospace',
            stroke: '#000000',
            strokeThickness: 2,
            backgroundColor: '#333333',
            padding: { x: 20, y: 10 }
        }).setOrigin(0.5).setInteractive();
        
        // Multiplayer button
        this.multiPlayerButton = this.add.text(WIDTH/2, HEIGHT/2 + 20, 'MULTIPLAYER', {
            fontSize: '32px',
            fill: '#ffffff',
            fontFamily: 'monospace',
            stroke: '#000000',
            strokeThickness: 2,
            backgroundColor: '#333333',
            padding: { x: 20, y: 10 }
        }).setOrigin(0.5).setInteractive();
        
        // Instructions
        this.add.text(WIDTH/2, HEIGHT/2 + 120, 'Single Player: WASD vs AI\nMultiplayer: WASD vs Arrow Keys', {
            fontSize: '20px',
            fill: '#888888',
            fontFamily: 'monospace',
            align: 'center'
        }).setOrigin(0.5);
        
        // Button hover effects
        this.singlePlayerButton.on('pointerover', () => {
            this.singlePlayerButton.setStyle({ fill: '#00ff00' });
        });
        this.singlePlayerButton.on('pointerout', () => {
            this.singlePlayerButton.setStyle({ fill: '#ffffff' });
        });
        this.singlePlayerButton.on('pointerdown', () => {
            this.startSinglePlayer();
        });
        
        this.multiPlayerButton.on('pointerover', () => {
            this.multiPlayerButton.setStyle({ fill: '#00ff00' });
        });
        this.multiPlayerButton.on('pointerout', () => {
            this.multiPlayerButton.setStyle({ fill: '#ffffff' });
        });
        this.multiPlayerButton.on('pointerdown', () => {
            this.startMultiplayer();
        });
        
        // Keyboard shortcuts
        this.input.keyboard.on('keydown-ONE', () => this.startSinglePlayer());
        this.input.keyboard.on('keydown-TWO', () => this.startMultiplayer());
    }
    
    hideMenu() {
        if (this.menuTitle) this.menuTitle.destroy();
        if (this.singlePlayerButton) this.singlePlayerButton.destroy();
        if (this.multiPlayerButton) this.multiPlayerButton.destroy();
        if (this.backButton) this.backButton.destroy();
        
        this.ball.setVisible(true);
        this.leftPaddle.setVisible(true);
        this.rightPaddle.setVisible(true);
        this.speedText.setVisible(true);
    }
    
    startSinglePlayer() {
        this.hideMenu();
        this.gameMode = 'singleplayer';
        this.resetGame();
        this.showGameUI();
        this.input.keyboard.on('keydown-SPACE', this.startBall, this);
    }
    
    startMultiplayer() {
        this.hideMenu();
        this.gameMode = 'multiplayer';
        this.resetGame();
        this.showGameUI();
        this.input.keyboard.on('keydown-SPACE', this.startBall, this);
    }
    
    showGameUI() {
        // Instructions based on game mode
        const instructions = this.gameMode === 'singleplayer' 
            ? 'SPACE to start • WASD vs AI • Collect power-ups! • ESC for menu'
            : 'SPACE to start • WASD vs Arrow Keys • Collect power-ups! • ESC for menu';
            
        this.instructionText = this.add.text(WIDTH/2, HEIGHT - 50, instructions, {
            fontSize: '16px',
            fill: '#888888',
            fontFamily: 'monospace'
        }).setOrigin(0.5);
        
        // Back to menu button
        this.input.keyboard.on('keydown-ESC', () => {
            this.backToMenu();
        });
    }
    
    backToMenu() {
        if (this.instructionText) this.instructionText.destroy();
        this.input.keyboard.off('keydown-SPACE');
        this.input.keyboard.off('keydown-ESC');
        this.showMenu();
    }
    
    resetGame() {
        this.leftScore = 0;
        this.rightScore = 0;
        this.leftScoreText.setText('0');
        this.rightScoreText.setText('0');
        this.resetBall();
        this.powerUps.clear(true, true);
        this.lastPowerUpSpawn = this.time.now;
    }
    
    updateAI() {
        // Only update AI at intervals for more realistic behavior
        if (this.time.now - this.lastAiUpdate < this.aiReactionDelay) {
            return;
        }
        
        this.lastAiUpdate = this.time.now;
        
        // AI prediction and movement
        if (this.ballInMotion && this.ball.body.velocity.x > 0) {
            // Ball is moving towards AI paddle
            
            // Predict where the ball will be when it reaches the paddle
            const timeToReachPaddle = (this.rightPaddle.x - this.ball.x) / this.ball.body.velocity.x;
            const predictedY = this.ball.y + (this.ball.body.velocity.y * timeToReachPaddle);
            
            // Add some randomness to make AI less perfect
            const randomOffset = (Math.random() - 0.5) * 100 * (1 - this.aiDifficulty);
            this.aiTargetY = predictedY + randomOffset;
            
            // Clamp target to screen bounds
            this.aiTargetY = Math.max(50, Math.min(HEIGHT - 50, this.aiTargetY));
        } else {
            // Ball moving away or stopped, return to center
            this.aiTargetY = HEIGHT / 2;
        }
        
        // Move AI paddle towards target
        const paddleCenter = this.rightPaddle.y;
        const difference = this.aiTargetY - paddleCenter;
        const moveSpeed = this.rightPaddleSpeed * this.aiDifficulty;
        
        if (Math.abs(difference) > 5) {
            if (difference > 0 && this.rightPaddle.y < HEIGHT) {
                this.rightPaddle.y += Math.min(moveSpeed, difference);
            } else if (difference < 0 && this.rightPaddle.y > 0) {
                this.rightPaddle.y += Math.max(-moveSpeed, difference);
            }
        }
    }

    flashBall() {
        // Generate a random bright color for the ball flash
        const flashColors = [
            0xff0000, // Red
            0x00ff00, // Green
            0x0000ff, // Blue
            0xffff00, // Yellow
            0xff00ff, // Magenta
            0x00ffff, // Cyan
            0xff8800, // Orange
            0x8800ff  // Purple
        ];
        
        const flashColor = Phaser.Utils.Array.GetRandom(flashColors);
        
        // Set flashing flag to prevent update() from overriding color
        this.ballFlashing = true;
        
        // Change the ball color immediately using setFillStyle for shapes
        this.ball.setFillStyle(flashColor);
        
        // Update glow to match ball color
        if (this.ballGlow) {
            this.ballGlow.color = flashColor;
        }
        
        // Use a timer to revert the color back to white
        this.time.delayedCall(400, () => {
            this.ball.setFillStyle(0xffffff); // Back to white
            
            // Reset glow to white
            if (this.ballGlow) {
                this.ballGlow.color = 0xffffff;
            }
            
            this.ballFlashing = false; // Allow update() to control color again
        });
    }

    updateBallColorChaos() {
        const currentTime = this.time.now;
        
        // Continuous color cycling based on time and speed
        if (currentTime - this.lastColorChange > this.colorChangeInterval) {
            this.changeBallColorChaos();
            this.lastColorChange = currentTime;
            
            // Speed up color changes as ball gets faster
            const speed = Math.sqrt(this.ball.body.velocity.x ** 2 + this.ball.body.velocity.y ** 2);
            this.colorChangeInterval = Math.max(50, 300 - (speed / 5));
        }
        
        // Rapid color mode after recent bounce
        if (currentTime - this.lastBounceTime < 2000) {
            if (currentTime - this.lastColorChange > 50) {
                this.rapidColorCycle();
                this.lastColorChange = currentTime;
            }
        }
    }

    changeBallColorChaos() {
        // Extended palette of confusing colors
        const chaosColors = [
            0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff,
            0xff8800, 0x8800ff, 0x88ff00, 0x0088ff, 0xff0088, 0x88ff88,
            0xff4444, 0x44ff44, 0x4444ff, 0xffaa00, 0xaa00ff, 0x00aaff,
            0xff6600, 0x66ff00, 0x0066ff, 0xff0066, 0x6600ff, 0x00ff66,
            0xcccccc, 0x999999, 0x666666, 0x333333, 0xeeeeee, 0x222222
        ];
        
        // Sometimes pick based on position for extra confusion
        let colorIndex;
        if (Math.random() < 0.3) {
            colorIndex = Math.floor((this.ball.x + this.ball.y) / 50) % chaosColors.length;
        } else {
            colorIndex = Math.floor(Math.random() * chaosColors.length);
        }
        
        const selectedColor = chaosColors[colorIndex];
        this.ball.setFillStyle(selectedColor);
        
        // Update glow to match ball color
        if (this.ballGlow) {
            this.ballGlow.color = selectedColor;
        }
    }

    rapidColorCycle() {
        // Ultra-fast color cycling for disorientation
        const rapidColors = [
            0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff,
            0xffffff, 0x000000, 0x888888
        ];
        
        this.colorCycleIndex = (this.colorCycleIndex + 1) % rapidColors.length;
        const selectedColor = rapidColors[this.colorCycleIndex];
        this.ball.setFillStyle(selectedColor);
        
        // Update glow to match ball color
        if (this.ballGlow) {
            this.ballGlow.color = selectedColor;
        }
    }

    triggerColorChaos() {
        // Immediate chaos effect on paddle hit
        this.ballFlashing = true;
        
        // Strobe effect - rapid color changes
        let strobeCount = 0;
        const strobeColors = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff, 0xffffff];
        
        const strobeInterval = this.time.addEvent({
            delay: 30,
            repeat: 15,
            callback: () => {
                const color = strobeColors[strobeCount % strobeColors.length];
                this.ball.setFillStyle(color);
                
                // Update glow to match ball color
                if (this.ballGlow) {
                    this.ballGlow.color = color;
                }
                
                strobeCount++;
            }
        });
        
        // End strobe and return to chaos mode
        this.time.delayedCall(500, () => {
            this.ballFlashing = false;
            strobeInterval.destroy();
        });
    }

}