const canvas = document.getElementById('game-canvas');
const ctx    = canvas.getContext('2d');

let W, H;
let stars  = [];
let clouds = [];
let state;

function seedSky() {
    stars = [];
    const count = Math.floor(W * H / 9000);
    for (let i = 0; i < count; i++) {
        stars.push({ x: Math.random() * W, y: Math.random() * H * 0.7, r: 1 + Math.random() * 1.5, p: Math.random() * 6.28 });
    }
    clouds = [];
    for (let i = 0; i < 5; i++) {
        clouds.push({ x: Math.random() * W, y: 40 + Math.random() * H * 0.4, s: 0.7 + Math.random() * 0.8 });
    }
}

function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
    seedSky();
}
resize();
window.addEventListener('resize', () => { resize(); if (state === 'idle') initBird(); });

const uiEl      = document.getElementById('ui');
const scoreChip = document.getElementById('score-chip');
const muteBtn   = document.getElementById('mute-btn');
const muteIcon  = document.getElementById('mute-icon');
const pauseBtn  = document.getElementById('pause-btn');

let gameStarted = false;

function hideUI() { uiEl.classList.add('hidden'); }
function showUI() { uiEl.classList.remove('hidden'); }

function store(key, value) {
    try { localStorage.setItem(key, value); } catch (e) {}
}

function load(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
}

function buzz(pattern) {
    if (navigator.vibrate) navigator.vibrate(pattern);
}

let muted = false;

const bgm = new Audio('src/sounds/bgm.mp3');
bgm.loop   = true;
bgm.volume = 0.35;

muteBtn.addEventListener('click', () => {
    muted        = !muted;
    muteIcon.src = muted ? 'src/icons/mute.png' : 'src/icons/unmute.png';
    muteIcon.alt = muted ? 'mute' : 'unmute';
    bgm.muted    = muted;
});

function startBgm() {
    if (!muted) bgm.play().catch(() => {});
}

function playSound(file, rate) {
    if (muted) return;
    const audio = new Audio('src/sounds/' + file);
    audio.playbackRate = rate || 1;
    audio.play().catch(() => {});
}

function playFlap()  { playSound('flap.mp3');  }
function playScore() { playSound('score.mp3'); }
function playDie()   { playSound('die.mp3');   }

const SKINS = [
    { name: 'Classic',  at: 0,  fn: null },
    { name: 'Inverted', at: 10, fn: (r, g, b) => [255 - r, 255 - g, 255 - b] },
    { name: 'Shift',    at: 25, fn: (r, g, b) => [g, b, r] },
    {
        name: 'Gold', at: 50,
        fn: (r, g, b) => {
            const l = 0.299 * r + 0.587 * g + 0.114 * b;
            return [Math.min(255, l * 1.25 + 40), Math.min(255, l * 0.95 + 25), l * 0.25];
        }
    },
];

const skinSprites = [];

const birdImg = new Image();
birdImg.src = 'src/sanzu.png';

function buildSkins() {
    skinSprites[0] = birdImg;
    for (let i = 1; i < SKINS.length; i++) {
        const c = document.createElement('canvas');
        c.width  = birdImg.naturalWidth;
        c.height = birdImg.naturalHeight;
        const g = c.getContext('2d');
        g.drawImage(birdImg, 0, 0);
        try {
            const data = g.getImageData(0, 0, c.width, c.height);
            const px   = data.data;
            for (let k = 0; k < px.length; k += 4) {
                if (px[k + 3] === 0) continue;
                const o = SKINS[i].fn(px[k], px[k + 1], px[k + 2]);
                px[k] = o[0]; px[k + 1] = o[1]; px[k + 2] = o[2];
            }
            g.putImageData(data, 0, 0);
            skinSprites[i] = c;
        } catch (e) {
            skinSprites[i] = birdImg;
        }
    }
}

birdImg.addEventListener('load', buildSkins);

function spriteReady() { return birdImg.complete && birdImg.naturalWidth > 0; }
function sprite()      { return skinSprites[skinIndex] || birdImg; }

