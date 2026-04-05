import { Worker } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { uploadToYouTube, postComment, addToPlaylist, generateSRT, uploadCaptions } from './adapters/youtube.js';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

// 챕터 타임스탬프 생성
function buildChapterTimestamps(chapters: Array<{ title: string; ttsDurationSec: number | null }>) {
    const transitionSec = 2;
    let acc = 0;
    const timestamps: string[] = [];

    for (let i = 0; i < chapters.length; i++) {
        const minutes = Math.floor(acc / 60);
        const seconds = Math.floor(acc % 60);
        const timeStr = `${minutes}:${String(seconds).padStart(2, '0')}`;
        timestamps.push(`${timeStr} ${chapters[i].title}`);
        acc += (chapters[i].ttsDurationSec || 60) + (i > 0 ? 0 : 0) + transitionSec;
    }
    return timestamps.join('\n');
}

new Worker('longform-publish', async job => {
    const { projectId } = job.data;
    console.log(`\n📤 [롱폼 퍼블리싱] 프로젝트 ${projectId}`);

    const project = await prisma.longformProject.findUnique({
        where: { id: projectId },
        include: {
            chapters: { orderBy: { chapterIndex: 'asc' } },
            render: true,
        },
    });

    if (!project || !project.render) {
        console.error('프로젝트 또는 렌더 데이터 없음');
        return;
    }

    try {
        const render = project.render;
        const title = (project.seoTitle || project.topic).substring(0, 100);
        const chapterTimestamps = buildChapterTimestamps(project.chapters);
        const hashtags = Array.isArray(project.hashtags) ? project.hashtags as string[] : [];
        const tagStr = hashtags.map(t => typeof t === 'string' && !t.startsWith('#') ? `#${t}` : t).join(' ');

        const description = [
            project.description || project.topic,
            '',
            '📌 챕터',
            chapterTimestamps,
            '',
            '📍 매일 핵심 뉴스를 깊이 있게 분석합니다.',
            '🔔 구독하면 놓치지 않습니다 → @뉴뉴스리포트',
            '',
            tagStr,
            '#뉴스해설 #딥다이브 #뉴스분석 #한국뉴스',
        ].join('\n');

        const tags = [
            ...hashtags.map(t => typeof t === 'string' ? t.replace('#', '') : ''),
            '뉴스해설', '딥다이브', '뉴스분석', '한국뉴스', '시사',
        ].filter(Boolean);

        // 1. YouTube 업로드
        console.log('1. YouTube 업로드 중...');
        console.log(`   제목: ${title}`);
        const videoId = await uploadToYouTube(render.videoPath, { title, description, tags });

        // 2. 재생목록
        console.log('2. 재생목록 추가...');
        try {
            await addToPlaylist(videoId, 'deepdive');
        } catch (err: any) {
            console.warn('   재생목록 실패:', err.message);
        }

        // 3. 첫 댓글
        console.log('3. 첫 댓글...');
        try {
            const comment = `📌 이 영상에서 가장 놀라웠던 사실은 무엇인가요?\n\n여러분의 생각을 댓글로 남겨주세요!`;
            await postComment(videoId, comment);
        } catch (err: any) {
            console.warn('   댓글 실패:', err.message);
        }

        // 4. 자막
        console.log('4. 자막 업로드...');
        try {
            const allNarration = project.chapters.map(ch => ch.narration).join(' ');
            const totalDur = render.durationSec || 600;
            const perChapterDur = totalDur / Math.max(1, project.chapters.length);
            const sections: Record<string, string> = {};
            const durations: Record<string, number> = {};

            project.chapters.forEach((ch, i) => {
                sections[`ch${i}`] = ch.narration;
                durations[`ch${i}`] = ch.ttsDurationSec || perChapterDur;
            });

            // SRT 생성 (챕터별)
            let srtEntries: string[] = [];
            let entryIdx = 1;
            let timeOffset = 0;

            for (const ch of project.chapters) {
                const dur = ch.ttsDurationSec || perChapterDur;
                const sentences = ch.narration.split(/(?<=[.!?])\s*/).filter(s => s.trim());
                const secPerSentence = dur / Math.max(1, sentences.length);

                for (let i = 0; i < sentences.length; i++) {
                    const start = timeOffset + i * secPerSentence;
                    const end = timeOffset + (i + 1) * secPerSentence;
                    srtEntries.push(
                        `${entryIdx}\n${formatSRTTime(start)} --> ${formatSRTTime(end)}\n${sentences[i].trim()}`
                    );
                    entryIdx++;
                }
                timeOffset += dur + 2; // +2초 전환
            }

            const srtContent = srtEntries.join('\n\n') + '\n';
            await uploadCaptions(videoId, srtContent);
        } catch (err: any) {
            console.warn('   자막 실패:', err.message);
        }

        // 5. DB 기록
        await prisma.longformPublish.create({
            data: {
                projectId,
                platform: 'youtube',
                status: 'published',
                remoteId: videoId,
            },
        });

        await prisma.longformProject.update({
            where: { id: projectId },
            data: { status: 'published' },
        });

        console.log(`✅ [롱폼] 업로드 완료: https://youtu.be/${videoId}`);

    } catch (err: any) {
        console.error(`❌ [롱폼 퍼블리싱] 실패:`, err.message);
        await prisma.longformPublish.create({
            data: {
                projectId,
                platform: 'youtube',
                status: 'failed',
                errorMessage: err.message,
            },
        });
        await prisma.longformProject.update({
            where: { id: projectId },
            data: { status: 'failed' },
        });
    }
}, {
    connection: connection as any,
    lockDuration: 600_000,
    stalledInterval: 300_000,
});

function formatSRTTime(totalSeconds: number): string {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = Math.floor(totalSeconds % 60);
    const millis = Math.round((totalSeconds % 1) * 1000);
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
}

console.log('📤 Longform 퍼블리셔 워커 시작');
