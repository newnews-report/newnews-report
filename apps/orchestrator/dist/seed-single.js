import { Queue } from 'bullmq';
import Redis from 'ioredis';
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});
const collectQueue = new Queue('collect', { connection: connection });
async function seedSingle() {
    console.log('Dispatching a SINGLE news item test to the pipeline...');
    const todayStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const groupId = `test_${todayStr}`;
    // Queue just 1 item instead of 10
    await collectQueue.add('collect', {
        entityId: `news-item-test-1`,
        groupId: groupId
    });
    console.log(`Added 1 job to collect queue (Group: ${groupId})`);
    console.log('Seed single test finished!');
    process.exit(0);
}
seedSingle().catch(console.error);
//# sourceMappingURL=seed-single.js.map