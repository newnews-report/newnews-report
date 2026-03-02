import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

async function run() {
    console.log('--- English Video Sample Generator ---');

    const recentSources = await prisma.source.findMany({
        take: 1,
        orderBy: { publishedAt: 'desc' },
        where: { createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } // Last 24h
    });

    if (recentSources.length === 0) {
        console.log('No recent news found in DB. Please run collector first.');
        process.exit(1);
    }

    const source = recentSources[0];
    console.log(`Selected News Topic: [${source.provider}] ${source.title}`);

    const scriptQueue = new Queue('script', { connection: connection as any });
    const groupId = `sample_en_${new Date().toISOString().slice(0, 10)}`;

    console.log(`🚀 Queueing script generation for: ${source.title} (Language: EN)`);
    await scriptQueue.add('script', {
        entityId: source.id,
        groupId,
        language: 'en'
    });

    console.log(`\nSUCCESS: 1 job added to queue with Group ID: ${groupId}`);
    console.log('The video will be generated and saved in apps/renderer/out/');

    setTimeout(() => process.exit(0), 1000);
}

run();
