import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { renderMedia, selectComposition } from '@remotion/renderer';
import path from 'path';
import fs from 'fs';
import { getAudioDurationInSeconds } from 'get-audio-duration';
import { execSync } from 'child_process';
import { generateTTS } from './utils/tts.js';
import { generateGeminiImage } from './utils/image-gen.js';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const appDir = path.resolve(process.env.APP_DIR || '.');
const outDir = path.resolve(appDir, 'out');
const buildDir = path.resolve(appDir, 'build');

if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const VOICE = 'ko-KR-Neural2-C'; // 남성, 차분한 다큐 톤
const SPEAKING_RATE = 1.0;
const LOGO_FRAMES = 90; // 3초

new Worker('longform-render', async job => {
    const { projectId } = job.data;
    console.log(`\n🎬 [롱폼 렌더링] 프로젝트 ${projectId} 시작`);

    const project = await prisma.longformProject.findUnique({
        where: { id: projectId },
        include: { chapters: { orderBy: { chapterIndex: 'asc' } } },
    });

    if (!project || project.chapters.length === 0) {
        console.error('프로젝트 또는 챕터 없음:', projectId);
        return;
    }

    try {
        const chapterRenderData: Array<{
            title: string;
            audioPath: string;
            imageUrls: string[];
            durationFrames: number;
            narration: string;
        }> = [];

        // 챕터별 TTS + 이미지 생성
        for (const chapter of project.chapters) {
            console.log(`   📖 챕터 ${chapter.chapterIndex}: ${chapter.title}`);

            // TTS
            const ttsFilename = `lf_${projectId}_ch${chapter.chapterIndex}.mp3`;
            const ttsPath = await generateTTS(
                chapter.narration,
                ttsFilename,
                outDir,
                VOICE,
                SPEAKING_RATE,
            );

            let durationFrames = 300; // 기본 10초
            if (ttsPath && fs.existsSync(ttsPath)) {
                const durSec = await getAudioDurationInSeconds(ttsPath);
                durationFrames = Math.ceil(durSec * 30);
                console.log(`      TTS: ${durSec.toFixed(1)}초 (${durationFrames} frames)`);
            }

            // 챕터 DB 업데이트
            await prisma.longformChapter.update({
                where: { id: chapter.id },
                data: { ttsPath, ttsDurationSec: durationFrames / 30 },
            });

            // 이미지: 기존 staticImages 유지 + visualPrompts에서 AI 생성
            const existingImages: string[] = Array.isArray(chapter.imageUrls) ? chapter.imageUrls as string[] : [];
            const prompts: string[] = Array.isArray(chapter.visualPrompts) ? chapter.visualPrompts as string[] : [];
            const generatedImages: string[] = [];

            for (let i = 0; i < prompts.length; i++) {
                const imgPath = path.resolve(outDir, `lf_${projectId}_ch${chapter.chapterIndex}_img${i}.jpg`);
                const result = await generateGeminiImage(
                    prompts[i] + ', 16:9 horizontal landscape format',
                    imgPath,
                );
                if (result) {
                    generatedImages.push(`http://localhost:4000/${path.basename(imgPath)}`);
                    console.log(`      AI 이미지 ${i}: OK`);
                }
            }

            // 기존 인포그래픽 + AI 생성 이미지 합치기
            const imageUrls = [...existingImages, ...generatedImages];
            if (existingImages.length > 0) {
                console.log(`      인포그래픽 ${existingImages.length}장 + AI ${generatedImages.length}장`);
            }

            await prisma.longformChapter.update({
                where: { id: chapter.id },
                data: { imageUrls },
            });

            chapterRenderData.push({
                title: chapter.title,
                audioPath: ttsPath ? `http://localhost:4000/${ttsFilename}` : '',
                imageUrls,
                durationFrames,
                narration: chapter.narration,
            });
        }

        // 전체 프레임 계산
        const transitionFrames = 60; // 2초
        const totalFrames = chapterRenderData.reduce((sum, ch, i) =>
            sum + ch.durationFrames + (i > 0 ? transitionFrames : 0), 0
        ) + LOGO_FRAMES + 30;

        const totalSeconds = totalFrames / 30;
        console.log(`   총 길이: ${(totalSeconds / 60).toFixed(1)}분 (${totalFrames} frames)`);

        // Remotion 렌더링
        console.log('   🎥 Remotion 렌더링 시작...');
        const composition = await selectComposition({
            serveUrl: buildDir,
            id: 'deepdive-v1',
            inputProps: { chapters: chapterRenderData, logoFrames: LOGO_FRAMES },
        } as any);

        composition.durationInFrames = totalFrames;

        const tmpVideoPath = path.resolve(outDir, `lf_${projectId}_tmp.mp4`);
        const videoPath = path.resolve(outDir, `lf_${projectId}.mp4`);

        await renderMedia({
            composition,
            serveUrl: buildDir,
            codec: 'h264',
            outputLocation: tmpVideoPath,
            inputProps: { chapters: chapterRenderData, logoFrames: LOGO_FRAMES },
            onProgress: (p: any) => {
                const progress = typeof p === 'number' ? p : (p?.progress ?? 0);
                if (Math.round(progress * 100) % 10 === 0) {
                    console.log(`   렌더링: ${Math.round(progress * 100)}%`);
                }
            },
        });

        // FFmpeg 최적화
        console.log('   🔧 FFmpeg 최적화...');
        const ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg';
        try {
            execSync(`"${ffmpegBin}" -y -i "${tmpVideoPath}" -c:v libx264 -profile:v high -level 4.1 -preset medium -crf 20 -pix_fmt yuv420p -g 60 -bf 2 -maxrate 8M -bufsize 16M -c:a aac -b:a 192k -r 30 -vf "scale=1920:1080" -movflags +faststart "${videoPath}"`);
            fs.unlinkSync(tmpVideoPath);
            console.log('   FFmpeg 최적화 완료');
        } catch (e) {
            console.error('   FFmpeg 실패, 원본 사용');
            if (fs.existsSync(tmpVideoPath)) fs.renameSync(tmpVideoPath, videoPath);
        }

        // DB 기록
        await prisma.longformRender.create({
            data: {
                projectId,
                ttsVoice: `google-${VOICE}`,
                videoPath,
                durationSec: totalSeconds,
            },
        });

        await prisma.longformProject.update({
            where: { id: projectId },
            data: { status: 'rendered' },
        });

        // 다음 단계: 퍼블리싱
        const publishQueue = new Queue('longform-publish', { connection: connection as any });
        await publishQueue.add('longform-publish', { projectId });
        console.log(`✅ [롱폼 렌더링] 완료 → 퍼블리싱 큐 추가`);

    } catch (err: any) {
        console.error(`❌ [롱폼 렌더링] 실패:`, err.message);
        await prisma.longformProject.update({
            where: { id: projectId },
            data: { status: 'failed' },
        });
    }
}, {
    connection: connection as any,
    lockDuration: 3_600_000,   // 60분
    stalledInterval: 1_800_000, // 30분
});

console.log('🎬 Longform 렌더링 워커 시작');
