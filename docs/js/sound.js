/**
 * 斗地主音效模块（高级合成版）
 * 使用 Web Audio API 生成更厚实、有质感的音效
 */

const SoundManager = (function() {
    'use strict';

    let audioContext = null;
    let masterGain = null;
    let enabled = true;
    let currentStyle = 'guofeng';

    /**
     * 初始化音效
     */
    function init() {
        try {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            masterGain = audioContext.createGain();
            masterGain.gain.value = 0.72;
            masterGain.connect(audioContext.destination);
        } catch (e) {
            console.warn('Web Audio API 不支持');
        }
    }

    function ensureContext() {
        if (audioContext && audioContext.state === 'suspended') {
            audioContext.resume();
        }
    }

    function toggle() {
        enabled = !enabled;
        return enabled;
    }

    function setEnabled(e) {
        enabled = e;
    }

    function isEnabled() {
        return enabled;
    }

    function setStyle(style) {
        currentStyle = style;
    }

    function t() {
        return audioContext.currentTime;
    }

    /* ---------- 通用合成工具 ---------- */

    // 生成一段白噪声缓冲
    function makeNoise(duration) {
        const len = Math.max(1, Math.floor(audioContext.sampleRate * duration));
        const buffer = audioContext.createBuffer(1, len, audioContext.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        return buffer;
    }

    // 播放一段带滤波与包络的噪声（卡牌摩擦/爆裂）
    function playNoise(o) {
        const duration = o.duration || 0.1;
        const start = t() + (o.when || 0);
        const src = audioContext.createBufferSource();
        src.buffer = makeNoise(duration);

        const filter = audioContext.createBiquadFilter();
        filter.type = o.type || 'highpass';
        filter.frequency.setValueAtTime(o.freq || 2000, start);
        if (o.sweepTo) {
            filter.frequency.exponentialRampToValueAtTime(o.sweepTo, start + duration);
        }
        filter.Q.value = o.q || 0.7;

        const g = audioContext.createGain();
        const peak = o.gain || 0.2;
        const attack = o.attack || 0.004;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(peak, start + attack);
        g.gain.exponentialRampToValueAtTime(0.001, start + duration);

        src.connect(filter);
        filter.connect(g);
        g.connect(masterGain);
        src.start(start);
        src.stop(start + duration + 0.02);
    }

    // 播放一个带包络的振荡音
    function playTone(o) {
        const duration = o.duration || 0.2;
        const start = t() + (o.when || 0);
        const osc = audioContext.createOscillator();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(o.freq || 440, start);
        if (o.sweepTo) {
            osc.frequency.exponentialRampToValueAtTime(o.sweepTo, start + duration);
        }
        if (o.detune) osc.detune.value = o.detune;

        let node = osc;
        if (o.filterFreq) {
            const f = audioContext.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = o.filterFreq;
            osc.connect(f);
            node = f;
        }

        const g = audioContext.createGain();
        const peak = o.gain || 0.2;
        const attack = o.attack || 0.01;
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(peak, start + attack);
        g.gain.exponentialRampToValueAtTime(o.decayTo || 0.001, start + duration);

        node.connect(g);
        g.connect(masterGain);
        osc.start(start);
        osc.stop(start + duration + 0.03);
    }

    /**
     * 播放音效
     */
    function play(type) {
        if (!enabled || !audioContext) return;
        ensureContext();

        switch (type) {
            case 'deal':     playDealSound(); break;
            case 'play':     playPlaySound(); break;
            case 'pass':     playPassSound(); break;
            case 'bomb':     playBombSound(); break;
            case 'rocket':   playRocketSound(); break;
            case 'combo':    playComboSound(); break;
            case 'win':      playWinSound(); break;
            case 'lose':     playLoseSound(); break;
            case 'click':    playClickSound(); break;
            case 'landlord': playLandlordSound(); break;
        }
    }

    /* ---------- 各类音效 ---------- */

    // 发牌：轻快的连续洗牌声
    function playDealSound() {
        for (let i = 0; i < 3; i++) {
            playNoise({ duration: 0.05, type: 'bandpass', freq: 1700, q: 1.2, gain: 0.16, attack: 0.002, when: i * 0.045 });
        }
    }

    // 出牌：甩牌摩擦 + 落桌轻击
    function playPlaySound() {
        playNoise({ duration: 0.09, type: 'highpass', freq: 1900, q: 0.6, gain: 0.22, attack: 0.003, sweepTo: 650 });
        playTone({ freq: 200, type: currentStyle === 'guofeng' ? 'sine' : 'triangle', duration: 0.08, gain: 0.18, attack: 0.002, filterFreq: 900, sweepTo: 150 });
    }

    // 不出：柔和的低频拂过
    function playPassSound() {
        playNoise({ duration: 0.18, type: 'lowpass', freq: 950, q: 0.5, gain: 0.12, attack: 0.02, sweepTo: 320 });
        playTone({ freq: 240, type: 'sine', duration: 0.16, gain: 0.07, attack: 0.02, sweepTo: 170 });
    }

    // 炸弹：分层爆破（低频下坠 + 爆裂噪声 + 躯干）
    function playBombSound() {
        playTone({ freq: 130, type: 'sine', duration: 0.45, gain: 0.32, attack: 0.004, sweepTo: 42 });
        playNoise({ duration: 0.4, type: 'lowpass', freq: 2400, q: 0.8, gain: 0.3, attack: 0.002, sweepTo: 200 });
        playTone({ freq: 90, type: 'square', duration: 0.22, gain: 0.14, attack: 0.003, sweepTo: 58, filterFreq: 500 });
    }

    // 王炸：上升啸叫 + 闪光 + 爆炸
    function playRocketSound() {
        playTone({ freq: 220, type: 'sawtooth', duration: 0.34, gain: 0.16, attack: 0.01, sweepTo: 1400, filterFreq: 3200 });
        for (let i = 0; i < 4; i++) {
            playTone({ freq: 1200 + i * 320, type: 'triangle', duration: 0.08, gain: 0.08, attack: 0.002, when: 0.06 + i * 0.06 });
        }
        setTimeout(() => { if (enabled && audioContext) playBombSound(); }, 360);
    }

    // 特殊牌型：轻盈金光掠过 + 清亮叮咚（顺子/飞机/三带/四带二反馈）
    function playComboSound() {
        playNoise({ duration: 0.22, type: 'bandpass', freq: 1100, q: 0.9, gain: 0.10, attack: 0.01, sweepTo: 3200 });
        playTone({ freq: 783.99, type: 'triangle', duration: 0.16, gain: 0.10, attack: 0.005 });           // G5
        playTone({ freq: 1174.66, type: 'sine', duration: 0.22, gain: 0.06, attack: 0.005, when: 0.05 });  // D6 点缀
    }

    // 胜利：大三和弦琶音 + 收尾铃声
    function playWinSound() {
        const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
        notes.forEach((f, i) => {
            playTone({ freq: f, type: 'triangle', duration: 0.5, gain: 0.17, attack: 0.01, when: i * 0.13 });
            playTone({ freq: f * 2, type: 'sine', duration: 0.38, gain: 0.045, attack: 0.01, when: i * 0.13 });
        });
        playTone({ freq: 1046.5, type: 'sine', duration: 0.8, gain: 0.12, attack: 0.01, when: 0.56 });
        playTone({ freq: 1567.98, type: 'sine', duration: 0.8, gain: 0.06, attack: 0.01, when: 0.56 });
    }

    // 失败：柔和下行
    function playLoseSound() {
        const notes = [392, 329.63, 261.63, 220]; // G4 E4 C4 A3
        notes.forEach((f, i) => {
            playTone({ freq: f, type: 'triangle', duration: 0.46, gain: 0.14, attack: 0.02, when: i * 0.14, filterFreq: 1700 });
        });
    }

    // 点击：轻柔的“嗒”
    function playClickSound() {
        playNoise({ duration: 0.025, type: 'highpass', freq: 3200, q: 0.5, gain: 0.05, attack: 0.001 });
        playTone({ freq: 420, type: 'sine', duration: 0.04, gain: 0.07, attack: 0.001, filterFreq: 1200 });
    }

    // 叫地主：简短上行号角
    function playLandlordSound() {
        playTone({ freq: 392, type: 'triangle', duration: 0.18, gain: 0.16, attack: 0.005 });          // G4
        playTone({ freq: 587.33, type: 'triangle', duration: 0.34, gain: 0.18, attack: 0.005, when: 0.12 }); // D5
        playTone({ freq: 1174.66, type: 'sine', duration: 0.4, gain: 0.07, attack: 0.01, when: 0.16 });  // D6 点缀
    }

    return {
        init,
        toggle,
        setEnabled,
        isEnabled,
        setStyle,
        play
    };
})();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = SoundManager;
}
