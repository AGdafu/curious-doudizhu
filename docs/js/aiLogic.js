/**
 * 斗地主AI逻辑模块
 * 实现AI出牌策略
 */

const AILogic = (function() {
    'use strict';

    const { PAI_ZHI, PAI_XING, paiXu, tongJiPaiZhi, fenZu, jieXiPaiXing, yanZhengChuPai } = GameRules;

    /**
     * AI难度等级
     */
    const NAN_DU = {
        JIAN_DAN: 1,
        ZHONG_DENG: 2,
        KUN_NAN: 3
    };

    let dangQianNanDu = NAN_DU.ZHONG_DENG;

    /**
     * 设置AI难度
     * @param {number} nanDu 难度等级
     */
    function sheZhiNanDu(nanDu) {
        dangQianNanDu = nanDu;
    }

    /**
     * 计算一张牌作为"垫牌/带牌"丢出去的代价，越小越该丢。
     * 真人打牌的直觉：优先丢小的单张，尽量留住 2 / 大小王，
     * 也尽量不拆对子、三张、炸弹。
     * @param {number} zhi 牌值
     * @param {number} count 该牌值在手牌里的张数（拆牌型要受罚）
     * @returns {number}
     */
    function dianPaiDaiJia(zhi, count) {
        if (count >= 4) return 3000 + zhi;   // 拆炸弹，几乎不干
        if (count === 3) return 1000 + zhi;  // 拆三张，很不划算
        if (count === 2) return 100 + zhi;   // 拆对子，能不拆就不拆
        // 单张：普通牌按牌值大小（小牌最该丢）；2 / 大小王属于高价值，尽量留着
        if (zhi <= PAI_ZHI.A) return zhi;     // 3~A -> 3~14
        return 200 + zhi;                     // 2 / 小王 / 大王 -> 215~217
    }

    /**
     * 从手牌里挑出 ge 张最适合当"垫牌"的牌（最没用、最不破坏牌型）。
     * 用于三带一(ge=1)、四带二(ge=2)。
     * @param {Array} paiXuPai 排好序的全部手牌（大到小）
     * @param {Map} tongJi 牌值->张数
     * @param {Set<number>} paiChuZhi 需要排除的牌值（主牌已占用）
     * @param {number} ge 需要几张
     * @returns {Array|null} 凑不齐返回 null
     */
    function tiaoDianPai(paiXuPai, tongJi, paiChuZhi, ge) {
        const houXuan = paiXuPai
            .filter(p => !paiChuZhi.has(p.zhi))
            .map(p => ({ pai: p, daiJia: dianPaiDaiJia(p.zhi, tongJi.get(p.zhi) || 1) }))
            .sort((a, b) => a.daiJia - b.daiJia);
        if (houXuan.length < ge) return null;
        return houXuan.slice(0, ge).map(x => x.pai);
    }

    /**
     * 为三带二挑一个最该带出去的对子（优先纯对子、牌值小，尽量不拆三张/炸弹）。
     * @returns {Array|null} 两张牌，凑不齐返回 null
     */
    function tiaoDuiKicker(paiXuPai, fenZuJieGuo, paiChuZhi) {
        const houXuanZhi = [];
        for (const z of fenZuJieGuo.dui) if (!paiChuZhi.has(z)) houXuanZhi.push({ zhi: z, daiJia: z });        // 纯对子最优
        for (const z of fenZuJieGuo.san) if (!paiChuZhi.has(z)) houXuanZhi.push({ zhi: z, daiJia: 1000 + z }); // 拆三张
        for (const z of fenZuJieGuo.si)  if (!paiChuZhi.has(z)) houXuanZhi.push({ zhi: z, daiJia: 3000 + z }); // 拆炸弹
        if (houXuanZhi.length === 0) return null;
        houXuanZhi.sort((a, b) => a.daiJia - b.daiJia);
        return paiXuPai.filter(p => p.zhi === houXuanZhi[0].zhi).slice(0, 2);
    }

    /**
     * 分析手牌，生成所有可能的出牌组合
     * @param {Array} shouPai 手牌
     * @returns {Object} 按牌型分组的所有可能组合
     */
    function fenXiShouPai(shouPai) {
        const paiXuPai = paiXu(shouPai);
        const tongJi = tongJiPaiZhi(shouPai);
        const fenZuJieGuo = fenZu(tongJi);
        
        const zuHe = {
            danZhang: [],
            duiZi: [],
            sanZhang: [],
            sanDaiYi: [],
            sanDaiEr: [],
            shunZi: [],
            lianDui: [],
            feiJi: [],
            feiJiDaiDan: [],
            feiJiDaiDui: [],
            zhaDan: [],
            wangZha: [],
            siDaiEr: []
        };

        // 单张
        for (const zhi of fenZuJieGuo.dan) {
            const pai = paiXuPai.find(p => p.zhi === zhi);
            if (pai) zuHe.danZhang.push([pai]);
        }
        for (const zhi of fenZuJieGuo.dui) {
            const pai = paiXuPai.find(p => p.zhi === zhi);
            if (pai) zuHe.danZhang.push([pai]);
        }
        for (const zhi of fenZuJieGuo.san) {
            const pai = paiXuPai.find(p => p.zhi === zhi);
            if (pai) zuHe.danZhang.push([pai]);
        }
        for (const zhi of fenZuJieGuo.si) {
            const pai = paiXuPai.find(p => p.zhi === zhi);
            if (pai) zuHe.danZhang.push([pai]);
        }

        // 对子
        for (const zhi of fenZuJieGuo.dui) {
            const dui = paiXuPai.filter(p => p.zhi === zhi);
            zuHe.duiZi.push(dui);
        }
        for (const zhi of fenZuJieGuo.san) {
            const dui = paiXuPai.filter(p => p.zhi === zhi).slice(0, 2);
            zuHe.duiZi.push(dui);
        }
        for (const zhi of fenZuJieGuo.si) {
            const dui = paiXuPai.filter(p => p.zhi === zhi).slice(0, 2);
            zuHe.duiZi.push(dui);
        }

        // 三张
        for (const zhi of fenZuJieGuo.san) {
            const san = paiXuPai.filter(p => p.zhi === zhi);
            zuHe.sanZhang.push(san);
        }
        for (const zhi of fenZuJieGuo.si) {
            const san = paiXuPai.filter(p => p.zhi === zhi).slice(0, 3);
            zuHe.sanZhang.push(san);
        }

        // 三带一：每个三张只配一个"最该丢"的单张（带的牌不影响大小比较，只挑最没用的垫）
        for (const sanZhi of fenZuJieGuo.san) {
            const san = paiXuPai.filter(p => p.zhi === sanZhi);
            const dianPai = tiaoDianPai(paiXuPai, tongJi, new Set([sanZhi]), 1);
            if (dianPai) {
                zuHe.sanDaiYi.push([...san, ...dianPai]);
            }
        }

        // 三带二：每个三张只配一个"最该丢"的对子
        for (const sanZhi of fenZuJieGuo.san) {
            const san = paiXuPai.filter(p => p.zhi === sanZhi);
            const dui = tiaoDuiKicker(paiXuPai, fenZuJieGuo, new Set([sanZhi]));
            if (dui && dui.length === 2) {
                zuHe.sanDaiEr.push([...san, ...dui]);
            }
        }

        // 炸弹
        for (const zhi of fenZuJieGuo.si) {
            const zha = paiXuPai.filter(p => p.zhi === zhi);
            zuHe.zhaDan.push(zha);
        }

        // 王炸
        if (tongJi.has(PAI_ZHI.XIAO_WANG) && tongJi.has(PAI_ZHI.DA_WANG)) {
            const wangZha = paiXuPai.filter(p => p.zhi >= PAI_ZHI.XIAO_WANG);
            zuHe.wangZha.push(wangZha);
        }

        // 四带二：带两张"最该丢"的牌（不再永远带最大的两张）
        for (const siZhi of fenZuJieGuo.si) {
            const si = paiXuPai.filter(p => p.zhi === siZhi);
            const dianPai = tiaoDianPai(paiXuPai, tongJi, new Set([siZhi]), 2);
            if (dianPai && dianPai.length === 2) {
                zuHe.siDaiEr.push([...si, ...dianPai]);
            }
        }

        // 顺子
        const shunZiZhiList = [...fenZuJieGuo.dan].filter(z => z <= PAI_ZHI.A).sort((a, b) => a - b);
        for (let len = 5; len <= shunZiZhiList.length; len++) {
            for (let start = 0; start <= shunZiZhiList.length - len; start++) {
                const subList = shunZiZhiList.slice(start, start + len);
                let lianXu = true;
                for (let i = 1; i < subList.length; i++) {
                    if (subList[i] !== subList[i - 1] + 1) {
                        lianXu = false;
                        break;
                    }
                }
                if (lianXu) {
                    const shunZi = subList.map(zhi => paiXuPai.find(p => p.zhi === zhi));
                    zuHe.shunZi.push(shunZi);
                }
            }
        }

        // 连对
        const lianDuiZhiList = [...fenZuJieGuo.dui].filter(z => z <= PAI_ZHI.A).sort((a, b) => a - b);
        for (let len = 3; len <= lianDuiZhiList.length; len++) {
            for (let start = 0; start <= lianDuiZhiList.length - len; start++) {
                const subList = lianDuiZhiList.slice(start, start + len);
                let lianXu = true;
                for (let i = 1; i < subList.length; i++) {
                    if (subList[i] !== subList[i - 1] + 1) {
                        lianXu = false;
                        break;
                    }
                }
                if (lianXu) {
                    const lianDui = subList.flatMap(zhi => paiXuPai.filter(p => p.zhi === zhi).slice(0, 2));
                    zuHe.lianDui.push(lianDui);
                }
            }
        }

        // 飞机（不带）
        const feiJiZhiList = [...fenZuJieGuo.san].filter(z => z <= PAI_ZHI.A).sort((a, b) => a - b);
        for (let len = 2; len <= feiJiZhiList.length; len++) {
            for (let start = 0; start <= feiJiZhiList.length - len; start++) {
                const subList = feiJiZhiList.slice(start, start + len);
                let lianXu = true;
                for (let i = 1; i < subList.length; i++) {
                    if (subList[i] !== subList[i - 1] + 1) {
                        lianXu = false;
                        break;
                    }
                }
                if (lianXu) {
                    const feiJi = subList.flatMap(zhi => paiXuPai.filter(p => p.zhi === zhi));
                    zuHe.feiJi.push(feiJi);
                }
            }
        }

        return zuHe;
    }

    /**
     * 找出能压过上家的所有牌组合
     * @param {Array} shouPai 手牌
     * @param {Object} shangJiaPaiXing 上家牌型
     * @returns {Array} 可出的牌组合列表
     */
    function zhaoKeChuDePai(shouPai, shangJiaPaiXing) {
        const zuHe = fenXiShouPai(shouPai);
        const keChuPai = [];

        if (!shangJiaPaiXing || shangJiaPaiXing.xing === PAI_XING.WU_XIAO) {
            // 自由出牌，返回所有组合
            return Object.values(zuHe).flat().filter(arr => arr.length > 0);
        }

        const { xing, zhuZhi, changDu } = shangJiaPaiXing;

        // 王炸可以压任何牌
        if (zuHe.wangZha.length > 0 && xing !== PAI_XING.WANG_ZHA) {
            keChuPai.push(...zuHe.wangZha);
        }

        // 炸弹可以压非炸弹
        if (xing !== PAI_XING.WANG_ZHA) {
            for (const zha of zuHe.zhaDan) {
                const zhaPaiXing = jieXiPaiXing(zha);
                if (xing !== PAI_XING.ZHA_DAN || zhaPaiXing.zhuZhi > zhuZhi) {
                    keChuPai.push(zha);
                }
            }
        }

        // 同牌型比较
        switch (xing) {
            case PAI_XING.DAN_ZHANG:
                for (const pai of zuHe.danZhang) {
                    if (pai[0].zhi > zhuZhi) {
                        keChuPai.push(pai);
                    }
                }
                break;

            case PAI_XING.DUI_ZI:
                for (const dui of zuHe.duiZi) {
                    if (dui[0].zhi > zhuZhi) {
                        keChuPai.push(dui);
                    }
                }
                break;

            case PAI_XING.SAN_ZHANG:
                for (const san of zuHe.sanZhang) {
                    if (san[0].zhi > zhuZhi) {
                        keChuPai.push(san);
                    }
                }
                break;

            case PAI_XING.SAN_DAI_YI:
                for (const sd of zuHe.sanDaiYi) {
                    const sdPaiXing = jieXiPaiXing(sd);
                    if (sdPaiXing.zhuZhi > zhuZhi) {
                        keChuPai.push(sd);
                    }
                }
                break;

            case PAI_XING.SAN_DAI_ER:
                for (const sd of zuHe.sanDaiEr) {
                    const sdPaiXing = jieXiPaiXing(sd);
                    if (sdPaiXing.zhuZhi > zhuZhi) {
                        keChuPai.push(sd);
                    }
                }
                break;

            case PAI_XING.SHUN_ZI:
                for (const sz of zuHe.shunZi) {
                    if (sz.length === changDu && sz[0].zhi > zhuZhi) {
                        keChuPai.push(sz);
                    }
                }
                break;

            case PAI_XING.LIAN_DUI:
                for (const ld of zuHe.lianDui) {
                    if (ld.length / 2 === changDu && ld[0].zhi > zhuZhi) {
                        keChuPai.push(ld);
                    }
                }
                break;

            case PAI_XING.FEI_JI:
                for (const fj of zuHe.feiJi) {
                    if (fj.length / 3 === changDu && fj[0].zhi > zhuZhi) {
                        keChuPai.push(fj);
                    }
                }
                break;

            case PAI_XING.ZHA_DAN:
                // 已在上面处理
                break;
        }

        return keChuPai;
    }

    /**
     * AI选择出牌
     * @param {Array} shouPai 手牌
     * @param {Object} shangJiaPaiXing 上家牌型（null表示首出）
     * @param {boolean} shiDiZhu 是否是地主
     * @param {Object} youXiZhuangTai 游戏状态
     * @returns {Object} {pai: 要出的牌, guo: 是否过牌}
     */
    function xuanZeChuPai(shouPai, shangJiaPaiXing, shiDiZhu, youXiZhuangTai) {
        // 如果是首出
        if (!shangJiaPaiXing || shangJiaPaiXing.xing === PAI_XING.WU_XIAO) {
            return shouCiChuPai(shouPai, shiDiZhu);
        }

        // 找出能压的牌
        const keChuPai = zhaoKeChuDePai(shouPai, shangJiaPaiXing);

        if (keChuPai.length === 0) {
            // 没有能压的牌，过
            return { pai: null, guo: true };
        }

        // 根据难度选择策略
        switch (dangQianNanDu) {
            case NAN_DU.JIAN_DAN:
                return jianDanCeLue(keChuPai, shouPai);
            case NAN_DU.ZHONG_DENG:
                return zhongDengCeLue(keChuPai, shouPai, shangJiaPaiXing, shiDiZhu);
            case NAN_DU.KUN_NAN:
                return kunNanCeLue(keChuPai, shouPai, shangJiaPaiXing, shiDiZhu, youXiZhuangTai);
            default:
                return zhongDengCeLue(keChuPai, shouPai, shangJiaPaiXing, shiDiZhu);
        }
    }

    /**
     * 首次出牌策略
     */
    function shouCiChuPai(shouPai, shiDiZhu) {
        const zuHe = fenXiShouPai(shouPai);

        // 优先出小牌
        // 1. 先出顺子
        if (zuHe.shunZi.length > 0) {
            const zuiXiaoShun = zuHe.shunZi.reduce((min, curr) => 
                curr[curr.length - 1].zhi < min[min.length - 1].zhi ? curr : min
            );
            return { pai: zuiXiaoShun, guo: false };
        }

        // 2. 出连对
        if (zuHe.lianDui.length > 0) {
            const zuiXiaoLianDui = zuHe.lianDui.reduce((min, curr) =>
                curr[curr.length - 1].zhi < min[min.length - 1].zhi ? curr : min
            );
            return { pai: zuiXiaoLianDui, guo: false };
        }

        // 3. 出三带
        if (zuHe.sanDaiYi.length > 0) {
            const zuiXiaoSanDai = zuHe.sanDaiYi.reduce((min, curr) =>
                curr[0].zhi < min[0].zhi ? curr : min
            );
            return { pai: zuiXiaoSanDai, guo: false };
        }

        if (zuHe.sanDaiEr.length > 0) {
            const zuiXiaoSanDai = zuHe.sanDaiEr.reduce((min, curr) =>
                curr[0].zhi < min[0].zhi ? curr : min
            );
            return { pai: zuiXiaoSanDai, guo: false };
        }

        // 4. 出三张
        if (zuHe.sanZhang.length > 0) {
            const zuiXiaoSan = zuHe.sanZhang.reduce((min, curr) =>
                curr[0].zhi < min[0].zhi ? curr : min
            );
            return { pai: zuiXiaoSan, guo: false };
        }

        // 5. 出对子
        if (zuHe.duiZi.length > 0) {
            const zuiXiaoDui = zuHe.duiZi.reduce((min, curr) =>
                curr[0].zhi < min[0].zhi ? curr : min
            );
            return { pai: zuiXiaoDui, guo: false };
        }

        // 6. 出单张
        if (zuHe.danZhang.length > 0) {
            const zuiXiaoDan = zuHe.danZhang.reduce((min, curr) =>
                curr[0].zhi < min[0].zhi ? curr : min
            );
            return { pai: zuiXiaoDan, guo: false };
        }

        // 7. 实在不行出炸弹
        if (zuHe.zhaDan.length > 0) {
            return { pai: zuHe.zhaDan[0], guo: false };
        }

        if (zuHe.wangZha.length > 0) {
            return { pai: zuHe.wangZha[0], guo: false };
        }

        return { pai: [shouPai[shouPai.length - 1]], guo: false };
    }

    /**
     * 简单策略：出最小的能压的牌
     */
    function jianDanCeLue(keChuPai, shouPai) {
        // 选择最小的牌出
        const zuiXiao = keChuPai.reduce((min, curr) => {
            const minPaiXing = jieXiPaiXing(min);
            const currPaiXing = jieXiPaiXing(curr);
            if (currPaiXing.xing === PAI_XING.WANG_ZHA) return min;
            if (minPaiXing.xing === PAI_XING.WANG_ZHA) return min;
            if (currPaiXing.xing === PAI_XING.ZHA_DAN && minPaiXing.xing !== PAI_XING.ZHA_DAN) return min;
            return currPaiXing.zhuZhi < minPaiXing.zhuZhi ? curr : min;
        });
        return { pai: zuiXiao, guo: false };
    }

    /**
     * 中等策略：考虑是否要压
     */
    function zhongDengCeLue(keChuPai, shouPai, shangJiaPaiXing, shiDiZhu) {
        // 如果只剩很少的牌，全力压
        if (shouPai.length <= 3) {
            const zuiDa = keChuPai.reduce((max, curr) => {
                const maxPaiXing = jieXiPaiXing(max);
                const currPaiXing = jieXiPaiXing(curr);
                return currPaiXing.zhuZhi > maxPaiXing.zhuZhi ? curr : max;
            });
            return { pai: zuiDa, guo: false };
        }

        // 过滤掉炸弹和王炸
        const puTongPai = keChuPai.filter(pai => {
            const paiXing = jieXiPaiXing(pai);
            return paiXing.xing !== PAI_XING.ZHA_DAN && paiXing.xing !== PAI_XING.WANG_ZHA;
        });

        if (puTongPai.length > 0) {
            // 选择最小的普通牌
            const zuiXiao = puTongPai.reduce((min, curr) => {
                const minPaiXing = jieXiPaiXing(min);
                const currPaiXing = jieXiPaiXing(curr);
                return currPaiXing.zhuZhi < minPaiXing.zhuZhi ? curr : min;
            });
            return { pai: zuiXiao, guo: false };
        }

        // 只剩炸弹了，根据情况决定是否出
        // 如果对方牌很少，出炸弹压制
        if (shouPai.length <= 5) {
            return { pai: keChuPai[0], guo: false };
        }

        // 否则过牌
        return { pai: null, guo: true };
    }

    /**
     * 困难策略：更智能的判断
     */
    function kunNanCeLue(keChuPai, shouPai, shangJiaPaiXing, shiDiZhu, youXiZhuangTai) {
        // 基础策略同中等
        const jiChuJieGuo = zhongDengCeLue(keChuPai, shouPai, shangJiaPaiXing, shiDiZhu);

        // 如果是地主，更积极出牌
        if (shiDiZhu && shouPai.length <= 5) {
            if (keChuPai.length > 0) {
                // 出最大的牌快速结束
                const zuiDa = keChuPai.reduce((max, curr) => {
                    const maxPaiXing = jieXiPaiXing(max);
                    const currPaiXing = jieXiPaiXing(curr);
                    return currPaiXing.zhuZhi > maxPaiXing.zhuZhi ? curr : max;
                });
                return { pai: zuiDa, guo: false };
            }
        }

        return jiChuJieGuo;
    }

    /**
     * AI叫地主决策
     * @param {Array} shouPai 手牌
     * @returns {number} 叫分（0-3）
     */
    function jiaoDiZhu(shouPai) {
        let fen = 0;
        const tongJi = tongJiPaiZhi(shouPai);
        const fenZuJieGuo = fenZu(tongJi);

        // 有大王+2分
        if (tongJi.has(PAI_ZHI.DA_WANG)) fen += 1;
        // 有小王+1分
        if (tongJi.has(PAI_ZHI.XIAO_WANG)) fen += 0.5;
        // 有炸弹+1分
        if (fenZuJieGuo.si.length > 0) fen += fenZuJieGuo.si.length;
        // 有2+0.5分
        if (tongJi.has(PAI_ZHI.ER)) {
            const erCount = tongJi.get(PAI_ZHI.ER);
            fen += erCount * 0.3;
        }

        // 根据难度调整
        if (dangQianNanDu === NAN_DU.JIAN_DAN) {
            fen *= 0.7;
        } else if (dangQianNanDu === NAN_DU.KUN_NAN) {
            fen *= 1.2;
        }

        // 返回整数分数
        if (fen >= 2.5) return 3;
        if (fen >= 1.5) return 2;
        if (fen >= 0.8) return 1;
        return 0;
    }

    return {
        NAN_DU,
        sheZhiNanDu,
        fenXiShouPai,
        zhaoKeChuDePai,
        xuanZeChuPai,
        jiaoDiZhu
    };
})();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = AILogic;
}
