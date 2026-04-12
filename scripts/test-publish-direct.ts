/**
 * publisher 워커가 실제로 새 토큰을 쓰는지 검증:
 * publish 큐에 직접 작업을 넣고 결과를 확인
 */
import { PrismaClient } from '@news-pipeline/db';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

// 가장 최근 publish 가능한 short render 찾기
const renders = await prisma.render.findMany({
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: { script: true, publishes: true },
});

const target = renders.find(r => {
    if (!r.script.format?.includes('short')) return false;
    const succeeded = r.publishes.some(p => p.status === 'published');
    return !succeeded;
});

if (!target) {
    console.error('❌ 업로드 가능한 영상 없음');
    await connection.quit();
    await prisma.$disconnect();
    process.exit(1);
}

console.log(`📦 Target render: ${target.id}`);
console.log(`   훅: ${target.script.hook.slice(0, 60)}`);

const publishQueue = new Queue('publish', { connection: connection as any });
await publishQueue.add('publish', { entityId: target.id, format: 'short' });
console.log('✅ publish 큐 추가 완료');
console.log('   publisher가 처리할 때까지 약 30~60초 대기...');

await connection.quit();
await prisma.$disconnect();
