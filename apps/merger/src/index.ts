import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import ffmpeg from 'fluent-ffmpeg';
import path from 'path';
import fs from 'fs';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const worker = new Worker('merge', async job => {
    const { groupId } = job.data;
    console.log(`--- Merger Process Start for Group: ${groupId} ---`);

    try {
        // 1. Fetch all renders for this group
        const groupScripts = await prisma.script.findMany({
            where: { groupId: groupId },
            select: { id: true, hook: true }
        });

        const scriptIds = groupScripts.map(s => s.id);
        const renders = await prisma.render.findMany({
            where: {
                scriptId: { in: scriptIds },
                ttsVoice: { not: 'merged' }
            },
            orderBy: { createdAt: 'asc' } // chronological order
        });

        if (renders.length === 0) {
            console.error('Error: No renders found for this group');
            return;
        }

        console.log(`Found ${renders.length} videos to merge.`);

        // 2. Prepare FFMPEG concatenation
        // 어디서 실행되든 동일한 경로를 사용하도록 절대경로로 고정
        const rendererOutDir = process.env.RENDERER_OUT_DIR
            || path.resolve(import.meta.dirname || __dirname, '../../renderer/out');
        const outDir = path.resolve(rendererOutDir);
        if (!fs.existsSync(outDir)) {
            fs.mkdirSync(outDir, { recursive: true });
        }
        const finalVideoPath = path.resolve(`${outDir}/${groupId}_full.mp4`);
        console.log(`   Output dir: ${outDir}`);

        const command = ffmpeg();

        let currentTimestamp = 0;
        let description = "Daily News Compilation:\n\n";

        for (let i = 0; i < renders.length; i++) {
            const r = renders[i];
            const p = path.resolve(r.videoPath);
            if (!fs.existsSync(p)) {
                throw new Error(`Video file not found: ${p}`);
            }
            command.input(p);

            // Format timestamp MM:SS
            const mins = Math.floor(currentTimestamp / 60).toString().padStart(2, '0');
            const secs = Math.floor(currentTimestamp % 60).toString().padStart(2, '0');

            // Generate description chapter
            const matchedScript = groupScripts.find(s => s.id === r.scriptId);
            const hookTitle = matchedScript?.hook.substring(0, 30) || `News ${i + 1}`;
            description += `${mins}:${secs} - ${hookTitle}...\n`;

            currentTimestamp += r.durationSec + 1; // +1s buffer or transition time approximation
        }

        console.log('3. Starting FFmpeg concatenation...');
        await new Promise((resolve, reject) => {
            command
                .on('error', (err) => {
                    console.error('Error during merging:', err);
                    reject(err);
                })
                .on('end', () => {
                    console.log('Merging finished successfully!');
                    resolve(null);
                })
                .mergeToFile(finalVideoPath, outDir); // Requires a temp dir, using outDir
        });

        console.log('4. Creating long-form Render record...');
        const mergedRender = await prisma.render.create({
            data: {
                // To satisfy schema we link to the first script, but this represents the whole group
                scriptId: scriptIds[0],
                ttsVoice: 'merged',
                videoPath: finalVideoPath,
                durationSec: currentTimestamp,
                renderLog: description // Storing the YouTube description layout in renderLog
            }
        });

        console.log('5. Triggering Publish queue for Long-form...');
        const publishQueue = new Queue('publish', { connection: connection as any });
        await publishQueue.add('publish', { entityId: mergedRender.id, format: 'long' });

        console.log(`SUCCESS: Group ${groupId} merged and published trigger sent!`);
    } catch (err: any) {
        console.error('CRITICAL FAILURE during merging:', err);
    }
}, { connection: connection as any });

console.log('Merger worker started');
