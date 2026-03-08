import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, Audio, Img, Sequence } from 'remotion';
export const WorldNews = ({ thumbnailText, targetPlatform, audioPaths, imageUrls = [], scriptText, hookFrames = 0, bodyFrames = 0, outroFrames = 0, logoFrames = 90 }) => {
    const frame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();
    // Timings
    const hookEnd = hookFrames;
    const bodyEnd = hookEnd + bodyFrames;
    const outroEnd = bodyEnd + outroFrames;
    const resolveAssetUrl = (assetPath) => {
        if (!assetPath)
            return '';
        if (assetPath.startsWith('http://') || assetPath.startsWith('https://'))
            return assetPath;
        return `file://${assetPath}`;
    };
    // Images
    const imageDuration = 5 * fps;
    const imageIndex = Math.floor(frame / imageDuration);
    const currentImageUrl = imageUrls[imageIndex % imageUrls.length] || '';
    const scale = interpolate(frame % imageDuration, [0, imageDuration], [1, 1.1]);
    // Subtitle Component - Impact Highlight Style (Sentence-based)
    const DynamicSubtitles = ({ text, durationInFrames }) => {
        if (!text || durationInFrames <= 0)
            return null;
        // Clean up and split text into sentence-level chunks
        const cleanText = text.replace(/[\n\r]+/g, ' ').trim();
        // Split by punctuation but keep it, then group into readable chunks
        const sentences = cleanText.split(/([.!?]\s+)/).filter(s => s.trim().length > 0);
        const chunks = [];
        let currentChunk = "";
        for (let i = 0; i < sentences.length; i++) {
            currentChunk += sentences[i];
            // If the chunk is long enough or it's the end, push it
            if (currentChunk.length > 30 || i === sentences.length - 1) {
                chunks.push(currentChunk.trim());
                currentChunk = "";
            }
        }
        // Fallback: if no sentences were detected or chunks are empty, use word-based backup but bigger groups
        if (chunks.length === 0) {
            const words = cleanText.split(' ').filter(w => w.length > 0);
            let tempGroup = [];
            for (let i = 0; i < words.length; i++) {
                tempGroup.push(words[i]);
                if (tempGroup.length >= 6 || i === words.length - 1) {
                    chunks.push(tempGroup.join(' '));
                    tempGroup = [];
                }
            }
        }
        const totalChars = chunks.join('').length;
        let startFrameAcc = 0;
        return (_jsx(AbsoluteFill, { style: {
                justifyContent: 'flex-end',
                alignItems: 'center',
                paddingBottom: 40, // Reduced padding since it's in the dedicated area
                zIndex: 50
            }, children: chunks.map((chunk, index) => {
                const chunkCharCount = chunk.replace(/\s/g, '').length;
                const chunkDuration = Math.max(25, Math.floor((chunkCharCount / totalChars) * durationInFrames));
                const chunkStart = startFrameAcc;
                startFrameAcc += chunkDuration;
                const finalDuration = index === chunks.length - 1 ? durationInFrames - chunkStart : chunkDuration;
                return (_jsx(Sequence, { from: chunkStart, durationInFrames: finalDuration, children: _jsx("div", { style: {
                            width: '100%',
                            display: 'flex',
                            justifyContent: 'center',
                            padding: '0 40px'
                        }, children: _jsx("span", { style: {
                                fontSize: 58,
                                fontWeight: 900,
                                color: '#FFFFFF',
                                textAlign: 'center',
                                padding: '10px 20px',
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'keep-all',
                                textShadow: '2px 2px 0 #000, -2px 2px 0 #000, 2px -2px 0 #000, -2px -2px 0 #000',
                                lineHeight: 1.2,
                                maxWidth: '100%'
                            }, children: chunk }) }) }, index));
            }) }));
    };
    return (_jsxs(AbsoluteFill, { style: { backgroundColor: '#000', fontFamily: 'Inter, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' }, children: [_jsxs(AbsoluteFill, { style: { height: '72%', overflow: 'hidden' }, children: [currentImageUrl && (_jsx(Img, { src: resolveAssetUrl(currentImageUrl), style: {
                            width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})`
                        } })), _jsx(AbsoluteFill, { style: {
                            background: 'linear-gradient(rgba(0,0,0,0.4), transparent 20%, transparent 80%, rgba(0,0,0,0.6))'
                        } })] }), _jsx(AbsoluteFill, { style: { top: '72%', height: '28%', backgroundColor: '#000', borderTop: '4px solid #333' } }), frame < hookEnd && (_jsxs(AbsoluteFill, { style: {
                    height: '72%', // Keep it within the image area
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    padding: 40,
                    zIndex: 10
                }, children: [_jsxs("div", { style: {
                            backgroundColor: '#FFD700',
                            color: 'black',
                            padding: '8px 30px',
                            fontSize: 38,
                            fontWeight: 900,
                            marginBottom: 15,
                            letterSpacing: 3,
                            textTransform: 'uppercase',
                            borderRadius: 2,
                            boxShadow: '0 8px 20px rgba(0,0,0,0.5)',
                            transform: `translateX(${interpolate(frame, [0, 10], [-100, 0], { extrapolateRight: 'clamp' })}px)`,
                            opacity: interpolate(frame, [0, 10], [0, 1])
                        }, children: [targetPlatform?.toUpperCase() || "NEWS", " FOCUS"] }), _jsx("div", { style: {
                            position: 'relative',
                            backgroundColor: 'rgba(0,0,0,0.9)',
                            padding: '30px 45px',
                            borderRadius: 8,
                            borderLeft: '12px solid #FFD700',
                            boxShadow: '0 20px 50px rgba(0,0,0,0.8)',
                            transform: `scale(${interpolate(frame, [0, 15], [0.85, 1], { extrapolateRight: 'clamp' })})`,
                            opacity: interpolate(frame, [0, 5], [0, 1])
                        }, children: _jsx("div", { style: {
                                fontSize: 105,
                                fontWeight: 1000,
                                color: '#fff',
                                textAlign: 'center',
                                lineHeight: 1.15,
                                wordBreak: 'keep-all',
                                textShadow: '0 0 15px rgba(255,255,255,0.1)'
                            }, children: thumbnailText || "지금 난리난 뉴스" }) })] })), frame >= hookEnd && frame < bodyEnd && (_jsx(AbsoluteFill, { style: { height: '72%' }, children: _jsxs("div", { style: {
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        width: '100%',
                        backgroundColor: '#0056b3',
                        color: 'white',
                        padding: '12px 30px',
                        fontSize: 38,
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 15,
                        zIndex: 20
                    }, children: [_jsx("span", { style: { backgroundColor: 'white', color: '#0056b3', padding: '2px 8px', borderRadius: 4, fontSize: 24 }, children: "LIVE" }), _jsx("div", { style: { overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }, children: thumbnailText || '오늘의 핵심 브리핑' })] }) })), _jsxs(AbsoluteFill, { style: { top: '72%', height: '28%', zIndex: 100 }, children: [scriptText?.hook && (_jsx(Sequence, { from: 0, durationInFrames: hookFrames, children: _jsx(DynamicSubtitles, { text: scriptText.hook, durationInFrames: hookFrames }) })), scriptText?.body && (_jsx(Sequence, { from: hookEnd, durationInFrames: bodyFrames, children: _jsx(DynamicSubtitles, { text: scriptText.body, durationInFrames: bodyFrames }) })), scriptText?.outro && (_jsx(Sequence, { from: bodyEnd, durationInFrames: outroFrames, children: _jsx(DynamicSubtitles, { text: scriptText.outro, durationInFrames: outroFrames }) }))] }), frame >= bodyEnd && frame < outroEnd && (_jsx(AbsoluteFill, { style: { height: '72%', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 10 }, children: _jsxs("div", { style: {
                        fontSize: 70,
                        fontWeight: 900,
                        color: 'white',
                        textAlign: 'center',
                        backgroundColor: '#000',
                        padding: '30px 50px',
                        borderLeft: '12px solid #ff0000'
                    }, children: ["\uC5EC\uB7EC\uBD84\uC758 \uC0DD\uAC01\uC740?", _jsx("br", {}), _jsx("span", { style: { fontSize: 40, color: '#aaa' }, children: "\uB313\uAE00\uB85C \uC54C\uB824\uC8FC\uC138\uC694!" })] }) })), frame >= durationInFrames - logoFrames && (_jsx(AbsoluteFill, { style: { display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a1a3a' }, children: _jsx(Img, { src: "http://localhost:4000/logo.png", style: {
                        width: '60%',
                        filter: 'drop-shadow(0 0 30px rgba(255,255,255,0.2))'
                    } }) })), audioPaths?.hook && (_jsx(Sequence, { from: 0, durationInFrames: hookFrames, children: _jsx(Audio, { src: resolveAssetUrl(audioPaths.hook) }) })), audioPaths?.body && (_jsx(Sequence, { from: hookEnd, durationInFrames: bodyFrames, children: _jsx(Audio, { src: resolveAssetUrl(audioPaths.body) }) })), audioPaths?.outro && (_jsx(Sequence, { from: bodyEnd, durationInFrames: outroFrames, children: _jsx(Audio, { src: resolveAssetUrl(audioPaths.outro) }) })), _jsx(Audio, { src: "http://localhost:4000/bgm.mp3", volume: 0.25 })] }));
};
//# sourceMappingURL=WorldNews.js.map