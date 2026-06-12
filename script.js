// Game State
let score = 0;
const totalRules = 8;
let soundEnabled = true;
let audioCtx = null;

// Sound synthesizer using Web Audio API
const Sound = {
  init() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  },
  
  playCorrect() {
    if (!soundEnabled) return;
    this.init();
    
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'triangle';
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    // Play a friendly arpeggio (C5 -> E5 -> G5)
    osc.frequency.setValueAtTime(523.25, now); // C5
    osc.frequency.setValueAtTime(659.25, now + 0.08); // E5
    osc.frequency.setValueAtTime(783.99, now + 0.16); // G5
    
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
    
    osc.start(now);
    osc.stop(now + 0.35);
  },
  
  playWrong() {
    if (!soundEnabled) return;
    this.init();
    
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    
    osc.type = 'sawtooth';
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    // Low buzzer slide down (220Hz -> 110Hz)
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.linearRampToValueAtTime(110, now + 0.3);
    
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
    
    osc.start(now);
    osc.stop(now + 0.35);
  },
  
  playVictory() {
    if (!soundEnabled) return;
    this.init();
    
    const now = audioCtx.currentTime;
    const notes = [
      { f: 523.25, t: 0 },      // C5
      { f: 659.25, t: 0.1 },    // E5
      { f: 783.99, t: 0.2 },    // G5
      { f: 1046.50, t: 0.3 },   // C6
      { f: 1318.51, t: 0.45 }   // E6
    ];
    
    notes.forEach(note => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      
      osc.type = 'sine';
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      
      osc.frequency.setValueAtTime(note.f, now + note.t);
      gain.gain.setValueAtTime(0.25, now + note.t);
      gain.gain.exponentialRampToValueAtTime(0.01, now + note.t + 0.4);
      
      osc.start(now + note.t);
      osc.stop(now + note.t + 0.45);
    });
  }
};

// Confetti Particle System
const Confetti = {
  canvas: null,
  ctx: null,
  particles: [],
  animationId: null,
  active: false,
  colors: ['#8cd6e1', '#fca5a5', '#c084fc', '#fcd34d', '#4ade80', '#60a5fa'],

  init() {
    this.canvas = document.getElementById('confetti');
    this.ctx = this.canvas.getContext('2d');
    this.resize();
    window.addEventListener('resize', () => this.resize());
  },

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  },

  spawn() {
    this.particles = [];
    const count = 150;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random() * this.canvas.width,
        y: Math.random() * -this.canvas.height - 20,
        r: Math.random() * 6 + 4,
        d: Math.random() * this.canvas.height,
        color: this.colors[Math.floor(Math.random() * this.colors.length)],
        tilt: Math.random() * 10 - 5,
        tiltAngleIncremental: Math.random() * 0.07 + 0.02,
        tiltAngle: 0,
        speed: Math.random() * 3 + 2
      });
    }
  },

  start() {
    this.canvas.classList.add('active');
    this.active = true;
    this.spawn();
    this.loop();
  },

  stop() {
    this.active = false;
    this.canvas.classList.remove('active');
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  },

  loop() {
    if (!this.active) return;
    
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    
    let activeParticles = 0;
    
    this.particles.forEach(p => {
      p.tiltAngle += p.tiltAngleIncremental;
      p.y += p.speed;
      p.x += Math.sin(p.tiltAngle) * 0.5;
      p.tilt = Math.sin(p.tiltAngle - p.r / 2) * 5;

      if (p.y <= this.canvas.height) {
        activeParticles++;
      }

      this.ctx.beginPath();
      this.ctx.lineWidth = p.r;
      this.ctx.strokeStyle = p.color;
      this.ctx.moveTo(p.x + p.tilt + p.r / 2, p.y);
      this.ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r / 2);
      this.ctx.stroke();
    });

    if (activeParticles === 0) {
      this.stop();
    } else {
      this.animationId = requestAnimationFrame(() => this.loop());
    }
  }
};

