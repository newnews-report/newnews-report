import { Queue } from 'bullmq';
import Redis from 'ioredis';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(process.cwd(), '.env') });

const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
const collectQueue = new Queue('collect', { connection: connection as any });

async function main() {
    console.log('Triggering manual collection...');
    await collectQueue.add('collect', { groupId: 'manual-run' });
    console.log('Job added to collect queue!');
    process.exit(0);
}

main().catch(console.error);
