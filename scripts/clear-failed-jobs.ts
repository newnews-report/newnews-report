/**
 * 실패한 작업 모두 정리
 */
import { Queue } from 'bullmq';
import Redis from 'ioredis';

const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const queueNames = ['collect', 'script', 'render', 'publish', 'merge',
    'longform-research', 'longform-script', 'longform-render', 'longform-publish'];

for (const name of queueNames) {
    const queue = new Queue(name, { connection: connection as any });
    const failed = await queue.getFailed();
    const waiting = await queue.getWaiting();
    const delayed = await queue.getDelayed();
    const active = await queue.getActive();

    if (failed.length > 0) {
        console.log(`🗑️  ${name}: ${failed.length}개 실패 작업 제거`);
        for (const job of failed) await job.remove();
    }
    if (waiting.length > 0) {
        console.log(`🗑️  ${name}: ${waiting.length}개 대기 작업 제거`);
        for (const job of waiting) await job.remove();
    }
    if (delayed.length > 0) {
        console.log(`🗑️  ${name}: ${delayed.length}개 지연 작업 제거`);
        for (const job of delayed) await job.remove();
    }
    if (active.length > 0) {
        console.log(`⚠️  ${name}: ${active.length}개 active 작업 (제거 불가, 대기)`);
    }
}

console.log('\n✅ 정리 완료');
await connection.quit();