const SCENES = [
    { top: [255, 255, 255], bottom: [232, 238, 246], pipe: [192, 192, 192], cap: [160, 160, 160], ground: [208, 208, 208], line: [160, 160, 160], grid: [0, 0, 0, 0.05],       body: [255, 236, 170], night: 0 },
    { top: [255, 171, 120], bottom: [255, 226, 196], pipe: [150, 112, 120], cap: [118, 84, 96],   ground: [190, 158, 140], line: [118, 84, 96],   grid: [255, 255, 255, 0.12], body: [255, 120, 70],  night: 0 },
    { top: [10, 16, 40],    bottom: [32, 48, 96],    pipe: [58, 74, 122],   cap: [43, 56, 95],   ground: [26, 35, 66],    line: [74, 92, 150],   grid: [255, 255, 255, 0.05], body: [235, 238, 255], night: 1 },
    { top: [196, 236, 214], bottom: [244, 255, 248], pipe: [127, 184, 154], cap: [95, 154, 124], ground: [166, 211, 187], line: [95, 154, 124],  grid: [0, 0, 0, 0.05],       body: [255, 244, 190], night: 0 },
];

const SCENE_NAMES = ['Day', 'Dusk', 'Night', 'Dawn'];

const look = {};
for (const k in SCENES[0]) look[k] = Array.isArray(SCENES[0][k]) ? SCENES[0][k].slice() : SCENES[0][k];

function rgb(a)  { return 'rgb(' + Math.round(a[0]) + ',' + Math.round(a[1]) + ',' + Math.round(a[2]) + ')'; }
function rgba(a) { return 'rgba(' + Math.round(a[0]) + ',' + Math.round(a[1]) + ',' + Math.round(a[2]) + ',' + a[3] + ')'; }

function ink()    { return look.night > 0.5 ? '#ffffff' : '#000000'; }
function invInk() { return look.night > 0.5 ? '#000000' : '#ffffff'; }

const CFG = {
    gravity:      0.42,
    flapForce:   -7.8,
    pipeWidth:    64,
    pipeSpeed:    2.8,
    pipeInterval: 88,
    groundH:      56,
    birdSize:     38,
};

const SPACING = CFG.pipeSpeed * CFG.pipeInterval;
const ITEM_R  = 15;
const STEP    = 1000 / 60;

function pipeGap() { return Math.max(140, H * 0.22); }
function gapNow()  { return Math.max(Math.max(118, H * 0.17), pipeGap() - Math.min(score * 1.4, 44)); }
function speedNow() { return CFG.pipeSpeed + Math.min(score * 0.05, 2); }
function hitR()    { return CFG.birdSize / 2 - 5; }

let bird, pipes, items, popups, bursts, score, best, animId;
let slowFrames, invuln, sinceSpawn, resumeGrace, newBest, unlockedNow;
let lastTime = 0, acc = 0, now = 0;

best = parseInt(load('flappy-best'), 10) || 0;
let skinIndex = parseInt(load('flappy-skin'), 10) || 0;
if (skinIndex < 0 || skinIndex >= SKINS.length || SKINS[skinIndex].at > best) skinIndex = 0;

newBest     = false;
unlockedNow = [];

function initBird() {
    bird = { x: W * 0.28, y: H * 0.46, vy: 0, rot: 0, shield: false };
}

function resetGame() {
    initBird();
    pipes       = [];
    items       = [];
    popups      = [];
    bursts      = [];
    shards      = [];
    cracks      = [];
    score       = 0;
    slowFrames  = 0;
    invuln      = 0;
    sinceSpawn  = 0;
    resumeGrace = 0;
    scoreChip.textContent = '0';
}

function spawnPipe() {
    const gap    = gapNow();
    const usable = H - CFG.groundH - 60;
    const topH   = 40 + Math.random() * (usable - gap - 40);
    const p      = { x: W + CFG.pipeWidth, topH, gap, scored: false };
    pipes.push(p);
    if (score >= 3 && items.length === 0 && Math.random() < 0.22) {
        const type = bird.shield || Math.random() > 0.55 ? 'slow' : 'shield';
        items.push({
            x: p.x + CFG.pipeWidth / 2,
            y: topH + gap * (0.35 + Math.random() * 0.3),
            type,
            taken: false,
        });
    }
}

