import { Queue } from 'bullmq';
import Redis from 'ioredis';

const connection = new Redis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
    maxRetriesPerRequest: null,
});

const queueNames = ['collect', 'script', 'render', 'publish', 'merge',
    'longform-research', 'longform-script', 'longform-render', 'longform-publish'];

async function main() {
    console.log('=== BullMQ 큐 상태 ===\n');

    for (const name of queueNames) {
        const queue = new Queue(name, { connection: connection as any });
        const waiting = await queue.getWaitingCount();
        const delayed = await queue.getDelayedCount();
        const active = await queue.getActiveCount();
        const completed = await queue.getCompletedCount();
        const failed = await queue.getFailedCount();

        // Repeatable jobs 확인
        const repeatable = await queue.getRepeatableJobs();

        if (waiting + delayed + active + completed + failed + repeatable.length > 0) {
            console.log(`📦 ${name}: waiting=${waiting} delayed=${delayed} active=${active} completed=${completed} failed=${failed}`);
            if (repeatable.length > 0) {
                console.log(`   ⚠️ Repeatable jobs: ${repeatable.length}개`);
                for (const r of repeatable) {
                    console.log(`      - ${r.name} cron="${r.cron}" next=${new Date(r.next).toLocaleString('ko-KR')}`);
                }
            }
        }
    }

    // Redis 내 모든 bull: 키 확인
    console.log('\n=== Redis bull: 키 ===');
    const keys = await connection.keys('bull:*:repeat');
    for (const key of keys) {
        const members = await connection.zrange(key, 0, -1);
        if (members.length > 0) {
            console.log(`⚠️ ${key}: ${members.length}개`);
            for (const m of members) console.log(`   ${m}`);
        }
    }

    // delayed 작업 상세 확인
    console.log('\n=== Delayed 작업 확인 ===');
    for (const name of queueNames) {
        const queue = new Queue(name, { connection: connection as any });
        const delayed = await queue.getDelayed();
        if (delayed.length > 0) {
            console.log(`📦 ${name}: ${delayed.length}개 delayed`);
            for (const job of delayed.slice(0, 5)) {
                console.log(`   - id=${job.id} delay=${job.opts.delay}ms data=${JSON.stringify(job.data).slice(0, 80)}`);
            }
        }
    }

    console.log('\ndone');
    await connection.quit();
}

main().catch(console.error);
