import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
async function main() {
  const jobs = await prisma.job.findMany({
    orderBy: { createdAt: 'desc' },
    take: 10
  });
  console.log(jobs);
}
main().catch(console.error).finally(() => process.exit(0));
