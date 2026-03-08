
import { PrismaClient } from '@news-pipeline/db';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://redis:6379', {
    maxRetriesPerRequest: null,
});

async function main() {
    console.log('🚀 Starting DIRECT RENDER TRIGGER (INFORMATIVE & REFINED TONE)...');

    const sources = await prisma.source.findMany({
        take: 5,
        orderBy: { publishedAt: 'desc' }
    });

    if (sources.length < 5) {
        console.error('Not enough sources found.');
        process.exit(1);
    }

    const scriptsContent = [
        {
            title: "홈플러스 1000억 수혈의 진실",
            hook: "홈플러스의 위기, 이제는 김병주 회장이 직접 자택까지 담보로 잡았습니다.",
            body: "엠비케이 김병주 회장이 자택을 담보로 천억 원의 사재를 출연했습니다. 홈플러스의 자금난이 그만큼 심각하다는 실질적인 경고등입니다. 단순한 기업의 재무 문제를 넘어 우리 가계 물가에도 직접적인 영향을 줄 수 있는 중대한 상황입니다. 유통업계의 지각변동, 이제는 소비자가 먼저 대비해야 할 때입니다.",
            outro: "이 천억 원이 홈플러스를 살리는 마지막 동력이 될 수 있을까요?",
            visuals: ["A sharp professional close-up of a corporate building with 'HOMEPLUS' sign, cinematic lighting.", "A graph showing declining retail trends with red highlighting.", "A dark luxury apartment building at night representing the pledged asset.", "Stacks of documents and a professional signing a contract.", "A wide shot of a busy retail floor with subtle flickering lights."]
        },
        {
            title: "삼성SDI AI 배터리 혁신",
            hook: "에이아이 데이터센터의 핵심 에너지원, 삼성에스디아이가 미래 배터리 솔루션을 공개했습니다.",
            body: "인터배터리 2026에서 전고체 배터리와 데이터센터용 초고용량 에너지 저장 장치가 모습을 드러냈습니다. 글로벌 빅테크 기업들의 에이아이 경쟁 속에서 한국의 배터리 기술력은 생존의 필수 조건입니다. 하지만 중국의 매서운 추격 속에서 이 기술들이 실제 상용화까지 얼마나 걸릴지가 우리 산업의 운명을 결정할 것입니다.",
            outro: "삼성의 배터리 초격차, 이번에는 정말 가능할까요?",
            visuals: ["Extreme close-up of a futuristic glowing battery cell with blue energy veins.", "A high-tech server room with glowing blue lights and cooling fans.", "Samsung SDI booth at a large industrial exhibition with crowds of professionals.", "Digital visualization of solid-state battery technology components.", "A golden 'World Best' trophy next to a futuristic battery prototype."]
        },
        {
            title: "물 산업 강소기업 육성책",
            hook: "대한민국 물 산업의 미래를 바꿀 혁신형 기업 공모가 시작되었습니다.",
            body: "기후 위기 대응의 핵심인 스마트 물 관리 기술을 보유한 강소기업들에게 대규모 지원이 쏟아집니다. 연구개발부터 해외 시장 진출까지 원스톱으로 지원하며 글로벌 시장 장악을 목표로 하고 있습니다. 하지만 단순한 자금 지원을 넘어 실제 기술이 현장에서 얼마나 혁신적인 결과를 낼 수 있을지가 관건입니다. 우리 세금이 아깝지 않은 실제적인 성과를 기대해 봅니다.",
            outro: "한국의 물 기술이 전 세계 표준이 될 수 있을까요?",
            visuals: ["High-tech water filtration system with crystal clear water flowing.", "A modern city with blue digital lines representing smart water pipes.", "Engineers in a high-end lab examining a water sample.", "South Korea flag moving alongside a futuristic water drop icon.", "A beautiful cinematic sunrise over a modern water treatment facility."]
        },
        {
            title: "군 간부 전용 도약적금 출시",
            hook: "나라를 지키는 군 간부들을 위한 특화 금융 상품이 하나은행에서 출시되었습니다.",
            body: "장기 복무 간부들의 자산 형성을 돕기 위해 기존과는 차원이 다른 우대 금리를 제공하는 도약적금이 나왔습니다. 고생하는 군인들의 실질적인 처우 개선을 위해 금융권도 발 벗고 나선 것인데요. 단순한 마케팅을 넘어 군인들의 안정적인 노후 설계에 실질적인 동반자가 되어야 합니다. 혜택의 사각지대가 없는지 꼼꼼히 따져봐야 할 시점입니다.",
            outro: "군인들의 헌신에 걸맞은 금융 지원, 이제 시작일까요?",
            visuals: ["A proud military officer in dress uniform holding a smartphone with a banking app.", "The warm and professional interior of a bank branch with wood accents.", "Military marching boots on a clean asphalt road with a focused upward shot.", "A savings passbook with a military emblem and growing numbers.", "Close-up of a smiling officer shooking hands with a bank professional."]
        },
        {
            title: "한국 수출 29% 급증의 이면",
            hook: "2월 수출이 전년 대비 29퍼센트 급등하며 반도체 매직을 다시 증명했습니다.",
            body: "반도체 업황의 회복세에 힘입어 한국 경제가 수출 효자 노릇을 톡톡히 하고 있습니다. 하지만 이 숫자가 우리 국민 개개인의 주머니 사정까지 따뜻하게 해주고 있는지는 의문입니다. 대기업 중심의 실적 개선이 중소기업과 서민 경제에까지 낙수효과로 이어질 수 있는 실질적인 정책적 뒷받침이 시급합니다. 숫자의 화려함 뒤에 숨은 실물 경제의 온도를 체크해야 합니다.",
            outro: "수출 대박의 온기, 우리 월급 통장에도 전달될까요?",
            visuals: ["A macro shot of a shiny semiconductor wafer under laboratory lights.", "Huge container ships fully loaded leaving a massive Korean shipping port.", "A news ticker at the bottom of a screen showing 'Export +29%' in bright green.", "A busy stock exchange floor with focused traders looking at green graphs.", "A cinematic wide view of a modern tech factory at night with glowing lights."]
        }
    ];

    const renderQueue = new Queue('render', { connection: connection as any });
    const batchId = `refined_batch_${new Date().toISOString().replace(/[:.]/g, '-')}`;

    for (let i = 0; i < 5; i++) {
        const s = scriptsContent[i];
        const source = sources[i];

        const story = await prisma.story.create({
            data: {
                topic: s.title,
                summaryBullets: [s.hook, s.body, s.outro],
                // Link the existing sourceId
                sources: { create: { sourceId: source.id } }
            }
        });

        const script = await prisma.script.create({
            data: {
                storyId: story.id,
                format: 'short_multi',
                hook: s.hook,
                body: s.body,
                outro: s.outro,
                disclaimer: JSON.stringify({
                    thumbnailText: s.title,
                    targetPlatform: 'shorts',
                    style: "investigative"
                }),
                visualPrompt: JSON.stringify(s.visuals),
                hashtags: ["심층분석", "경제이슈", "뉴스브리핑"],
                groupId: batchId
            }
        });

        await renderQueue.add('render', { entityId: script.id, groupId: batchId });
        console.log(`✅ Queued REFINED RENDER for script: ${script.id} (Title: ${s.title})`);
    }

    process.exit(0);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
