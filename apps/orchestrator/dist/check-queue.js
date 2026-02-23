import { Queue } from 'bullmq';
import Redis from 'ioredis';
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});
async function main() {
    const queueNames = ['collect', 'script', 'render', 'publish'];
    console.log(`Queue Status Report:`);
    for (const name of queueNames) {
        const queue = new Queue(name, { connection: connection });
        const waiting = await queue.getWaitingCount();
        const active = await queue.getActiveCount();
        const completed = await queue.getCompletedCount();
        const failed = await queue.getFailedCount();
        console.log(`${name.toUpperCase()} Queue:`);
        console.log(`  - Waiting: ${waiting}`);
        console.log(`  - Active: ${active}`);
        console.log(`  - Completed: ${completed}`);
        console.log(`  - Failed: ${failed}`);
    }
    process.exit(0);
}
main().catch(console.error);
//# sourceMappingURL=check-queue.js.map