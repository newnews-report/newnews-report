import { Queue } from 'bullmq';
import Redis from 'ioredis';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const collectQueue = new Queue('collect', { connection: connection as any });

async function trigger() {
    await collectQueue.add('naver-news-6h', { force: true });
    console.log('✅ Triggered Naver News collection with 6h limit');
    process.exit(0);
}

trigger();
