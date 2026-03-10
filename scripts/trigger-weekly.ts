import { PrismaClient } from '@news-pipeline/db';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const ts = Date.now();

async function run() {
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    // 1. Fetch top 10 news items from the last 7 days
    const sources = await prisma.source.findMany({
        where: {
            publishedAt: { gte: oneWeekAgo },
            provider: 'naver'
        },
        orderBy: [
            { trustScore: 'desc' },
            { publishedAt: 'desc' }
        ],
        take: 10
    });

    if (sources.length === 0) {
        console.log('❌ No weekly news found in DB.');
        process.exit(1);
    }

    console.log(`Found ${sources.length} stories for weekly summary.`);

    const scriptQueue = new Queue('script', { connection });
    const groupId = `weekly_summary_${ts}`;

    // We push a special job type 'weekly_digest' to the script queue
    // This job will contain multiple entityIds
    const entityIds = sources.map(s => s.id);

    await scriptQueue.add('script', {
        entityId: entityIds[0], // Primary lead story
        allEntityIds: entityIds,
        format: 'weekly_digest',
        groupId
    });

    console.log(`\n✅ Weekly Digest (Horizontal 16:9) 제작 프로세스 시작! (Stories: ${sources.length})`);
    console.log('Lead story:', sources[0].title);

    process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
