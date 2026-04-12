/**
 * 롱폼 딥다이브 v2: "삼성전자 직원들은 왜 이렇게 화가 났는가?"
 * 차트별 1챕터 분리 + AI 이미지 대폭 추가 + 강조 차트 활용
 */
import { PrismaClient } from '@news-pipeline/db';
import { Queue } from 'bullmq';
import Redis from 'ioredis';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const IMG = (name: string) => `http://localhost:4000/infographic/${name}`;

const chapters = [
    // ── Ch0: 도입 ──────────────────────────────────────────────────
    {
        chapterIndex: 0,
        title: '도입: 삼성전자 직원들은 왜 화가 났는가',
        narration: `2026년 3월, 삼성전자 노동조합의 총파업 찬반투표가 93.1%라는 압도적 찬성으로 가결되었습니다. 투표 참여 인원 6만 6천 명, 그중 6만 1천 명이 파업에 찬성했습니다. 창사 이래 두 번째 파업입니다. 대한민국 최대 기업, 시가총액 1위, 반도체 세계 1위. 그런 삼성전자의 직원들이 왜 이렇게 분노하고 있는 걸까요? 이 이야기의 핵심에는 "총보상 우위"라는 약속이 있습니다. 삼성전자는 오랫동안 이 약속을 내세워 왔습니다. 연봉, 성과급, 복지, 모든 것을 합쳤을 때 업계에서 가장 높은 수준을 보장하겠다는 것이었습니다. 이 약속을 믿고 직원들은 삼성을 선택했습니다. 그런데 지금, 그 약속이 지켜지고 있는지 심각한 의문이 제기되고 있습니다. 오늘은 삼성전자와 에스케이하이닉스를 성과급, 복지, 영업이익까지 하나하나 비교하면서, 삼성 직원들의 분노가 어디서 오는 것인지 살펴보겠습니다.`,
        visualPrompts: [
            'Samsung Electronics headquarters Suwon campus at dusk, dramatic sky, wide aerial shot, cinematic documentary, 16:9, no text',
            'Massive crowd of Korean tech workers in business casual walking into modern semiconductor campus, morning light, professional documentary, 16:9, no text',
            'Korean workers voting at ballot boxes in modern office, serious expressions, dramatic lighting, documentary style, 16:9, no text',
            'Close-up of raised fists at Korean labor union rally with banners, dramatic low angle, cinematic, 16:9, no text',
            'Split screen concept showing Samsung logo on one side and question mark on other, dark moody corporate aesthetic, 16:9, no text',
            'Korean semiconductor factory exterior at night with bright lights, atmospheric fog, cinematic wide shot, 16:9, no text',
        ],
    },

    // ── Ch1: 성과급 제도의 차이 ────────────────────────────────────
    {
        chapterIndex: 1,
        title: '성과급 제도, 무엇이 다른가',
        narration: `삼성전자와 에스케이하이닉스의 성과급 제도는 근본적으로 다릅니다. 삼성전자의 핵심 성과급은 오피아이, 초과이익성과급입니다. 사업부가 연초에 세운 목표를 초과 달성했을 때, 그 초과 이익의 일부를 직원에게 나눠주는 구조입니다. 그런데 여기에 두 가지 큰 문제가 있습니다. 첫째, 불투명합니다. 오피아이는 이브이에이, 경제적 부가가치라는 지표를 기준으로 산정됩니다. 영업이익에서 자본비용을 빼는 건데, 이 자본비용을 어떻게 계산하는지 공식이 공개되지 않습니다. 직원들은 회사가 수십조 원의 이익을 냈는데도 왜 성과급이 이것밖에 안 되는지 납득할 수 없습니다. 노조는 이를 "깜깜이 성과급"이라 부릅니다. 둘째, 상한이 있습니다. 아무리 회사가 큰 이익을 내도, 오피아이는 연봉의 50%를 절대 넘을 수 없습니다. 이익이 두 배, 세 배로 늘어도 성과급은 같은 자리에 머무릅니다. 반면 에스케이하이닉스는 2025년부터 성과급 상한을 완전히 폐지했습니다. 영업이익의 10%를 직원 수로 나누는 단순하고 투명한 구조입니다. 회사 이익이 공개되니 직원들은 자기 성과급을 스스로 계산할 수 있습니다. 이익이 커지면 성과급도 함께 커집니다. 천장이 없습니다. 같은 반도체 업계에서, 한쪽은 상한에 막혀 있고, 다른 한쪽은 이익과 함께 끝없이 성장하는 구조. 이 차이가 실제로 얼마나 큰 격차를 만들어내는지, 숫자로 확인해 보겠습니다.`,
        visualPrompts: [],
        staticImages: [
            IMG('12_bonus_system.png'),
        ],
    },

    // ── Ch2: 매출 비교 ─────────────────────────────────────────────
    {
        chapterIndex: 2,
        title: '매출: 삼성이 아직 앞서 있지만',
        narration: `이제 실제 숫자를 보겠습니다. 먼저 매출입니다. 이 차트는 2015년부터 2025년까지 삼성전자 디에스 사업부와 에스케이하이닉스의 매출을 비교한 것입니다. 보시는 것처럼, 매출 규모에서는 삼성 디에스가 여전히 앞서 있습니다. 2025년 기준 삼성 디에스 130조 원, 하이닉스 97조 원. 하지만 주목할 점이 있습니다. 하이닉스의 성장 속도입니다. 2023년 32조 원이었던 하이닉스 매출이 2024년 66조, 2025년 97조. 2년 만에 3배가 됐습니다. 에이치비엠 고대역폭 메모리의 폭발적 수요 덕분입니다. 매출 격차가 빠르게 좁혀지고 있습니다.`,
        visualPrompts: [],
        staticImages: [
            IMG('08_revenue_compare.png'),
            IMG('08_revenue_hl_samsung.png'),
            IMG('08_revenue_hl_hynix.png'),
        ],
    },

    // ── Ch3: 영업이익 비교 ─────────────────────────────────────────
    {
        chapterIndex: 3,
        title: '영업이익: 역전이 시작됐다',
        narration: `그런데 진짜 중요한 건 매출이 아닙니다. 영업이익입니다. 얼마나 남겼는지가 핵심입니다. 이 차트를 보시면 2023년이 눈에 들어옵니다. 반도체 역사상 최악의 해였습니다. 삼성 디에스는 14.9조 원 적자, 하이닉스도 7.7조 원 적자. 양사 모두 고통을 겪었습니다. 하지만 회복 속도가 완전히 달랐습니다. 여기를 보십시오. 2024년, 에스케이하이닉스의 영업이익이 23.5조 원으로 삼성 디에스의 15.1조 원을 처음으로 역전했습니다. 10년 넘게 삼성이 항상 위에 있었는데, 처음으로 뒤집힌 겁니다. 2025년에는 격차가 더 벌어졌습니다. 하이닉스 47.2조 원, 삼성 24.9조 원. 거의 두 배입니다. 에이치비엠 시장에서 하이닉스가 엔비디아와의 독점적 파트너십으로 압도적 우위를 점한 결과입니다.`,
        visualPrompts: [],
        staticImages: [
            IMG('09_profit_compare.png'),
            IMG('09_profit_hl_2023.png'),
            IMG('09_profit_hl_reversal.png'),
        ],
    },

    // ── Ch4: 성과급 비교 ───────────────────────────────────────────
    {
        chapterIndex: 4,
        title: '성과급: 3.2배 격차의 현실',
        narration: `영업이익이 역전됐으니 성과급도 달라졌을까요? 이 차트가 답을 보여줍니다. 기본급 대비 비율로 비교합니다. 먼저 2015년부터 2022년까지를 보겠습니다. 이 기간에는 삼성 디에스의 성과급이 대체로 하이닉스보다 높거나 비슷했습니다. 기본급의 1000%가 최대치였고, 삼성이 더 잘 챙겨주던 시대가 분명히 있었습니다. 그런데 2023년, 양사 모두 적자로 성과급 0%. 그리고 이후가 극적으로 달라집니다. 2025년을 보십시오. 삼성 디에스는 기본급의 940%. 에스케이하이닉스는 기본급의 2,964%. 3.2배 차이입니다. 같은 반도체를 만드는 엔지니어가, 어느 회사에 다니느냐에 따라 성과급이 3배 이상 차이나는 겁니다.`,
        visualPrompts: [],
        staticImages: [
            IMG('10_bonus_compare.png'),
            IMG('10_bonus_hl_past.png'),
            IMG('10_bonus_hl_2025.png'),
        ],
    },

    // ── Ch5: 향후 전망 ─────────────────────────────────────────────
    {
        chapterIndex: 5,
        title: '앞으로: 격차는 더 벌어진다',
        narration: `그리고 이 격차는 구조적으로 더 벌어질 수밖에 없습니다. 이 차트는 금융권 컨센서스를 기반으로 향후 성과급을 추정한 것입니다. 핵심은 이 점선입니다. 삼성의 상한선, 기본급의 1000%입니다. 삼성 디에스의 이익이 아무리 커져도, 직원에게 돌아가는 성과급은 이 선을 넘을 수 없습니다. 반면 하이닉스는 상한이 없습니다. 이익이 커지면 성과급도 함께 올라갑니다. 2026년 예상 하이닉스 성과급은 기본급의 약 4,000%. 삼성은 1,000%. 4배 격차입니다. 2027년에는 하이닉스가 5,000%를 넘길 것으로 예상되는 반면, 삼성은 여전히 1,000%에 막혀 있습니다. 격차가 5배까지 벌어지는 겁니다. 이것이 삼성 직원들이 성과급 상한 폐지를 요구하는 이유입니다.`,
        visualPrompts: [],
        staticImages: [
            IMG('11_bonus_forecast.png'),
            IMG('11_forecast_hl_cap.png'),
            IMG('11_forecast_hl_gap.png'),
        ],
    },

    // ── Ch6: 복지 - 급여와 휴가 ──────────────────────────────────────
    {
        chapterIndex: 6,
        title: '복지 비교: 급여와 휴가',
        narration: `성과급만의 문제가 아닙니다. 복지를 하나씩 비교해 보겠습니다. 거의 모든 영역에서 에스케이하이닉스가 삼성을 앞서고 있습니다. 먼저 급여입니다. 신입 초봉은 삼성 5,300만 원, 하이닉스 5,600만 원. 300만 원 차이입니다. 복지포인트는 삼성이 100만 원인 반면, 하이닉스는 최대 330만 원까지 지급합니다. 다음은 휴가와 근무 환경입니다. 연차 휴가는 삼성 18일, 하이닉스 21일. 3일 차이가 납니다. 하이닉스는 연차를 모두 소진하면 최대 60만 원의 보상금을 지급합니다. 삼성에는 이런 제도가 없습니다.`,
        visualPrompts: [],
        staticImages: [
            IMG('01_salary.png'),
            IMG('02_vacation.png'),
        ],
    },

    // ── Ch7: 복지 - 연금과 주거 ────────────────────────────────────
    {
        chapterIndex: 7,
        title: '복지 비교: 연금과 주거',
        narration: `노후 준비에서 차이는 더 큽니다. 개인연금 회사 지원이 삼성은 3%인데, 하이닉스는 보험료의 50%입니다. 장기적으로 보면 수천만 원 차이가 나는 부분입니다. 주택자금 대출도 봅시다. 삼성은 평택 한정으로 1억 원을 지원합니다. 반면 하이닉스는 지역 무관이고, 자녀 조건 충족 시 1억 원 이상을 지원합니다. 의료비 지원에서도 하이닉스가 부모 급여 항목 일부를 지원하는 반면, 삼성은 해당 항목이 없습니다.`,
        visualPrompts: [],
        staticImages: [
            IMG('03_pension.png'),
            IMG('06_allowance.png'),
            IMG('04_medical.png'),
        ],
    },

    // ── Ch8: 복지 - 장기근속과 경조사 ──────────────────────────────
    {
        chapterIndex: 8,
        title: '복지 비교: 근속 포상과 경조사',
        narration: `장기근속 포상도 하이닉스가 압도적입니다. 10년 근속 시 삼성은 10일 휴가에 50만 원, 하이닉스는 15일 휴가에 100만 원, 거기에 리조트 10만 원까지 지원합니다. 출산 축하금은 격차가 더 큽니다. 셋째부터 삼성 100만 원, 하이닉스 500만 원. 5배 차이입니다. 급여, 휴가, 연금, 의료, 주거, 경조사. 총보상 우위를 약속한 기업이 이렇게 전 항목에서 밀린다는 건, 그 약속 자체가 유명무실해졌다는 뜻입니다.`,
        visualPrompts: [],
        staticImages: [
            IMG('05_tenure.png'),
            IMG('07_congrats.png'),
        ],
    },

    // ── Ch9: 깨진 약속과 이중잣대 ──────────────────────────────────
    {
        chapterIndex: 9,
        title: '깨진 약속과 이중잣대',
        narration: `그렇다면 삼성전자는 이 격차를 인정하고 있을까요? 흥미로운 변화가 있었습니다. 삼성전자 디에스 사업부장 경계현 사장은 취임 이후 "총보상 우위"를 여러 차례 강조했습니다. 반도체 업계에서 가장 높은 보상을 보장하겠다는 약속이었습니다. 그런데 2024년, 이 표현이 공식 소통 문서에서 조용히 사라졌습니다. 임금 협상에서도 더 이상 총보상 우위라는 표현이 등장하지 않았습니다. 대신 "인재 유출 방지"와 "경쟁력 강화"라는 표현으로 대체되었습니다. 직원들과의 약속을 은근슬쩍 없애버린 겁니다. 더 큰 분노를 일으킨 건 임원들의 이중잣대였습니다. 2023년은 삼성 반도체 역사상 최악의 해였습니다. 디에스 사업부가 14.9조 원이라는 역대 최대 적자를 기록했습니다. 일반 직원들의 성과급은 0원. 오피아이 제도 도입 이후 최초입니다. 연봉이 30%가량 줄어든 직원도 있었습니다. 그런데 같은 시기, 임원들은 엘티아이라는 장기성과급을 통해 수억 원을 받았습니다. 엘티아이는 3년 전 실적을 기준으로 지급되기 때문에, 호황이었던 2020년부터 2022년 실적이 반영된 것입니다. 3분기에만 임원 엘티아이 지급액이 259억 원. 임원 평균 연봉은 7억 원 수준이었습니다. 직원들은 0원, 임원들은 수억 원. 이것이 같은 적자를 겪은 회사에서 벌어진 일입니다. 노조 가입이 급증한 건 당연한 결과였습니다.`,
        visualPrompts: [
            'Korean corporate executive giving speech at podium with company logo behind, serious mood, cinematic lighting, 16:9, no text',
            'Document with red stamp being erased or deleted, dramatic close-up, dark moody lighting, 16:9, no text',
            'Shattered golden promise text falling apart, dark dramatic background, cinematic visual metaphor, 16:9, no text',
            'Luxury penthouse office contrasted with cramped cubicle office below, split composition, dramatic lighting, 16:9, no text',
            'Empty piggy bank tipped over next to overflowing treasure chest, symbolizing inequality, dark studio, 16:9, no text',
            'Large crowd of Korean workers holding union signs at factory entrance at dawn, wide cinematic shot, 16:9, no text',
            'Close-up of hands signing union membership card, determination on face, documentary style, 16:9, no text',
        ],
    },

    // ── Ch10: 마무리 ───────────────────────────────────────────────
    {
        chapterIndex: 10,
        title: '1등 기업의 1등 대우',
        narration: `여기서 한 가지 분명히 하겠습니다. 삼성전자 직원들의 연봉이 낮은 것은 아닙니다. 대한민국 평균 연봉의 두 배가 넘고, 복지도 일반 기업에 비하면 분명 좋은 편입니다. "그 정도면 충분하지 않느냐"고 생각하실 수도 있습니다. 하지만 생각해 보십시오. 삼성전자는 스스로 "1등"이라 말합니다. 대한민국 1등 기업, 메모리 반도체 세계 1위. 그 1등이라는 타이틀로 최고의 인재를 끌어모읍니다. 직원들도 1등 기업에 맞는 1등 대우를 기대하고 들어옵니다. 그런데 바로 옆에 있는 경쟁사가 성과급을 3배, 5배 더 주고, 복지도 거의 모든 항목에서 앞서고 있다면, 그것은 "괜찮은 수준"이 아니라 "약속의 파기"입니다. 직원들의 요구는 사실 단순합니다. 성과급 상한을 폐지해 달라. 산정 기준을 투명하게 공개해 달라. 복지 격차를 줄여 달라. 1등 기업이라면 1등답게 대우해 달라는 것입니다. 삼성전자도 변화의 조짐은 보이고 있습니다. 2026년 임금 교섭에서 오피아이 산정 기준을 이브이에이 20%와 영업이익 10% 중 선택할 수 있는 안을 제시했습니다. 하지만 노조는 상한 자체가 유지되는 한 근본적인 해결이 아니라고 보고 있습니다. 2026년 5월로 예정된 총파업이 현실이 될지, 삼성이 변화를 선택할지. 그 결과는 삼성전자 9만 직원뿐 아니라, 대한민국 반도체 산업 전체의 미래를 결정짓게 될 것입니다.`,
        visualPrompts: [
            'Samsung semiconductor clean room with workers in white suits visible through glass wall, blue atmospheric lighting, 16:9, no text',
            'Young Korean engineer looking out window at cityscape, contemplative mood, warm golden hour light, 16:9, no text',
            'Two paths diverging, one leading to a golden lit future and other to darkness, metaphorical landscape, cinematic, 16:9, no text',
            'Korean tech workers discussing passionately in modern campus cafeteria, natural light, documentary style, 16:9, no text',
            'Aerial view of massive semiconductor fab at sunset, dramatic clouds, hopeful yet uncertain tone, 16:9, no text',
            'Close-up of semiconductor wafer reflecting rainbow light, symbolizing future technology, macro photography style, 16:9, no text',
            'Dawn breaking over Korean industrial cityscape with factory smokestacks, hopeful new beginning mood, cinematic wide, 16:9, no text',
        ],
    },
];

