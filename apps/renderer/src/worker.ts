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

const appDir = path.resolve(process.env.APP_DIR || '.');
const outDir = path.resolve(appDir, 'out');
const buildDir = path.resolve(appDir, 'build');

if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
}

// Setup local server for assets
const publicDir = path.resolve(appDir, 'public');
['bgm.mp3', 'logo.png'].forEach(asset => {
    const src = path.resolve(publicDir, asset);
    const dest = path.resolve(outDir, asset);
    if (fs.existsSync(src) && !fs.existsSync(dest)) {
        fs.copyFileSync(src, dest);
    }
});
const app = express();
app.use(express.static(outDir));
app.listen(4000);

const worker = new Worker('render', async job => {
    const { entityId } = job.data;
    console.log(`\n--- Rendering [${entityId}] ---`);

    try {
        const script = await prisma.script.findUnique({ where: { id: entityId } });
        if (!script) return;

        const isWeekly = script.format === 'weekly_digest';
        const bundleLocation = buildDir;
        const audioPaths = { hook: '', body: '', outro: '' };

        const voiceNames = ['ko-KR-Neural2-A', 'ko-KR-Neural2-C'];
        const selectedVoice = voiceNames[Math.floor(Math.random() * voiceNames.length)];

        // Enhanced TTS Generator with Chunking for long scripts
        const generateTTS = async (text: string, filename: string) => {
            if (!process.env.GOOGLE_API_KEY || !text) return '';

            try {
                // Split text if too long (Google TTS limit is 5000 chars, but we split smaller for safety)
                const chunks = text.match(/[\s\S]{1,2500}/g) || [text];
                const audioBuffers = [];

                for (let i = 0; i < chunks.length; i++) {
                    const response = await axios.post(
                        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${process.env.GOOGLE_API_KEY}`,
                        {
                            input: { text: chunks[i] },
                            voice: { languageCode: 'ko-KR', name: selectedVoice },
                            audioConfig: { audioEncoding: 'MP3', speakingRate: 1.05 }
                        }
                    );
                    if (response.data?.audioContent) {
                        audioBuffers.push(Buffer.from(response.data.audioContent, 'base64'));
                    }
                }

                const assetFilename = `${entityId}_${filename}.mp3`;
                const outPath = path.resolve(outDir, assetFilename);
                fs.writeFileSync(outPath, Buffer.concat(audioBuffers));
                return `http://localhost:4000/${assetFilename}`;
            } catch (err: any) {
                console.error(`TTS Error [${filename}]:`, err.message);
                return '';
            }
        };

        let hookFrames = 0, bodyFrames = 0, outroFrames = 0;

        // Generate Assets
        audioPaths.hook = await generateTTS(script.hook, 'hook');
        if (audioPaths.hook) {
            const p = path.resolve(outDir, `${entityId}_hook.mp3`);
            hookFrames = Math.ceil(await getAudioDurationInSeconds(p) * 30);
        }

        audioPaths.body = await generateTTS(script.body, 'body');
        if (audioPaths.body) {
            const p = path.resolve(outDir, `${entityId}_body.mp3`);
            bodyFrames = Math.ceil(await getAudioDurationInSeconds(p) * 30);
        }

        audioPaths.outro = await generateTTS(script.outro, 'outro');
        if (audioPaths.outro) {
            const p = path.resolve(outDir, `${entityId}_outro.mp3`);
            outroFrames = Math.ceil(await getAudioDurationInSeconds(p) * 30);
        }

        const metadata = JSON.parse(script.disclaimer || '{}');
        const thumbnailText = metadata.thumbnailText || '';
        const targetPlatform = metadata.targetPlatform || 'reels';

        // Image Generation
        let imageUrls: string[] = [];
        let prompts: string[] = JSON.parse((script as any).visualPrompt || '[]');

        const generateGeminiImage = async (visualPrompt: string, index: number) => {
            const imageBgPath = path.resolve(outDir, `${entityId}_bg_${index}.jpg`);
            if (fs.existsSync(imageBgPath)) return `http://localhost:4000/${entityId}_bg_${index}.jpg`;
            if (!process.env.GEMINI_API_KEY) return '';

            const refinedPrompt = `SPECIAL INSTRUCTION: Think silently if needed. EFFORT LEVEL: 1.50. Produce a high-quality, 3D rendering style news background image. Professional broadcast aesthetic, ${isWeekly ? '16:9 horizontal' : '9:16 vertical'} format, vibrant and polished. No text or logos. Topic: ${visualPrompt}`;

            try {
                const response = await axios.post(
                    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${process.env.GEMINI_API_KEY}`,
                    { contents: [{ parts: [{ text: refinedPrompt }] }] }
                );
                const imagePart = response.data?.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData);
                if (imagePart) {
                    fs.writeFileSync(imageBgPath, Buffer.from(imagePart.inlineData.data, 'base64'));
                    return `http://localhost:4000/${entityId}_bg_${index}.jpg`;
                }
            } catch (e) { }
            return '';
        };

        for (let i = 0; i < prompts.length; i++) {
            const url = await generateGeminiImage(prompts[i], i);
            if (url) imageUrls.push(url);
        }

        // Remotion Render
        const compId = isWeekly ? 'weekly-summary-v1' : 'worldnews-v1';
        const composition = await selectComposition({
            serveUrl: bundleLocation,
            id: compId,
            inputProps: {
                thumbnailText, targetPlatform, imageUrls, hookFrames, bodyFrames, outroFrames, audioPaths,
                scriptText: { hook: script.hook, body: script.body, outro: script.outro }
            }
        } as any);

        const totalFrames = hookFrames + bodyFrames + outroFrames + (isWeekly ? 150 : 120);
        composition.durationInFrames = totalFrames;

        const videoPath = path.resolve(outDir, `${entityId}.mp4`);
        const tmpVideoPath = videoPath.replace('.mp4', '_tmp.mp4');

        await renderMedia({
            composition,
            serveUrl: bundleLocation,
            codec: 'h264',
            outputLocation: tmpVideoPath,
            inputProps: composition.props,
            onProgress: (p: any) => console.log(`   Render [${compId}] progress: ${Math.round((p?.progress || p) * 100)}%`),
        });

        // Post-processing
        const scaleFilter = isWeekly ? 'scale=1920:1080' : 'scale=1080:1920';
        try {
            execSync(`ffmpeg -y -i ${tmpVideoPath} -c:v libx264 -profile:v main -level 4.0 -pix_fmt yuv420p -vf "${scaleFilter}" -movflags +faststart ${videoPath}`);
            fs.unlinkSync(tmpVideoPath);
        } catch (e) {
            fs.renameSync(tmpVideoPath, videoPath);
        }

        await prisma.render.create({
            data: { scriptId: script.id, ttsVoice: `google-${selectedVoice}`, videoPath, durationSec: totalFrames / 30 }
        });

        if (!isWeekly) {
            const publishQueue = new Queue('publish', { connection: connection as any });
            await publishQueue.add('publish', { entityId: script.id, format: 'short' });
        } else {
            console.log(`\n🎉 Weekly Digest Video Generated: ${videoPath}`);
        }

    } catch (err: any) {
        console.error('Render failure:', err);
    }
}, {
    connection: connection as any,
    lockDuration: 600000, // 10 minutes for long render
});
