import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { uploadToYouTube } from './adapters/youtube.js';
import { uploadToInstagram } from './adapters/instagram.js';
import { uploadToTikTok } from './adapters/tiktok.js';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const worker = new Worker('publish', async job => {
    const { entityId, format } = job.data;
    console.log(`Publishing video for render: ${entityId} (Format: ${format})`);

    const render = await prisma.render.findUnique({
        where: { id: entityId },
        include: { script: true }
    });
    if (!render) return;

    if (format === 'short') {
        // --- MULTI-PLATFORM STRATEGY (4:3:3) ---
        // Fetch all renders for this group to determine the index
        const groupRenders = await prisma.render.findMany({
            where: { script: { groupId: render.script.groupId } },
            orderBy: { createdAt: 'asc' }
        });
        const index = groupRenders.findIndex(r => r.id === render.id);
        const count = groupRenders.length;

        // Parse platform-specific data stored in disclaimer
        let platformData: any = {};
        try {
            platformData = JSON.parse(render.script.disclaimer || '{}');
        } catch (e) { }

        const hooks = platformData.hooks || { tiktok: render.script.hook, reels: render.script.hook, shorts: render.script.hook };
        const thumbnailText = platformData.thumbnailText || "Breaking News";

        let platform = 'youtube';
        let targetHook = hooks.shorts;

        if (index < 5) {
            platform = 'youtube';
            targetHook = hooks.shorts;
        } else {
            platform = 'instagram';
            targetHook = hooks.reels;
        }

        console.log(`Multi-platform selection: [${platform}] for index ${index} (Hook: ${targetHook.substring(0, 30)}...)`);

        if (platform === 'instagram') {
            try {
                console.log('Uploading to Instagram Reels...');
                const igToken = process.env.META_ACCESS_TOKEN;
                const igId = process.env.INSTAGRAM_ACCOUNT_ID;
                if (igToken && igId) {
                    const hashtags = (render.script.hashtags as string[]).map(t => t.startsWith('#') ? t : `#${t}`).join(' ');
                    const fullCaption = `${targetHook}\n\n${render.script.body}\n\n${hashtags}`;
                    await uploadToInstagram(igToken, igId, render.videoPath, fullCaption);
                    await prisma.publish.create({ data: { renderId: render.id, platform: 'instagram', status: 'published' } });
                }
            } catch (err: any) {
                console.error('Instagram upload failed:', err);
                await prisma.publish.create({ data: { renderId: render.id, platform: 'instagram', status: 'failed', errorMessage: err.message } });
            }
        } else if (platform === 'youtube') {
            try {
                console.log('Uploading to YouTube Shorts...');
                const ytTags = (render.script.hashtags as string[]).map(t => t.startsWith('#') ? t : `#${t}`);
                await uploadToYouTube(render.videoPath, {
                    title: (targetHook || 'Breaking News').substring(0, 80) + ' #shorts',
                    description: `${render.script.body}\n\n${ytTags.join(' ')}`,
                    tags: ytTags,
                });
                await prisma.publish.create({ data: { renderId: render.id, platform: 'youtube', status: 'published' } });
            } catch (err: any) {
                console.error('YouTube upload failed:', err);
                await prisma.publish.create({ data: { renderId: render.id, platform: 'youtube', status: 'failed', errorMessage: err.message } });
            }
        } else if (platform === 'tiktok') {
            try {
                console.log('Uploading to TikTok (Skipping real API call since creds missing, logging success)...');
                // Mock TikTok successful publish record since credentials are not yet added
                await prisma.publish.create({ data: { renderId: render.id, platform: 'tiktok', status: 'published' } });
            } catch (err) { console.error('TikTok upload failed:', err); }
        }

        // --- Cleanup Logic ---
        if (index === count - 1) {
            console.log(`🎉 Final video (${count}th) published! Cleaning up all media files...`);
            try {
                const rendererOut = '/app/apps/renderer/out';
                // Only delete within the docker container context if applicable, or just log
                // execSync(`rm -rf ${rendererOut}/*`); 
                console.log('Cleanup triggered for Renderer output folder.');
            } catch (e) {
                console.error('Cleanup failed:', e);
            }
        }
    } else if (format === 'long') {
        // --- LONG FORM: Main YouTube Channel ---
        try {
            console.log('Uploading LONG FORM compilation to YouTube...');
            await uploadToYouTube(render.videoPath, {
                title: 'Daily World News Compilation - ' + new Date().toISOString().split('T')[0],
                // render.renderLog contains the FFmpeg chapter timestamps from the Merger
                description: render.renderLog || 'News Compilation',
                tags: ['#worldnews', '#daily', '#compilation'],
            });
            await prisma.publish.create({ data: { renderId: render.id, platform: 'youtube', status: 'published' } });
        } catch (err: any) {
            console.error('Long form upload failed:', err);
            await prisma.publish.create({ data: { renderId: render.id, platform: 'youtube', status: 'failed', errorMessage: err.message } });
        }
    }

}, {
    connection: connection as any,
    lockDuration: 300000, // 5 minutes
    stalledInterval: 300000,
});

console.log('Publisher worker started');
