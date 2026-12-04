/**
 * 斗地主主程序
 * 整合所有模块，管理游戏流程
 */

(function() {
    'use strict';

    // 游戏状态
    const urlParams = new URLSearchParams(window.location.search); const ARCADE_BATTLE = urlParams.get('battle') === '1'; let battleResultReported = false; let gameState = {
        phase: 'idle',          // idle, jiao_dizhu, chu_pai, game_over
        wanJiaPai: [],          // 玩家手牌
        ai1Pai: [],             // AI1手牌
        ai2Pai: [],             // AI2手牌
        diZhuPai: [],           // 底牌
        diZhu: -1,              // 地主身份（0=玩家，1=AI1，2=AI2）
        currentChuPaiZhe: 0,    // 当前出牌者
        shangJiaChuPai: null,   // 上家出的牌
        shangJiaPaiXing: null,  // 上家牌型
        selectedPai: [],        // 选中的牌ID
        zhaDanShu: 0,           // 炸弹数
        beiShu: 1,              // 倍数
        diFen: 1,               // 底分
        jiaoFenList: [],        // 叫分记录
        passCount: 0            // 连续过牌数
    };

    // 设置
    let settings = {
        theme: 'guofeng',
        soundEnabled: true,
        nanDu: 2,
        diFen: 1
    };

    let dealSfxTimer = null;   // 发牌期间的连续洗牌音效

    /**
     * 初始化游戏
     */
    function init() {
        Storage.init();
        SoundManager.init();
        
        if (!CardUI.init('game-container')) {
            console.error('UI初始化失败');
            return;
        }

        Effects.init('game-container');

        loadSettings();
        bindEvents();
        showStartScreen();
    }

    /**
     * 加载设置
     */
    function loadSettings() {
        const saved = Storage.loadSettings();
        settings = { ...settings, ...saved };

        // 好奇游戏厅按入场档位指定 AI 难度：URL ?nanDu=1|2|3 覆盖本地设置
        const urlNanDu = parseInt(urlParams.get('nanDu'), 10);
        if (urlNanDu >= 1 && urlNanDu <= 3) settings.nanDu = urlNanDu;

        CardUI.setTheme(settings.theme);
        SoundManager.setEnabled(settings.soundEnabled);
        SoundManager.setStyle(settings.theme);
        AILogic.sheZhiNanDu(settings.nanDu);

        updateSettingsUI();
    }

    /**
     * 更新设置UI
     */
    function updateSettingsUI() {
        const themeSelect = document.getElementById('theme-select');
        const soundBtn = document.getElementById('sound-btn');
        const nanDuSelect = document.getElementById('difficulty-select');

        if (themeSelect) themeSelect.value = settings.theme;
        if (nanDuSelect) nanDuSelect.value = settings.nanDu;
        if (soundBtn) {
            soundBtn.classList.toggle('active', settings.soundEnabled);
            soundBtn.textContent = settings.soundEnabled ? '🔊' : '🔇';
        }
    }

    /**
     * 停止发牌音效循环
     */
    function stopDealSfx() {
        if (dealSfxTimer) { clearInterval(dealSfxTimer); dealSfxTimer = null; }
    }

    /**
     * 显示开始界面
     */
    function showStartScreen() {
        gameState.phase = 'idle';
        CardUI.cancelDeal();
        stopDealSfx();
        Effects.clear();
        CardUI.clear();
        CardUI.drawTable();

        const modal = document.getElementById('start-modal');
        if (modal) modal.classList.remove('hidden');
    }

    /**
     * 退出游戏，返回好奇游戏厅斗地主模式选择页
     */
    function doExit() {
        // 通知父级容器（如有），便于平滑返回
        try {
            if (window.parent && window.parent !== window) {
                window.parent.postMessage({ type: 'doudizhu-exit' }, '*');
            }
        } catch (e) {}
        // 兜底：同源直接跳转回模式选择页
        try {
            if (window.top && window.top !== window) {
                window.top.location.href = '/arcade/doudizhu';
                return;
            }
        } catch (e) {}
        window.location.href = '/arcade/doudizhu';
    }

    /**
     * 更新统计显示
     */
    function updateStatsDisplay(stats) {
        const elements = {
            'stat-total': stats.totalGames,
            'stat-wins': stats.wins,
            'stat-winrate': stats.totalGames > 0 ? Math.round(stats.wins / stats.totalGames * 100) + '%' : '0%',
            'stat-maxbeishu': stats.maxBeiShu + '倍'
        };

        for (const [id, value] of Object.entries(elements)) {
            const el = document.getElementById(id);
            if (el) el.textContent = value;
        }
    }

    /**
     * 开始新游戏
     */
    function startGame() {
        const modal = document.getElementById('start-modal');
        if (modal) modal.classList.add('hidden');
        hideJiaoFenUI();
        CardUI.cancelDeal();
        stopDealSfx();
        Effects.clear();

        // 发牌（先算好数据，动画结束后再揭示）
        const faPaiJieGuo = GameRules.faPai();
        gameState = {
            phase: 'jiao_dizhu',
            wanJiaPai: GameRules.paiXu(faPaiJieGuo.wanJiaPai),
            ai1Pai: GameRules.paiXu(faPaiJieGuo.ai1Pai),
            ai2Pai: GameRules.paiXu(faPaiJieGuo.ai2Pai),
            diZhuPai: faPaiJieGuo.diZhuPai,
            diZhu: -1,
            currentChuPaiZhe: 0,
            shangJiaChuPai: null,
            shangJiaPaiXing: null,
            selectedPai: [],
            zhaDanShu: 0,
            beiShu: settings.diFen,
            diFen: settings.diFen,
            jiaoFenList: [],
            passCount: 0
        };

        // 先是一张空牌桌 → 播放发牌动画 → 揭示手牌并弹出叫分
        CardUI.clear();
        CardUI.drawTable();
        SoundManager.play('deal');
        dealSfxTimer = setInterval(() => SoundManager.play('deal'), 150);
        CardUI.dealAnimation(() => {
            stopDealSfx();
            render();
            showJiaoFenUI();
        });
    }

    /**
     * 显示叫分UI
     */
    function showJiaoFenUI() {
        const jiaoFenModal = document.getElementById('jiaofen-modal');
        if (jiaoFenModal) {
            jiaoFenModal.classList.remove('hidden');
            updateJiaoFenButtons();
        }
    }

    /**
     * 更新叫分按钮状态
     */
    function updateJiaoFenButtons() {
        const maxFen = Math.max(0, ...gameState.jiaoFenList.filter(j => j > 0));
        
        for (let i = 1; i <= 3; i++) {
            const btn = document.getElementById(`jiao-${i}`);
            if (btn) {
                btn.disabled = i <= maxFen;
                btn.classList.toggle('disabled', i <= maxFen);
            }
        }
    }

    /**
     * 玩家叫分
     */
    function jiaoFen(fen) {
        SoundManager.play('click');
        gameState.jiaoFenList.push(fen);

        // 检查是否结束叫分
        if (fen === 3 || gameState.jiaoFenList.length >= 3) {
            queDingDiZhu();
        } else {
            hideJiaoFenUI();
            // AI叫分
            setTimeout(() => aiJiaoFen(), 500);
        }
    }

    /**
     * AI叫分
     */
    function aiJiaoFen() {
        const aiIndex = gameState.jiaoFenList.length;
        const aiPai = aiIndex === 1 ? gameState.ai1Pai : gameState.ai2Pai;
        const fen = AILogic.jiaoDiZhu(aiPai);
        const maxFen = Math.max(0, ...gameState.jiaoFenList.filter(j => j > 0));
        const shiJiFen = Math.max(fen, maxFen + 1) <= 3 ? Math.max(fen, maxFen + 1) : 0;
        
        gameState.jiaoFenList.push(shiJiFen > maxFen ? shiJiFen : 0);

        showToast(`AI${aiIndex} ${shiJiFen > 0 ? '叫' + shiJiFen + '分' : '不叫'}`);

        if (shiJiFen === 3 || gameState.jiaoFenList.length >= 3) {
            setTimeout(() => queDingDiZhu(), 500);
        } else if (aiIndex === 1) {
            setTimeout(() => {
                showJiaoFenUI();
            }, 500);
        } else {
            setTimeout(() => aiJiaoFen(), 500);
        }
    }

    /**
     * 确定地主
     */
    function queDingDiZhu() {
        hideJiaoFenUI();

        // 找出最高分
        let maxFen = 0;
        let diZhuIndex = -1;

        for (let i = 0; i < gameState.jiaoFenList.length; i++) {
            if (gameState.jiaoFenList[i] > maxFen) {
                maxFen = gameState.jiaoFenList[i];
                diZhuIndex = i;
            }
        }

        if (maxFen === 0) {
            // 没人叫，重新发牌
            showToast('没人叫地主，重新发牌');
            setTimeout(startGame, 1000);
            return;
        }

        gameState.diZhu = diZhuIndex;
        gameState.beiShu = maxFen;
        gameState.phase = 'chu_pai';
        gameState.currentChuPaiZhe = diZhuIndex;

        // 地主获得底牌
        if (diZhuIndex === 0) {
            gameState.wanJiaPai = GameRules.paiXu([...gameState.wanJiaPai, ...gameState.diZhuPai]);
        } else if (diZhuIndex === 1) {
            gameState.ai1Pai = GameRules.paiXu([...gameState.ai1Pai, ...gameState.diZhuPai]);
        } else {
            gameState.ai2Pai = GameRules.paiXu([...gameState.ai2Pai, ...gameState.diZhuPai]);
        }

        SoundManager.play('landlord');
        showToast(diZhuIndex === 0 ? '你是地主！' : `AI${diZhuIndex}是地主！`);

        render();

        // 如果地主是AI，开始AI出牌
        if (diZhuIndex !== 0) {
            setTimeout(() => aiChuPai(), 1000);
        }
    }

    /**
     * 隐藏叫分UI
     */
    function hideJiaoFenUI() {
        const modal = document.getElementById('jiaofen-modal');
        if (modal) modal.classList.add('hidden');
    }

    /**
     * 渲染游戏画面
     */
    function render() {
        CardUI.clear();
        CardUI.drawTable();

        // 绘制底牌
        const showDiPai = gameState.phase === 'chu_pai' || gameState.phase === 'game_over';
        CardUI.drawDiPai(gameState.diZhuPai, showDiPai);

        // 绘制玩家信息
        CardUI.drawPlayerInfo('你', gameState.wanJiaPai.length, gameState.diZhu === 0, 'bottom');
        CardUI.drawPlayerInfo('AI1', gameState.ai1Pai.length, gameState.diZhu === 1, 'left');
        CardUI.drawPlayerInfo('AI2', gameState.ai2Pai.length, gameState.diZhu === 2, 'right');

        // 绘制AI手牌（背面）
        CardUI.drawAICards(gameState.ai1Pai.length, 'left');
        CardUI.drawAICards(gameState.ai2Pai.length, 'right');

        // 绘制玩家手牌
        CardUI.drawPlayerCards(gameState.wanJiaPai, gameState.selectedPai);

        // 绘制出牌区
        if (gameState.shangJiaChuPai) {
            const position = gameState.shangJiaPaiXing.chuPaiZhe === 0 ? 'bottom' :
                            gameState.shangJiaPaiXing.chuPaiZhe === 1 ? 'left' : 'right';
            CardUI.drawPlayedCards(gameState.shangJiaChuPai, position);
        }

        // 绘制倍数
        const container = document.getElementById('game-container');
        if (container) {
            CardUI.drawText(`倍数: ${gameState.beiShu}`, container.clientWidth - 60, 30, {
                fontSize: 14,
                color: '#ffd700'
            });
        }
    }

    /**
     * 绑定事件
     */
    function bindEvents() {
        const container = document.getElementById('game-container');
        if (container) {
            container.addEventListener('click', handleCanvasClick);
            container.addEventListener('touchstart', handleCanvasTouch, { passive: false });
        }

        // 开始按钮
        const startBtn = document.getElementById('start-btn');
        if (startBtn) {
            startBtn.addEventListener('click', startGame);
        }

        // 叫分按钮
        for (let i = 0; i <= 3; i++) {
            const btn = document.getElementById(`jiao-${i}`);
            if (btn) {
                btn.addEventListener('click', () => jiaoFen(i));
            }
        }

        // 出牌按钮
        const playBtn = document.getElementById('play-btn');
        if (playBtn) {
            playBtn.addEventListener('click', chuPai);
        }

        // 过牌按钮
        const passBtn = document.getElementById('pass-btn');
        if (passBtn) {
            passBtn.addEventListener('click', guoPai);
        }

        // 提示按钮
        const hintBtn = document.getElementById('hint-btn');
        if (hintBtn) {
            hintBtn.addEventListener('click', tiShi);
        }

        // 设置按钮
        const settingsBtn = document.getElementById('settings-btn');
        if (settingsBtn) {
            settingsBtn.addEventListener('click', () => {
                const modal = document.getElementById('settings-modal');
                if (modal) modal.classList.toggle('hidden');
            });
        }

        // 退出按钮
        const exitBtn = document.getElementById('exit-btn');
        if (exitBtn) {
            exitBtn.addEventListener('click', () => {
                SoundManager.play('click');
                // 牌局进行中先确认，避免误触丢失进度
                if (gameState.phase === 'jiao_dizhu' || gameState.phase === 'chu_pai') {
                    const m = document.getElementById('exit-modal');
                    if (m) m.classList.remove('hidden');
                } else {
                    doExit();
                }
            });
        }

        const exitConfirmBtn = document.getElementById('exit-confirm-btn');
        if (exitConfirmBtn) {
            exitConfirmBtn.addEventListener('click', doExit);
        }

        const exitCancelBtn = document.getElementById('exit-cancel-btn');
        if (exitCancelBtn) {
            exitCancelBtn.addEventListener('click', () => {
                const m = document.getElementById('exit-modal');
                if (m) m.classList.add('hidden');
            });
        }

        // 主题切换
        const themeSelect = document.getElementById('theme-select');
        if (themeSelect) {
            themeSelect.addEventListener('change', (e) => {
                settings.theme = e.target.value;
                CardUI.setTheme(settings.theme);
                SoundManager.setStyle(settings.theme);
                Storage.saveSettings(settings);
                render();
            });
        }

        // 难度切换
        const nanDuSelect = document.getElementById('difficulty-select');
        if (nanDuSelect) {
            nanDuSelect.addEventListener('change', (e) => {
                settings.nanDu = parseInt(e.target.value);
                AILogic.sheZhiNanDu(settings.nanDu);
                Storage.saveSettings(settings);
            });
        }

        // 音效开关
        const soundBtn = document.getElementById('sound-btn');
        if (soundBtn) {
            soundBtn.addEventListener('click', () => {
                settings.soundEnabled = SoundManager.toggle();
                soundBtn.textContent = settings.soundEnabled ? '🔊' : '🔇';
                soundBtn.classList.toggle('active', settings.soundEnabled);
                Storage.saveSettings(settings);
            });
        }

        // 再来一局
        const playAgainBtn = document.getElementById('play-again-btn');
        if (playAgainBtn) {
            playAgainBtn.addEventListener('click', () => {
                const modal = document.getElementById('gameover-modal');
                if (modal) modal.classList.add('hidden');
                startGame();
            });
        }

        // 返回主菜单
        const backToMenuBtn = document.getElementById('back-menu-btn');
        if (backToMenuBtn) {
            backToMenuBtn.addEventListener('click', () => {
                const modal = document.getElementById('gameover-modal');
                if (modal) modal.classList.add('hidden');
                showStartScreen();
            });
        }

        // 窗口大小变化
        window.addEventListener('resize', () => {
            CardUI.resize();
            if (gameState.phase !== 'idle' && !CardUI.isDealing()) {
                render();
            }
        });
    }

    /**
     * 处理Canvas点击
     */
    function handleCanvasClick(e) {
        if (gameState.phase !== 'chu_pai' || gameState.currentChuPaiZhe !== 0) return;

        const rect = e.target.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        togglePaiSelection(x, y);
    }

    /**
     * 处理触摸事件
     */
    function handleCanvasTouch(e) {
        e.preventDefault();
        if (gameState.phase !== 'chu_pai' || gameState.currentChuPaiZhe !== 0) return;

        const touch = e.touches[0];
        const rect = e.target.getBoundingClientRect();
        const x = touch.clientX - rect.left;
        const y = touch.clientY - rect.top;

        togglePaiSelection(x, y);
    }

    /**
     * 切换牌的选中状态
     */
    function togglePaiSelection(x, y) {
        const index = CardUI.getClickedCardIndex(x, y, gameState.wanJiaPai, gameState.selectedPai);
        if (index < 0) return;

        const pai = gameState.wanJiaPai[index];
        const selectedIndex = gameState.selectedPai.indexOf(pai.id);

        if (selectedIndex >= 0) {
            gameState.selectedPai.splice(selectedIndex, 1);
        } else {
            gameState.selectedPai.push(pai.id);
        }

        SoundManager.play('click');
        render();
    }

    /**
     * 玩家出牌
     */
    function chuPai() {
        if (gameState.phase !== 'chu_pai' || gameState.currentChuPaiZhe !== 0) return;

        // 获取选中的牌
        const selectedCards = gameState.wanJiaPai.filter(p => gameState.selectedPai.includes(p.id));
        
        if (selectedCards.length === 0) {
            showToast('请选择要出的牌');
            return;
        }

        // 验证出牌
        const result = GameRules.yanZhengChuPai(selectedCards, gameState.wanJiaPai, gameState.shangJiaPaiXing);

        if (!result.valid) {
            showToast(result.reason);
            return;
        }

        // 执行出牌
        zhiXingChuPai(0, selectedCards, result.paiXing);
    }

    /**
     * 过牌
     */
    function guoPai() {
        if (gameState.phase !== 'chu_pai' || gameState.currentChuPaiZhe !== 0) return;
        if (!GameRules.keYiGuo(gameState.shangJiaPaiXing)) {
            showToast('必须出牌');
            return;
        }

        SoundManager.play('pass');
        showToast('不出');
        gameState.passCount++;
        xiaYiGeChuPai();
    }

    /**
     * 提示出牌
     */
    function tiShi() {
        if (gameState.phase !== 'chu_pai' || gameState.currentChuPaiZhe !== 0) return;

        const result = AILogic.xuanZeChuPai(
            gameState.wanJiaPai,
            gameState.shangJiaPaiXing,
            gameState.diZhu === 0,
            gameState
        );

        if (result.guo || !result.pai) {
            showToast('没有能出的牌');
            return;
        }

        // 选中提示的牌
        gameState.selectedPai = result.pai.map(p => p.id);
        SoundManager.play('click');
        render();
    }

    // 需要展示飘带反馈的特殊牌型（炸弹/王炸单独处理）
    function isTeShuPaiXing(xing) {
        const PX = GameRules.PAI_XING;
        return xing === PX.SHUN_ZI || xing === PX.LIAN_DUI ||
               xing === PX.SAN_DAI_YI || xing === PX.SAN_DAI_ER ||
               xing === PX.FEI_JI || xing === PX.FEI_JI_DAI_DAN ||
               xing === PX.FEI_JI_DAI_DUI || xing === PX.SI_DAI_ER;
    }

    /**
     * 执行出牌
     */
    function zhiXingChuPai(playerIndex, cards, paiXing) {
        // 从手牌中移除
        const handKey = ['wanJiaPai', 'ai1Pai', 'ai2Pai'][playerIndex];
        const cardIds = new Set(cards.map(c => c.id));
        gameState[handKey] = gameState[handKey].filter(p => !cardIds.has(p.id));

        // 记录出牌
        gameState.shangJiaChuPai = cards;
        gameState.shangJiaPaiXing = { ...paiXing, chuPaiZhe: playerIndex };
        gameState.passCount = 0;
        gameState.selectedPai = [];

        // 炸弹 / 王炸 / 特殊牌型 → 触发对应特效
        const PX = GameRules.PAI_XING;
        if (paiXing.xing === PX.ZHA_DAN || paiXing.xing === PX.WANG_ZHA) {
            gameState.zhaDanShu++;
            gameState.beiShu *= 2;

            if (paiXing.xing === PX.WANG_ZHA) {
                SoundManager.play('rocket');
                Effects.rocket();
            } else {
                SoundManager.play('bomb');
                Effects.bomb();
            }
        } else if (isTeShuPaiXing(paiXing.xing)) {
            SoundManager.play('combo');
            Effects.combo(paiXing.xing);
        } else {
            SoundManager.play('play');
        }

        // 检查是否获胜
        if (GameRules.shiFouHuoSheng(gameState[handKey])) {
            gameOver(playerIndex);
            return;
        }

        render();
        xiaYiGeChuPai();
    }

    /**
     * 下一个出牌
     */
    function xiaYiGeChuPai() {
        gameState.currentChuPaiZhe = (gameState.currentChuPaiZhe + 1) % 3;

        // 检查是否所有人都过了（回到最后出牌的人）
        if (gameState.passCount >= 2) {
            gameState.shangJiaChuPai = null;
            gameState.shangJiaPaiXing = null;
            gameState.passCount = 0;
        }

        render();

        // 如果是AI出牌
        if (gameState.currentChuPaiZhe !== 0) {
            setTimeout(() => aiChuPai(), 800);
        }
    }

    /**
     * AI出牌
     */
    function aiChuPai() {
        if (gameState.phase !== 'chu_pai') return;

        const playerIndex = gameState.currentChuPaiZhe;
        const handKey = ['wanJiaPai', 'ai1Pai', 'ai2Pai'][playerIndex];
        const shiDiZhu = gameState.diZhu === playerIndex;

        const result = AILogic.xuanZeChuPai(
            gameState[handKey],
            gameState.shangJiaPaiXing,
            shiDiZhu,
            gameState
        );

        if (result.guo || !result.pai) {
            SoundManager.play('pass');
            showToast(`AI${playerIndex} 不出`);
            gameState.passCount++;
            xiaYiGeChuPai();
            return;
        }

        const paiXing = GameRules.jieXiPaiXing(result.pai);
        zhiXingChuPai(playerIndex, result.pai, paiXing);
    }

    /**
     * 游戏结束
     */
    function gameOver(winner) {
        gameState.phase = 'game_over';
        render();

        // 判断胜负
        const diZhuHuoSheng = winner === gameState.diZhu;
        const wanJiaShiDiZhu = gameState.diZhu === 0;
        const wanJiaHuoSheng = (wanJiaShiDiZhu && diZhuHuoSheng) || 
                              (!wanJiaShiDiZhu && !diZhuHuoSheng);

        // 更新统计
        const stats = Storage.updateStats(
            wanJiaHuoSheng,
            wanJiaShiDiZhu,
            gameState.zhaDanShu,
            gameState.beiShu
        );

        // 显示结果
        setTimeout(() => {
            if (wanJiaHuoSheng) {
                SoundManager.play('win');
            } else {
                SoundManager.play('lose');
            }

            const modal = document.getElementById('gameover-modal');
            const titleEl = document.getElementById('gameover-title');
            const infoEl = document.getElementById('gameover-info');

            if (titleEl) {
                titleEl.textContent = wanJiaHuoSheng ? '恭喜获胜' : '很遗憾，下次加油';
            }

            if (infoEl) {
                const jiaoSe = wanJiaShiDiZhu ? '地主' : '农民';
                infoEl.innerHTML = `
                    角色: ${jiaoSe}<br>
                    倍数: ${gameState.beiShu}倍<br>
                    炸弹: ${gameState.zhaDanShu}个
                `;
            }

            if (modal) modal.classList.remove('hidden');

            updateStatsDisplay(stats);
        }, 500);
    }

    /**
     * 显示提示消息
     */
    function showToast(message) {
        let toast = document.getElementById('toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'toast';
            toast.className = 'toast';
            document.body.appendChild(toast);
        }

        toast.textContent = message;
        toast.classList.remove('hidden');

        setTimeout(() => {
            toast.classList.add('hidden');
        }, 1500);
    }

    // 启动游戏
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
