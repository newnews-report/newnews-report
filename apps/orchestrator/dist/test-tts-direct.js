import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
const connection = new Redis('redis://localhost:6379');
const renderQueue = new Queue('render', { connection: connection });
async function run() {
    let story = await prisma.story.findFirst({ orderBy: { createdAt: 'desc' } });
    if (!story) {
        story = await prisma.story.create({ data: { topic: 'AI Economy News', summaryBullets: ['test'] } });
    }
    const script = await prisma.script.create({
        data: {
            storyId: story.id,
            format: 'short60',
            hook: '미국 금리 동결, 한국 증시 영향은?',
            body: '미국 연방준비제도가 기준금리를 동결했습니다. 시장에서는 이미 예상했던 결과였지만 전 세계 금융 시장은 안도감을 보이고 있습니다. 특히 한국 증시는 이 소식에 즉각 반응하며 코스피가 전일 대비 1.2% 상승, 2,650선을 회복했습니다. 전문가들은 미국의 금리 동결이 당분간 유지될 것으로 전망하며, 이에 따라 외국인 투자자금의 국내 유입이 가속화될 수 있다고 분석했습니다. 반면 원달러 환율은 소폭 하락하며 1,320원대를 기록했는데요. 이는 수출 기업에게는 부담이 될 수 있지만, 수입 물가 안정에는 긍정적인 신호로 해석됩니다. 한국은행 역시 다음 금통위에서 기준금리를 현 수준으로 유지할 가능성이 높아졌다는 분석이 나오고 있습니다.',
            outro: '',
            visualPrompt: JSON.stringify([
                'The Federal Reserve building exterior with dramatic lighting, US dollar bills floating, financial crisis mood, cinematic',
                'Korean stock exchange KOSPI trading floor, green arrows going up, excited traders, digital boards showing 2650, dramatic',
                'Foreign investors with briefcases walking into Korean financial district, Seoul skyline, money flow arrows, cinematic lighting',
                'Korean Won vs US Dollar exchange rate display board showing 1320, currency trading floor, dramatic close-up'
            ]),
            disclaimer: '',
            hashtags: ['#미국금리', '#코스피', '#증시전망', '#경제뉴스', '#한국은행'],
        }
    });
    console.log(`Created Script (ID: ${script.id}). Title: "${script.hook}"`);
    console.log(`Dispatching to Renderer...`);
    await renderQueue.add('render', { entityId: script.id, groupId: null });
    console.log('Fired render job! Check renderer logs.');
    process.exit(0);
}
run();
//# sourceMappingURL=test-tts-direct.js.map