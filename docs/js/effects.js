/**
 * 斗地主特效引擎（国风·墨金）
 * 在 #game-canvas 之上叠一层透明 overlay canvas，专门绘制出牌反馈动效：
 *   - 特殊牌型飘带（顺子/连对/三带一/三带二/飞机/四带二）
 *   - 炸弹冲击波 + 火星 + 朱砂"炸"印 + 震屏
 *   - 王炸：金光放射 + 多重冲击波 + 金尘风暴 + "王炸"印章 + 强震屏
 *
 * 设计要点：
 *   - 自带 requestAnimationFrame 循环，仅在有活动特效时运行，空闲自动停（省电）。
 *   - 与游戏的按需重绘（CardUI.render）完全解耦：特效画在独立画布上，不会被擦除，
 *     也不触碰任何游戏逻辑。
 *   - 配色/字体贴合国风主题：象牙金渐变字 + 朱砂印章 + 翡翠绿点缀，杜绝卡通感。
 */
const Effects = (function () {
    'use strict';

    /* ---------- 调色板 ---------- */
    const GOLD  = ['#fff3c4', '#f3d27a', '#e9c25e', '#caa036'];
    const EMBER = ['#ffe7b3', '#ffb36b', '#ff7a3c', '#e0532c'];
    const JADE  = ['#bff5d6', '#6ee7a8', '#34d07e', '#1fae63'];

    /* ---------- 运行时状态 ---------- */
    let host = null;        // #game-container（震屏作用于它）
    let fx = null;          // overlay canvas
    let ctx = null;
    let dpr = 1;
    let W = 0, H = 0;       // CSS 像素尺寸
    let raf = null;
    let last = 0;
    const items = [];       // 活动特效对象，元素需实现 tick(now) -> bool（true=存活）
    const particles = [];   // 粒子
    let shake = null;       // { mag, dur, start }
    let COMBO = null;       // 牌型 -> 表现配置（init 时按 GameRules.PAI_XING 构建）

    /* ====================================================================
     *  初始化 / 尺寸
     * ==================================================================== */
    function init(containerId) {
        host = document.getElementById(containerId || 'game-container');
        if (!host) return false;

        fx = document.createElement('canvas');
        fx.id = 'fx-canvas';
        fx.style.cssText =
            'position:absolute;left:0;top:0;width:100%;height:100%;' +
            'pointer-events:none;z-index:20;';
        host.appendChild(fx);
        ctx = fx.getContext('2d');

        resize();
        window.addEventListener('resize', resize);

        buildComboMap();
        return true;
    }

    function resize() {
        if (!fx || !host) return;
        dpr = window.devicePixelRatio || 1;
        W = host.clientWidth;
        H = host.clientHeight;
        fx.width = Math.round(W * dpr);
        fx.height = Math.round(H * dpr);
        fx.style.width = W + 'px';
        fx.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function buildComboMap() {
        const PX = (window.GameRules && GameRules.PAI_XING) || {};
        COMBO = {
            [PX.SHUN_ZI]:        { label: '顺 子',   sub: 'STRAIGHT', tier: 'light', colors: JADE },
            [PX.LIAN_DUI]:       { label: '连 对',   sub: 'PAIRS',    tier: 'light', colors: JADE },
            [PX.SAN_DAI_YI]:     { label: '三带一',  sub: 'TRIO + 1', tier: 'light', colors: GOLD },
            [PX.SAN_DAI_ER]:     { label: '三带二',  sub: 'TRIO + 2', tier: 'light', colors: GOLD },
            [PX.FEI_JI]:         { label: '飞 机',   sub: 'AIRPLANE', tier: 'big',   colors: GOLD, plane: true },
            [PX.FEI_JI_DAI_DAN]: { label: '飞机带单', sub: 'AIRPLANE', tier: 'big',   colors: GOLD, plane: true },
            [PX.FEI_JI_DAI_DUI]: { label: '飞机带对', sub: 'AIRPLANE', tier: 'big',   colors: GOLD, plane: true },
            [PX.SI_DAI_ER]:      { label: '四带二',  sub: 'QUAD + 2', tier: 'big',   colors: EMBER },
        };
    }

    /* ====================================================================
     *  主循环
     * ==================================================================== */
    function ensureRunning() {
        if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
    }

    function loop(now) {
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
        last = now;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        applyShake(now);

        // 特效对象（后加的画在上层）
        for (let i = 0; i < items.length; i++) {
            if (!items[i].tick(now)) { items.splice(i, 1); i--; }
        }

        // 粒子
        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            if (!updateParticle(p, dt)) { particles.splice(i, 1); i--; continue; }
            drawParticle(p);
        }

        if (!items.length && !particles.length && !shake) {
            // 空闲：收尾并停循环
            cancelAnimationFrame(raf);
            raf = null; last = 0;
            ctx.clearRect(0, 0, W, H);
            if (host) host.style.transform = '';
            return;
        }
        raf = requestAnimationFrame(loop);
    }

    /* ====================================================================
     *  震屏（作用于 game-container，base 画布与 overlay 一起抖）
     * ==================================================================== */
    function doShake(mag, dur) {
        shake = { mag, dur, start: performance.now() };
        ensureRunning();
    }

    function applyShake(now) {
        if (!shake) { if (host) host.style.transform = ''; return; }
        const p = (now - shake.start) / shake.dur;
        if (p >= 1) { shake = null; if (host) host.style.transform = ''; return; }
        const m = shake.mag * (1 - p);
        const dx = (Math.random() * 2 - 1) * m;
        const dy = (Math.random() * 2 - 1) * m;
        host.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    }

    /* ====================================================================
     *  缓动
     * ==================================================================== */
    const easeOutCubic = p => 1 - Math.pow(1 - p, 3);
    const easeInCubic = p => p * p * p;
    const easeInOutCubic = p => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
    function easeOutBack(p) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); }

    /* ====================================================================
     *  绘制工具
     * ==================================================================== */
    function roundRect(c, x, y, w, h, r) {
        c.beginPath();
        c.moveTo(x + r, y);
        c.arcTo(x + w, y, x + w, y + h, r);
        c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r);
        c.arcTo(x, y, x + w, y, r);
        c.closePath();
    }

    function hexA(hex, a) {
        const h = hex.replace('#', '');
        const r = parseInt(h.substr(0, 2), 16);
        const g = parseInt(h.substr(2, 2), 16);
        const b = parseInt(h.substr(4, 2), 16);
        return `rgba(${r},${g},${b},${a})`;
    }

    const pick = arr => arr[(Math.random() * arr.length) | 0];

    // 象牙→金→古铜 渐变描金字
    function goldText(text, x, y, size) {
        ctx.save();
        ctx.font = `900 ${size}px "PingFang SC","Microsoft YaHei",sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // 暗描边
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(2, size * 0.11);
        ctx.strokeStyle = 'rgba(38,20,4,0.92)';
        ctx.strokeText(text, x, y);
        // 金渐变填充
        const g = ctx.createLinearGradient(x, y - size * 0.62, x, y + size * 0.62);
        g.addColorStop(0, '#fff3c4');
        g.addColorStop(0.46, '#f3d27a');
        g.addColorStop(0.55, '#e6bd56');
        g.addColorStop(1, '#b8881f');
        ctx.shadowColor = 'rgba(247,223,150,0.55)';
        ctx.shadowBlur = size * 0.45;
        ctx.fillStyle = g;
        ctx.fillText(text, x, y);
        ctx.restore();
    }

    function smallCaps(text, x, y, size) {
        ctx.save();
        ctx.font = `600 ${size}px "PingFang SC","Microsoft YaHei",sans-serif`;
        ctx.fillStyle = 'rgba(247,223,150,0.78)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        try { ctx.letterSpacing = `${Math.round(size * 0.35)}px`; } catch (e) {}
        ctx.fillText(text, x, y);
        ctx.restore();
    }

    // 深色描金牌匾
    function drawPlate(cx, cy, w, h) {
        const x = cx - w / 2, y = cy - h / 2, r = 14;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 6;
        roundRect(ctx, x, y, w, h, r);
        const g = ctx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, 'rgba(20,72,44,0.95)');
        g.addColorStop(1, 'rgba(7,30,18,0.95)');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(232,192,60,0.92)';
        roundRect(ctx, x, y, w, h, r);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(247,223,150,0.38)';
        roundRect(ctx, x + 5, y + 5, w - 10, h - 10, r - 4);
        ctx.stroke();
        ctx.restore();
    }

    // 牌匾流光
    function drawShine(cx, cy, w, h, sp) {
        const x = cx - w / 2, y = cy - h / 2, r = 14;
        ctx.save();
        roundRect(ctx, x, y, w, h, r);
        ctx.clip();
        const sx = x - w * 0.3 + sp * (w * 1.6);
        ctx.transform(1, 0, -0.32, 1, 0, 0);
        const grad = ctx.createLinearGradient(sx - 36, 0, sx + 36, 0);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, 'rgba(255,250,224,0.30)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(sx - 40, y - 30, 80, h + 60);
        ctx.restore();
    }

    // 朱砂印章（"炸" / "王炸"）
    function drawSeal(cx, cy, size, text, rot) {
        const half = size / 2;
        ctx.save();
        ctx.translate(cx, cy);
        if (rot) ctx.rotate(rot);
        ctx.shadowColor = 'rgba(214,52,44,0.6)';
        ctx.shadowBlur = size * 0.45;
        roundRect(ctx, -half, -half, size, size, size * 0.16);
        const g = ctx.createLinearGradient(0, -half, 0, half);
        g.addColorStop(0, '#e2483a');
        g.addColorStop(1, '#9c1a11');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        // 描金双框
        ctx.lineWidth = size * 0.05;
        ctx.strokeStyle = '#f2d489';
        roundRect(ctx, -half, -half, size, size, size * 0.16);
        ctx.stroke();
        const ih = half - size * 0.11;
        ctx.lineWidth = size * 0.018;
        ctx.strokeStyle = 'rgba(255,240,200,0.7)';
        roundRect(ctx, -ih, -ih, ih * 2, ih * 2, size * 0.1);
        ctx.stroke();
        // 印文（书法体）
        const multi = text.length > 1;
        ctx.fillStyle = '#fdf1d4';
        ctx.font = `900 ${size * (multi ? 0.36 : 0.54)}px "STKaiti","KaiTi","PingFang SC","Microsoft YaHei",serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(60,8,4,0.5)';
        ctx.shadowBlur = size * 0.04;
        ctx.fillText(text, 0, size * 0.03);
        ctx.restore();
    }

    // 金色纸飞机
    function drawPlane(cx, cy, s, angle) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.shadowColor = 'rgba(247,223,150,0.6)';
        ctx.shadowBlur = s * 0.5;
        const g = ctx.createLinearGradient(-s, -s, s, s);
        g.addColorStop(0, '#fff3c4');
        g.addColorStop(0.5, '#e9c25e');
        g.addColorStop(1, '#b8881f');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(s, 0);
        ctx.lineTo(-s * 0.85, s * 0.6);
        ctx.lineTo(-s * 0.42, 0);
        ctx.lineTo(-s * 0.85, -s * 0.6);
        ctx.closePath();
        ctx.fill();
        // 中折线
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(120,80,12,0.6)';
        ctx.lineWidth = Math.max(1, s * 0.06);
        ctx.beginPath();
        ctx.moveTo(s, 0);
        ctx.lineTo(-s * 0.42, 0);
        ctx.stroke();
        ctx.restore();
    }

    /* ====================================================================
     *  粒子
     * ==================================================================== */
    function updateParticle(p, dt) {
        p.life -= dt;
        if (p.life <= 0) return false;
        p.vy += (p.g || 0) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= (p.drag || 1);
        p.vy *= (p.drag || 1);
        p.rot += (p.spin || 0) * dt;
        return true;
    }

    function drawParticle(p) {
        const lr = Math.max(0, p.life / p.maxLife);
        ctx.save();
        if (p.shape === 'spark') {
            ctx.globalAlpha = lr;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(1, p.size * 0.5);
            ctx.lineCap = 'round';
            const ang = Math.atan2(p.vy, p.vx);
            const len = Math.min(20, Math.hypot(p.vx, p.vy) * 0.03 + 4);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - Math.cos(ang) * len, p.y - Math.sin(ang) * len);
            ctx.stroke();
        } else if (p.shape === 'shard') {
            ctx.globalAlpha = lr;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size * 1.7);
        } else { // ember 发光球
            const a = lr;
            const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 2);
            g.addColorStop(0, hexA(p.color, 0.95 * a));
            g.addColorStop(0.5, hexA(p.color, 0.45 * a));
            g.addColorStop(1, hexA(p.color, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    function burst(cx, cy, count, o) {
        o = o || {};
        for (let i = 0; i < count; i++) {
            const a = (o.angle != null ? o.angle : Math.random() * Math.PI * 2)
                + (Math.random() - 0.5) * (o.spread != null ? o.spread : Math.PI * 2);
            const sp = (o.speed || 300) * (0.45 + Math.random() * 0.85);
            const life = (o.life || 0.9) * (0.7 + Math.random() * 0.6);
            particles.push({
                x: cx, y: cy,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp - (o.lift || 0),
                g: o.g != null ? o.g : 600,
                drag: o.drag || 0.985,
                life: life, maxLife: life,
                size: (o.size || 4) * (0.6 + Math.random() * 0.9),
                color: pick(o.colors || GOLD),
                shape: o.shape || 'ember',
                rot: Math.random() * 6.28,
                spin: (Math.random() - 0.5) * 9,
            });
        }
        ensureRunning();
    }

    /* ====================================================================
     *  特效对象工厂
     * ==================================================================== */
    function addShockwave(cx, cy, o) {
        const start = performance.now() + (o.delay || 0);
        const dur = o.dur || 520;
        items.push({
            tick(now) {
                if (now < start) return true;
                const p = (now - start) / dur;
                if (p >= 1) return false;
                const r = o.maxR * easeOutCubic(p);
                ctx.save();
                ctx.globalAlpha = (1 - p) * (o.alpha != null ? o.alpha : 0.9);
                ctx.lineWidth = (o.width || 5) * (1 - p * 0.6);
                ctx.strokeStyle = o.color || '#f7df96';
                ctx.shadowColor = o.color || '#f7df96';
                ctx.shadowBlur = 14;
                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
                return true;
            }
        });
        ensureRunning();
    }

    function addFlash(cx, cy, o) {
        const start = performance.now();
        const dur = o.dur || 340;
        const peak = o.peak || 0.6;
        items.push({
            tick(now) {
                const p = (now - start) / dur;
                if (p >= 1) return false;
                const a = (p < 0.28 ? p / 0.28 : 1 - (p - 0.28) / 0.72) * peak;
                const r = Math.max(W, H) * (0.32 + p * 0.5);
                const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
                g.addColorStop(0, `rgba(255,246,212,${a})`);
                g.addColorStop(0.5, `rgba(247,200,110,${a * 0.45})`);
                g.addColorStop(1, 'rgba(247,200,110,0)');
                ctx.save();
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, W, H);
                ctx.restore();
                return true;
            }
        });
        ensureRunning();
    }

    function addRays(cx, cy, o) {
        const start = performance.now();
        const dur = o.dur || 660;
        const n = o.n || 12;
        const rot0 = Math.random() * Math.PI;
        items.push({
            tick(now) {
                const p = (now - start) / dur;
                if (p >= 1) return false;
                const len = Math.max(W, H) * 0.72 * easeOutCubic(p);
                const a = (1 - p) * (o.alpha || 0.5);
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rot0 + p * 0.6);
                ctx.globalAlpha = a;
                ctx.fillStyle = o.color || '#f7df96';
                for (let i = 0; i < n; i++) {
                    ctx.rotate((Math.PI * 2) / n);
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.lineTo(len, -len * 0.028);
                    ctx.lineTo(len, len * 0.028);
                    ctx.closePath();
                    ctx.fill();
                }
                ctx.restore();
                return true;
            }
        });
        ensureRunning();
    }

    function addSeal(cx, cy, o) {
        const start = performance.now();
        const inDur = 240, hold = o.hold || 560, out = 320, total = inDur + hold + out;
        const size = o.size;
        const rot = o.rot != null ? o.rot : -0.05;
        items.push({
            tick(now) {
                const e = now - start;
                if (e >= total) return false;
                let scale, alpha;
                if (e < inDur) {                       // 印章砸落：由大缩到 1
                    const p = e / inDur;
                    scale = 1.85 - 0.85 * easeOutCubic(p);
                    alpha = Math.min(1, p * 2);
                } else if (e < inDur + hold) {          // 停留微脉冲
                    const p = (e - inDur) / hold;
                    scale = 1 + Math.sin(p * Math.PI) * 0.02;
                    alpha = 1;
                } else {                                // 淡出上浮
                    const p = (e - inDur - hold) / out;
                    scale = 1 + p * 0.18;
                    alpha = 1 - p;
                }
                ctx.save();
                ctx.globalAlpha = alpha;
                drawSeal(cx, cy, size * scale, o.text, rot);
                if (o.mult) goldText(o.mult + ' 翻倍', cx, cy + size * 0.66 * scale, size * 0.15);
                ctx.restore();
                return true;
            }
        });
        ensureRunning();
    }

    function addRibbon(cfg) {
        const start = performance.now();
        const big = cfg.tier === 'big';
        const plateW = Math.min(W * 0.8, big ? 330 : 264);
        const plateH = big ? 94 : 76;
        const cx = W / 2, cy = H * 0.40;
        const tIn = 260, tHold = big ? 700 : 520, tOut = 300, total = tIn + tHold + tOut;
        const lblSize = big ? Math.min(W * 0.115, 52) : Math.min(W * 0.095, 40);
        items.push({
            tick(now) {
                const e = now - start;
                if (e >= total) return false;
                let ox = 0, alpha = 1;
                if (e < tIn) {
                    const p = e / tIn;
                    ox = (-W * 0.75) * (1 - easeOutCubic(p));
                    alpha = Math.min(1, p * 1.4);
                } else if (e < tIn + tHold) {
                    ox = 0; alpha = 1;
                } else {
                    const p = (e - tIn - tHold) / tOut;
                    ox = (W * 0.75) * easeInCubic(p);
                    alpha = 1 - p;
                }
                const x = cx + ox;
                ctx.save();
                ctx.globalAlpha = alpha;
                drawPlate(x, cy, plateW, plateH);
                goldText(cfg.label, x, cy - (cfg.sub ? plateH * 0.08 : 0), lblSize);
                if (cfg.sub) {
                    ctx.globalAlpha = alpha * 0.85;
                    smallCaps(cfg.sub, x, cy + plateH * 0.30, Math.min(W * 0.03, 13));
                }
                if (e > tIn && e < tIn + tHold) {
                    ctx.globalAlpha = alpha;
                    drawShine(x, cy, plateW, plateH, (e - tIn) / tHold);
                }
                ctx.restore();
                return true;
            }
        });
        ensureRunning();
    }

    function addPlane() {
        const start = performance.now();
        const dur = 820;
        const y = H * 0.23;
        const fromX = -W * 0.15, toX = W * 1.15;
        items.push({
            tick(now) {
                const p = (now - start) / dur;
                if (p >= 1) return false;
                const x = fromX + (toX - fromX) * easeInOutCubic(p);
                if (Math.random() < 0.85) {
                    particles.push({
                        x: x - 22, y: y + (Math.random() * 2 - 1) * 7,
                        vx: -70, vy: (Math.random() * 2 - 1) * 24,
                        g: 30, drag: 0.96, life: 0.5, maxLife: 0.5,
                        size: 3, color: pick(GOLD), shape: 'ember', rot: 0, spin: 0,
                    });
                }
                drawPlane(x, y, Math.min(W * 0.05, 26), 0.06);
                return true;
            }
        });
        ensureRunning();
    }

    /* ====================================================================
     *  对外 API
     * ==================================================================== */

    // 特殊牌型飘带反馈
    function combo(xing) {
        if (!COMBO) buildComboMap();
        const cfg = COMBO[xing];
        if (!cfg || W === 0) return;
        addRibbon(cfg);
        const cx = W / 2, cy = H * 0.40;
        const big = cfg.tier === 'big';
        if (cfg.plane) addPlane();
        burst(cx, cy + 8, big ? 22 : 12, {
            colors: cfg.colors, speed: big ? 360 : 240, g: 360,
            life: 0.8, size: big ? 4 : 3, shape: 'ember', drag: 0.96,
        });
        if (big && !cfg.plane) {   // 四带二：金箔碎片
            burst(cx, cy, 10, { colors: GOLD, speed: 300, g: 140, life: 0.7, size: 4, shape: 'shard', drag: 0.92 });
        }
    }

    // 炸弹
    function bomb() {
        if (W === 0) return;
        const cx = W / 2, cy = H * 0.46;
        const R = Math.min(W, H);
        addShockwave(cx, cy, { maxR: R * 0.55, color: '#ffb36b', width: 6, dur: 520 });
        addShockwave(cx, cy, { maxR: R * 0.40, color: '#f7df96', width: 3, dur: 600, delay: 60, alpha: 0.8 });
        burst(cx, cy, 46, { colors: EMBER, speed: 520, g: 760, life: 0.95, size: 5, shape: 'ember' });
        burst(cx, cy, 18, { colors: GOLD, speed: 640, g: 320, life: 0.7, size: 3, shape: 'spark', drag: 0.92 });
        addSeal(cx, cy, { text: '炸', size: R * 0.34, mult: '×2', rot: -0.06 });
        doShake(14, 460);
    }

    // 王炸：压轴特效
    function rocket() {
        if (W === 0) return;
        const cx = W / 2, cy = H * 0.45;
        const R = Math.min(W, H);
        addFlash(cx, cy, { peak: 0.65, dur: 360 });
        addRays(cx, cy, { n: 14, alpha: 0.5, dur: 720 });
        addShockwave(cx, cy, { maxR: R * 0.7, color: '#fff3c4', width: 7, dur: 560 });
        addShockwave(cx, cy, { maxR: R * 0.55, color: '#f7df96', width: 4, dur: 640, delay: 70 });
        addShockwave(cx, cy, { maxR: R * 0.4, color: '#ffd27a', width: 2.5, dur: 700, delay: 150, alpha: 0.7 });
        burst(cx, cy, 90, { colors: GOLD, speed: 640, g: 520, life: 1.15, size: 5, shape: 'ember' });
        burst(cx, cy, 30, { colors: GOLD, speed: 780, g: 180, life: 0.9, size: 3.5, shape: 'spark', drag: 0.93 });
        burst(cx, cy, 20, { colors: ['#fffbe6', '#fff3c4'], speed: 160, g: -40, life: 1.5, size: 4, shape: 'ember', drag: 0.99 });
        addSeal(cx, cy, { text: '王炸', size: R * 0.42, mult: '×2', hold: 640, rot: -0.04 });
        doShake(22, 620);
    }

    function clear() {
        items.length = 0;
        particles.length = 0;
        shake = null;
        if (raf) { cancelAnimationFrame(raf); raf = null; }
        last = 0;
        if (ctx) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); }
        if (host) host.style.transform = '';
    }

    return { init, resize, combo, bomb, rocket, clear };
})();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = Effects;
}
