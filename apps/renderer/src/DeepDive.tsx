import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, Audio, Img, Sequence } from 'remotion';
import React from 'react';

interface ChapterData {
    title: string;
    audioPath: string;
    imageUrls: string[];
    durationFrames: number;
    narration: string;
}

interface DeepDiveProps {
    chapters: ChapterData[];
    logoFrames?: number;
}

// ── Subtitle for longform (16:9 landscape) ──────────────────────────────────
const LongformSubtitle: React.FC<{ text: string }> = ({ text }) => {
    const localFrame = useCurrentFrame();
    const slideY = interpolate(localFrame, [0, 6], [12, 0], { extrapolateRight: 'clamp' });
    const opacity = interpolate(localFrame, [0, 5], [0, 1], { extrapolateRight: 'clamp' });
    const chars = text.replace(/\s/g, '').length;
    const fontSize = chars <= 15 ? 48 : chars <= 25 ? 42 : 36;

    return (
        <AbsoluteFill style={{
            display: 'flex', flexDirection: 'column',
            justifyContent: 'flex-end', alignItems: 'center',
            padding: '0 80px 100px 80px',
        }}>
            <div style={{ transform: `translateY(${slideY}px)`, opacity, textAlign: 'center', maxWidth: '85%' }}>
                <span style={{
                    fontSize, fontWeight: 800, color: '#FFFFFF',
                    wordBreak: 'keep-all', lineHeight: 1.5, display: 'block', whiteSpace: 'pre-wrap',
                    textShadow: '2px 2px 0 #000, -2px 2px 0 #000, 2px -2px 0 #000, -2px -2px 0 #000, 0 0 20px rgba(0,0,0,0.9)',
                }}>
                    {text}
                </span>
            </div>
        </AbsoluteFill>
    );
};

// ── Sentence splitter for subtitles ─────────────────────────────────────────
function buildSubtitles(text: string, dur: number): React.ReactElement[] {
    if (!text || dur <= 0) return [];
    const clean = text.replace(/[\n\r]+/g, ' ').trim();

    type C = { text: string; isSentence: boolean };
    const chunks: C[] = [];
    let start = 0;
    for (let i = 0; i < clean.length; i++) {
        const isDecimalDot = clean[i] === '.' && i > 0 && /\d/.test(clean[i - 1]);
        if (/[.!?。！？]/.test(clean[i]) && !isDecimalDot && (i + 1 >= clean.length || clean[i + 1] === ' ')) {
            const s = clean.slice(start, i + 1).trim();
            if (s) chunks.push({ text: s, isSentence: true });
            start = i + 2;
        }
    }
    const tail = clean.slice(start).trim();
    if (tail) chunks.push({ text: tail, isSentence: false });
    if (!chunks.length) return [];

    const weight = (c: C) => {
        const h = (c.text.match(/[\uAC00-\uD7AF]/g) || []).length;
        const l = (c.text.match(/[a-zA-Z]+/g) || []).length * 2;
        const n = (c.text.match(/\d+/g) || []).reduce((a: number, v: string) => a + (v.length <= 2 ? 3 : v.length <= 4 ? 5 : 7), 0);
        return Math.max(1, h + l + n + (c.isSentence ? 3 : 0));
    };
    const total = chunks.reduce((a, c) => a + weight(c), 0);
    let acc = 0;

    return chunks.map((c, i) => {
        const isLast = i === chunks.length - 1;
        const raw = Math.round((weight(c) / total) * dur);
        const d = isLast ? Math.max(15, dur - acc) : Math.max(15, raw);
        const f = acc;
        acc += d;
        return (
            <Sequence key={i} from={f} durationInFrames={d}>
                <LongformSubtitle text={c.text} />
            </Sequence>
        );
    });
}

// ── Chapter transition overlay ──────────────────────────────────────────────
const ChapterTransition: React.FC<{ title: string; chapterNum: number }> = ({ title, chapterNum }) => {
    const frame = useCurrentFrame();
    const fadeIn = interpolate(frame, [0, 15], [0, 1], { extrapolateRight: 'clamp' });
    const fadeOut = interpolate(frame, [45, 60], [1, 0], { extrapolateRight: 'clamp' });
    const opacity = Math.min(fadeIn, fadeOut);
    const slideX = interpolate(frame, [0, 20], [-30, 0], { extrapolateRight: 'clamp' });

    return (
        <AbsoluteFill style={{
            backgroundColor: 'rgba(0,10,30,0.92)', display: 'flex',
            flexDirection: 'column', justifyContent: 'center', alignItems: 'center',
            gap: 20, opacity, zIndex: 200,
        }}>
            <div style={{
                fontSize: 28, fontWeight: 600, color: '#3399FF',
                letterSpacing: 4, textTransform: 'uppercase',
            }}>
                CHAPTER {chapterNum + 1}
            </div>
            <div style={{
                fontSize: 52, fontWeight: 900, color: '#FFFFFF',
                textAlign: 'center', maxWidth: '80%', wordBreak: 'keep-all',
                transform: `translateX(${slideX}px)`,
                textShadow: '0 2px 20px rgba(0,51,153,0.5)',
            }}>
                {title}
            </div>
            <div style={{
                width: 60, height: 3, backgroundColor: '#3399FF',
                marginTop: 10,
            }} />
        </AbsoluteFill>
    );
};

