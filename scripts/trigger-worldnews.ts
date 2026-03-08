import { PrismaClient } from '@news-pipeline/db';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const ts = Date.now();

const topics = [
    {
        title: "속보: 미군, 이란 해군 함정 20척 격침·고위 지휘관 사살... 8주 장기전 전망",
        text: "미군이 이란 해군 함정 20척 이상을 격침하고 이란 군 고위 지휘관을 사살했다고 공식 발표했다. 당초 며칠 안에 종료될 것이라던 작전은 최대 8주 이상 지속될 것이라는 전망으로 바뀌었다. 이란과의 분쟁으로 호르무즈 해협의 선박 통행량이 90% 급감했으며, 이란의 봉쇄는 러시아의 우크라이나 전쟁 자금 확보에 결과적으로 도움이 되고 있다는 분석도 나왔다. IMF는 중동 분쟁이 세계 경제 성장에 새로운 충격을 줄 수 있다고 경고했으며, 국제 유가는 통제 불능 수준으로 치솟고 있다.",
        url: `https://breakingnews/us-iran-navy-sank-${ts}`,
        hash: `us-iran-navy-sank-${ts}`,
    },
    {
        title: "속보: 한국 천궁-II, UAE서 이란 미사일 실전 요격 성공... 역사적 첫 실전 기록",
        text: "아랍에미리트에 배치된 한국산 천궁-2 지대공 미사일 방어 시스템이 이란이 발사한 미사일을 성공적으로 요격하며 사상 첫 실전 기록을 세웠다. 천궁-2는 국내 독자 기술로 개발된 중고도 방공 시스템으로, 이번 실전 성과는 한국 방산 수출에 획기적인 전환점이 될 것이라는 평가가 나온다. 미국의 패트리어트 시스템을 대체할 수 있다는 평가와 함께 사우디아라비아, 폴란드 등 다수 국가들이 도입 의사를 타진해 오고 있는 것으로 알려졌다.",
        url: `https://breakingnews/chunggung2-uae-intercept-${ts}`,
        hash: `chunggung2-uae-intercept-${ts}`,
    },
    {
        title: "속보: 김정은, 신형 구축함 시찰하며 해군 핵무장 전력 가속화 직접 지시",
        text: "북한 김정은 국무위원장이 신형 구축함을 직접 시찰하고 순항미사일 발사 시험을 참관하며 해군 전력의 핵무장 가속화를 지시했다. 이번 행보는 미국과 이란의 중동 전쟁이 진행되는 가운데 나온 것으로, 한반도 긴장 고조에 대한 우려가 커지고 있다. 군사 전문가들은 북한이 핵탑재 가능한 순항미사일 해상 발사 능력 확보에 상당한 수준으로 근접했다고 분석하고 있으며, 이는 한미일 안보 협력 체계에 심각한 위협이 된다고 경고했다.",
        url: `https://breakingnews/kim-jongun-navy-nuclear-${ts}`,
        hash: `kim-jongun-navy-nuclear-${ts}`,
    },
];

async function run() {
    const scriptQueue = new Queue('script', { connection });
    const groupId = `breaking3_${ts}`;

    for (let i = 0; i < topics.length; i++) {
        const t = topics[i];
        const source = await prisma.source.create({
            data: {
                title: t.title,
                rawText: t.text,
                cleanText: t.text,
                provider: '속보뉴스',
                url: t.url,
                publishedAt: new Date(),
                language: 'ko',
                hash: t.hash,
            }
        });
        await scriptQueue.add('script', { entityId: source.id, index: i, groupId });
        console.log(`[${i + 1}/3] 큐 등록: ${t.title.substring(0, 45)}...`);
    }

    console.log('\n✅ 3개 최신 속보 영상 제작 시작!');
    process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