function popup(text, size, dy) {
    popups.push({ text, size: size || 18, x: bird.x, y: bird.y - 30 - (dy || 0), life: 1 });
}

function burst(x, y) {
    bursts.push({ x, y, life: 1 });
}

function isMilestone(n) {
    return n === 10 || n === 25 || (n >= 50 && n % 25 === 0);
}

function addScore() {
    score++;
    scoreChip.textContent = score;
    playScore();
    buzz(12);
    if (isMilestone(score)) {
        scoreChip.classList.remove('pulse');
        void scoreChip.offsetWidth;
        scoreChip.classList.add('pulse');
        playSound('score.mp3', 1.6);
        popup(score + '!', 28);
        burst(bird.x, bird.y);
        buzz([20, 30, 20]);
    }
    if (score % 10 === 0) {
        popup(SCENE_NAMES[(score / 10) % SCENES.length], 20, 34);
    }
    for (const s of SKINS) {
        if (s.at > 0 && s.at === score && best < s.at) popup('New skin: ' + s.name, 18, 64);
    }
}

function drawSky() {
    const n = look.night;
    if (n > 0.02) {
        ctx.fillStyle = '#ffffff';
        for (const s of stars) {
            ctx.globalAlpha = n * (0.35 + 0.65 * Math.abs(Math.sin(now / 700 + s.p)));
            ctx.fillRect(s.x, s.y, s.r, s.r);
        }
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle   = rgb(look.body);
    ctx.beginPath();
    ctx.arc(W * 0.68, H * 0.18, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = (1 - n) * 0.85;
    ctx.fillStyle   = '#ffffff';
    for (const c of clouds) {
        const parts = [[0, 0, 18], [20, -8, 22], [44, 0, 18]];
        for (const p of parts) {
            ctx.beginPath();
            ctx.arc(c.x + p[0] * c.s, c.y + p[1] * c.s, p[2] * c.s, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.fillRect(c.x, c.y - 4 * c.s, 44 * c.s, 22 * c.s);
    }
    ctx.globalAlpha = 1;
}

function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(look.top));
    g.addColorStop(1, rgb(look.bottom));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    drawSky();
    ctx.strokeStyle = rgba(look.grid);
    ctx.lineWidth = 1;
    for (let y = 0; y < H; y += 44) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
}

function drawPipe(p) {
    const pw      = CFG.pipeWidth;
    const bottomY = p.topH + p.gap;

    ctx.fillStyle = rgb(look.pipe);
    ctx.fillRect(p.x, 0, pw, p.topH);
    ctx.fillRect(p.x, bottomY, pw, H - bottomY - CFG.groundH);

    ctx.fillStyle = rgb(look.cap);
    ctx.fillRect(p.x - 5, p.topH - 14, pw + 10, 14);
    ctx.fillRect(p.x - 5, bottomY, pw + 10, 14);
}

function drawItem(it) {
    const y = it.y + Math.sin(now / 300 + it.x * 0.05) * 3;
    ctx.save();
    ctx.translate(it.x, y);
    ctx.fillStyle = ink();
    ctx.beginPath();
    ctx.arc(0, 0, ITEM_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = invInk();
    ctx.beginPath();
    if (it.type === 'shield') {
        ctx.moveTo(0, -8); ctx.lineTo(7, -4); ctx.lineTo(5, 4); ctx.lineTo(0, 9); ctx.lineTo(-5, 4); ctx.lineTo(-7, -4);
    } else {
        ctx.moveTo(-6, -8); ctx.lineTo(6, -8); ctx.lineTo(0, 0);
        ctx.moveTo(0, 0); ctx.lineTo(6, 8); ctx.lineTo(-6, 8);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawGround() {
    ctx.fillStyle = rgb(look.ground);
    ctx.fillRect(0, H - CFG.groundH, W, CFG.groundH);
    ctx.fillStyle = rgb(look.line);
    ctx.fillRect(0, H - CFG.groundH, W, 2);
}

function drawBird() {
    const s = CFG.birdSize;
    if (invuln > 0 && Math.floor(invuln / 4) % 2 === 1) return;
    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(bird.rot);
    if (spriteReady()) {
        ctx.drawImage(sprite(), -s / 2, -s / 2, s, s);
    } else {
        ctx.fillStyle = ink();
        ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (bird.shield) {
        ctx.save();
        ctx.strokeStyle = 'rgba(70,150,255,' + (0.6 + 0.3 * Math.sin(now / 150)) + ')';
        ctx.lineWidth   = 3;
        ctx.beginPath();
        ctx.arc(bird.x, bird.y, s / 2 + 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }
}

function drawEffects() {
    for (const b of bursts) {
        ctx.save();
        ctx.globalAlpha = b.life;
        ctx.strokeStyle = ink();
        ctx.lineWidth   = 3;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 12 + (1 - b.life) * 60, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }
    for (const p of popups) {
        ctx.save();
        ctx.globalAlpha  = Math.min(1, p.life * 2);
        ctx.font         = 'bold ' + p.size + 'px SanzuFont, "Comic Sans MS", cursive';
        ctx.textAlign    = 'center';
        ctx.lineWidth    = 4;
        ctx.strokeStyle  = invInk();
        ctx.fillStyle    = ink();
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
    }
}

function drawHud() {
    if (slowFrames > 0) {
        const w = 80;
        ctx.fillStyle = ink();
        ctx.globalAlpha = 0.3;
        ctx.fillRect(W / 2 - w / 2, 18, w, 6);
        ctx.globalAlpha = 1;
        ctx.fillRect(W / 2 - w / 2, 18, w * slowFrames / 300, 6);
    }
}

let shards     = [];
let cracks     = [];
let crashFrame = 0;

function makeCracks(x, y) {
    cracks = [];
    const n   = 11 + Math.floor(Math.random() * 4);
    const max = Math.min(W, H) * 0.3;
    for (let i = 0; i < n; i++) {
        let a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const len = 80 + Math.random() * max;
        const pts = [[x, y]];
        let d = 0;
        while (d < len) {
            d += 10 + Math.random() * 18;
            a += (Math.random() - 0.5) * 0.4;
            pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d]);
        }
        cracks.push(pts);
    }
}

function drawCracks() {
    if (!cracks.length) return;
    const reveal = Math.min(1, crashFrame / 7);
    const fade   = Math.min(1, Math.max(0, (80 - crashFrame) / 25));
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.lineJoin = 'round';
    for (const pass of [0, 1]) {
        ctx.strokeStyle = pass === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(40,40,40,0.75)';
        ctx.lineWidth   = pass === 0 ? 2.4 : 1;
        const off       = pass === 0 ? 1 : 0;
        for (const pts of cracks) {
            const last = Math.ceil((pts.length - 1) * reveal);
            ctx.beginPath();
            ctx.moveTo(pts[0][0] + off, pts[0][1] + off);
            for (let k = 1; k <= last; k++) ctx.lineTo(pts[k][0] + off, pts[k][1] + off);
            ctx.stroke();
        }
        if (reveal >= 1) {
            for (const m of [2, 4, 7]) {
                for (let i = 0; i < cracks.length; i++) {
                    const c1 = cracks[i][m];
                    const c2 = cracks[(i + 1) % cracks.length][m];
                    if (!c1 || !c2 || (i * 7 + m) % 3 === 0) continue;
                    ctx.beginPath();
                    ctx.moveTo(c1[0] + off, c1[1] + off);
                    ctx.lineTo(c2[0] + off, c2[1] + off);
                    ctx.stroke();
                }
            }
        }
    }
    ctx.restore();
}

function shatter() {
    const s    = CFG.birdSize;
    const n    = 6;
    const step = s / n;
    const pts  = [];
    for (let j = 0; j <= n; j++) {
        pts[j] = [];
        for (let i = 0; i <= n; i++) {
            const edge = i === 0 || j === 0 || i === n || j === n;
            const jx   = edge ? 0 : (Math.random() - 0.5) * step * 0.8;
            const jy   = edge ? 0 : (Math.random() - 0.5) * step * 0.8;
            pts[j][i]  = [-s / 2 + i * step + jx, -s / 2 + j * step + jy];
        }
    }
    const cos = Math.cos(bird.rot);
    const sin = Math.sin(bird.rot);
    shards = [];
    for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
            const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i];
            const tris = Math.random() < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]];
            for (const tri of tris) {
                const cx    = (tri[0][0] + tri[1][0] + tri[2][0]) / 3;
                const cy    = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
                const wx    = cx * cos - cy * sin;
                const wy    = cx * sin + cy * cos;
                const len   = Math.hypot(wx, wy) || 1;
                const speed = 1 + Math.random() * 5;
                shards.push({
                    tri, cx, cy,
                    x:    bird.x + wx,
                    y:    bird.y + wy,
                    vx:   wx / len * speed - CFG.pipeSpeed * 0.6 + (Math.random() - 0.5) * 1.5,
                    vy:   wy / len * speed - 1.5 - Math.random() * 3.5,
                    rot:  bird.rot,
                    spin: (Math.random() - 0.5) * 0.45,
                    life: 1,
                });
            }
        }
    }
    crashFrame = 0;
    makeCracks(bird.x, bird.y);
}

