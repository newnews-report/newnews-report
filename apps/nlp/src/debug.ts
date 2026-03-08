
import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
async function main() {
    const count = await prisma.script.count();
    console.log('Script count:', count);
    const latest = await prisma.script.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' }
    });
    console.log('Latest 5 scripts:', JSON.stringify(latest, null, 2));
}
main().finally(() => process.exit(0));
