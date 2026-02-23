import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
const collectQueue = new Queue('collect', { connection: connection });
async function seed() {
    console.log('Fetching top 10 news sources to process...');
    // Instead of a dummy ID, fetch real items if they exist (or we simulate them)
    // For manual seed, we'll queue 10 dummy IDs representing today's batch
    const todayStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const groupId = `daily_${todayStr}`;
    for (let i = 1; i <= 10; i++) {
        await collectQueue.add('collect', {
            entityId: `news-item-${i}`,
            groupId: groupId
        });
        console.log(`Added job ${i}/10 to collect queue (Group: ${groupId})`);
    }
    console.log('Seed daily batch finished!');
    process.exit(0);
}
seed().catch(err => {
    console.error(err);
    process.exit(1);
});
//# sourceMappingURL=seed.js.map