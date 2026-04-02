import { Queue } from 'bullmq';
import Redis from 'ioredis';
import cron from 'node-cron';
import express, { Request, Response } from 'express';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';

import { runScheduledPipeline } from './daily-run.js';

const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

// Define Queues
export const queues = {
    collect: new Queue('collect', { connection: connection as any }),
    script: new Queue('script', { connection: connection as any }),
    render: new Queue('render', { connection: connection as any }),
    publish: new Queue('publish', { connection: connection as any }),
};

// ─── 스케줄러 ─────────────────────────────────────────────────────────────────

function isWeekend(): boolean {
    const now = new Date();
    const kstOffset = 9 * 60 * 60 * 1000;
    const kstDay = new Date(now.getTime() + kstOffset).getUTCDay();
    return kstDay === 0 || kstDay === 6;
}

// === 평일 스케줄 (월~금) ===
// 오전 7시 KST: 출근길 뉴스 2편
cron.schedule('0 7 * * 1-5', () => {
    console.log('⏰ 07:00 KST [평일]: 오전 슬롯 파이프라인 시작...');
    runScheduledPipeline('morning').catch(console.error);
}, { timezone: 'Asia/Seoul' });

// 오후 12:30 KST: 점심 뉴스 2편
cron.schedule('30 12 * * 1-5', () => {
    console.log('⏰ 12:30 KST [평일]: 점심 슬롯 파이프라인 시작...');
    runScheduledPipeline('lunch').catch(console.error);
}, { timezone: 'Asia/Seoul' });

// 오후 6시 KST: 퇴근길 뉴스 2편
cron.schedule('0 18 * * 1-5', () => {
    console.log('⏰ 18:00 KST [평일]: 오후 슬롯 파이프라인 시작...');
    runScheduledPipeline('evening').catch(console.error);
}, { timezone: 'Asia/Seoul' });

// === 주말 스케줄 (토, 일) ===
// 오전 10시 KST: 주말 오전 뉴스 2편
cron.schedule('0 10 * * 0,6', () => {
    console.log('⏰ 10:00 KST [주말]: 오전 슬롯 파이프라인 시작...');
    runScheduledPipeline('morning').catch(console.error);
}, { timezone: 'Asia/Seoul' });

// 오후 3시 KST: 주말 점심 뉴스 2편
cron.schedule('0 15 * * 0,6', () => {
    console.log('⏰ 15:00 KST [주말]: 점심 슬롯 파이프라인 시작...');
    runScheduledPipeline('lunch').catch(console.error);
}, { timezone: 'Asia/Seoul' });

// 오후 8시 KST: 주말 저녁 뉴스 2편
cron.schedule('0 20 * * 0,6', () => {
    console.log('⏰ 20:00 KST [주말]: 오후 슬롯 파이프라인 시작...');
    runScheduledPipeline('evening').catch(console.error);
}, { timezone: 'Asia/Seoul' });

// ─── BullMQ 대시보드 ──────────────────────────────────────────────────────────
const app = express();
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');

createBullBoard({
    queues: Object.values(queues).map(q => new BullMQAdapter(q)),
    serverAdapter: serverAdapter,
});

app.use(express.json());
app.use('/admin/queues', serverAdapter.getRouter());

app.get('/', (_req: Request, res: Response) => {
    res.redirect('/admin/queues');
});

// 수동 트리거 엔드포인트
app.post('/api/trigger/morning', (_req: Request, res: Response) => {
    console.log('수동 트리거: 오전 슬롯');
    runScheduledPipeline('morning').catch(console.error);
    res.json({ status: 'triggered', slot: 'morning' });
});

app.post('/api/trigger/lunch', (_req: Request, res: Response) => {
    console.log('수동 트리거: 점심 슬롯');
    runScheduledPipeline('lunch').catch(console.error);
    res.json({ status: 'triggered', slot: 'lunch' });
});

app.post('/api/trigger/evening', (_req: Request, res: Response) => {
    console.log('수동 트리거: 오후 슬롯');
    runScheduledPipeline('evening').catch(console.error);
    res.json({ status: 'triggered', slot: 'evening' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 Orchestrator 시작`);
    console.log(`📊 대시보드: http://localhost:${PORT}/admin/queues`);
    console.log(`⏰ 평일 스케줄: 07:00 / 12:30 / 18:00 KST (3편/일)`);
    console.log(`⏰ 주말 스케줄: 10:00 / 15:00 / 20:00 KST (3편/일)`);
});
