import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, Audio, Img, Sequence } from 'remotion';
export const WorldNews = ({ thumbnailText, targetPlatform, audioPaths, imageUrls = [], hookFrames = 0, bodyFrames = 0, outroFrames = 0, logoFrames = 90 }) => {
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
    return (_jsxs(AbsoluteFill, { style: { backgroundColor: '#000', fontFamily: 'Inter, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' }, children: [currentImageUrl && (_jsx(Img, { src: resolveAssetUrl(currentImageUrl), style: {
                    width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})`
                } })), _jsx(AbsoluteFill, { style: {
                    background: 'linear-gradient(rgba(0,0,0,0.6), transparent 20%, transparent 80%, rgba(0,0,0,0.8))'
                } }), frame < hookEnd && (_jsxs(AbsoluteFill, { style: {
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    padding: 40,
                    zIndex: 10
                }, children: [_jsxs("div", { style: {
                            backgroundColor: '#FFD700', // Warning Yellow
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
                            }, children: thumbnailText || "지금 난리난 뉴스" }) }), _jsx("div", { style: {
                            marginTop: 30,
                            width: interpolate(frame, [10, 25], [0, 400], { extrapolateRight: 'clamp' }),
                            height: 6,
                            backgroundColor: '#FFD700',
                            borderRadius: 10,
                            boxShadow: '0 0 20px rgba(255,215,0,0.6)'
                        } })] })), frame >= hookEnd && frame < bodyEnd && (_jsx(AbsoluteFill, { children: _jsxs("div", { style: {
                        position: 'absolute',
                        bottom: 120,
                        left: 0,
                        width: '100%',
                        backgroundColor: '#0056b3',
                        color: 'white',
                        padding: '20px 40px',
                        fontSize: 45,
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 20
                    }, children: [_jsx("span", { style: { backgroundColor: 'white', color: '#0056b3', padding: '4px 12px', borderRadius: 4, fontSize: 30 }, children: "LIVE" }), thumbnailText || '오늘의 핵심 브리핑'] }) })), frame >= bodyEnd && frame < outroEnd && (_jsx(AbsoluteFill, { style: { display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)' }, children: _jsxs("div", { style: {
                        fontSize: 80,
                        fontWeight: 900,
                        color: 'white',
                        textAlign: 'center',
                        backgroundColor: '#000',
                        padding: '40px 60px',
                        borderLeft: '15px solid #ff0000'
                    }, children: ["\uC5EC\uB7EC\uBD84\uC758 \uC0DD\uAC01\uC740?", _jsx("br", {}), _jsx("span", { style: { fontSize: 50, color: '#aaa' }, children: "\uB313\uAE00\uB85C \uC54C\uB824\uC8FC\uC138\uC694!" })] }) })), frame >= durationInFrames - logoFrames && (_jsx(AbsoluteFill, { style: { display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a1a3a' }, children: _jsx(Img, { src: "http://localhost:4000/logo.png", style: {
                        width: '60%',
                        filter: 'drop-shadow(0 0 30px rgba(255,255,255,0.2))'
                    } }) })), audioPaths?.hook && (_jsx(Sequence, { from: 0, durationInFrames: hookFrames, children: _jsx(Audio, { src: resolveAssetUrl(audioPaths.hook) }) })), audioPaths?.body && (_jsx(Sequence, { from: hookEnd, durationInFrames: bodyFrames, children: _jsx(Audio, { src: resolveAssetUrl(audioPaths.body) }) })), audioPaths?.outro && (_jsx(Sequence, { from: bodyEnd, durationInFrames: outroFrames, children: _jsx(Audio, { src: resolveAssetUrl(audioPaths.outro) }) })), _jsx(Audio, { src: "http://localhost:4000/bgm.mp3", volume: 0.25 })] }));
};
//# sourceMappingURL=WorldNews.js.map