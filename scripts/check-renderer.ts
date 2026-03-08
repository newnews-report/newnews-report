import { Queue, Job } from 'bullmq';
import IORedis from 'ioredis';
const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');
async function main() {
    const queue = new Queue('render', { connection });
    const waiting = await queue.getWaiting();
    const active = await queue.getActive();
    const failed = await queue.getFailed();
    console.log(`Waiting: ${waiting.length}, Active: ${active.length}, Failed: ${failed.length}`);
    if (active.length > 0) console.log('Active job:', active[0].id);
    if (failed.length > 0) console.log('Failed job reason:', failed[0].failedReason);
}
main().catch(console.error).finally(() => process.exit(0));
