/**
 * 斗地主UI渲染模块
 * 负责卡牌绘制、动画效果、界面更新
 */

const CardUI = (function() {
    'use strict';

    const { PAI_ZHI, HUA_SE, getPaiMian, getHuaSeFuHao, shiHongSe, paiXu } = GameRules;

    let canvas = null;
    let ctx = null;
    let currentTheme = 'guofeng';
    let dealRAF = null;     // 发牌动画的 requestAnimationFrame 句柄

    // 卡牌尺寸配置
    let cardWidth = 60;
    let cardHeight = 84;
    let cardGap = 20;

    // 颜色配置
    const themes = {
        guofeng: {
            bg: 'radial-gradient(ellipse at 50% 32%, #26cc6e 0%, #1aaa56 44%, #092a18 100%)',
            tableBg: '#1a9850',
            tableBorder: '#e8c040',
            cardBg: '#fffcf8',
            cardBorder: '#e8c040',
            cardShadow: 'rgba(0,0,0,0.55)',
            textColor: '#2a1808',
            redColor: '#e01818',
            blackColor: '#181818',
            accent: '#e8c040'
        },
        cartoon: {
            bg: 'linear-gradient(135deg, #87ceeb 0%, #98d8c8 50%, #7fcdcd 100%)',
            tableBg: '#98d8c8',
            tableBorder: '#5dade2',
            cardBg: '#ffffff',
            cardBorder: '#3498db',
            cardShadow: 'rgba(0,0,0,0.3)',
            textColor: '#2c3e50',
            redColor: '#e74c3c',
            blackColor: '#2c3e50',
            accent: '#3498db'
        }
    };

    /**
     * 初始化Canvas
     */
    function init(containerId) {
        const container = document.getElementById(containerId);
        if (!container) {
            console.error('找不到容器元素');
            return false;
        }

        canvas = document.createElement('canvas');
        canvas.id = 'game-canvas';
        container.appendChild(canvas);
        ctx = canvas.getContext('2d');

        resize();
        window.addEventListener('resize', resize);

        return true;
    }

    /**
     * 调整画布大小
     */
    function resize() {
        const container = canvas.parentElement;
        const dpr = window.devicePixelRatio || 1;
        
        canvas.width = container.clientWidth * dpr;
        canvas.height = container.clientHeight * dpr;
        canvas.style.width = container.clientWidth + 'px';
        canvas.style.height = container.clientHeight + 'px';
        
        ctx.scale(dpr, dpr);

        // 根据屏幕大小调整卡牌尺寸
        const screenWidth = container.clientWidth;
        if (screenWidth < 400) {
            cardWidth = 45;
            cardHeight = 63;
            cardGap = 15;
        } else if (screenWidth < 600) {
            cardWidth = 55;
            cardHeight = 77;
            cardGap = 18;
        } else {
            cardWidth = 65;
            cardHeight = 91;
            cardGap = 22;
        }
    }

    /**
     * 设置主题
     */
    function setTheme(theme) {
        currentTheme = theme;
        document.body.dataset.theme = theme;
    }

    /**
     * 获取当前主题配置
     */
    function getThemeConfig() {
        return themes[currentTheme] || themes.guofeng;
    }

    /**
     * 绘制单张卡牌
     */
    function drawCard(x, y, pai, options = {}) {
        const {
            selected = false,
            faceDown = false,
            scale = 1,
            highlight = false
        } = options;

        const theme = getThemeConfig();
        const w = cardWidth * scale;
        const h = cardHeight * scale;
        const drawY = selected ? y - 20 : y;
        const r = 7 * scale;

        ctx.save();

        // 落地阴影
        ctx.shadowColor = 'rgba(0,0,0,0.42)';
        ctx.shadowBlur = 8 * scale;
        ctx.shadowOffsetX = 1.5 * scale;
        ctx.shadowOffsetY = 4 * scale;

        if (faceDown) {
            // ===== 背面：翠绿描金 =====
            roundRect(ctx, x, drawY, w, h, r);
            const backGrad = ctx.createLinearGradient(x, drawY, x, drawY + h);
            backGrad.addColorStop(0, '#28aa62');
            backGrad.addColorStop(0.5, '#1a8a4c');
            backGrad.addColorStop(1, '#0e4828');
            ctx.fillStyle = backGrad;
            ctx.fill();

            ctx.shadowColor = 'transparent';
            // 金色外框
            roundRect(ctx, x, drawY, w, h, r);
            ctx.lineWidth = 2 * scale;
            ctx.strokeStyle = '#e8c040';
            ctx.stroke();
            // 内描金框
            ctx.strokeStyle = 'rgba(235,200,65,0.60)';
            ctx.lineWidth = 1 * scale;
            roundRect(ctx, x + 5 * scale, drawY + 5 * scale, w - 10 * scale, h - 10 * scale, 4 * scale);
            ctx.stroke();
            // 外层大菱形
            const mx = x + w / 2, my = drawY + h / 2;
            ctx.strokeStyle = 'rgba(235,200,65,0.80)';
            ctx.lineWidth = 1.2 * scale;
            ctx.beginPath();
            ctx.moveTo(mx, my - 13 * scale);
            ctx.lineTo(mx + 9 * scale, my);
            ctx.lineTo(mx, my + 13 * scale);
            ctx.lineTo(mx - 9 * scale, my);
            ctx.closePath();
            ctx.stroke();
            // 内层小菱形
            ctx.strokeStyle = 'rgba(235,200,65,0.55)';
            ctx.lineWidth = 0.8 * scale;
            ctx.beginPath();
            ctx.moveTo(mx, my - 6 * scale);
            ctx.lineTo(mx + 4.5 * scale, my);
            ctx.lineTo(mx, my + 6 * scale);
            ctx.lineTo(mx - 4.5 * scale, my);
            ctx.closePath();
            ctx.stroke();
            ctx.restore();
            return;
        }

        // ===== 正面：象牙白渐变 =====
        roundRect(ctx, x, drawY, w, h, r);
        const faceGrad = ctx.createLinearGradient(x, drawY, x, drawY + h);
        faceGrad.addColorStop(0, '#ffffff');
        faceGrad.addColorStop(1, theme.cardBg);
        ctx.fillStyle = faceGrad;
        ctx.fill();

        ctx.shadowColor = 'transparent';
        // 边框
        roundRect(ctx, x, drawY, w, h, r);
        ctx.strokeStyle = highlight ? theme.accent : 'rgba(176,146,58,0.55)';
        ctx.lineWidth = highlight ? 3 * scale : 1.2 * scale;
        ctx.stroke();

        const isRed = shiHongSe(pai.hua);
        const color = isRed ? theme.redColor : theme.blackColor;
        const paiMian = getPaiMian(pai.zhi);
        const isJoker = pai.zhi >= PAI_ZHI.XIAO_WANG;

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';

        if (isJoker) {
            // ===== 大小王：用清晰的"大王/小王"中文 + 红黑配色，一眼能分清 =====
            const daWang = pai.zhi === PAI_ZHI.DA_WANG;
            const jokerColor = daWang ? '#d6342c' : '#1f1f1f';   // 大王=红，小王=黑
            const cornerFont = `bold ${11 * scale}px "PingFang SC","Microsoft YaHei",sans-serif`;

            // 左上角竖排"大/王"或"小/王"
            ctx.fillStyle = jokerColor;
            ctx.font = cornerFont;
            ctx.fillText(daWang ? '大' : '小', x + 4 * scale, drawY + 4 * scale);
            ctx.fillText('王', x + 4 * scale, drawY + 15 * scale);

            // 中心大号"王"，红/黑直接区分大小王
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `900 ${28 * scale}px "PingFang SC","Microsoft YaHei",sans-serif`;
            ctx.fillText('王', x + w / 2, drawY + h / 2 + 2 * scale);

            // 右下角镜像"大/王"/"小/王"
            ctx.save();
            ctx.translate(x + w - 4 * scale, drawY + h - 4 * scale);
            ctx.rotate(Math.PI);
            ctx.fillStyle = jokerColor;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.font = cornerFont;
            ctx.fillText(daWang ? '大' : '小', 0, 0);
            ctx.fillText('王', 0, 11 * scale);
            ctx.restore();
        } else {
            // 左上角点数
            ctx.fillStyle = color;
            ctx.font = `bold ${17 * scale}px Georgia, "Times New Roman", serif`;
            ctx.fillText(paiMian, x + 5 * scale, drawY + 4 * scale);
            ctx.font = `${12 * scale}px Arial`;
            ctx.fillText(getHuaSeFuHao(pai.hua), x + 5.5 * scale, drawY + 22 * scale);

            // 中心花色
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `${30 * scale}px Arial`;
            ctx.fillStyle = color;
            ctx.fillText(getHuaSeFuHao(pai.hua), x + w / 2, drawY + h / 2);

            // 右下角镜像点数（经典扑克观感）
            ctx.save();
            ctx.translate(x + w - 5 * scale, drawY + h - 4 * scale);
            ctx.rotate(Math.PI);
            ctx.fillStyle = color;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.font = `bold ${17 * scale}px Georgia, "Times New Roman", serif`;
            ctx.fillText(paiMian, 0, 0);
            ctx.font = `${12 * scale}px Arial`;
            ctx.fillText(getHuaSeFuHao(pai.hua), 0.5 * scale, 18 * scale);
            ctx.restore();
        }

        ctx.restore();
    }

    /**
     * 绘制圆角矩形
     */
    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }

    /**
     * 绘制手牌（底部玩家）
     */
    function drawPlayerCards(paiList, selectedIds = []) {
        if (!paiList || paiList.length === 0) return;

        const container = canvas.parentElement;
        const s = 1.18;
        const pw = cardWidth * s;
        const ph = cardHeight * s;
        const maxGap = cardGap * 1.28;
        const gap = Math.min(maxGap, (container.clientWidth * 0.93 - pw) / Math.max(paiList.length - 1, 1));

        const totalWidth = (paiList.length - 1) * gap + pw;
        const startX = (container.clientWidth - totalWidth) / 2;
        const y = container.clientHeight - ph - 12;

        const selectedSet = new Set(selectedIds);
        for (let i = 0; i < paiList.length; i++) {
            const pai = paiList[i];
            const isSelected = selectedSet.has(pai.id);
            drawCard(startX + i * gap, y, pai, { selected: isSelected, scale: s });
        }
    }

    /**
     * 绘制AI手牌（背面）
     */
    function drawAICards(count, position) {
        if (count <= 0) return;
        const container = canvas.parentElement;
        const W = container.clientWidth;
        const H = container.clientHeight;
        const s = 0.72;
        const cw = cardWidth * s;
        const ch = cardHeight * s;
        // Distance from pivot to card top (in card's local up direction)
        const R = ch * 1.35;
        // Adaptive spread: more cards = wider fan, capped at ~53°
        const spread = Math.min(count * 0.062, 0.92);

        if (position === 'left') {
            // Pivot anchored to left edge; base angle π/2 = cards point right toward table
            const px = 14;
            const py = H * 0.44;
            for (let i = 0; i < count; i++) {
                const t = count > 1 ? i / (count - 1) : 0.5;
                const a = Math.PI / 2 + (t - 0.5) * spread;
                ctx.save();
                ctx.translate(px, py);
                ctx.rotate(a);
                drawCard(-cw / 2, -R, {}, { faceDown: true, scale: s });
                ctx.restore();
            }
        } else {
            // Pivot on right edge; base angle -π/2 = cards point left toward table
            const px = W - 14;
            const py = H * 0.44;
            for (let i = 0; i < count; i++) {
                const t = count > 1 ? i / (count - 1) : 0.5;
                const a = -Math.PI / 2 + (t - 0.5) * spread;
                ctx.save();
                ctx.translate(px, py);
                ctx.rotate(a);
                drawCard(-cw / 2, -R, {}, { faceDown: true, scale: s });
                ctx.restore();
            }
        }
    }

    /**
     * 绘制出牌区
     */
    function drawPlayedCards(paiList, position) {
        if (!paiList || paiList.length === 0) return;

        const container = canvas.parentElement;
        const centerX = container.clientWidth / 2;
        const centerY = container.clientHeight / 2;
        const totalWidth = (paiList.length - 1) * 25 + cardWidth;
        let startX, y;

        if (position === 'bottom') {
            startX = centerX - totalWidth / 2;
            y = centerY + 30;
        } else if (position === 'left') {
            startX = centerX - totalWidth / 2 - 100;
            y = centerY - cardHeight / 2;
        } else {
            startX = centerX - totalWidth / 2 + 100;
            y = centerY - cardHeight / 2;
        }

        for (let i = 0; i < paiList.length; i++) {
            drawCard(startX + i * 25, y, paiList[i], { scale: 0.8 });
        }
    }

    /**
     * 绘制底牌
     */
    function drawDiPai(paiList, showFace = false) {
        if (!paiList || paiList.length === 0) return;

        const container = canvas.parentElement;
        const totalWidth = 3 * cardWidth + 2 * 10;
        const startX = (container.clientWidth - totalWidth) / 2;
        const y = 10;

        for (let i = 0; i < paiList.length; i++) {
            drawCard(startX + i * (cardWidth + 10), y, paiList[i], {
                faceDown: !showFace,
                scale: 0.8
            });
        }
    }

    /**
     * 清空画布
     */
    function clear() {
        const container = canvas.parentElement;
        ctx.clearRect(0, 0, container.clientWidth, container.clientHeight);
    }

    /**
     * 绘制游戏桌面背景
     */
    function drawTable() {
        const container = canvas.parentElement;
        const W = container.clientWidth;
        const H = container.clientHeight;
        const isGuofeng = currentTheme === 'guofeng';

        // 背景径向渐变（带暗角）
        const bgGrad = ctx.createRadialGradient(W / 2, H * 0.36, Math.min(W, H) * 0.08, W / 2, H * 0.52, Math.max(W, H) * 0.78);
        if (isGuofeng) {
            bgGrad.addColorStop(0, '#1a9850');
            bgGrad.addColorStop(0.40, '#137844');
            bgGrad.addColorStop(0.72, '#0c4e2c');
            bgGrad.addColorStop(1, '#07180e');
        } else {
            bgGrad.addColorStop(0, '#a9e4d9');
            bgGrad.addColorStop(0.6, '#86cabd');
            bgGrad.addColorStop(1, '#5cab9b');
        }
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // 中央牌桌椭圆
        const cx = W / 2, cy = H / 2;
        const rx = W * 0.42, ry = H * 0.34;

        ctx.save();
        // 绒面
        const feltGrad = ctx.createRadialGradient(cx, cy - ry * 0.25, ry * 0.12, cx, cy, rx);
        if (isGuofeng) {
            feltGrad.addColorStop(0, 'rgba(48, 180, 96, 0.42)');
            feltGrad.addColorStop(1, 'rgba(8, 46, 22, 0.26)');
        } else {
            feltGrad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
            feltGrad.addColorStop(1, 'rgba(120, 190, 175, 0.12)');
        }
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = feltGrad;
        ctx.fill();

        // 外金边
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.lineWidth = 5;
        ctx.strokeStyle = isGuofeng ? 'rgba(235, 200, 60, 0.95)' : 'rgba(93, 173, 226, 0.8)';
        ctx.stroke();

        // 内细边
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx - 9, ry - 9, 0, 0, Math.PI * 2);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = isGuofeng ? 'rgba(235, 200, 60, 0.50)' : 'rgba(93, 173, 226, 0.4)';
        ctx.stroke();
        ctx.restore();

        // 虚线内环
        if (isGuofeng) {
            ctx.save();
            ctx.globalAlpha = 0.32;
            ctx.strokeStyle = 'rgba(232,192,60,0.58)';
            ctx.lineWidth = 1.2;
            ctx.setLineDash([5, 8]);
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx * 0.74, ry * 0.74, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
        }

        // 中央铜钱勋章 + 文字
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (isGuofeng) {
            const mR = Math.min(rx, ry) * 0.30;
            // 外圆
            ctx.globalAlpha = 0.18;
            ctx.strokeStyle = '#e8c040';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, mR, 0, Math.PI * 2);
            ctx.stroke();
            // 方孔
            ctx.lineWidth = 1.2;
            ctx.globalAlpha = 0.13;
            const sq = mR * 0.46;
            ctx.strokeRect(cx - sq / 2, cy - sq / 2, sq, sq);
            // 8 颗金点
            ctx.globalAlpha = 0.26;
            ctx.fillStyle = '#e8c040';
            for (let i = 0; i < 8; i++) {
                const ang = (i / 8) * Math.PI * 2 - Math.PI / 8;
                ctx.beginPath();
                ctx.arc(cx + Math.cos(ang) * mR, cy + Math.sin(ang) * mR, 2.5, 0, Math.PI * 2);
                ctx.fill();
            }
            // "斗地主"
            ctx.globalAlpha = 0.20;
            ctx.fillStyle = '#f4e2a6';
            ctx.font = 'bold 50px "PingFang SC", "Microsoft YaHei", serif';
            ctx.fillText('斗地主', cx, cy - 4);
            ctx.globalAlpha = 0.09;
            ctx.font = '18px Arial';
            ctx.fillText('♠  ♥  ♦  ♣', cx, cy + 40);
        } else {
            ctx.globalAlpha = 0.14;
            ctx.fillStyle = '#2c3e50';
            ctx.font = 'bold 46px "PingFang SC", "Microsoft YaHei", serif';
            ctx.fillText('斗地主', cx, cy);
        }
        ctx.restore();

        // 四角描金装饰
        if (isGuofeng) {
            ctx.save();
            ctx.strokeStyle = 'rgba(232,192,60,0.40)';
            ctx.lineWidth = 2;
            const co = 24, off = 12;
            [[off, off, 1, 1], [W - off, off, -1, 1], [off, H - off, 1, -1], [W - off, H - off, -1, -1]]
                .forEach(([cx2, cy2, dx, dy]) => {
                    ctx.beginPath();
                    ctx.moveTo(cx2 + dx * co, cy2 + dy * off * 0.35);
                    ctx.lineTo(cx2 + dx * off * 0.35, cy2 + dy * off * 0.35);
                    ctx.lineTo(cx2 + dx * off * 0.35, cy2 + dy * co);
                    ctx.stroke();
                });
            ctx.restore();
        }
    }

    /**
     * 获取点击的卡牌索引
     */
    function getClickedCardIndex(clickX, clickY, paiList, selectedIds) {
        if (!paiList || paiList.length === 0) return -1;

        const container = canvas.parentElement;
        const s = 1.18;
        const pw = cardWidth * s;
        const ph = cardHeight * s;
        const maxGap = cardGap * 1.28;
        const gap = Math.min(maxGap, (container.clientWidth * 0.93 - pw) / Math.max(paiList.length - 1, 1));
        const totalWidth = (paiList.length - 1) * gap + pw;
        const startX = (container.clientWidth - totalWidth) / 2;
        const baseY = container.clientHeight - ph - 12;
        const selectedSet = new Set(selectedIds);

        // 从右往左检查（上层的牌优先）
        for (let i = paiList.length - 1; i >= 0; i--) {
            const pai = paiList[i];
            const isSelected = selectedSet.has(pai.id);
            const cardX = startX + i * gap;
            const cardY = isSelected ? baseY - 20 : baseY;

            if (clickX >= cardX && clickX <= cardX + pw &&
                clickY >= cardY && clickY <= cardY + ph) {
                return i;
            }
        }

        return -1;
    }

    /**
     * 绘制文字提示
     */
    function drawText(text, x, y, options = {}) {
        const {
            fontSize = 16,
            color = '#ffffff',
            align = 'center',
            bold = false
        } = options;

        ctx.save();
        ctx.font = `${bold ? 'bold ' : ''}${fontSize}px Arial`;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x, y);
        ctx.restore();
    }

    /**
     * 绘制玩家信息
     */
    function drawPlayerInfo(name, cardCount, isLandlord, position) {
        const container = canvas.parentElement;
        const bw = 92, bh = 52;
        let x, y;

        if (position === 'bottom') {
            x = 14;
            // 放在手牌上方，避免遮挡自己的牌
            y = container.clientHeight - cardHeight - 20 - bh - 8;
        } else if (position === 'left') {
            x = 14;
            y = 56;
        } else {
            x = container.clientWidth - bw - 14;
            y = 56;
        }

        ctx.save();

        // 徽底板
        roundRect(ctx, x, y, bw, bh, 12);
        const g = ctx.createLinearGradient(x, y, x, y + bh);
        g.addColorStop(0, 'rgba(10, 44, 24, 0.85)');
        g.addColorStop(1, 'rgba(4, 22, 12, 0.85)');
        ctx.fillStyle = g;
        ctx.fill();
        roundRect(ctx, x, y, bw, bh, 12);
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = isLandlord ? 'rgba(231, 184, 76, 0.95)' : 'rgba(217, 185, 85, 0.32)';
        ctx.stroke();

        // 头像圆
        const avR = 15, avX = x + 22, avY = y + bh / 2;
        ctx.beginPath();
        ctx.arc(avX, avY, avR, 0, Math.PI * 2);
        const ag = ctx.createLinearGradient(avX, avY - avR, avX, avY + avR);
        if (isLandlord) {
            ag.addColorStop(0, '#f0cf78');
            ag.addColorStop(1, '#b8881f');
        } else {
            ag.addColorStop(0, '#5a7a58');
            ag.addColorStop(1, '#2c3e2c');
        }
        ctx.fillStyle = ag;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(244, 226, 166, 0.75)';
        ctx.stroke();

        // 头像首字
        ctx.fillStyle = isLandlord ? '#3a2a05' : '#e6f0e4';
        ctx.font = 'bold 14px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(name.slice(0, 1), avX, avY);

        // 名字
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#f3e9cf';
        ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(name, x + 42, y + 21);

        // 牌数
        ctx.fillStyle = '#d9b955';
        ctx.font = '12px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillText(cardCount + ' 张', x + 42, y + 38);

        // 地主标记（描金小冠，替代 emoji，统一国风质感）
        if (isLandlord) {
            const ccx = x + bw - 13, ccy = y + 12, cs = 7;
            ctx.save();
            ctx.fillStyle = '#f0cf78';
            ctx.strokeStyle = 'rgba(80,54,8,0.7)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(ccx - cs, ccy + cs * 0.55);
            ctx.lineTo(ccx - cs, ccy - cs * 0.5);
            ctx.lineTo(ccx - cs * 0.5, ccy + cs * 0.05);
            ctx.lineTo(ccx, ccy - cs * 0.7);
            ctx.lineTo(ccx + cs * 0.5, ccy + cs * 0.05);
            ctx.lineTo(ccx + cs, ccy - cs * 0.5);
            ctx.lineTo(ccx + cs, ccy + cs * 0.55);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }

        ctx.restore();
    }

    /**
     * 发牌动画：扑克牌从牌桌中心依次飞向三家与底牌位，结束后回调
     * @param {Function} onComplete 动画结束回调（揭示手牌 / 弹叫分）
     */
    function dealAnimation(onComplete) {
        if (dealRAF) { cancelAnimationFrame(dealRAF); dealRAF = null; }

        const container = canvas.parentElement;
        const W = container.clientWidth;
        const H = container.clientHeight;
        const originX = W / 2;
        const originY = H * 0.46;

        const rest = { bottom: [], left: [], right: [], dipai: [] };

        // 玩家手牌（底部 17 张，落点与 drawPlayerCards 对齐）
        (function () {
            const n = 17, s = 1.18;
            const pw = cardWidth * s, ph = cardHeight * s;
            const gap = Math.min(cardGap * 1.28, (W * 0.93 - pw) / Math.max(n - 1, 1));
            const totalWidth = (n - 1) * gap + pw;
            const startX = (W - totalWidth) / 2;
            const y = H - ph - 12;
            for (let i = 0; i < n; i++) {
                rest.bottom.push({ cx: startX + i * gap + pw / 2, cy: y + ph / 2, rot: 0, scale: s });
            }
        })();

        // 左右 AI（各 17 张扇形，落点与 drawAICards 对齐）
        (function () {
            const n = 17, s = 0.72;
            const ch = cardHeight * s;
            const off = -(ch * 1.35) + ch / 2;     // 卡牌中心相对枢轴的偏移
            const spread = Math.min(n * 0.062, 0.92);
            for (let i = 0; i < n; i++) {
                const tt = n > 1 ? i / (n - 1) : 0.5;
                const aL = Math.PI / 2 + (tt - 0.5) * spread;
                rest.left.push({ cx: 14 - off * Math.sin(aL), cy: H * 0.44 + off * Math.cos(aL), rot: aL, scale: s });
                const aR = -Math.PI / 2 + (tt - 0.5) * spread;
                rest.right.push({ cx: (W - 14) - off * Math.sin(aR), cy: H * 0.44 + off * Math.cos(aR), rot: aR, scale: s });
            }
        })();

        // 底牌（顶部 3 张，落点与 drawDiPai 对齐）
        (function () {
            const s = 0.8;
            const cw = cardWidth * s, ch = cardHeight * s;
            const totalWidth = 3 * cardWidth + 2 * 10;
            const startX = (W - totalWidth) / 2;
            for (let i = 0; i < 3; i++) {
                rest.dipai.push({ cx: startX + i * (cardWidth + 10) + cw / 2, cy: 10 + ch / 2, rot: 0, scale: s });
            }
        })();

        // 发牌顺序：三家轮流 17 轮，最后 3 张底牌
        const seq = [];
        for (let r = 0; r < 17; r++) {
            seq.push(rest.bottom[r], rest.right[r], rest.left[r]);
        }
        seq.push(rest.dipai[0], rest.dipai[1], rest.dipai[2]);

        const STEP = 24, DUR = 290;
        const cards = seq.map((target, i) => ({
            target,
            delay: i * STEP,
            fromRot: (Math.random() - 0.5) * 0.8
        }));

        const easeOut = p => 1 - Math.pow(1 - p, 3);
        let start = null;

        function frame(now) {
            if (start === null) start = now;
            const elapsed = now - start;

            clear();
            drawTable();

            let allDone = true;
            for (const c of cards) {
                if (elapsed < c.delay) { allDone = false; continue; }
                const p = Math.min(1, (elapsed - c.delay) / DUR);
                const e = easeOut(p);
                const cx = originX + (c.target.cx - originX) * e;
                const cy = originY + (c.target.cy - originY) * e - Math.sin(p * Math.PI) * 26;
                const sc = 0.5 + (c.target.scale - 0.5) * e;
                const rot = c.fromRot * (1 - e) + c.target.rot * e;
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rot);
                drawCard(-cardWidth * sc / 2, -cardHeight * sc / 2, {}, { faceDown: true, scale: sc });
                ctx.restore();
                if (p < 1) allDone = false;
            }

            if (!allDone) {
                dealRAF = requestAnimationFrame(frame);
            } else {
                dealRAF = null;
                if (typeof onComplete === 'function') onComplete();
            }
        }
        dealRAF = requestAnimationFrame(frame);
    }

    /**
     * 取消正在进行的发牌动画
     */
    function cancelDeal() {
        if (dealRAF) { cancelAnimationFrame(dealRAF); dealRAF = null; }
    }

    /**
     * 是否正在播放发牌动画
     */
    function isDealing() {
        return dealRAF !== null;
    }

    return {
        init,
        resize,
        setTheme,
        getThemeConfig,
        drawCard,
        drawPlayerCards,
        drawAICards,
        drawPlayedCards,
        drawDiPai,
        drawTable,
        clear,
        getClickedCardIndex,
        drawText,
        drawPlayerInfo,
        dealAnimation,
        cancelDeal,
        isDealing,
        get cardWidth() { return cardWidth; },
        get cardHeight() { return cardHeight; }
    };
})();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = CardUI;
}
