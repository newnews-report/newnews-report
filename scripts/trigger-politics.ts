import { PrismaClient } from '@news-pipeline/db';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

async function run() {
    // 1. Create a "Stimulating" political source
    const newSource = await prisma.source.create({
        data: {
            title: "이성윤 의원 지역구 '대리 면접' 파문... 민주주의 훼손 논란",
            rawText: "전주을 지역구에서 현역 국회의원과 긴밀한 관계인 인물의 부친이 지자체 의원 후보들을 직접 면접하고 평가한 사실이 드러나 충격을 주고 있습니다. 정치권에서는 이를 '사적 공천'이자 권력 남용으로 규정하고 강력한 비판을 쏟아내고 있으며, 지역 민심 또한 부글부글 끓고 있습니다.",
            cleanText: "전주을 지역구에서 현역 국회의원과 긴밀한 관계인 인물의 부친이 지자체 의원 후보들을 직접 면접하고 평가한 사실이 드러나 충격을 주고 있습니다. 정치권에서는 이를 '사적 공천'이자 권력 남용으로 규정하고 강력한 비판을 쏟아내고 있으며, 지역 민심 또한 부글부글 끓고 있습니다.",
            provider: "정치탐사",
            url: "https://example.com/politics/1-" + Date.now(),
            publishedAt: new Date(),
            language: "ko",
            hash: "pol-special-" + Date.now()
        }
    });

    // 2. Queue both jobs
    const scriptQueue = new Queue('script', { connection });
    const groupId = 'political_special_' + Date.now();

    const targets = [
        { id: newSource.id, title: newSource.title },
        { id: 'cmmandziv002ppm0uo1e9pdg7', title: '양평 공흥지구 개발 특혜 의혹' }
    ];

    for (let i = 0; i < targets.length; i++) {
        await scriptQueue.add('script', {
            entityId: targets[i].id,
            index: i,
            groupId
        });
        console.log(`Queued political script [${i}]: ${targets[i].title}`);
    }

    console.log('DONE.');
    process.exit(0);
}

run();
