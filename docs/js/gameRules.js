/**
 * 斗地主核心规则模块
 * 包含牌型定义、牌型解析、出牌校验、胜负判定
 */

const GameRules = (function() {
    'use strict';

    /**
     * 牌值常量
     * 3-10: 数字牌
     * 11-13: J, Q, K
     * 14: A
     * 15: 2
     * 16: 小王
     * 17: 大王
     */
    const PAI_ZHI = {
        SAN: 3, SI: 4, WU: 5, LIU: 6, QI: 7, BA: 8, JIU: 9, SHI: 10,
        J: 11, Q: 12, K: 13, A: 14, ER: 15,
        XIAO_WANG: 16, DA_WANG: 17
    };

    /**
     * 花色常量
     */
    const HUA_SE = {
        HEI_TAO: 0, HONG_TAO: 1, MEI_HUA: 2, FANG_KUAI: 3,
        WANG: 4
    };

    /**
     * 牌型常量
     */
    const PAI_XING = {
        WU_XIAO: 0,           // 无效牌型
        DAN_ZHANG: 1,         // 单张
        DUI_ZI: 2,            // 对子
        SAN_ZHANG: 3,         // 三张
        SAN_DAI_YI: 4,        // 三带一
        SAN_DAI_ER: 5,        // 三带二
        SHUN_ZI: 6,           // 顺子
        LIAN_DUI: 7,          // 连对
        FEI_JI: 8,            // 飞机（不带）
        FEI_JI_DAI_DAN: 9,    // 飞机带单
        FEI_JI_DAI_DUI: 10,   // 飞机带对
        ZHA_DAN: 11,          // 炸弹
        WANG_ZHA: 12,         // 王炸
        SI_DAI_ER: 13         // 四带二
    };

    /**
     * 牌型名称映射
     */
    const PAI_XING_NAME = {
        0: '无效',
        1: '单张',
        2: '对子',
        3: '三张',
        4: '三带一',
        5: '三带二',
        6: '顺子',
        7: '连对',
        8: '飞机',
        9: '飞机带单',
        10: '飞机带对',
        11: '炸弹',
        12: '王炸',
        13: '四带二'
    };

    /**
     * 创建一副完整的牌（54张）
     * @returns {Array} 牌数组，每张牌包含 {zhi: 牌值, hua: 花色, id: 唯一标识}
     */
    function chuangJianPaiZu() {
        const paiZu = [];
        let id = 0;

        // 创建52张普通牌（不含大小王）
        for (let zhi = PAI_ZHI.SAN; zhi <= PAI_ZHI.ER; zhi++) {
            for (let hua = HUA_SE.HEI_TAO; hua <= HUA_SE.FANG_KUAI; hua++) {
                paiZu.push({
                    zhi: zhi,
                    hua: hua,
                    id: id++
                });
            }
        }

        // 添加小王
        paiZu.push({
            zhi: PAI_ZHI.XIAO_WANG,
            hua: HUA_SE.WANG,
            id: id++
        });

        // 添加大王
        paiZu.push({
            zhi: PAI_ZHI.DA_WANG,
            hua: HUA_SE.WANG,
            id: id++
        });

        return paiZu;
    }

    /**
     * 洗牌（Fisher-Yates算法）
     * @param {Array} paiZu 牌组
     * @returns {Array} 洗好后的牌组
     */
    function xiPai(paiZu) {
        const xiHaoPai = [...paiZu];
        for (let i = xiHaoPai.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [xiHaoPai[i], xiHaoPai[j]] = [xiHaoPai[j], xiHaoPai[i]];
        }
        return xiHaoPai;
    }

    /**
     * 发牌
     * @returns {Object} {wanJiaPai: 玩家手牌, diZhuPai: 地主牌, qiTaPai: 其他两家牌}
     */
    function faPai() {
        const paiZu = xiPai(chuangJianPaiZu());
        
        return {
            wanJiaPai: paiZu.slice(0, 17),      // 玩家17张
            diZhuPai: paiZu.slice(17, 20),      // 底牌3张
            ai1Pai: paiZu.slice(20, 37),        // AI1 17张
            ai2Pai: paiZu.slice(37, 54)         // AI2 17张
        };
    }

    /**
     * 按牌值排序（从大到小）
     * @param {Array} paiList 牌列表
     * @returns {Array} 排序后的牌列表
     */
    function paiXu(paiList) {
        return [...paiList].sort((a, b) => {
            if (b.zhi !== a.zhi) {
                return b.zhi - a.zhi;
            }
            return a.hua - b.hua;
        });
    }

    /**
     * 统计各牌值出现次数
     * @param {Array} paiList 牌列表
     * @returns {Map} 牌值 -> 出现次数
     */
    function tongJiPaiZhi(paiList) {
        const tongJi = new Map();
        for (const pai of paiList) {
            const count = tongJi.get(pai.zhi) || 0;
            tongJi.set(pai.zhi, count + 1);
        }
        return tongJi;
    }

    /**
     * 按出现次数分组
     * @param {Map} tongJi 统计结果
     * @returns {Object} {dan: 单张, dui: 对子, san: 三张, si: 四张}
     */
    function fenZu(tongJi) {
        const fenZuJieGuo = {
            dan: [],   // 单张牌值
            dui: [],   // 对子牌值
            san: [],   // 三张牌值
            si: []     // 四张牌值
        };

        for (const [zhi, count] of tongJi) {
            if (count === 1) fenZuJieGuo.dan.push(zhi);
            else if (count === 2) fenZuJieGuo.dui.push(zhi);
            else if (count === 3) fenZuJieGuo.san.push(zhi);
            else if (count === 4) fenZuJieGuo.si.push(zhi);
        }

        // 排序（从大到小）
        fenZuJieGuo.dan.sort((a, b) => b - a);
        fenZuJieGuo.dui.sort((a, b) => b - a);
        fenZuJieGuo.san.sort((a, b) => b - a);
        fenZuJieGuo.si.sort((a, b) => b - a);

        return fenZuJieGuo;
    }

    /**
     * 检查是否连续（用于顺子、连对、飞机）
     * @param {Array} zhiList 牌值列表（已排序）
     * @param {number} minZhi 最小允许值（顺子不含2和王）
     * @returns {boolean}
     */
    function shiFouLianXu(zhiList, minZhi = PAI_ZHI.SAN, maxZhi = PAI_ZHI.A) {
        if (zhiList.length < 2) return true;
        
        for (let i = 1; i < zhiList.length; i++) {
            if (zhiList[i] !== zhiList[i - 1] - 1) {
                return false;
            }
        }
        
        // 检查是否在允许范围内
        return zhiList[zhiList.length - 1] >= minZhi && zhiList[0] <= maxZhi;
    }

    /**
     * 解析牌型
     * @param {Array} paiList 要出的牌
     * @returns {Object} {xing: 牌型, zhuZhi: 主牌值, changDu: 长度}
     */
    function jieXiPaiXing(paiList) {
        if (!paiList || paiList.length === 0) {
            return { xing: PAI_XING.WU_XIAO, zhuZhi: 0, changDu: 0 };
        }

        const n = paiList.length;
        const tongJi = tongJiPaiZhi(paiList);
        const fenZuJieGuo = fenZu(tongJi);

        // 王炸：大小王各一张
        if (n === 2 && tongJi.has(PAI_ZHI.XIAO_WANG) && tongJi.has(PAI_ZHI.DA_WANG)) {
            return { xing: PAI_XING.WANG_ZHA, zhuZhi: PAI_ZHI.DA_WANG, changDu: 2 };
        }

        // 单张
        if (n === 1) {
            return { xing: PAI_XING.DAN_ZHANG, zhuZhi: paiList[0].zhi, changDu: 1 };
        }

        // 对子
        if (n === 2 && fenZuJieGuo.dui.length === 1) {
            return { xing: PAI_XING.DUI_ZI, zhuZhi: fenZuJieGuo.dui[0], changDu: 1 };
        }

        // 三张
        if (n === 3 && fenZuJieGuo.san.length === 1) {
            return { xing: PAI_XING.SAN_ZHANG, zhuZhi: fenZuJieGuo.san[0], changDu: 1 };
        }

        // 炸弹
        if (n === 4 && fenZuJieGuo.si.length === 1) {
            return { xing: PAI_XING.ZHA_DAN, zhuZhi: fenZuJieGuo.si[0], changDu: 1 };
        }

        // 三带一
        if (n === 4 && fenZuJieGuo.san.length === 1 && fenZuJieGuo.dan.length === 1) {
            return { xing: PAI_XING.SAN_DAI_YI, zhuZhi: fenZuJieGuo.san[0], changDu: 1 };
        }

        // 三带二
        if (n === 5 && fenZuJieGuo.san.length === 1 && fenZuJieGuo.dui.length === 1) {
            return { xing: PAI_XING.SAN_DAI_ER, zhuZhi: fenZuJieGuo.san[0], changDu: 1 };
        }

        // 四带二（可以是两单或一对）
        if (n === 6 && fenZuJieGuo.si.length === 1) {
            if (fenZuJieGuo.dan.length === 2 || fenZuJieGuo.dui.length === 1) {
                return { xing: PAI_XING.SI_DAI_ER, zhuZhi: fenZuJieGuo.si[0], changDu: 1 };
            }
        }

        // 顺子：5张或以上连续单张（不含2和王）
        if (n >= 5 && fenZuJieGuo.dan.length === n) {
            const zhiList = fenZuJieGuo.dan;
            if (shiFouLianXu(zhiList) && zhiList[0] <= PAI_ZHI.A) {
                return { xing: PAI_XING.SHUN_ZI, zhuZhi: zhiList[0], changDu: n };
            }
        }

        // 连对：3对或以上连续对子（不含2和王）
        if (n >= 6 && n % 2 === 0 && fenZuJieGuo.dui.length === n / 2) {
            const zhiList = fenZuJieGuo.dui;
            if (shiFouLianXu(zhiList) && zhiList[0] <= PAI_ZHI.A) {
                return { xing: PAI_XING.LIAN_DUI, zhuZhi: zhiList[0], changDu: zhiList.length };
            }
        }

        // 飞机（不带）：2个或以上连续三张
        if (n >= 6 && n % 3 === 0 && fenZuJieGuo.san.length === n / 3) {
            const zhiList = fenZuJieGuo.san;
            if (shiFouLianXu(zhiList) && zhiList[0] <= PAI_ZHI.A) {
                return { xing: PAI_XING.FEI_JI, zhuZhi: zhiList[0], changDu: zhiList.length };
            }
        }

        // 飞机带单：连续三张 + 同数量单张
        if (n >= 8 && n % 4 === 0) {
            const feiJiShu = n / 4;
            if (fenZuJieGuo.san.length === feiJiShu && 
                fenZuJieGuo.dan.length === feiJiShu &&
                shiFouLianXu(fenZuJieGuo.san) &&
                fenZuJieGuo.san[0] <= PAI_ZHI.A) {
                return { xing: PAI_XING.FEI_JI_DAI_DAN, zhuZhi: fenZuJieGuo.san[0], changDu: feiJiShu };
            }
        }

        // 飞机带对：连续三张 + 同数量对子
        if (n >= 10 && n % 5 === 0) {
            const feiJiShu = n / 5;
            if (fenZuJieGuo.san.length === feiJiShu && 
                fenZuJieGuo.dui.length === feiJiShu &&
                shiFouLianXu(fenZuJieGuo.san) &&
                fenZuJieGuo.san[0] <= PAI_ZHI.A) {
                return { xing: PAI_XING.FEI_JI_DAI_DUI, zhuZhi: fenZuJieGuo.san[0], changDu: feiJiShu };
            }
        }

        return { xing: PAI_XING.WU_XIAO, zhuZhi: 0, changDu: 0 };
    }

    /**
     * 判断出牌是否有效
     * @param {Array} chuPai 要出的牌
     * @param {Array} shouPai 手牌
     * @param {Object} shangJiaPaiXing 上家出牌牌型（null表示自由出牌）
     * @returns {Object} {valid: 是否有效, reason: 原因}
     */
    function yanZhengChuPai(chuPai, shouPai, shangJiaPaiXing) {
        // 检查是否为空
        if (!chuPai || chuPai.length === 0) {
            return { valid: false, reason: '请选择要出的牌' };
        }

        // 检查是否拥有这些牌
        const shouPaiIds = new Set(shouPai.map(p => p.id));
        for (const pai of chuPai) {
            if (!shouPaiIds.has(pai.id)) {
                return { valid: false, reason: '你没有这些牌' };
            }
        }

        // 解析牌型
        const paiXing = jieXiPaiXing(chuPai);
        
        if (paiXing.xing === PAI_XING.WU_XIAO) {
            return { valid: false, reason: '无效的牌型组合' };
        }

        // 自由出牌（首出或接风）
        if (!shangJiaPaiXing || shangJiaPaiXing.xing === PAI_XING.WU_XIAO) {
            return { valid: true, paiXing: paiXing };
        }

        // 王炸最大
        if (paiXing.xing === PAI_XING.WANG_ZHA) {
            return { valid: true, paiXing: paiXing };
        }

        // 炸弹可以压任何非炸弹牌型
        if (paiXing.xing === PAI_XING.ZHA_DAN) {
            if (shangJiaPaiXing.xing !== PAI_XING.ZHA_DAN && 
                shangJiaPaiXing.xing !== PAI_XING.WANG_ZHA) {
                return { valid: true, paiXing: paiXing };
            }
            // 炸弹压炸弹，比大小
            if (shangJiaPaiXing.xing === PAI_XING.ZHA_DAN) {
                if (paiXing.zhuZhi > shangJiaPaiXing.zhuZhi) {
                    return { valid: true, paiXing: paiXing };
                } else {
                    return { valid: false, reason: '炸弹太小，压不过' };
                }
            }
            return { valid: false, reason: '王炸最大' };
        }

        // 同牌型比较
        if (paiXing.xing === shangJiaPaiXing.xing && 
            paiXing.changDu === shangJiaPaiXing.changDu) {
            if (paiXing.zhuZhi > shangJiaPaiXing.zhuZhi) {
                return { valid: true, paiXing: paiXing };
            } else {
                return { valid: false, reason: '牌太小，压不过' };
            }
        }

        return { valid: false, reason: '牌型不匹配' };
    }

    /**
     * 检查是否可以过牌（不出）
     * @param {Object} shangJiaPaiXing 上家牌型
     * @returns {boolean}
     */
    function keYiGuo(shangJiaPaiXing) {
        // 首出不能过
        return shangJiaPaiXing && shangJiaPaiXing.xing !== PAI_XING.WU_XIAO;
    }

    /**
     * 计算倍数
     * @param {number} zhaDanShu 炸弹数量
     * @param {number} diFen 底分
     * @param {boolean} jiaoFen 是否叫分
     * @returns {number}
     */
    function jiSuanBeiShu(zhaDanShu, diFen, jiaoFen) {
        let beiShu = diFen;
        // 每个炸弹翻倍
        beiShu *= Math.pow(2, zhaDanShu);
        return beiShu;
    }

    /**
     * 判断是否获胜（手牌出完）
     * @param {Array} shouPai 手牌
     * @returns {boolean}
     */
    function shiFouHuoSheng(shouPai) {
        return shouPai && shouPai.length === 0;
    }

    /**
     * 获取牌面显示文本
     * @param {number} zhi 牌值
     * @returns {string}
     */
    function getPaiMian(zhi) {
        if (zhi === PAI_ZHI.XIAO_WANG) return '🃏';
        if (zhi === PAI_ZHI.DA_WANG) return '👑';
        if (zhi >= PAI_ZHI.SAN && zhi <= PAI_ZHI.SHI) return String(zhi);
        if (zhi === PAI_ZHI.J) return 'J';
        if (zhi === PAI_ZHI.Q) return 'Q';
        if (zhi === PAI_ZHI.K) return 'K';
        if (zhi === PAI_ZHI.A) return 'A';
        if (zhi === PAI_ZHI.ER) return '2';
        return '';
    }

    /**
     * 获取花色符号
     * @param {number} hua 花色
     * @returns {string}
     */
    function getHuaSeFuHao(hua) {
        switch (hua) {
            case HUA_SE.HEI_TAO: return '♠';
            case HUA_SE.HONG_TAO: return '♥';
            case HUA_SE.MEI_HUA: return '♣';
            case HUA_SE.FANG_KUAI: return '♦';
            default: return '';
        }
    }

    /**
     * 判断是否红色花色
     * @param {number} hua 花色
     * @returns {boolean}
     */
    function shiHongSe(hua) {
        return hua === HUA_SE.HONG_TAO || hua === HUA_SE.FANG_KUAI;
    }

    return {
        PAI_ZHI,
        HUA_SE,
        PAI_XING,
        PAI_XING_NAME,
        chuangJianPaiZu,
        xiPai,
        faPai,
        paiXu,
        tongJiPaiZhi,
        fenZu,
        jieXiPaiXing,
        yanZhengChuPai,
        keYiGuo,
        jiSuanBeiShu,
        shiFouHuoSheng,
        getPaiMian,
        getHuaSeFuHao,
        shiHongSe
    };
})();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = GameRules;
}