function updateShards() {
    const floorY = H - CFG.groundH;
    for (const sh of shards) {
        sh.x   += sh.vx;
        sh.y   += sh.vy;
        sh.vy  += CFG.gravity * 0.8;
        sh.rot += sh.spin;
        sh.life = Math.max(0, sh.life - 0.011);
        if (sh.y > floorY) {
            sh.y     = floorY;
            sh.vy    = -Math.abs(sh.vy) * 0.35;
            sh.vx   *= 0.7;
            sh.spin *= 0.6;
        }
    }
}

function drawShards() {
    const s = CFG.birdSize;
    const img = sprite();
    for (const sh of shards) {
        ctx.save();
        ctx.translate(sh.x, sh.y);
        ctx.rotate(sh.rot);
        ctx.globalAlpha = Math.min(1, sh.life * 2.5);
        ctx.beginPath();
        sh.tri.forEach((p, k) => {
            const px = p[0] - sh.cx, py = p[1] - sh.cy;
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.save();
        ctx.clip();
        if (spriteReady()) {
            ctx.drawImage(img, -s / 2 - sh.cx, -s / 2 - sh.cy, s, s);
        } else {
            ctx.fillStyle = ink();
            ctx.fillRect(-s, -s, s * 2, s * 2);
        }
        ctx.fillStyle = 'rgba(255,255,255,' + (0.12 + 0.3 * Math.abs(Math.sin(sh.rot * 2))) + ')';
        ctx.fillRect(-s, -s, s * 2, s * 2);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.95)';
        ctx.lineWidth   = 1.2;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth   = 0.5;
        ctx.stroke();
        ctx.restore();
    }
}

function hitTest(ignorePipes) {
    const r = hitR();
    if (bird.y + r >= H - CFG.groundH) return 'ground';
    if (bird.y - r <= 0) return 'ceiling';
    if (ignorePipes) return false;
    for (const p of pipes) {
        if (
            bird.x + r > p.x &&
            bird.x - r < p.x + CFG.pipeWidth &&
            (bird.y - r < p.topH || bird.y + r > p.topH + p.gap)
        ) return 'pipe';
    }
    return false;
}

function collectItems() {
    for (const it of items) {
        if (it.taken || Math.hypot(it.x - bird.x, it.y - bird.y) >= ITEM_R + hitR()) continue;
        it.taken = true;
        if (it.type === 'shield') {
            bird.shield = true;
            popup('Shield');
        } else {
            slowFrames = 300;
            popup('Slow');
        }
        playSound('score.mp3', 1.3);
        burst(it.x, it.y);
        buzz(20);
    }
}

function flap() {
    if (state === 'dead' || state === 'paused') return;
    if (state === 'idle') { startGame(); return; }
    bird.vy = CFG.flapForce;
    playFlap();
}

function skinLabel() { return 'Skin: ' + SKINS[skinIndex].name; }

function unlockedSkins() {
    const list = [];
    SKINS.forEach((s, i) => { if (s.at <= best) list.push(i); });
    return list;
}

function skinBlock() {
    const next = SKINS.find(s => s.at > best);
    return (unlockedSkins().length > 1 ? '<button id="skin-btn" class="alt-btn">' + skinLabel() + '</button>' : '') +
           (next ? '<p class="hint">Next skin at ' + next.at + '</p>' : '');
}

function cycleSkin() {
    const ok = unlockedSkins();
    if (ok.length < 2) return;
    skinIndex = ok[(ok.indexOf(skinIndex) + 1) % ok.length];
    store('flappy-skin', skinIndex);
    const btn = document.getElementById('skin-btn');
    if (btn) btn.textContent = skinLabel();
}

const GH_LINK = '<a class="gh-link" href="https://github.com/heysanzu" target="_blank" rel="noopener">GitHub ↗</a>';

function canShare() { return !!(navigator.share || navigator.clipboard); }

function shareScore() {
    const text = 'I scored ' + score + ' in Flappy! Can you beat it?';
    const url  = location.href;
    if (navigator.share) {
        navigator.share({ title: 'Flappy', text, url }).catch(() => {});
        return;
    }
    const btn = document.getElementById('share-btn');
    navigator.clipboard.writeText(text + ' ' + url).then(() => {
        if (!btn) return;
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = 'Share score'; }, 1500);
    }).catch(() => {});
}