// ── Main DeepDive Component ─────────────────────────────────────────────────
export const DeepDive: React.FC<DeepDiveProps> = ({
    chapters = [],
    logoFrames = 90,
}) => {
    const frame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();
    const resolve = (p: string) => (!p ? '' : p.startsWith('http') ? p : `file://${p}`);

    const transitionFrames = 60; // 2초 챕터 전환

    // 각 챕터의 시작 프레임 계산
    let chapterStarts: number[] = [];
    let acc = 0;
    for (let i = 0; i < chapters.length; i++) {
        chapterStarts.push(acc);
        acc += (i > 0 ? transitionFrames : 0) + (chapters[i]?.durationFrames || 0);
    }

    // 현재 어떤 챕터를 보여줘야 하는지 계산
    let currentChapterIdx = 0;
    for (let i = 0; i < chapterStarts.length; i++) {
        if (frame >= chapterStarts[i]) currentChapterIdx = i;
    }

    // 현재 배경 이미지
    const chapter = chapters[currentChapterIdx];
    const chapterFrame = frame - chapterStarts[currentChapterIdx];
    const imgDur = 8 * fps; // 8초마다 이미지 교체
    const imgIdx = Math.floor(Math.max(0, chapterFrame) / imgDur);
    const currentImg = chapter?.imageUrls?.[imgIdx % Math.max(1, chapter?.imageUrls?.length || 1)] || '';
    const scale = interpolate(Math.max(0, chapterFrame) % imgDur, [0, imgDur], [1, 1.05]);

    const inLogo = frame >= durationInFrames - logoFrames;

    return (
        <AbsoluteFill style={{ backgroundColor: '#000', fontFamily: 'Inter, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' }}>

            {/* ── Background image (16:9 full screen) ── */}
            <AbsoluteFill style={{ overflow: 'hidden' }}>
                {currentImg ? (
                    <Img src={resolve(currentImg)} style={{
                        width: '100%', height: '100%', objectFit: 'cover',
                        transform: `scale(${scale})`,
                    }} />
                ) : (
                    <AbsoluteFill style={{
                        background: 'linear-gradient(160deg, #0a1628 0%, #1a2744 30%, #0d2137 60%, #091420 100%)',
                    }} />
                )}
                {/* Bottom gradient for subtitle readability */}
                <AbsoluteFill style={{
                    background: 'linear-gradient(to bottom, transparent 50%, rgba(0,0,0,0.7) 80%, rgba(0,0,0,0.9) 100%)',
                }} />
            </AbsoluteFill>

            {/* ── Lower-third: channel + chapter info ── */}
            {!inLogo && (
                <div style={{
                    position: 'absolute', top: 30, left: 40, right: 40,
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    zIndex: 50,
                }}>
                    <Img
                        src="http://localhost:4000/logo.png"
                        style={{ height: 50, objectFit: 'contain', opacity: 0.7 }}
                    />
                    <div style={{
                        fontSize: 22, fontWeight: 700, color: 'rgba(255,255,255,0.6)',
                        backgroundColor: 'rgba(0,0,0,0.4)', padding: '6px 16px',
                        borderRadius: 6,
                    }}>
                        {chapter?.title || ''}
                    </div>
                </div>
            )}

            {/* ── Chapter transitions ── */}
            {chapters.map((ch, i) => {
                if (i === 0) return null; // 첫 챕터는 전환 없이 바로 시작
                const transStart = chapterStarts[i];
                return (
                    <Sequence key={`trans-${i}`} from={transStart} durationInFrames={transitionFrames}>
                        <ChapterTransition title={ch.title} chapterNum={i} />
                    </Sequence>
                );
            })}

            {/* ── Subtitles per chapter ── */}
            {chapters.map((ch, i) => {
                const contentStart = chapterStarts[i] + (i > 0 ? transitionFrames : 0);
                const contentDur = ch.durationFrames;
                if (contentDur <= 0) return null;
                return (
                    <Sequence key={`sub-${i}`} from={contentStart} durationInFrames={contentDur}>
                        <AbsoluteFill style={{ zIndex: 50 }}>
                            {buildSubtitles(ch.narration, contentDur)}
                        </AbsoluteFill>
                    </Sequence>
                );
            })}

            {/* ── Audio per chapter ── */}
            {chapters.map((ch, i) => {
                if (!ch.audioPath) return null;
                const audioStart = chapterStarts[i] + (i > 0 ? transitionFrames : 0);
                return (
                    <Sequence key={`audio-${i}`} from={audioStart} durationInFrames={ch.durationFrames}>
                        <Audio src={resolve(ch.audioPath)} />
                    </Sequence>
                );
            })}

            {/* ── Logo ending ── */}
            {inLogo && (() => {
                const lf = frame - (durationInFrames - logoFrames);
                const fadeIn = Math.min(1, lf / 15);
                return (
                    <AbsoluteFill style={{
                        display: 'flex', flexDirection: 'column',
                        justifyContent: 'center', alignItems: 'center',
                        backgroundColor: '#0a1a3a', gap: 24, opacity: fadeIn,
                        zIndex: 300,
                    }}>
                        <Img
                            src="http://localhost:4000/logo.png"
                            style={{ width: '30%', filter: 'drop-shadow(0 0 28px rgba(255,255,255,0.2))' }}
                        />
                        <div style={{ fontSize: 32, fontWeight: 800, color: '#fff', textAlign: 'center' }}>
                            매일 핵심 뉴스를 깊이 있게
                        </div>
                    </AbsoluteFill>
                );
            })()}
        </AbsoluteFill>
    );
};
