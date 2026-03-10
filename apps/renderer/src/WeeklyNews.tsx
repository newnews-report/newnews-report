import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, Audio, Img, Sequence } from 'remotion';
import React from 'react';

interface WeeklyNewsProps {
    thumbnailText?: string;
    audioPaths?: { hook: string; body: string; outro: string };
    imageUrls?: string[];
    scriptText?: { hook: string; body: string; outro: string };
    hookFrames?: number;
    bodyFrames?: number;
    outroFrames?: number;
    logoFrames?: number;
}

export const WeeklyNews: React.FC<WeeklyNewsProps> = ({
    thumbnailText,
    audioPaths,
    imageUrls = [],
    scriptText,
    hookFrames = 0,
    bodyFrames = 0,
    outroFrames = 0,
    logoFrames = 120 // 4 seconds
}) => {
    const frame = useCurrentFrame();
    const { fps, width, height } = useVideoConfig();

    const hookEnd = hookFrames;
    const bodyEnd = hookEnd + bodyFrames;
    const outroEnd = bodyEnd + outroFrames;

    const resolveAssetUrl = (assetPath: string) => {
        if (!assetPath) return '';
        if (assetPath.startsWith('http')) return assetPath;
        return `file://${assetPath}`;
    };

    // Images: Change every 15 seconds for long form
    const imageDuration = 15 * fps;
    const imageIndex = Math.floor(frame / imageDuration);
    const currentImageUrl = imageUrls[imageIndex % imageUrls.length] || '';
    const scale = interpolate(frame % imageDuration, [0, imageDuration], [1, 1.05]);

    // Subtitle Component - Horizontal Lower Third Style
    const LowerThirdSubtitles: React.FC<{ text: string; durationInFrames: number }> = ({ text, durationInFrames }) => {
        if (!text || durationInFrames <= 0) return null;

        const cleanText = text.replace(/[\n\r]+/g, ' ').trim();
        const sentences = cleanText.split(/([.!?]\s+)/).filter(s => s.trim().length > 0);
        const chunks: string[] = [];
        let currentChunk = "";

        for (let i = 0; i < sentences.length; i++) {
            currentChunk += sentences[i];
            if (currentChunk.length > 50 || i === sentences.length - 1) { // Longer chunks for horizontal
                chunks.push(currentChunk.trim());
                currentChunk = "";
            }
        }

        const totalChars = chunks.join('').length;
        let startFrameAcc = 0;

        return (
            <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 60 }}>
                {chunks.map((chunk, index) => {
                    const chunkCharCount = chunk.replace(/\s/g, '').length;
                    const chunkDuration = Math.max(30, Math.floor((chunkCharCount / totalChars) * durationInFrames));
                    const chunkStart = startFrameAcc;
                    startFrameAcc += chunkDuration;
                    const finalDuration = index === chunks.length - 1 ? durationInFrames - chunkStart : chunkDuration;

                    return (
                        <Sequence key={index} from={chunkStart} durationInFrames={finalDuration}>
                            <div style={{
                                width: '80%',
                                backgroundColor: 'rgba(0, 0, 0, 0.7)',
                                borderLeft: '10px solid #FFD700',
                                padding: '15px 30px',
                                boxShadow: '0 10px 30px rgba(0,0,0,0.5)'
                            }}>
                                <span style={{
                                    fontSize: 42,
                                    fontWeight: 700,
                                    color: '#FFFFFF',
                                    textAlign: 'left',
                                    whiteSpace: 'pre-wrap',
                                    wordBreak: 'keep-all',
                                    lineHeight: 1.4
                                }}>
                                    {chunk}
                                </span>
                            </div>
                        </Sequence>
                    );
                })}
            </AbsoluteFill>
        );
    };

    return (
        <AbsoluteFill style={{ backgroundColor: '#000', fontFamily: 'Inter, "Noto Sans KR", sans-serif' }}>
            {/* Background Image */}
            <AbsoluteFill>
                {currentImageUrl && (
                    <Img src={resolveAssetUrl(currentImageUrl)} style={{
                        width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})`
                    }} />
                )}
                <AbsoluteFill style={{ background: 'linear-gradient(transparent 60%, rgba(0,0,0,0.8))' }} />
            </AbsoluteFill>

            {/* Top Bar for Weekly Digest */}
            <div style={{
                position: 'absolute',
                top: 40,
                left: 60,
                display: 'flex',
                alignItems: 'center',
                gap: 20,
                zIndex: 100
            }}>
                <div style={{
                    backgroundColor: '#E63946',
                    color: 'white',
                    padding: '5px 20px',
                    fontSize: 28,
                    fontWeight: 900,
                    borderRadius: 4
                }}>WEEKLY DIGEST</div>
                <div style={{
                    color: 'white',
                    fontSize: 24,
                    fontWeight: 500,
                    textShadow: '0 2px 10px rgba(0,0,0,0.5)'
                }}>{thumbnailText}</div>
            </div>

            {/* Content Subtitles */}
            <AbsoluteFill style={{ zIndex: 110 }}>
                {scriptText?.hook && (
                    <Sequence from={0} durationInFrames={hookFrames}>
                        <LowerThirdSubtitles text={scriptText.hook} durationInFrames={hookFrames} />
                    </Sequence>
                )}
                {scriptText?.body && (
                    <Sequence from={hookEnd} durationInFrames={bodyFrames}>
                        <LowerThirdSubtitles text={scriptText.body} durationInFrames={bodyFrames} />
                    </Sequence>
                )}
                {scriptText?.outro && (
                    <Sequence from={bodyEnd} durationInFrames={outroFrames}>
                        <LowerThirdSubtitles text={scriptText.outro} durationInFrames={outroFrames} />
                    </Sequence>
                )}
            </AbsoluteFill>

            {/* Audio */}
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

            <Audio src="http://localhost:4000/bgm.mp3" volume={0.15} />

            {/* Ending Logo */}
            {frame >= (hookFrames + bodyFrames + outroFrames) - logoFrames && (
                <AbsoluteFill style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a1a3a', zIndex: 200 }}>
                    <Img src="http://localhost:4000/logo.png" style={{ width: '40%' }} />
                </AbsoluteFill>
            )}
        </AbsoluteFill>
    );
};
