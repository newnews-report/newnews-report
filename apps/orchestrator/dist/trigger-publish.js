import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
const publishQueue = new Queue('publish', { connection: connection });
async function run() {
    // Find latest render
    const render = await prisma.render.findFirst({
        orderBy: { createdAt: 'desc' },
        include: { script: true }
    });
    if (!render) {
        console.error('No render found!');
        process.exit(1);
    }
    console.log(`Found latest render: ${render.id}`);
    console.log(`  Script: ${render.script.hook.substring(0, 60)}...`);
    console.log(`  Video: ${render.videoPath}`);
    // Dispatch publish job for short format (YouTube Shorts + Instagram)
    await publishQueue.add('publish', { entityId: render.id, format: 'short' });
    console.log('Dispatched PUBLISH job (format: short) for YouTube Shorts + Instagram Reels!');
    process.exit(0);
}
run();
//# sourceMappingURL=trigger-publish.js.map