function panel(kind) {
    if (kind === 'pause') {
        return '<h1>Paused</h1>' +
               '<p class="hint">Score &nbsp; ' + score + '</p>' +
               '<button id="resume-btn" class="main-btn">Resume</button>';
    }
    if (kind === 'over') {
        return '<h1>Flappy</h1>' +
               '<p class="gameover-score">Score &nbsp; ' + score + '</p>' +
               (best > 0 ? '<p class="gameover-best' + (newBest ? ' new-best' : '') + '">' + (newBest ? 'New best' : 'Best') + ' &nbsp; ' + best + '</p>' : '') +
               (unlockedNow.length ? '<p class="hint">Unlocked: ' + unlockedNow.map(s => s.name).join(', ') + '</p>' : '') +
               '<button id="start-btn">Play again</button>' +
               (score > 0 && canShare() ? '<button id="share-btn" class="alt-btn">Share score</button>' : '') +
               skinBlock() + GH_LINK;
    }
    return '<h1>Flappy</h1>' +
           '<p class="hint">Tap or Press 👆 to flap</p>' +
           '<p class="hint">Don\'t hit anything</p>' +
           (best > 0 ? '<p class="gameover-best">Best &nbsp; ' + best + '</p>' : '') +
           '<button id="start-btn">Start</button>' +
           skinBlock() + GH_LINK;
}

