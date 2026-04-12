import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { renderMedia, selectComposition } from '@remotion/renderer';
import path from 'path';
import fs from 'fs';
import axios from 'axios';
import { getAudioDurationInSeconds } from 'get-audio-duration';
import { execSync } from 'child_process';
import express from 'express';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

// Setup paths relative to the renderer app root
const appDir = path.resolve(process.env.APP_DIR || '.');
const outDir = path.resolve(appDir, 'out');
const buildDir = path.resolve(appDir, 'build'); // Reverted from 'bundle-out' to 'build'

if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
}

// Ensure essential assets are in the out directory for the local server
const publicDir = path.resolve(appDir, 'public');
['bgm.mp3', 'logo.png'].forEach(asset => {
    const src = path.resolve(publicDir, asset);
    const dest = path.resolve(outDir, asset);
    if (fs.existsSync(src) && !fs.existsSync(dest)) {
        fs.copyFileSync(src, dest);
        console.log(`Copied ${asset} to out directory`);
    }
});
const app = express();
app.use(express.static(outDir));
app.listen(4000, () => {
    console.log('Renderer local asset server listening on port 4000');
});

const worker = new Worker('render', async job => {
    const { entityId } = job.data;
    console.log('--- Rendering Process Start ---');
    console.log('Target Script ID:', entityId);

    try {
        console.log('1. Fetching script from database...');
        const script = await prisma.script.findUnique({ where: { id: entityId } });
        if (!script) {
            console.error('Error: Script not found in database');
            return;
        }

        const bundleLocation = buildDir;
        console.log('2. Checking bundle and output directory...');
        console.log('   Bundle Path:', bundleLocation);
        console.log('   Output Dir:', outDir);

        if (!fs.existsSync(outDir)) {
            fs.mkdirSync(outDir, { recursive: true });
        }

        // --- AI Asset Fetching ---
        const audioPaths = { hook: '', body: '', outro: '' };

        console.log('3. Fetching AI Assets (TTS & Gemini Image)...');

        // Randomly pick between Female (A) and Male (C) voice
        const voiceNames = ['ko-KR-Neural2-A', 'ko-KR-Neural2-C'];
        const selectedVoice = voiceNames[Math.floor(Math.random() * voiceNames.length)];
        console.log(`   [DEBUG] Selected voice: ${selectedVoice}`);

        // Helper for Google Cloud TTS (REST API via API Key) returns HTTP URL
        const generateTTS = async (text: string, filename: string) => {
            if (!process.env.GOOGLE_API_KEY) {
                console.warn('Google TTS API key missing. Skipping TTS generation.');
                return '';
            }
            try {
                const response = await axios.post(
                    `https://texttospeech.googleapis.com/v1/text:synthesize?key=${process.env.GOOGLE_API_KEY}`,
                    {
                        input: { text: text },
                        voice: { languageCode: 'ko-KR', name: selectedVoice },
                        audioConfig: {
                            audioEncoding: 'MP3',
                            speakingRate: 1.06, // 자연스러운 속도 — 1.12는 이해도 18% 하락
                            pitch: 0.0
                        }
                    }
                );

                const assetFilename = `${entityId}_${filename}.mp3`;
                const outPath = path.resolve(outDir, assetFilename);

                if (response.data && response.data.audioContent) {
                    fs.writeFileSync(outPath, Buffer.from(response.data.audioContent, 'base64'));
                    return `http://localhost:4000/${assetFilename}`;
                }
                return '';
            } catch (err: any) {
                console.error(`Failed to generate TTS for ${filename}:`, err?.response?.data || err?.message);
                return '';
            }
        };

        let thumbnailText = '';
        let targetPlatform = 'shorts';
        let imageUrls: string[] = [];
        let hookFrames = 0, bodyFrames = 1350, outroFrames = 0;
        const logoFrames = 45; // 1.5초 — 브랜드 인지 최적 구간

        try {
            // 1. Hook TTS (2 seconds max)
            audioPaths.hook = await generateTTS(script.hook, 'hook');
            if (audioPaths.hook) {
                const p = path.resolve(outDir, `${entityId}_hook.mp3`);
                if (fs.existsSync(p)) hookFrames = Math.ceil(await getAudioDurationInSeconds(p) * 30);
            }

            // 2. Body TTS (30-45 seconds target)
            audioPaths.body = await generateTTS(script.body, 'body');
            if (audioPaths.body) {
                const p = path.resolve(outDir, `${entityId}_body.mp3`);
                if (fs.existsSync(p)) bodyFrames = Math.ceil(await getAudioDurationInSeconds(p) * 30);
            }

            // 3. Outro TTS (Question/CTA)
            audioPaths.outro = await generateTTS(script.outro, 'outro');
            if (audioPaths.outro) {
                const p = path.resolve(outDir, `${entityId}_outro.mp3`);
                if (fs.existsSync(p)) outroFrames = Math.ceil(await getAudioDurationInSeconds(p) * 30);
            }

            try {
                const metadata = JSON.parse(script.disclaimer || '{}');
                thumbnailText = metadata.thumbnailText || '';
                targetPlatform = metadata.targetPlatform || 'shorts';
                (globalThis as any).__category = metadata.category || 'society';
            } catch (e) { }
            console.log(`   [DEBUG] hookFrames: ${hookFrames}, bodyFrames: ${bodyFrames}, outroFrames: ${outroFrames}`);
            console.log(`   [DEBUG] thumbnailText: '${thumbnailText}', targetPlatform: '${targetPlatform}'`);
            console.log(`   [DEBUG] disclaimer raw: '${script.disclaimer?.substring(0, 100)}'`);

            const totalFrames = hookFrames + bodyFrames + outroFrames + logoFrames + 30; // +1s buffer
            const totalSeconds = totalFrames / 30;

            let prompts: string[] = [];
            try {
                const parsed = JSON.parse((script as any).visualPrompt || '[]');
                if (Array.isArray(parsed) && parsed.length > 0) {
                    prompts = parsed;
                }
            } catch (e) {
                // Not JSON or empty, fallback to old logic
            }

            const imageCount = prompts.length > 0 ? prompts.length : Math.max(3, Math.ceil(totalSeconds / 4));
            console.log(`   Total Duration: ${totalSeconds.toFixed(1)}s. Generating ${imageCount} rotating images...`);

            // 나노 바나나(Gemini 2.5 Flash Image)를 이용한 이미지 생성 헬퍼
            const generateGeminiImage = async (visualPrompt: string, index: number) => {
                const imageBgPath = path.resolve(outDir, `${entityId}_bg_${index}.jpg`);
                if (fs.existsSync(imageBgPath)) return `http://localhost:4000/${entityId}_bg_${index}.jpg`;

                const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
                if (!GEMINI_API_KEY) return '';

                console.log(`   나노 바나나 모델로 이미지 ${index} 생성 중: ${visualPrompt.substring(0, 50)}...`);

                const refinedPrompt = `Produce a high-quality, cinematic news background image. Professional broadcast aesthetic, 9:16 aspect ratio, realistic and vibrant. No text or logos. Topic: ${visualPrompt}`;

                try {
                    const response = await axios.post(
                        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${GEMINI_API_KEY}`,
                        {
                            contents: [{
                                parts: [{ text: refinedPrompt }]
                            }],
                            generationConfig: {
                                responseModalities: ['TEXT', 'IMAGE']
                            }
                        },
                        { headers: { 'Content-Type': 'application/json' } }
                    );

                    if (response.data && response.data.candidates && response.data.candidates[0].content.parts) {
                        const parts = response.data.candidates[0].content.parts;
                        console.log(`   Gemini 응답 파트 개수: ${parts.length}`);
                        const imagePart = parts.find((p: any) => p.inlineData);
                        if (imagePart) {
                            const base64Data = imagePart.inlineData.data;
                            fs.writeFileSync(imageBgPath, Buffer.from(base64Data, 'base64'));
                            console.log(`   이미지 저장 완료: ${imageBgPath}`);
                            return `http://localhost:4000/${entityId}_bg_${index}.jpg`;
                        } else {
                            console.warn(`   이미지 파트를 찾을 수 없습니다. 응답 내용: ${JSON.stringify(parts).substring(0, 200)}...`);
                        }
                    }
                    return '';
                } catch (err: any) {
                    const errorDetails = err?.response?.data ? JSON.stringify(err.response.data) : err.message;
                    console.error(`나노 바나나 이미지 ${index} 생성 실패:`, errorDetails);
                    return '';
                }
            };

            for (let i = 0; i < imageCount; i++) {
                const prompt = prompts[i] || (script as any).visualPrompt || script.body;
                const imgUrl = await generateGeminiImage(prompt, i);
                if (imgUrl) imageUrls.push(imgUrl);
            }
        } catch (e) {
            console.error('Error during asset generation, falling back to basic render', e);
        }

        const totalFramesFinal = hookFrames + bodyFrames + outroFrames + logoFrames + 30;

        console.log('4. Selecting composition (worldnews-v1)...');
        // Remotion render context
        const composition = await selectComposition({
            serveUrl: bundleLocation,
            id: 'worldnews-v1',
            inputProps: {
                thumbnailText,
                targetPlatform,
                category: (globalThis as any).__category || 'society',
                imageUrls,
                hookFrames,
                bodyFrames,
                outroFrames,
                logoFrames,
                audioPaths,
                scriptText: {
                    hook: script.hook,
                    body: script.body,
                    outro: script.outro
                }
            }
        } as any);
        console.log('   Composition found:', composition.id);

        // Override the default duration with our dynamic audio-based duration
        composition.durationInFrames = totalFramesFinal;

        const videoPath = path.resolve(outDir, `${entityId}.mp4`);
        console.log('4. Starting renderMedia...');
        console.log('   Output Path:', videoPath);

        const tmpVideoPath = videoPath.replace('.mp4', '_tmp.mp4');

        await renderMedia({
            composition,
            serveUrl: bundleLocation,
            codec: 'h264',
            outputLocation: tmpVideoPath,
            inputProps: {
                thumbnailText,
                targetPlatform,
                category: (globalThis as any).__category || 'society',
                imageUrls,
                hookFrames,
                bodyFrames,
                outroFrames,
                logoFrames,
                audioPaths,
                scriptText: {
                    hook: script.hook,
                    body: script.body,
                    outro: script.outro
                }
            },
            onProgress: (p: any) => {
                const progress = typeof p === 'number' ? p : (p?.progress ?? 0);
                if (progress % 0.1 < 0.05) { // Log less frequently
                    console.log(`   Render progress: ${Math.round(progress * 100)}%`);
                }
            },
        });

        // Apply Optimized Encoding for Instagram/web (moves moov atom to front, sets profile, bitrate, etc.)
        console.log('4.5. Applying ffmpeg optimization for Instagram compatibility...');
        const ffmpegBin = process.env.FFMPEG_PATH || 'ffmpeg';
        try {
            execSync(`"${ffmpegBin}" -y -i "${tmpVideoPath}" -c:v libx264 -profile:v high -level 4.1 -preset medium -crf 20 -pix_fmt yuv420p -g 60 -bf 2 -maxrate 8M -bufsize 16M -c:a aac -b:a 192k -r 30 -vf "scale=1080:1920" -movflags +faststart "${videoPath}"`);
            fs.unlinkSync(tmpVideoPath);
            console.log('   faststart & Instagram optimization applied successfully.');
        } catch (e) {
            console.error('   Failed to apply optimized encoding. Using raw output.', e);
            if (fs.existsSync(tmpVideoPath)) {
                fs.renameSync(tmpVideoPath, videoPath);
            }
        }

        console.log('5. Creating render record in database...');
        const render = await prisma.render.create({
            data: {
                scriptId: script.id,
                ttsVoice: `google-${selectedVoice}`,
                videoPath: videoPath,
                durationSec: totalFramesFinal / 30, // save accurate duration
            }
        });

        // Trigger NEXT step: PUBLISH (Shorts upload)
        console.log('6. Triggering Publish queue for Short-form...');
        const publishQueue = new Queue('publish', { connection: connection as any });
        await publishQueue.add('publish', { entityId: render.id, format: 'short' });

        // Trigger MERGE step if this is the last item in the group
        const groupId = job.data.groupId;
        if (groupId) {
            const groupScripts = await prisma.script.findMany({
                where: { groupId: groupId },
                select: { id: true }
            });
            const scriptIds = groupScripts.map(s => s.id);
            const finishedRenders = await prisma.render.count({
                where: { scriptId: { in: scriptIds } }
            });

            console.log(`Group ${groupId} progress: ${finishedRenders} / ${groupScripts.length} completed.`);

            // If all expected scripts for this group are rendered (e.g. 10)
            if (finishedRenders >= groupScripts.length && groupScripts.length > 0) {
                console.log(`All videos for group ${groupId} finished! Triggering MERGE queue...`);
                const mergeQueue = new Queue('merge', { connection: connection as any });
                await mergeQueue.add('merge', { groupId: groupId });
            }
        }

        console.log(`SUCCESS: Video rendered and published trigger sent for Script ${script.id}`);
        console.log('--- Rendering Process End ---');
    } catch (err: any) {
        console.error('CRITICAL FAILURE during rendering:', err);
    }
}, {
    connection: connection as any,
    lockDuration: 300000, // 5 minutes
    stalledInterval: 300000,
});

console.log('Renderer worker started');
