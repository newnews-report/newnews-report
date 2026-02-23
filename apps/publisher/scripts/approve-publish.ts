import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

async function run() {
    const args = process.argv.slice(2);
    const publishQueue = new Queue('publish', { connection: connection as any });

    if (args.length === 0 || args[0] === 'list') {
        console.log('\n--- Recent Rendered Videos Awaiting Approval ---');
        const renders = await prisma.render.findMany({
            take: 10,
            orderBy: { createdAt: 'desc' },
            include: { script: true }
        });

        if (renders.length === 0) {
            console.log('No recent renders found.');
        } else {
            console.table(renders.map(r => ({
                id: r.id,
                created: r.createdAt.toLocaleString(),
                path: r.videoPath.split('/').pop(),
                hook: r.script.hook.substring(0, 50) + '...'
            })));
            console.log('\nTo upload a video, run:');
            console.log('npx tsx scripts/approve-publish.ts <renderId>\n');
        }
        process.exit(0);
    }

    const renderId = args[0];
    const render = await prisma.render.findUnique({
        where: { id: renderId },
        include: { script: true }
    });

    if (!render) {
        console.error(`Error: Render with ID ${renderId} not found.`);
        process.exit(1);
    }

    console.log(`🚀 Adding Render ${renderId} to Publish queue...`);
    await publishQueue.add('publish', { entityId: renderId, format: 'short' });
    console.log('SUCCESS: Job added. Check publisher logs for upload status.');

    setTimeout(() => process.exit(0), 1000);
}

run().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
