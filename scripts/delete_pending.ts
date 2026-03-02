import { PrismaClient } from '@news-pipeline/db';

const prisma = new PrismaClient();

async function main() {
    console.log('Deleting pending publishes...');
    const deletedPubs = await prisma.publish.deleteMany({
        where: {
            status: 'pending'
        }
    });
    console.log(`Deleted ${deletedPubs.count} pending publishes.`);

    console.log('Resetting pending jobs...');
    const deletedJobs = await prisma.job.deleteMany({
        where: {
            nextRetryAt: {
                not: null
            }
        }
    });
    console.log(`Deleted ${deletedJobs.count} active/pending jobs.`);

    // also clean completely failed jobs? 
    const allDeletedJobs = await prisma.job.deleteMany({});
    console.log(`Cleared all ${allDeletedJobs.count} jobs from DB queue.`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
