/**
 * 斗地主存储模块
 * 负责对局状态、战绩记录的存储
 */

const Storage = (function() {
    'use strict';

    const STORAGE_KEYS = {
        GAME_STATE: 'doudizhu_game_state',
        STATS: 'doudizhu_stats',
        SETTINGS: 'doudizhu_settings'
    };

    let isCordova = false;

    /**
     * 初始化存储
     */
    function init() {
        isCordova = typeof cordova !== 'undefined';
        
        if (isCordova) {
            document.addEventListener('deviceready', function() {
                console.log('Cordova storage ready');
            });
        }
    }

    /**
     * 保存数据
     */
    function save(key, data) {
        try {
            const json = JSON.stringify(data);
            if (isCordova && window.localStorage) {
                window.localStorage.setItem(key, json);
            } else if (typeof localStorage !== 'undefined') {
                localStorage.setItem(key, json);
            }
            return true;
        } catch (e) {
            console.error('存储失败:', e);
            return false;
        }
    }

    /**
     * 加载数据
     */
    function load(key) {
        try {
            let json;
            if (isCordova && window.localStorage) {
                json = window.localStorage.getItem(key);
            } else if (typeof localStorage !== 'undefined') {
                json = localStorage.getItem(key);
            }
            return json ? JSON.parse(json) : null;
        } catch (e) {
            console.error('加载失败:', e);
            return null;
        }
    }

    /**
     * 删除数据
     */
    function remove(key) {
        try {
            if (isCordova && window.localStorage) {
                window.localStorage.removeItem(key);
            } else if (typeof localStorage !== 'undefined') {
                localStorage.removeItem(key);
            }
            return true;
        } catch (e) {
            console.error('删除失败:', e);
            return false;
        }
    }

    /**
     * 保存游戏状态
     */
    function saveGameState(state) {
        return save(STORAGE_KEYS.GAME_STATE, {
            wanJiaPai: state.wanJiaPai,
            ai1Pai: state.ai1Pai,
            ai2Pai: state.ai2Pai,
            diZhuPai: state.diZhuPai,
            diZhu: state.diZhu,
            currentChuPaiZhe: state.currentChuPaiZhe,
            shangJiaChuPai: state.shangJiaChuPai,
            shangJiaPaiXing: state.shangJiaPaiXing,
            zhaDanShu: state.zhaDanShu,
            beiShu: state.beiShu,
            diFen: state.diFen,
            timestamp: Date.now()
        });
    }

    /**
     * 加载游戏状态
     */
    function loadGameState() {
        return load(STORAGE_KEYS.GAME_STATE);
    }

    /**
     * 清除游戏状态
     */
    function clearGameState() {
        return remove(STORAGE_KEYS.GAME_STATE);
    }

    /**
     * 获取统计数据
     */
    function loadStats() {
        const defaultStats = {
            totalGames: 0,
            wins: 0,
            losses: 0,
            asLandlord: 0,
            asLandlordWins: 0,
            asFarmer: 0,
            asFarmerWins: 0,
            totalZhaDan: 0,
            maxBeiShu: 0,
            winStreak: 0,
            maxWinStreak: 0
        };
        const saved = load(STORAGE_KEYS.STATS);
        return saved ? { ...defaultStats, ...saved } : defaultStats;
    }

    /**
     * 保存统计数据
     */
    function saveStats(stats) {
        return save(STORAGE_KEYS.STATS, stats);
    }

    /**
     * 更新统计（游戏结束时调用）
     */
    function updateStats(won, wasLandlord, zhaDanCount, beiShu) {
        const stats = loadStats();
        
        stats.totalGames++;
        stats.totalZhaDan += zhaDanCount;
        
        if (won) {
            stats.wins++;
            stats.winStreak++;
            stats.maxWinStreak = Math.max(stats.maxWinStreak, stats.winStreak);
        } else {
            stats.losses++;
            stats.winStreak = 0;
        }

        if (wasLandlord) {
            stats.asLandlord++;
            if (won) stats.asLandlordWins++;
        } else {
            stats.asFarmer++;
            if (won) stats.asFarmerWins++;
        }

        stats.maxBeiShu = Math.max(stats.maxBeiShu, beiShu);

        saveStats(stats);
        return stats;
    }

    /**
     * 清空统计
     */
    function clearStats() {
        return remove(STORAGE_KEYS.STATS);
    }

    /**
     * 加载设置
     */
    function loadSettings() {
        const defaultSettings = {
            theme: 'guofeng',
            soundEnabled: true,
            nanDu: 2,
            diFen: 1,
            showNewPlayerGuide: true
        };
        const saved = load(STORAGE_KEYS.SETTINGS);
        return saved ? { ...defaultSettings, ...saved } : defaultSettings;
    }

    /**
     * 保存设置
     */
    function saveSettings(settings) {
        return save(STORAGE_KEYS.SETTINGS, settings);
    }

    return {
        init,
        save,
        load,
        remove,
        saveGameState,
        loadGameState,
        clearGameState,
        loadStats,
        saveStats,
        updateStats,
        clearStats,
        loadSettings,
        saveSettings
    };
})();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = Storage;
}
