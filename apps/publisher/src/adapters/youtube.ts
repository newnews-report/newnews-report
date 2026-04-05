import { google } from 'googleapis';
import fs from 'fs';
import { Readable } from 'stream';

function getOAuthClient() {
    const oauth2Client = new google.auth.OAuth2(
        process.env.YOUTUBE_CLIENT_ID,
        process.env.YOUTUBE_CLIENT_SECRET
    );
    oauth2Client.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });
    return oauth2Client;
}

export async function uploadToYouTube(videoPath: string, metadata: {
    title: string;
    description: string;
    tags: string[];
}) {
    const oauth2Client = getOAuthClient();
    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    if (!fs.existsSync(videoPath)) {
        throw new Error(`영상 파일 없음: ${videoPath}`);
    }

    console.log(`🎬 업로드 중: ${metadata.title}`);
    const res = await youtube.videos.insert({
        part: ['snippet', 'status'],
        requestBody: {
            snippet: {
                title: metadata.title,
                description: metadata.description,
                tags: metadata.tags,
                categoryId: '25', // News & Politics
                defaultLanguage: 'ko',
                defaultAudioLanguage: 'ko',
            },
            status: {
                privacyStatus: 'public',
                selfDeclaredMadeForKids: false,
            },
        },
        media: {
            body: fs.createReadStream(videoPath),
        },
    }, {
        onUploadProgress: (evt) => {
            process.stdout.write(`\r   업로드: ${(evt.bytesRead / 1_000_000).toFixed(1)} MB`);
        },
    });
    console.log('');

    const videoId = res.data.id;
    if (!videoId) throw new Error('업로드 후 videoId를 받지 못했습니다.');
    console.log(`✅ 업로드 완료: https://youtu.be/${videoId}`);

    // 썸네일: 영상 첫 1초(thumbnailFrames) 화면이 Shorts 썸네일 역할 — API 업로드 제거

    return videoId;
}

/**
 * 카테고리별 재생목록에 영상을 추가합니다.
 * 재생목록이 없으면 새로 생성합니다.
 */
const PLAYLIST_NAMES: Record<string, string> = {
    economy: '💰 경제 브리핑 | 환율·금리·부동산 30초 정리',
    politics: '🏛️ 정치 브리핑 | 오늘의 정치 뉴스 30초',
    society: '📰 사회 브리핑 | 꼭 알아야 할 이슈 30초',
    world: '🌍 세계 브리핑 | 글로벌 뉴스 30초',
    tech: '💻 기술 브리핑 | IT·과학 뉴스 30초',
    deepdive: '🔍 뉴스 딥다이브 | 한 주제 완전 분석',
};

// In-memory cache to avoid repeated API lookups within the same process lifetime
const playlistIdCache = new Map<string, string>();

export async function addToPlaylist(videoId: string, category: string) {
    const oauth2Client = getOAuthClient();
    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    const playlistTitle = PLAYLIST_NAMES[category] || PLAYLIST_NAMES['society'];
    let playlistId = playlistIdCache.get(category);

    if (!playlistId) {
        // Search existing playlists for a match
        const listRes = await youtube.playlists.list({
            part: ['snippet'],
            mine: true,
            maxResults: 50,
        });

        const existing = listRes.data.items?.find(
            p => p.snippet?.title === playlistTitle
        );

        if (existing?.id) {
            playlistId = existing.id;
        } else {
            // Create the playlist
            const createRes = await youtube.playlists.insert({
                part: ['snippet', 'status'],
                requestBody: {
                    snippet: {
                        title: playlistTitle,
                        description: `${playlistTitle}\n매일 아침·점심·저녁 업데이트 | 구독하면 놓치지 않습니다 🔔`,
                    },
                    status: {
                        privacyStatus: 'public',
                    },
                },
            });
            playlistId = createRes.data.id;
            if (!playlistId) throw new Error('재생목록 생성 후 ID를 받지 못했습니다.');
            console.log(`📁 재생목록 생성: ${playlistTitle} (${playlistId})`);
        }

        playlistIdCache.set(category, playlistId);
    }

    // Add video to playlist
    await youtube.playlistItems.insert({
        part: ['snippet'],
        requestBody: {
            snippet: {
                playlistId,
                resourceId: {
                    kind: 'youtube#video',
                    videoId,
                },
            },
        },
    });

    console.log(`📁 재생목록 추가 완료: ${playlistTitle}`);
}

/**
 * 업로드된 영상에 첫 댓글(토론 유도)을 채널 이름으로 게시합니다.
 */
export async function postComment(videoId: string, commentText: string) {
    const oauth2Client = getOAuthClient();
    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    const res = await youtube.commentThreads.insert({
        part: ['snippet'],
        requestBody: {
            snippet: {
                videoId,
                topLevelComment: {
                    snippet: { textOriginal: commentText },
                },
            },
        },
    });

    const commentId = res.data.id;
    console.log(`💬 댓글 게시 완료 (id: ${commentId})`);
    return commentId;
}

/**
 * SRT 자막 파일 내용을 생성합니다.
 * 대본의 각 섹션(hook, body, outro)을 문장 단위로 분할하고,
 * 각 섹션의 duration에 비례하여 타임스탬프를 배정합니다.
 */
export function generateSRT(
    script: { hook: string; body: string; outro: string },
    durations: { hookSec: number; bodySec: number; outroSec: number },
): string {
    const sections = [
        { text: script.hook, duration: durations.hookSec, offset: 0 },
        { text: script.body, duration: durations.bodySec, offset: durations.hookSec },
        { text: script.outro, duration: durations.outroSec, offset: durations.hookSec + durations.bodySec },
    ];

    const entries: string[] = [];
    let index = 1;

    for (const section of sections) {
        // 문장 분리: 마침표/물음표/느낌표 뒤에서 분할하되, 빈 문장 제거
        const sentences = section.text
            .split(/(?<=[.?!。])\s*/)
            .map(s => s.trim())
            .filter(s => s.length > 0);

        if (sentences.length === 0) continue;

        const secPerSentence = section.duration / sentences.length;

        for (let i = 0; i < sentences.length; i++) {
            const startSec = section.offset + i * secPerSentence;
            const endSec = section.offset + (i + 1) * secPerSentence;
            entries.push(`${index}\n${formatSRTTime(startSec)} --> ${formatSRTTime(endSec)}\n${sentences[i]}`);
            index++;
        }
    }

    return entries.join('\n\n') + '\n';
}

function formatSRTTime(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = Math.floor(totalSeconds % 60);
    const millis = Math.round((totalSeconds % 1) * 1000);
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

/**
 * 업로드된 영상에 한국어 SRT 자막을 추가합니다.
 * YouTube Data API captions.insert를 사용합니다.
 */
export async function uploadCaptions(videoId: string, srtContent: string) {
    const oauth2Client = getOAuthClient();
    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    await youtube.captions.insert({
        part: ['snippet'],
        requestBody: {
            snippet: {
                videoId,
                language: 'ko',
                name: '한국어',
                isDraft: false,
            },
        },
        media: {
            mimeType: 'application/x-subrip',
            body: Readable.from(Buffer.from(srtContent, 'utf-8')),
        },
    });

    console.log(`📝 자막 업로드 완료 (videoId: ${videoId})`);
}
