import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { ContentStatus } from '@news-pipeline/shared';
import cron from 'node-cron';
import express, { Request, Response } from 'express';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';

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

// State Machine Logic
export async function transition(entityId: string, from: ContentStatus, to: ContentStatus) {
    console.log(`Transitioning ${entityId} from ${from} to ${to}`);

    switch (to) {
        case 'DISCOVERED':
            await queues.collect.add('collect', { entityId });
            break;
        case 'SOURCED':
            await queues.script.add('script', { entityId });
            break;
        case 'SCRIPTED':
            await queues.render.add('render', { entityId });
            break;
        case 'RENDERED':
            // await queues.publish.add('publish', { entityId });
            console.log(`Video rendered for ${entityId}. Awaiting manual approval.`);
            break;
        case 'PUBLISHED':
            console.log(`Pipeline finished for ${entityId}`);
            break;
        case 'FAILED':
            console.error(`Pipeline failed for ${entityId}`);
            break;
    }
}

// 1. Daily Scheduler (Every day at 09:00)
cron.schedule('0 9 * * *', () => {
    console.log('⏰ Scheduled Trigger: Starting daily news collection...');
    queues.collect.add('collect', { entityId: `daily-${new Date().toISOString()}` }).catch(console.error);
});

// 2. BullMQ Dashboard (BullBoard)
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');

createBullBoard({
    queues: Object.values(queues).map(q => new BullMQAdapter(q)),
    serverAdapter: serverAdapter,
});

const app = express();
app.use('/admin/queues', serverAdapter.getRouter());

// Redirect root to dashboard
app.get('/', (req: Request, res: Response) => {
    res.redirect('/admin/queues');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`🚀 Orchestrator started`);
    console.log(`📊 Dashboard available at http://localhost:${PORT}/admin/queues`);
});
