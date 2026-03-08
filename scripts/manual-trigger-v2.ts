
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

async function main() {
    console.log('🚀 Triggering manual batch of 5 news items with CORRECT IDs...');
    const scriptQueue = new Queue('script', { connection: connection as any });
    const groupId = `manual_batch_${new Date().toISOString().slice(0, 10)}`;

    const ids = [
        "cmm8t99lo0059p20vnzqqwga1",
        "cmm8t99lm0058p20vpwlpjj22",
        "cmm8t99lk0057p20vfbn0m5py",
        "cmm8t99lh0056p20vvyighj1i",
        "cmm8t99le0055p20vtzga9wvk"
    ];

    for (const id of ids) {
        await scriptQueue.add('script', { entityId: id, groupId });
        console.log(`✅ Queued scripting job for source: ${id}`);
    }

    process.exit(0);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
