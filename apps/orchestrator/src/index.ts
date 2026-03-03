import { Queue } from 'bullmq';
import Redis from 'ioredis';
import cron from 'node-cron';
import express, { Request, Response } from 'express';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';

import { runDailyPipeline } from './daily-run.js';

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

// 1. Daily Scheduler (Every day at 05:00 KST)
// cron.schedule('0 5 * * *', () => {
//     console.log('⏰ 5:00 AM KST: Self-triggering Daily News Pipeline...');
//     runDailyPipeline().catch(console.error);
// }, {
//     timezone: "Asia/Seoul"
// });

const app = express();

// 2. BullMQ Dashboard (BullBoard)
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');

createBullBoard({
    queues: Object.values(queues).map(q => new BullMQAdapter(q)),
    serverAdapter: serverAdapter,
});

app.use('/admin/queues', serverAdapter.getRouter());

// Redirect root to dashboard
app.get('/', (req: Request, res: Response) => {
    res.redirect('/admin/queues');
});

// 3. Health check route for manual trigger or verification
app.post('/api/trigger-batch', async (req: Request, res: Response) => {
    console.log('Manual trigger received via API');
    runDailyPipeline().catch(console.error);
    res.json({ status: 'Triggered' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 Orchestrator started`);
    console.log(`📊 Dashboard available at http://localhost:${PORT}/admin/queues`);
});