function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    bgm.pause();
    pauseBtn.classList.add('hidden');
    uiEl.innerHTML = panel('pause');
    showUI();
}

function resumeGame() {
    if (state !== 'paused') return;
    hideUI();
    pauseBtn.classList.remove('hidden');
    state       = 'playing';
    acc         = 0;
    resumeGrace = 40;
    startBgm();
}

function onDead() {
    state       = 'dead';
    gameStarted = false;
    const prev  = best;
    newBest     = score > best;
    if (newBest) {
        best = score;
        store('flappy-best', best);
    }
    unlockedNow = SKINS.filter(s => s.at > prev && s.at <= best);
    if (unlockedNow.length) {
        skinIndex = SKINS.indexOf(unlockedNow[unlockedNow.length - 1]);
        store('flappy-skin', skinIndex);
    }
    slowFrames = 0;
    pauseBtn.classList.add('hidden');

    shatter();
    playDie();
    buzz([70, 30, 50]);

    setTimeout(() => {
        uiEl.innerHTML = panel('over');
        showUI();
        initBird();
        state = 'idle';
    }, 1300);
}

function updateFx() {
    for (const p of popups) { p.y -= 0.6; p.life -= 0.015; }
    popups = popups.filter(p => p.life > 0);
    for (const b of bursts) b.life -= 0.04;
    bursts = bursts.filter(b => b.life > 0);
}

function updateDead() {
    crashFrame++;
    updateShards();
    updateFx();
}

