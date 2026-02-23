import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, Audio, Img, Sequence } from 'remotion';
import React from 'react';

interface WorldNewsProps {
    thumbnailText?: string;
    targetPlatform?: string;
    hookFrames?: number;
    bodyFrames?: number;
    outroFrames?: number;
    logoFrames?: number;
    audioPaths?: { hook: string; body: string; outro: string };
    imageUrls?: string[];
}

export const WorldNews: React.FC<WorldNewsProps> = ({
    thumbnailText,
    targetPlatform,
    audioPaths,
    imageUrls = [],
    hookFrames = 0,
    bodyFrames = 0,
    outroFrames = 0,
    logoFrames = 90
}) => {
    const frame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();

    // Timings
    const hookEnd = hookFrames;
    const bodyEnd = hookEnd + bodyFrames;
    const outroEnd = bodyEnd + outroFrames;

    const resolveAssetUrl = (assetPath: string) => {
        if (!assetPath) return '';
        if (assetPath.startsWith('http://') || assetPath.startsWith('https://')) return assetPath;
        return `file://${assetPath}`;
    };

    // Images
    const imageDuration = 5 * fps;
    const imageIndex = Math.floor(frame / imageDuration);
    const currentImageUrl = imageUrls[imageIndex % imageUrls.length] || '';
    const scale = interpolate(frame % imageDuration, [0, imageDuration], [1, 1.1]);

    return (
        <AbsoluteFill style={{ backgroundColor: '#000', fontFamily: 'Inter, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' }}>
            {/* Background Image with Ken Burns */}
            {currentImageUrl && (
                <Img src={resolveAssetUrl(currentImageUrl)} style={{
                    width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})`
                }} />
            )}

            {/* Cinematic Gradient Overlay */}
            <AbsoluteFill style={{
                background: 'linear-gradient(rgba(0,0,0,0.6), transparent 20%, transparent 80%, rgba(0,0,0,0.8))'
            }} />

            {/* 1. Hook Phase: Premium Thumbnail Text Design */}
            {frame < hookEnd && (
                <AbsoluteFill style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    padding: 40,
                    zIndex: 10
                }}>
                    {/* Floating Headline Label */}
                    <div style={{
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
                    }}>
                        {targetPlatform?.toUpperCase() || "NEWS"} FOCUS
                    </div>

                    {/* Main Impactful Thumbnail Text */}
                    <div style={{
                        position: 'relative',
                        backgroundColor: 'rgba(0,0,0,0.9)',
                        padding: '30px 45px',
                        borderRadius: 8,
                        borderLeft: '12px solid #FFD700',
                        boxShadow: '0 20px 50px rgba(0,0,0,0.8)',
                        transform: `scale(${interpolate(frame, [0, 15], [0.85, 1], { extrapolateRight: 'clamp' })})`,
                        opacity: interpolate(frame, [0, 5], [0, 1])
                    }}>
                        <div style={{
                            fontSize: 105,
                            fontWeight: 1000,
                            color: '#fff',
                            textAlign: 'center',
                            lineHeight: 1.15,
                            wordBreak: 'keep-all',
                            textShadow: '0 0 15px rgba(255,255,255,0.1)'
                        }}>
                            {thumbnailText || "지금 난리난 뉴스"}
                        </div>
                    </div>

                    {/* Accent Underline Animation */}
                    <div style={{
                        marginTop: 30,
                        width: interpolate(frame, [10, 25], [0, 400], { extrapolateRight: 'clamp' }),
                        height: 6,
                        backgroundColor: '#FFD700',
                        borderRadius: 10,
                        boxShadow: '0 0 20px rgba(255,215,0,0.6)'
                    }} />
                </AbsoluteFill>
            )}

            {/* 2. Body Phase: Content Breakdown */}
            {frame >= hookEnd && frame < bodyEnd && (
                <AbsoluteFill>
                    {/* Bottom Ticker/Label */}
                    <div style={{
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
                    }}>
                        <span style={{ backgroundColor: 'white', color: '#0056b3', padding: '4px 12px', borderRadius: 4, fontSize: 30 }}>LIVE</span>
                        {thumbnailText || '오늘의 핵심 브리핑'}
                    </div>
                </AbsoluteFill>
            )}

            {/* 3. Outro Phase */}
            {frame >= bodyEnd && frame < outroEnd && (
                <AbsoluteFill style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.5)' }}>
                    <div style={{
                        fontSize: 80,
                        fontWeight: 900,
                        color: 'white',
                        textAlign: 'center',
                        backgroundColor: '#000',
                        padding: '40px 60px',
                        borderLeft: '15px solid #ff0000'
                    }}>
                        여러분의 생각은?<br />
                        <span style={{ fontSize: 50, color: '#aaa' }}>댓글로 알려주세요!</span>
                    </div>
                </AbsoluteFill>
            )}

            {/* Logo Phase */}
            {frame >= durationInFrames - logoFrames && (
                <AbsoluteFill style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a1a3a' }}>
                    <Img src="http://localhost:4000/logo.png" style={{
                        width: '60%',
                        filter: 'drop-shadow(0 0 30px rgba(255,255,255,0.2))'
                    }} />
                </AbsoluteFill>
            )}

            {/* Audio Sequential Playback */}
            {audioPaths?.hook && (
                <Sequence from={0} durationInFrames={hookFrames}>
                    <Audio src={resolveAssetUrl(audioPaths.hook)} />
                </Sequence>
            )}
            {audioPaths?.body && (
                <Sequence from={hookEnd} durationInFrames={bodyFrames}>
                    <Audio src={resolveAssetUrl(audioPaths.body)} />
                </Sequence>
            )}
            {audioPaths?.outro && (
                <Sequence from={bodyEnd} durationInFrames={outroFrames}>
                    <Audio src={resolveAssetUrl(audioPaths.outro)} />
                </Sequence>
            )}

            {/* Audio Mixing: Background Music at ~25% volume */}
            <Audio src="http://localhost:4000/bgm.mp3" volume={0.25} />
        </AbsoluteFill>
    );
};
