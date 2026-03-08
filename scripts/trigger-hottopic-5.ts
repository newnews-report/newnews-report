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
        title: "국내 최초 '공급 불가항력' 선언... 석유화학업계 호르무즈 해협 봉쇄에 직격탄",
        text: "국내 최대 에틸렌 생산 시설인 여천NCC가 창사 이래 최초로 '공급 불가항력(Force Majeure)'을 공식 선언했습니다. 이는 중동 정세 악화로 호르무즈 해협이 봉쇄될 위기에 처하면서 원료인 나프타 수입이 사실상 중단되었기 때문입니다. 나프타 가격은 하루 만에 20% 이상 폭등했으며, 원유 수입의 70%를 중동에 의존하는 한국 경제의 특성상 산업 전반에 걸친 도미노 생산 차질이 우려되는 엄중한 상황입니다.",
        url: `https://breakingnews/petrochem-force-majeure-${ts}`,
        hash: `petrochem-force-majeure-${ts}`,
    },
    {
        title: "한은 '3월 물가 상방 압력 최고조'... 중동발 유가 폭등에 가계 경제 비상",
        text: "한국은행이 중동 지정학적 리스크로 인한 유가 급등 영향으로 3월 물가가 극심한 상승 압력을 받을 것이라고 경고했습니다. 특히 설 연휴 이후 여행 서비스 가격 상승과 맞물려 근원물가가 2.3%대로 확대되는 등 서민 경제에 빨간불이 켜졌습니다. 정부가 물가 안정 대책을 쏟아내고 있지만, 글로벌 에너지 가격의 통제 불능 상태가 지속된다면 연간 물가 목표치 달성은 사실상 불가능할 것이라는 분석이 지배적입니다.",
        url: `https://breakingnews/bok-inflation-warning-${ts}`,
        hash: `bok-inflation-warning-${ts}`,
    },
    {
        title: "석유공사, 쿠웨이트산 원유 200만 배럴 긴급 확보... '탈중동' 에너지 안보 속도",
        text: "중동 전쟁의 장기화에 대비하여 한국석유공사가 쿠웨이트산 원유 200만 배럴을 긴급 확보해 국내 비축기지 입고를 완료했습니다. 이는 에너지 수급 안정을 위한 최후의 보루를 쌓는 작업입니다. 정부는 이번 사태를 계기로 중동 의존도를 획기적으로 낮추기 위해 북미와 중남미로 수입선을 넓히는 '탈중동' 정책을 강력히 추진하고 있으며, 국가 에너지 안보의 근본적인 체질 개선에 돌입했습니다.",
        url: `https://breakingnews/oil-reserve-securing-${ts}`,
        hash: `oil-reserve-securing-${ts}`,
    },
    {
        title: "코스피 하루 만에 널뛰기... 이란 전쟁과 유조선 피격 소식에 금융시장 혼란",
        text: "국내 금융시장이 이란 전쟁의 향방과 중동발 유조선 피격 소식에 극심한 변동성을 보이고 있습니다. 어제 사상 최악의 폭락을 기록했던 코스피는 오늘 반등에 성공했지만, 시장 참여자들은 여전히 극도의 불안감을 감추지 못하고 있습니다. 외국인 자금의 급격한 이탈과 유입이 동시에 일어나며 시장의 예측 가능성이 사라진 상황입니다. 전문가들은 중동발 불확실성이 해소되기 전까지는 단기적인 지수 변화에 일희일비하기보다 신중한 접근이 필요하다고 조언합니다.",
        url: `https://breakingnews/kospi-volatility-middle-east-${ts}`,
        hash: `kospi-volatility-middle-east-${ts}`,
    },
    {
        title: "강남 3구·용산 아파트값 하락세 지속... 부동산 시장도 실물 경제 위기 반영",
        text: "서울 아파트값 상승세가 5주 연속 둔화하는 가운데, 부동산 시장의 상징인 강남 3구와 용산 지역의 매매가가 2주 연속 하락하며 시장의 분위기가 반전되었습니다. 고금리와 중동발 경제 불확실성이 실물 자산 시장에도 본격적인 영향을 미치기 시작한 것으로 보입니다. 매수 심리가 위축되면서 거래 절벽 현상이 심화되고 있으며, 대외 리스크가 장기화될 경우 수도권 전반으로 가격 하향 조정이 확산될 것이라는 관측이 우세합니다.",
        url: `https://breakingnews/real-estate-gangnam-drop-${ts}`,
        hash: `real-estate-gangnam-drop-${ts}`,
    },
];

async function run() {
    const scriptQueue = new Queue('script', { connection });
    const groupId = `hot5_${ts}`;

    for (let i = 0; i < topics.length; i++) {
        const t = topics[i];
        const source = await prisma.source.create({
            data: {
                title: t.title,
                rawText: t.text,
                cleanText: t.text,
                provider: '경제속보',
                url: t.url,
                publishedAt: new Date(),
                language: 'ko',
                hash: t.hash,
            }
        });
        await scriptQueue.add('script', { entityId: source.id, index: i, groupId });
        console.log(`[${i + 1}/5] 큐 등록 완료: ${t.title}`);
    }

    console.log('\n✅ 5개 최신 핫토픽 영상 제작 프로세스 시작!');
    process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
