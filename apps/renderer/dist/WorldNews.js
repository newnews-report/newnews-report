import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, Audio, Img, Sequence } from 'remotion';
// ── Subtitle chunk with entrance animation ────────────────────────────────────
const SubtitleChunk = ({ text }) => {
    const localFrame = useCurrentFrame();
    const slideY = interpolate(localFrame, [0, 8], [20, 0], { extrapolateRight: 'clamp' });
    const opacity = interpolate(localFrame, [0, 6], [0, 1], { extrapolateRight: 'clamp' });
    const chars = text.replace(/\s/g, '').length;
    const fontSize = chars <= 10 ? 60 : chars <= 17 ? 54 : 48;
    return (_jsx(AbsoluteFill, { style: {
            display: 'flex', flexDirection: 'column',
            justifyContent: 'flex-end', alignItems: 'center',
            // 354px from bottom — clears the logo bar (340px) with a 14px gap
            padding: '0 36px 354px 36px',
        }, children: _jsx("div", { style: { transform: `translateY(${slideY}px)`, opacity, textAlign: 'center', maxWidth: '100%' }, children: _jsx("span", { style: {
                    fontSize, fontWeight: 900, color: '#FFFFFF',
                    wordBreak: 'keep-all', lineHeight: 1.4, display: 'block', whiteSpace: 'pre-wrap',
                    // Stroke effect — no background box
                    textShadow: '2px 2px 0 #000, -2px 2px 0 #000, 2px -2px 0 #000, -2px -2px 0 #000, 0 0 18px rgba(0,0,0,1)',
                }, children: text }) }) }));
};
// ── Sentence splitter → timed Sequence array ─────────────────────────────────
function buildSubtitles(text, dur) {
    if (!text || dur <= 0)
        return [];
    const clean = text.replace(/[\n\r]+/g, ' ').trim();
    const chunks = [];
    let start = 0;
    for (let i = 0; i < clean.length; i++) {
        if (/[.!?。！？]/.test(clean[i]) && (i + 1 >= clean.length || clean[i + 1] === ' ')) {
            const s = clean.slice(start, i + 1).trim();
            if (s)
                chunks.push({ text: s, isSentence: true });
            start = i + 2;
        }
    }
    const tail = clean.slice(start).trim();
    if (tail)
        chunks.push({ text: tail, isSentence: false });
    if (!chunks.length)
        return [];
    const weight = (c) => {
        const h = (c.text.match(/[\uAC00-\uD7AF]/g) || []).length;
        const l = (c.text.match(/[a-zA-Z]+/g) || []).length * 2;
        const n = (c.text.match(/\d+/g) || []).reduce((a, v) => a + (v.length <= 2 ? 3 : v.length <= 4 ? 5 : 7), 0);
        return Math.max(1, h + l + n + (c.isSentence ? 3 : 0));
    };
    const total = chunks.reduce((a, c) => a + weight(c), 0);
    const MIN = 18;
    let acc = 0;
    return chunks.map((c, i) => {
        const isLast = i === chunks.length - 1;
        const raw = Math.round((weight(c) / total) * dur);
        const d = isLast ? Math.max(MIN, dur - acc) : Math.max(MIN, raw);
        const f = acc;
        acc += d;
        return (_jsx(Sequence, { from: f, durationInFrames: d, children: _jsx(SubtitleChunk, { text: c.text }) }, i));
    });
}
// ── Main component ─────────────────────────────────────────────────────────────
export const WorldNews = ({ thumbnailText, audioPaths, imageUrls = [], scriptText, hookFrames = 0, ctaFrames = 0, bodyFrames = 0, outroFrames = 0, logoFrames = 60, thumbnailFrames = 0, }) => {
    const frame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();
    const hookEnd = thumbnailFrames + hookFrames;
    const ctaEnd = hookEnd + ctaFrames;
    const bodyEnd = ctaEnd + bodyFrames;
    const outroEnd = bodyEnd + outroFrames;
    const resolve = (p) => !p ? '' : (p.startsWith('http') ? p : `file://${p}`);
    // Background image — Ken Burns
    const cf = Math.max(0, frame - thumbnailFrames);
    const imgDur = 5 * fps;
    const imgIdx = Math.floor(cf / imgDur);
    const currentImg = imageUrls[imgIdx % Math.max(1, imageUrls.length)] || '';
    const scale = frame < thumbnailFrames ? 1
        : interpolate(cf % imgDur, [0, imgDur], [1, 1.08]);
    // Thumbnail text
    const thumbLines = (thumbnailText || '오늘의 뉴스').split('\n');
    const maxLen = Math.max(...thumbLines.map(l => l.length));
    const thumbFs = maxLen <= 5 ? 130 : maxLen <= 7 ? 110 : 90;
    const thumbEnter = thumbnailFrames > 0 ? Math.min(1, frame / 12) : 1;
    // Headline bar slide-in (enters once at thumbnailFrames)
    const barLf = Math.max(0, frame - thumbnailFrames);
    const barSlide = interpolate(barLf, [0, 15], [-90, 0], { extrapolateRight: 'clamp' });
    const barFade = interpolate(barLf, [0, 12], [0, 1], { extrapolateRight: 'clamp' });
    // CTA animation
    const ctaLf = frame - hookEnd;
    const ctaFade = ctaFrames > 0 ? interpolate(ctaLf, [0, 8], [0, 1], { extrapolateRight: 'clamp' }) : 0;
    const ctaSlide = ctaFrames > 0 ? interpolate(ctaLf, [0, 12], [50, 0], { extrapolateRight: 'clamp' }) : 0;
    const ctaPulse = ctaFrames > 0 ? 1 + Math.sin(ctaLf * 0.35) * 0.03 : 1;
    // Whether we're showing content (not thumbnail overlay, not logo)
    const inContent = frame >= thumbnailFrames && frame < durationInFrames - logoFrames;
    return (_jsxs(AbsoluteFill, { style: { backgroundColor: '#000', fontFamily: 'Inter, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' }, children: [_jsxs(AbsoluteFill, { style: { overflow: 'hidden' }, children: [currentImg && (_jsx(Img, { src: resolve(currentImg), style: { width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})` } })), _jsx(AbsoluteFill, { style: {
                            background: 'linear-gradient(to bottom, rgba(0,0,0,0.15) 0%, transparent 18%, transparent 50%, rgba(0,0,0,0.55) 75%, rgba(0,0,0,0.8) 100%)'
                        } })] }), inContent && (_jsxs("div", { style: {
                    position: 'absolute', top: 0, left: 0, right: 0,
                    // Deep navy blue gradient — professional broadcast style
                    background: 'linear-gradient(135deg, #001433 0%, #002280 40%, #003399 60%, #001433 100%)',
                    borderLeft: '10px solid #FFFFFF',
                    borderBottom: '5px solid #3399FF',
                    padding: '36px 44px 36px 44px',
                    transform: `translateY(${barSlide}px)`,
                    opacity: barFade,
                    zIndex: 60,
                    boxShadow: '0 8px 40px rgba(0,51,153,0.7)',
                }, children: [_jsx("div", { style: { display: 'flex', justifyContent: 'center', marginBottom: 16 }, children: _jsx("div", { style: {
                                backgroundColor: '#FF1111',
                                color: '#fff', fontSize: 26, fontWeight: 900,
                                letterSpacing: 6, padding: '5px 22px', borderRadius: 2,
                                boxShadow: '0 0 18px rgba(255,17,17,0.65)',
                            }, children: "\uC18D  \uBCF4" }) }), thumbLines.map((line, i) => (_jsx("div", { style: {
                            fontSize: maxLen <= 6 ? 80 : maxLen <= 8 ? 70 : 60,
                            fontWeight: 1000,
                            color: i === 0 ? '#FFFFFF' : '#FFD700',
                            lineHeight: 1.2,
                            wordBreak: 'keep-all',
                            letterSpacing: -2,
                            textAlign: 'center',
                            textShadow: i === 0
                                ? '0 2px 10px rgba(0,0,0,0.7)'
                                : '0 0 24px rgba(255,215,0,0.55), 0 2px 10px rgba(0,0,0,0.7)',
                        }, children: line }, i)))] })), inContent && (_jsx("div", { style: {
                    position: 'absolute', bottom: 0, left: 0, right: 0,
                    background: 'linear-gradient(135deg, #001433 0%, #002280 40%, #003399 60%, #001433 100%)',
                    borderTop: '4px solid #3399FF',
                    height: 340,
                    display: 'flex', justifyContent: 'center', alignItems: 'center',
                    zIndex: 60,
                    boxShadow: '0 -6px 30px rgba(0,51,153,0.6)',
                }, children: _jsx(Img, { src: "http://localhost:4000/logo.png", style: { height: 220, objectFit: 'contain' } }) })), thumbnailFrames > 0 && frame < thumbnailFrames && (_jsxs(AbsoluteFill, { style: { zIndex: 200 }, children: [_jsxs("div", { style: {
                            position: 'absolute', top: 0, left: 0, right: 0,
                            background: 'linear-gradient(135deg, #001433 0%, #002280 40%, #003399 60%, #001433 100%)',
                            borderLeft: '10px solid #FFFFFF',
                            borderBottom: '5px solid #3399FF',
                            padding: '36px 44px 36px 44px',
                            opacity: thumbEnter,
                            boxShadow: '0 8px 40px rgba(0,51,153,0.7)',
                        }, children: [_jsx("div", { style: { display: 'flex', justifyContent: 'center', marginBottom: 16 }, children: _jsx("div", { style: {
                                        backgroundColor: '#FF1111', color: '#fff',
                                        fontSize: 26, fontWeight: 900, letterSpacing: 6,
                                        padding: '5px 22px', borderRadius: 2,
                                        boxShadow: '0 0 18px rgba(255,17,17,0.65)',
                                    }, children: "\uC18D  \uBCF4" }) }), thumbLines.map((line, i) => (_jsx("div", { style: {
                                    fontSize: maxLen <= 6 ? 80 : maxLen <= 8 ? 70 : 60,
                                    fontWeight: 1000,
                                    color: i === 0 ? '#FFFFFF' : '#FFD700',
                                    lineHeight: 1.2, wordBreak: 'keep-all',
                                    letterSpacing: -2, textAlign: 'center',
                                    textShadow: i === 0 ? '0 2px 10px rgba(0,0,0,0.7)' : '0 0 24px rgba(255,215,0,0.55), 0 2px 10px rgba(0,0,0,0.7)',
                                }, children: line }, i)))] }), _jsx(AbsoluteFill, { style: {
                            display: 'flex', flexDirection: 'column',
                            justifyContent: 'center', alignItems: 'center',
                            gap: 20,
                            opacity: thumbEnter,
                            transform: `scale(${0.93 + 0.07 * thumbEnter})`,
                        }, children: _jsxs("div", { style: {
                                display: 'flex', alignItems: 'center', gap: 10,
                                color: 'rgba(255,255,255,0.9)', fontSize: 34, fontWeight: 700,
                                backgroundColor: 'rgba(0,0,0,0.65)',
                                padding: '12px 28px', borderRadius: 50,
                                border: '2px solid rgba(51,153,255,0.6)',
                            }, children: [_jsx("span", { children: "\u25B6" }), _jsx("span", { children: "\uC9C0\uAE08 \uBC14\uB85C \uBCF4\uAE30" })] }) }), _jsx("div", { style: {
                            position: 'absolute', bottom: 0, left: 0, right: 0,
                            background: 'linear-gradient(135deg, #001433 0%, #002280 40%, #003399 60%, #001433 100%)',
                            borderTop: '4px solid #3399FF',
                            height: 340,
                            display: 'flex', justifyContent: 'center', alignItems: 'center',
                            boxShadow: '0 -6px 30px rgba(0,51,153,0.6)',
                        }, children: _jsx(Img, { src: "http://localhost:4000/logo.png", style: { height: 220, objectFit: 'contain' } }) })] })), ctaFrames > 0 && frame >= hookEnd && frame < ctaEnd && (_jsxs(AbsoluteFill, { style: { zIndex: 80 }, children: [_jsx(AbsoluteFill, { style: { backgroundColor: 'rgba(0,0,0,0.72)' } }), _jsx(AbsoluteFill, { style: {
                            display: 'flex', flexDirection: 'column',
                            justifyContent: 'center', alignItems: 'center', gap: 20,
                        }, children: _jsxs("div", { style: {
                                opacity: ctaFade,
                                transform: `translateY(${ctaSlide}px)`,
                                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18,
                            }, children: [_jsx("div", { style: {
                                        fontSize: 38, fontWeight: 700, color: '#fff',
                                        textShadow: '0 2px 10px rgba(0,0,0,0.9)',
                                        textAlign: 'center', letterSpacing: 0.5,
                                    }, children: "\uBE60\uB974\uACE0 \uC815\uD655\uD558\uAC8C, \uD329\uD2B8\uB9CC!" }), _jsxs("div", { style: {
                                        display: 'flex', alignItems: 'center', gap: 16,
                                        backgroundColor: '#FF0000', borderRadius: 50,
                                        padding: '20px 56px',
                                        transform: `scale(${ctaPulse})`,
                                        boxShadow: '0 10px 40px rgba(255,0,0,0.65)',
                                    }, children: [_jsx("span", { style: { fontSize: 46 }, children: "\uD83D\uDD14" }), _jsx("span", { style: { fontSize: 48, fontWeight: 900, color: '#fff', letterSpacing: 1 }, children: "\uAD6C\uB3C5\uD558\uAE30" })] }), _jsx(Img, { src: "http://localhost:4000/logo.png", style: { height: 64, objectFit: 'contain', marginTop: 4 } })] }) })] })), scriptText?.hook && hookFrames > 0 && (_jsx(Sequence, { from: thumbnailFrames, durationInFrames: hookFrames, children: _jsx(AbsoluteFill, { style: { zIndex: 50 }, children: buildSubtitles(scriptText.hook, hookFrames) }) })), scriptText?.body && bodyFrames > 0 && (_jsx(Sequence, { from: ctaEnd, durationInFrames: bodyFrames, children: _jsx(AbsoluteFill, { style: { zIndex: 50 }, children: buildSubtitles(scriptText.body, bodyFrames) }) })), scriptText?.outro && outroFrames > 0 && (_jsx(Sequence, { from: bodyEnd, durationInFrames: outroFrames, children: _jsx(AbsoluteFill, { style: { zIndex: 50 }, children: buildSubtitles(scriptText.outro, outroFrames) }) })), frame >= durationInFrames - logoFrames && (() => {
                const lf = frame - (durationInFrames - logoFrames);
                const fadeIn = Math.min(1, lf / 10);
                const btnScale = interpolate(lf, [0, 12], [0.8, 1], { extrapolateRight: 'clamp' });
                return (_jsxs(AbsoluteFill, { style: {
                        display: 'flex', flexDirection: 'column',
                        justifyContent: 'center', alignItems: 'center',
                        backgroundColor: '#0a1a3a', gap: 28, opacity: fadeIn,
                        zIndex: 150,
                    }, children: [_jsx(Img, { src: "http://localhost:4000/logo.png", style: { width: '50%', filter: 'drop-shadow(0 0 28px rgba(255,255,255,0.2))' } }), _jsxs("div", { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }, children: [_jsx("div", { style: { fontSize: 40, fontWeight: 900, color: '#fff', textAlign: 'center' }, children: "\uB9E4\uC77C \uD575\uC2EC \uB274\uC2A4\uB97C \uBE60\uB974\uAC8C!" }), _jsxs("div", { style: {
                                        display: 'flex', alignItems: 'center', gap: 14,
                                        backgroundColor: '#FF0000', borderRadius: 50, padding: '18px 44px',
                                        transform: `scale(${btnScale})`,
                                        boxShadow: '0 8px 30px rgba(255,0,0,0.5)',
                                    }, children: [_jsx("svg", { width: "34", height: "34", viewBox: "0 0 24 24", fill: "white", children: _jsx("path", { d: "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z" }) }), _jsx("span", { style: { fontSize: 44, fontWeight: 900, color: '#fff', letterSpacing: 1 }, children: "\uAD6C\uB3C5\uD558\uAE30" })] }), _jsx("div", { style: { display: 'flex', gap: 24, marginTop: 4 }, children: [{ icon: '👍', label: '좋아요' }, { icon: '🔔', label: '알림 설정' }, { icon: '↗️', label: '공유하기' }].map(({ icon, label }) => (_jsxs("div", { style: {
                                            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                                            backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 14, padding: '12px 20px',
                                        }, children: [_jsx("span", { style: { fontSize: 36 }, children: icon }), _jsx("span", { style: { fontSize: 22, color: '#ccc', fontWeight: 700 }, children: label })] }, label))) })] })] }));
            })(), audioPaths?.hook && hookFrames > 0 && (_jsx(Sequence, { from: thumbnailFrames, durationInFrames: hookFrames, children: _jsx(Audio, { src: resolve(audioPaths.hook) }) })), ctaFrames > 0 && audioPaths?.cta && (_jsx(Sequence, { from: hookEnd, durationInFrames: ctaFrames, children: _jsx(Audio, { src: resolve(audioPaths.cta) }) })), audioPaths?.body && bodyFrames > 0 && (_jsx(Sequence, { from: ctaEnd, durationInFrames: bodyFrames, children: _jsx(Audio, { src: resolve(audioPaths.body) }) })), audioPaths?.outro && outroFrames > 0 && (_jsx(Sequence, { from: bodyEnd, durationInFrames: outroFrames, children: _jsx(Audio, { src: resolve(audioPaths.outro) }) })), _jsx(Audio, { src: "http://localhost:4000/bgm.mp3", volume: 0.22 })] }));
};
//# sourceMappingURL=WorldNews.js.map