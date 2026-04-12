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

// Define Queues — Shorts
export const queues = {
    collect: new Queue('collect', { connection: connection as any }),
    script: new Queue('script', { connection: connection as any }),
    render: new Queue('render', { connection: connection as any }),
    publish: new Queue('publish', { connection: connection as any }),
};

// Define Queues — Longform
export const longformQueues = {
    research: new Queue('longform-research', { connection: connection as any }),
    script: new Queue('longform-script', { connection: connection as any }),
    render: new Queue('longform-render', { connection: connection as any }),
    publish: new Queue('longform-publish', { connection: connection as any }),
};

// ─── 스케줄러 ─────────────────────────────────────────────────────────────────

function isWeekend(): boolean {
    const now = new Date();
    const kstOffset = 9 * 60 * 60 * 1000;
    const kstDay = new Date(now.getTime() + kstOffset).getUTCDay();
    return kstDay === 0 || kstDay === 6;
}

// === 하루 2편 — 품질 > 수량 (알고리즘 최적화) ===
// 4개/일 → 2개/일: 자기 영상끼리 알고리즘 경쟁 제거, 시드 테스트 성공률 극대화
// 간격 12시간: 각 영상이 독립적으로 알고리즘 평가받을 시간 확보

// 오전 7시 KST: 출근길 뉴스 1편 (평일/주말 동일)
cron.schedule('0 7 * * *', () => {
    console.log('⏰ 07:00 KST: 오전 슬롯 파이프라인 시작...');
    runScheduledPipeline('morning').catch(console.error);
}, { timezone: 'Asia/Seoul' });

// 오후 7시 KST: 퇴근 후 뉴스 1편 (평일/주말 동일)
cron.schedule('0 19 * * *', () => {
    console.log('⏰ 19:00 KST: 저녁 슬롯 파이프라인 시작...');
    runScheduledPipeline('evening').catch(console.error);
}, { timezone: 'Asia/Seoul' });

// ─── BullMQ 대시보드 ──────────────────────────────────────────────────────────
const app = express();
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');

createBullBoard({
    queues: [
        ...Object.values(queues).map(q => new BullMQAdapter(q)),
        ...Object.values(longformQueues).map(q => new BullMQAdapter(q)),
    ],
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

// ─── 롱폼 딥다이브 트리거 ────────────────────────────────────────────────────

import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();

app.post('/api/trigger/longform', async (req: Request, res: Response) => {
    const { topic } = req.body;
    if (!topic || typeof topic !== 'string') {
        res.status(400).json({ error: 'topic 필드가 필요합니다 (string)' });
        return;
    }

    console.log(`🎬 롱폼 딥다이브 트리거: ${topic}`);

    const project = await prisma.longformProject.create({
        data: { topic, status: 'draft' },
    });

    await longformQueues.research.add('longform-research', { projectId: project.id });
    res.json({ status: 'triggered', projectId: project.id, topic });
});

app.get('/api/longform/status/:id', async (req: Request, res: Response) => {
    const project = await prisma.longformProject.findUnique({
        where: { id: req.params.id },
        include: { chapters: true, render: true, publish: true },
    });
    if (!project) {
        res.status(404).json({ error: 'not found' });
        return;
    }
    res.json(project);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 Orchestrator 시작`);
    console.log(`📊 대시보드: http://localhost:${PORT}/admin/queues`);
    console.log(`⏰ Shorts: 매일 07:00/19:00 (2편/일, 품질 우선)`);
    console.log(`🎬 Longform: POST /api/trigger/longform {topic: "주제"}`);
});
