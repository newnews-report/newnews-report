import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig, Audio, Img, Sequence } from 'remotion';
import React from 'react';

interface WorldNewsProps {
    thumbnailText?: string;
    targetPlatform?: string;
    category?: string;
    hookFrames?: number;
    ctaFrames?: number;
    bodyFrames?: number;
    outroFrames?: number;
    logoFrames?: number;
    thumbnailFrames?: number;
    audioPaths?: { hook: string; cta?: string; body: string; outro: string };
    imageUrls?: string[];
    captions?: string[];
    scriptText?: { hook: string; body: string; outro: string };
}

// ── 카테고리별 색상 테마 ─────────────────────────────────────────────────
const CATEGORY_THEMES: Record<string, { primary: string; accent: string; badge: string; badgeText: string; glow: string }> = {
    economy:  { primary: '#002200', accent: '#22c55e', badge: '#16a34a', badgeText: '경제',  glow: 'rgba(34,197,94,0.6)' },
    politics: { primary: '#001433', accent: '#3399FF', badge: '#2563eb', badgeText: '정치',  glow: 'rgba(51,153,255,0.6)' },
    society:  { primary: '#1a0a2e', accent: '#a855f7', badge: '#9333ea', badgeText: '사회',  glow: 'rgba(168,85,247,0.6)' },
    world:    { primary: '#0a1628', accent: '#f97316', badge: '#ea580c', badgeText: '국제',  glow: 'rgba(249,115,22,0.6)' },
    tech:     { primary: '#001a1a', accent: '#06b6d4', badge: '#0891b2', badgeText: 'IT',    glow: 'rgba(6,182,212,0.6)' },
};

// ── Subtitle chunk with entrance animation ────────────────────────────────────
const SubtitleChunk: React.FC<{ text: string }> = ({ text }) => {
    const localFrame = useCurrentFrame();
    const slideY  = interpolate(localFrame, [0, 8], [20, 0], { extrapolateRight: 'clamp' });
    const opacity = interpolate(localFrame, [0, 6], [0, 1], { extrapolateRight: 'clamp' });
    const chars   = text.replace(/\s/g, '').length;
    const fontSize = chars <= 10 ? 60 : chars <= 17 ? 54 : 48;

    return (
        <AbsoluteFill style={{
            display: 'flex', flexDirection: 'column',
            justifyContent: 'flex-end', alignItems: 'center',
            // 274px from bottom — clears logo bar (260px) + 14px gap
            padding: '0 36px 274px 36px',
        }}>
            <div style={{ transform: `translateY(${slideY}px)`, opacity, textAlign: 'center', maxWidth: '100%' }}>
                <span style={{
                    fontSize, fontWeight: 900, color: '#FFFFFF',
                    wordBreak: 'keep-all', lineHeight: 1.4, display: 'block', whiteSpace: 'pre-wrap',
                    // Stroke effect — no background box
                    textShadow: '1px 1px 0 #000, -1px 1px 0 #000, 1px -1px 0 #000, -1px -1px 0 #000, 0 0 12px rgba(0,0,0,0.9)',
                }}>
                    {text}
                </span>
            </div>
        </AbsoluteFill>
    );
};

// ── Sentence splitter → timed Sequence array ─────────────────────────────────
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
    const MIN = 18;
    let acc = 0;

    return chunks.map((c, i) => {
        const isLast = i === chunks.length - 1;
        const raw = Math.round((weight(c) / total) * dur);
        const d   = isLast ? Math.max(MIN, dur - acc) : Math.max(MIN, raw);
        const f   = acc;
        acc += d;
        return (
            <Sequence key={i} from={f} durationInFrames={d}>
                <SubtitleChunk text={c.text} />
            </Sequence>
        );
    });
}

