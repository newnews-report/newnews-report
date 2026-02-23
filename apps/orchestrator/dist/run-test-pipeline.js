import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});
async function main() {
    console.log('최신 뉴스 소스 찾는 중...');
    const source = await prisma.source.findFirst({
        orderBy: { createdAt: 'desc' }
    });
    if (!source) {
        console.error('소스가 없습니다. 먼저 수집을 실행하거나 데이터를 삽입하세요.');
        process.exit(1);
    }
    console.log(`소스 발견: ${source.title} (ID: ${source.id})`);
    const scriptQueue = new Queue('script', { connection: connection });
    console.log('NLP 번역(script) 큐에 작업 추가 중...');
    await scriptQueue.add('script', { entityId: source.id });
    console.log('작업 추가 완료! NLP 워커와 Renderer 워커가 실행 중인지 확인하세요.');
    process.exit(0);
}
main().catch(console.error);
//# sourceMappingURL=run-test-pipeline.js.map