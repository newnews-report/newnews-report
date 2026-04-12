/**
 * 개편된 파이프라인 테스트: 수집 → NLP → 렌더 → 퍼블리시 전체 트리거
 */
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

async function main() {
    // 1. 수집 트리거
    console.log('1️⃣ 뉴스 수집 트리거...');
    const collectQueue = new Queue('collect', { connection: connection as any });
    await collectQueue.add('collect', { entityId: `test-${Date.now()}` });

    console.log('   수집 대기 (20초)...');
    await new Promise(r => setTimeout(r, 20000));

    // 2. 최근 수집된 뉴스 중 최고 점수 1개 선택
    const source = await prisma.source.findFirst({
        orderBy: [{ trustScore: 'desc' }, { publishedAt: 'desc' }],
        where: {
            createdAt: { gte: new Date(Date.now() - 2 * 60 * 60 * 1000) },
        },
    });

    if (!source) {
        console.error('❌ 수집된 뉴스 없음');
        await connection.quit();
        await prisma.$disconnect();
        return;
    }

    console.log(`2️⃣ 선택된 뉴스: [${source.provider}] ${source.title}`);
    console.log(`   신뢰도: ${source.trustScore}, 본문 길이: ${source.cleanText.length}자`);

    // 3. NLP(script) 큐에 추가
    const scriptQueue = new Queue('script', { connection: connection as any });
    await scriptQueue.add('script', {
        entityId: source.id,
        groupId: `test_${new Date().toISOString().slice(0, 10)}`,
    });
    console.log('3️⃣ NLP 대본 생성 큐 추가 완료');
    console.log('   → 이후 자동: NLP → 렌더링 → 업로드');

    await connection.quit();
    await prisma.$disconnect();
}

main().catch(console.error);