function updatePlay() {
    if (resumeGrace > 0) { resumeGrace--; return; }

    const k = slowFrames > 0 ? 0.55 : 1;
    if (slowFrames > 0) slowFrames--;
    if (invuln > 0) invuln--;
    const speed = speedNow() * k;

    sinceSpawn += speed;
    if (sinceSpawn >= SPACING) {
        sinceSpawn -= SPACING;
        spawnPipe();
    }

    for (const p of pipes) {
        p.x -= speed;
        if (!p.scored && p.x + CFG.pipeWidth < bird.x) {
            p.scored = true;
            addScore();
        }
    }
    for (const it of items) it.x -= speed;

    pipes = pipes.filter(p => p.x + CFG.pipeWidth > -10);
    items = items.filter(it => it.x > -30 && !it.taken);

    bird.vy  += CFG.gravity * k;
    bird.y   += bird.vy * k;
    bird.rot  = Math.min(Math.PI / 2, Math.max(-0.42, bird.rot + bird.vy * 0.04 * k));

    collectItems();

    const hit = hitTest(invuln > 0);
    if (hit) {
        if (bird.shield || invuln > 0) {
            if (hit === 'ground') {
                bird.y  = H - CFG.groundH - hitR();
                bird.vy = CFG.flapForce;
            } else if (hit === 'ceiling') {
                bird.y  = hitR() + 1;
                bird.vy = 1;
            }
            if (bird.shield) {
                bird.shield = false;
                invuln      = 70;
                popup('Shield broke');
                burst(bird.x, bird.y);
                buzz(40);
            }
        } else {
            onDead();
            return;
        }
    }

    updateFx();
}

function approachScene(dt) {
    const t = SCENES[state === 'idle' ? 0 : Math.floor(score / 10) % SCENES.length];
    const f = 1 - Math.exp(-dt / 500);
    for (const k in t) {
        if (Array.isArray(t[k])) {
            for (let i = 0; i < t[k].length; i++) look[k][i] += (t[k][i] - look[k][i]) * f;
        } else {
            look[k] += (t[k] - look[k]) * f;
        }
    }
}

function driftClouds(dt) {
    const v = state === 'playing' ? 28 : 10;
    for (const c of clouds) {
        c.x -= v * c.s * dt / 1000;
        if (c.x < -80 * c.s) {
            c.x = W + 20;
            c.y = 30 + Math.random() * H * 0.4;
        }
    }
}

function drawScene() {
    drawBackground();
    pipes.forEach(drawPipe);
    items.forEach(drawItem);
    drawGround();
}

function render(dt) {
    approachScene(dt);
    if (state !== 'paused') driftClouds(dt);

    if (state === 'idle') {
        drawBackground();
        drawGround();
        bird.y = H * 0.46 + Math.sin(now / 500) * 7;
        drawBird();
        return;
    }

    if (state === 'dead') {
        const amp = Math.max(0, 1 - crashFrame / 18) * 9;
        ctx.save();
        ctx.translate((Math.random() - 0.5) * amp * 2, (Math.random() - 0.5) * amp * 2);
        drawScene();
        drawCracks();
        drawShards();
        drawEffects();
        ctx.restore();
        return;
    }

    drawScene();
    drawBird();
    drawEffects();
    drawHud();
}

function loop(t) {
    animId = requestAnimationFrame(loop);

    const dt = Math.min(100, t - lastTime || 0);
    lastTime = t;
    now      = t;

    if (state === 'playing' || state === 'dead') {
        acc += dt;
        while (acc >= STEP) {
            acc -= STEP;
            if (state === 'dead') updateDead(); else updatePlay();
        }
    } else {
        acc = 0;
    }

    render(dt);
}

function startGame() {
    if (!gameStarted) startBgm();
    gameStarted = true;
    resetGame();
    hideUI();
    pauseBtn.classList.remove('hidden');
    acc   = 0;
    state = 'playing';
}

uiEl.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.id === 'start-btn') flap();
    else if (btn.id === 'resume-btn') resumeGame();
    else if (btn.id === 'skin-btn') cycleSkin();
    else if (btn.id === 'share-btn') shareScore();
});

pauseBtn.addEventListener('click', pauseGame);

document.addEventListener('keydown', e => {
    if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        flap();
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
        if (state === 'paused') resumeGame(); else pauseGame();
    }
});

document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
window.addEventListener('blur', pauseGame);

canvas.addEventListener('pointerdown', e => { e.preventDefault(); flap(); });

if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

resetGame();
state = 'idle';
uiEl.innerHTML = panel('idle');
animId = requestAnimationFrame(loop);