// ── 글자수 검증 ───────────────────────────────────────────────────────
const totalChars = chapters.reduce(
    (sum, ch) => sum + ch.narration.replace(/\s/g, '').length, 0
);
console.log(`📝 전체 글자수 (공백 제외): ${totalChars}자`);
chapters.forEach(ch => {
    const len = ch.narration.replace(/\s/g, '').length;
    const imgCount = (ch.staticImages?.length || 0) + ch.visualPrompts.length;
    console.log(`   Ch${ch.chapterIndex}: ${ch.title} — ${len}자, 이미지 ${imgCount}장`);
});

// ── DB 삽입 + 렌더링 큐 ───────────────────────────────────────────────
async function main() {
    const project = await prisma.longformProject.create({
        data: {
            topic: '삼성전자 직원들은 왜 이렇게 화가 났는가?',
            status: 'rendering',
            seoTitle: '삼성전자 직원들은 왜 이렇게 화가 났는가? 성과급·복지 완전 비교 [삼성 vs 하이닉스]',
            description: '삼성전자 DS 사업부와 SK하이닉스의 성과급, 복지, 영업이익을 완전 비교합니다. 총보상 우위의 약속은 지켜졌는가?',
            hashtags: [
                '삼성전자', '삼성전자노조', '삼성전자파업', 'SK하이닉스',
                '성과급', '반도체', 'HBM', '총보상우위', '삼성복지',
                '삼성전자직원', '반도체전쟁',
            ],
        },
    });
    console.log(`\n✅ 프로젝트 생성: ${project.id}`);

    for (const ch of chapters) {
        const staticImgs = (ch as any).staticImages || [];
        await prisma.longformChapter.create({
            data: {
                projectId: project.id,
                chapterIndex: ch.chapterIndex,
                title: ch.title,
                narration: ch.narration,
                visualPrompts: ch.visualPrompts,
                imageUrls: staticImgs.length > 0 ? staticImgs : undefined,
            },
        });
        console.log(`   Ch${ch.chapterIndex}: ${ch.title}`);
    }

    const renderQueue = new Queue('longform-render', { connection: connection as any });
    await renderQueue.add('longform-render', { projectId: project.id });
    console.log(`\n🎬 렌더링 큐 추가 완료!`);
    console.log(`   프로젝트 ID: ${project.id}`);
    console.log(`   예상 분량: ${Math.round(totalChars / 350)}~${Math.round(totalChars / 300)}분`);

    await prisma.$disconnect();
    await connection.quit();
}

main().catch(err => {
    console.error('❌ 실패:', err);
    process.exit(1);
});