// ── Main component ─────────────────────────────────────────────────────────────
export const WorldNews: React.FC<WorldNewsProps> = ({
    thumbnailText,
    audioPaths,
    imageUrls = [],
    captions = [],
    scriptText,
    category = 'society',
    hookFrames  = 0,
    ctaFrames   = 0,
    bodyFrames  = 0,
    outroFrames = 0,
    logoFrames  = 60,
    thumbnailFrames = 0,
}) => {
    const frame = useCurrentFrame();
    const { fps, durationInFrames } = useVideoConfig();
    const theme = CATEGORY_THEMES[category] || CATEGORY_THEMES.society;

    const hookEnd  = thumbnailFrames + hookFrames;
    const ctaEnd   = hookEnd  + ctaFrames;
    const bodyEnd  = ctaEnd   + bodyFrames;
    const outroEnd = bodyEnd  + outroFrames;

    const resolve = (p: string) =>
        !p ? '' : (p.startsWith('http') ? p : `file://${p}`);

    // Background image — Ken Burns
    const cf           = Math.max(0, frame - thumbnailFrames);
    const imgDur       = Math.round(3.5 * fps); // 3.5초 — 빠른 장면 전환으로 시각적 몰입
    const imgIdx       = Math.floor(cf / imgDur);
    const currentImg   = imageUrls[imgIdx % Math.max(1, imageUrls.length)] || '';
    const scale        = frame < thumbnailFrames ? 1
        : interpolate(cf % imgDur, [0, imgDur], [1, 1.08]);

    // Thumbnail text
    const thumbLines  = (thumbnailText || '오늘의 뉴스').split('\n');
    const maxLen      = Math.max(...thumbLines.map(l => l.length));
    const thumbFs     = maxLen <= 5 ? 130 : maxLen <= 7 ? 110 : 90;
    const thumbEnter  = thumbnailFrames > 0 ? Math.min(1, frame / 12) : 1;

    // Headline bar slide-in (enters once at thumbnailFrames)
    const barLf    = Math.max(0, frame - thumbnailFrames);
    const barSlide = interpolate(barLf, [0, 15], [-90, 0], { extrapolateRight: 'clamp' });
    const barFade  = interpolate(barLf, [0, 12], [0, 1],   { extrapolateRight: 'clamp' });

    // Whether we're showing content (not thumbnail overlay, not logo)
    const inContent = frame >= thumbnailFrames && frame < durationInFrames - logoFrames;

    return (
        <AbsoluteFill style={{ backgroundColor: '#000', fontFamily: 'Inter, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif' }}>

            {/* ── Background image (full screen) ── */}
            <AbsoluteFill style={{ overflow: 'hidden' }}>
                {currentImg ? (
                    <Img src={resolve(currentImg)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})` }} />
                ) : (
                    <AbsoluteFill style={{ background: 'linear-gradient(160deg, #0a1628 0%, #1a2744 30%, #0d2137 60%, #091420 100%)' }} />
                )}
                {/* Gradient: bottom-heavy for subtitle readability */}
                <AbsoluteFill style={{
                    background: 'linear-gradient(to bottom, rgba(0,0,0,0.15) 0%, transparent 18%, transparent 50%, rgba(0,0,0,0.55) 75%, rgba(0,0,0,0.8) 100%)'
                }} />
            </AbsoluteFill>

            {/* ══════════════════════════════════════════════════════════════════
                PERSISTENT: Top headline box — dramatic news style
            ══════════════════════════════════════════════════════════════════ */}
            {inContent && (
                <div style={{
                    position: 'absolute', top: 0, left: 0, right: 0,
                    background: `linear-gradient(135deg, ${theme.primary} 0%, ${theme.primary}ee 40%, ${theme.primary}cc 100%)`,
                    borderLeft: '10px solid #FFFFFF',
                    borderBottom: `5px solid ${theme.accent}`,
                    padding: '36px 44px 36px 44px',
                    transform: `translateY(${barSlide}px)`,
                    opacity: barFade,
                    zIndex: 60,
                    boxShadow: `0 8px 40px ${theme.glow}`,
                }}>
                    {/* 카테고리 배지 */}
                    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
                        <div style={{
                            backgroundColor: theme.badge,
                            color: '#fff', fontSize: 26, fontWeight: 900,
                            letterSpacing: 6, padding: '5px 22px', borderRadius: 2,
                            boxShadow: `0 0 18px ${theme.glow}`,
                        }}>{theme.badgeText}</div>
                    </div>

                    {/* Headline — center aligned, white + gold */}
                    {thumbLines.map((line, i) => (
                        <div key={i} style={{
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
                        }}>
                            {line}
                        </div>
                    ))}
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════
                PERSISTENT: Bottom logo box — centered, bigger
            ══════════════════════════════════════════════════════════════════ */}
            {inContent && (
                <div style={{
                    position: 'absolute', bottom: 0, left: 0, right: 0,
                    background: `linear-gradient(135deg, ${theme.primary} 0%, ${theme.primary}ee 40%, ${theme.primary}cc 100%)`,
                    borderTop: `4px solid ${theme.accent}`,
                    height: 260,
                    display: 'flex', justifyContent: 'center', alignItems: 'center',
                    zIndex: 60,
                    boxShadow: `0 -6px 30px ${theme.glow}`,
                }}>
                    <Img
                        src="http://localhost:4000/logo.png"
                        style={{ height: 170, objectFit: 'contain' }}
                    />
                </div>
            )}

            {/* ══════════════════════════════════════════════════════════════════
                THUMBNAIL FRAME (0 → thumbnailFrames-1)
                First 1 second — users see this when scrolling Shorts
            ══════════════════════════════════════════════════════════════════ */}
            {thumbnailFrames > 0 && frame < thumbnailFrames && (
                <AbsoluteFill style={{ zIndex: 200 }}>
                    {/* Top headline box — matches content layout */}
                    <div style={{
                        position: 'absolute', top: 0, left: 0, right: 0,
                        background: `linear-gradient(135deg, ${theme.primary} 0%, ${theme.primary}ee 40%, ${theme.primary}cc 100%)`,
                        borderLeft: '10px solid #FFFFFF',
                        borderBottom: `5px solid ${theme.accent}`,
                        padding: '36px 44px 36px 44px',
                        opacity: thumbEnter,
                        boxShadow: `0 8px 40px ${theme.glow}`,
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
                            <div style={{
                                backgroundColor: theme.badge, color: '#fff',
                                fontSize: 26, fontWeight: 900, letterSpacing: 6,
                                padding: '5px 22px', borderRadius: 2,
                                boxShadow: `0 0 18px ${theme.glow}`,
                            }}>{theme.badgeText}</div>
                        </div>
                        {thumbLines.map((line, i) => (
                            <div key={i} style={{
                                fontSize: maxLen <= 6 ? 80 : maxLen <= 8 ? 70 : 60,
                                fontWeight: 1000,
                                color: i === 0 ? '#FFFFFF' : '#FFD700',
                                lineHeight: 1.2, wordBreak: 'keep-all',
                                letterSpacing: -2, textAlign: 'center',
                                textShadow: i === 0 ? '0 2px 10px rgba(0,0,0,0.7)' : '0 0 24px rgba(255,215,0,0.55), 0 2px 10px rgba(0,0,0,0.7)',
                            }}>{line}</div>
                        ))}
                    </div>

                    {/* Center watch cue */}
                    <AbsoluteFill style={{
                        display: 'flex', flexDirection: 'column',
                        justifyContent: 'center', alignItems: 'center',
                        gap: 20,
                        opacity: thumbEnter,
                        transform: `scale(${0.93 + 0.07 * thumbEnter})`,
                    }}>
                        <div style={{
                            display: 'flex', alignItems: 'center', gap: 10,
                            color: 'rgba(255,255,255,0.9)', fontSize: 34, fontWeight: 700,
                            backgroundColor: 'rgba(0,0,0,0.65)',
                            padding: '12px 28px', borderRadius: 50,
                            border: '2px solid rgba(51,153,255,0.6)',
                        }}>
                            <span>▶</span><span>지금 바로 보기</span>
                        </div>
                    </AbsoluteFill>

                    {/* Bottom logo box — matches content layout */}
                    <div style={{
                        position: 'absolute', bottom: 0, left: 0, right: 0,
                        background: `linear-gradient(135deg, ${theme.primary} 0%, ${theme.primary}ee 40%, ${theme.primary}cc 100%)`,
                        borderTop: `4px solid ${theme.accent}`,
                        height: 260,
                        display: 'flex', justifyContent: 'center', alignItems: 'center',
                        boxShadow: `0 -6px 30px ${theme.glow}`,
                    }}>
                        <Img src="http://localhost:4000/logo.png" style={{ height: 170, objectFit: 'contain' }} />
                    </div>
                </AbsoluteFill>
            )}

            {/* CTA phase removed — improves watch-through rate */}

            {/* ══════════════════════════════════════════════════════════════════
                SUBTITLES — overlaid on image, above bottom bar
                No background box — stroke text only
            ══════════════════════════════════════════════════════════════════ */}
            {scriptText?.hook && hookFrames > 0 && (
                <Sequence from={thumbnailFrames} durationInFrames={hookFrames}>
                    <AbsoluteFill style={{ zIndex: 50 }}>
                        {buildSubtitles(scriptText.hook, hookFrames)}
                    </AbsoluteFill>
                </Sequence>
            )}
            {scriptText?.body && bodyFrames > 0 && (
                <Sequence from={ctaEnd} durationInFrames={bodyFrames}>
                    <AbsoluteFill style={{ zIndex: 50 }}>
                        {buildSubtitles(scriptText.body, bodyFrames)}
                    </AbsoluteFill>
                </Sequence>
            )}
            {scriptText?.outro && outroFrames > 0 && (
                <Sequence from={bodyEnd} durationInFrames={outroFrames}>
                    <AbsoluteFill style={{ zIndex: 50 }}>
                        {buildSubtitles(scriptText.outro, outroFrames)}
                    </AbsoluteFill>
                </Sequence>
            )}

            {/* ══════════════════════════════════════════════════════════════════
                LOGO / SUBSCRIBE PHASE (last logoFrames)
            ══════════════════════════════════════════════════════════════════ */}
            {frame >= durationInFrames - logoFrames && (() => {
                const lf     = frame - (durationInFrames - logoFrames);
                const fadeIn = Math.min(1, lf / 10);
                return (
                    <AbsoluteFill style={{
                        display: 'flex', flexDirection: 'column',
                        justifyContent: 'center', alignItems: 'center',
                        backgroundColor: '#0a1a3a', gap: 20, opacity: fadeIn,
                        zIndex: 150,
                    }}>
                        <Img
                            src="http://localhost:4000/logo.png"
                            style={{ width: '50%', filter: 'drop-shadow(0 0 28px rgba(255,255,255,0.2))' }}
                        />
                    </AbsoluteFill>
                );
            })()}

            {/* ══════════════════════════════════════════════════════════════════
                AUDIO
            ══════════════════════════════════════════════════════════════════ */}
            {audioPaths?.hook && hookFrames > 0 && (
                <Sequence from={thumbnailFrames} durationInFrames={hookFrames}>
                    <Audio src={resolve(audioPaths.hook)} />
                </Sequence>
            )}
            {ctaFrames > 0 && audioPaths?.cta && (
                <Sequence from={hookEnd} durationInFrames={ctaFrames}>
                    <Audio src={resolve(audioPaths.cta)} />
                </Sequence>
            )}
            {audioPaths?.body && bodyFrames > 0 && (
                <Sequence from={ctaEnd} durationInFrames={bodyFrames}>
                    <Audio src={resolve(audioPaths.body)} />
                </Sequence>
            )}
            {audioPaths?.outro && outroFrames > 0 && (
                <Sequence from={bodyEnd} durationInFrames={outroFrames}>
                    <Audio src={resolve(audioPaths.outro)} />
                </Sequence>
            )}

        </AbsoluteFill>
    );
};