// UI and Drag-Drop Mechanics
document.addEventListener('DOMContentLoaded', () => {
  const itemsPool = document.getElementById('items-pool');
  const dropZones = document.querySelectorAll('.drop-zone');
  const scoreDisplay = document.getElementById('score');
  const progressBar = document.getElementById('progress-bar');
  const victoryModal = document.getElementById('victory-modal');
  const btnReset = document.getElementById('btn-reset');
  const btnRestart = document.getElementById('btn-restart');
  const btnSoundToggle = document.getElementById('btn-sound-toggle');
  
  let selectedClassCard = null; // Accessibility click fallback
  let activeDragCard = null;    // Active card for pointer/drag event tracking

  // 1. Shuffles starting items so order changes each run
  function shufflePool() {
    const cards = Array.from(itemsPool.children);
    
    // Sort in random order
    cards.sort(() => Math.random() - 0.5);
    
    // Re-append to pool
    cards.forEach(card => {
      // Clean status classes
      card.classList.remove('locked', 'wrong', 'selected');
      card.style.transform = '';
      card.style.zIndex = '';
      itemsPool.appendChild(card);
    });
  }

  // 2. Initialize progress and counts
  function updateProgress() {
    scoreDisplay.textContent = score;
    const percentage = (score / totalRules) * 100;
    progressBar.style.width = `${percentage}%`;
    
    // Check if drop zones have items to toggle placeholder visual
    dropZones.forEach(zone => {
      const cardsInZone = zone.querySelectorAll('.drag-card');
      if (cardsInZone.length > 0) {
        zone.classList.add('has-items');
      } else {
        zone.classList.remove('has-items');
      }
    });

    // Check completion condition
    if (score === totalRules) {
      setTimeout(() => {
        Sound.playVictory();
        Confetti.start();
        victoryModal.classList.add('active');
      }, 500);
    }
  }

  // 3. Main Check Placement function
  function verifyPlacement(card, zone) {
    const correctCategory = card.getAttribute('data-correct');
    const zoneCategory = zone.getAttribute('data-category');
    
    if (correctCategory === zoneCategory) {
      // Correct!
      card.classList.add('locked');
      card.classList.remove('selected', 'wrong');
      card.style.transform = '';
      card.style.zIndex = '';
      card.setAttribute('draggable', 'false');
      
      zone.appendChild(card);
      score++;
      updateProgress();
      Sound.playCorrect();
      
      if (selectedClassCard === card) {
        selectedClassCard = null;
      }
      return true;
    } else {
      // Incorrect!
      card.classList.add('wrong');
      Sound.playWrong();
      
      // Animate card bouncing back
      setTimeout(() => {
        card.classList.remove('wrong');
        card.style.transform = '';
        card.style.zIndex = '';
      }, 500);
      
      return false;
    }
  }

  // 4. Custom Pointer Event Drag-and-Drop Implementation (Touch & Mouse unified)
  function setupPointerDrag(card) {
    let startX = 0;
    let startY = 0;
    let currentX = 0;
    let currentY = 0;
    let isDragging = false;
    
    card.addEventListener('pointerdown', (e) => {
      // If locked, do not allow drag
      if (card.classList.contains('locked')) return;
      
      // Init Audio Context on first interaction
      Sound.init();
      
      // Prevent browser default behavior
      card.setPointerCapture(e.pointerId);
      
      // Reset highlights
      document.querySelectorAll('.drag-card').forEach(c => c.classList.remove('selected'));
      selectedClassCard = card;
      card.classList.add('selected');
      
      startX = e.clientX;
      startY = e.clientY;
      currentX = startX;
      currentY = startY;
      
      isDragging = true;
      card.style.zIndex = '100';
      card.style.transition = 'none';
    });
    
    card.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      
      currentX = e.clientX;
      currentY = e.clientY;
      
      const dx = currentX - startX;
      const dy = currentY - startY;
      
      // Apply translation to float card under pointer with a small premium scale and angle tilt
      card.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.04) rotate(1.5deg)`;
      
      // Add visual hover indicator to drop zones
      const elementUnder = document.elementFromPoint(e.clientX, e.clientY);
      const zoneUnder = elementUnder ? elementUnder.closest('.drop-zone') : null;
      
      dropZones.forEach(zone => {
        if (zone === zoneUnder) {
          zone.classList.add('drag-over');
        } else {
          zone.classList.remove('drag-over');
        }
      });
    });
    
    card.addEventListener('pointerup', (e) => {
      if (!isDragging) return;
      isDragging = false;
      card.releasePointerCapture(e.pointerId);
      
      // Remove dragover visual classes from drop zones
      dropZones.forEach(zone => zone.classList.remove('drag-over'));
      
      // Check what elements are under the release coordinates
      const elementUnder = document.elementFromPoint(e.clientX, e.clientY);
      const zoneUnder = elementUnder ? elementUnder.closest('.drop-zone') : null;
      
      card.style.transition = 'transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275), box-shadow 0.2s';
      
      if (zoneUnder) {
        verifyPlacement(card, zoneUnder);
      } else {
        // Drop on invalid area -> return to position
        card.style.transform = 'translate3d(0, 0, 0)';
        setTimeout(() => {
          card.style.zIndex = '';
        }, 300);
      }
    });

    card.addEventListener('pointercancel', () => {
      if (!isDragging) return;
      isDragging = false;
      card.style.transition = 'transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
      card.style.transform = 'translate3d(0, 0, 0)';
      dropZones.forEach(zone => zone.classList.remove('drag-over'));
      setTimeout(() => {
        card.style.zIndex = '';
      }, 300);
    });
  }

  // 5. Setup Accessibility Click-to-Move Fallback
  // If card is selected, clicking a drop zone will automatically verify and place it
  dropZones.forEach(zone => {
    zone.addEventListener('click', () => {
      if (selectedClassCard && !selectedClassCard.classList.contains('locked')) {
        verifyPlacement(selectedClassCard, zone);
      }
    });
  });

  // Apply pointer dragging to all cards
  const allCards = document.querySelectorAll('.drag-card');
  allCards.forEach(card => {
    setupPointerDrag(card);
  });

  // 6. Audio Toggle button
  btnSoundToggle.addEventListener('click', () => {
    Sound.init();
    soundEnabled = !soundEnabled;
    btnSoundToggle.textContent = soundEnabled ? '🔊 Sound On' : '🔇 Sound Off';
    btnSoundToggle.classList.toggle('btn-secondary', soundEnabled);
  });

  // 7. Reset Game
  function resetGame() {
    score = 0;
    selectedClassCard = null;
    Confetti.stop();
    victoryModal.classList.remove('active');
    
    // Clear and shuffle cards
    shufflePool();
    
    // Re-enable draggable status
    const cards = document.querySelectorAll('.drag-card');
    cards.forEach(card => {
      card.setAttribute('draggable', 'true');
    });

    updateProgress();
  }

  btnReset.addEventListener('click', resetGame);
  btnRestart.addEventListener('click', resetGame);

  // Initialize
  Confetti.init();
  shufflePool();
  updateProgress();
});
