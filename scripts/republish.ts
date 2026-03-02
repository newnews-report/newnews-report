import { PrismaClient } from '@news-pipeline/db';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
const publishQueue = new Queue('publish', { connection: connection as any });

async function main() {
    console.log(`Finding the 10 most recent renders...`);

    const renders = await prisma.render.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' }
    });

    console.log(`Found ${renders.length} renders. Re-queuing for publish (YouTube Fallback)...`);

    for (const render of renders) {
        console.log(`Queueing render ID: ${render.id}`);
        await publishQueue.add('publish', { entityId: render.id, format: 'short', targetPlatform: 'youtube' });
    }

    console.log("Completed adding jobs to publish queue.");
    process.exit(0);
}

main().catch(console.error);
