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
    // 1. Get 5 latest sources (from naver, created recently)
    const sources = await prisma.source.findMany({
        where: {
            provider: 'naver'
        },
        orderBy: {
            createdAt: 'desc'
        },
        take: 5
    });

    if (sources.length === 0) {
        console.log('❌ No recent naver news found in DB.');
        process.exit(1);
    }

    console.log(`Found ${sources.length} fresh naver news items.`);

    const scriptQueue = new Queue('script', { connection });
    const groupId = `naver_latest_${ts}`;

    for (let i = 0; i < sources.length; i++) {
        const s = sources[i];
        await scriptQueue.add('script', { entityId: s.id, index: i, groupId });
        console.log(`[${i + 1}/${sources.length}] 큐 등록 완료: ${s.title}`);
    }

    console.log('\n✅ 5개 최신 네이버 뉴스 영상 제작 프로세스 시작!');
    process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
