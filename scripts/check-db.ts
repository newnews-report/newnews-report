import { PrismaClient } from '@news-pipeline/db';

const prisma = new PrismaClient();

async function main() {
    const news = await prisma.newsItem.count();
    const scripts = await prisma.script.count();
    const renders = await prisma.render.count();
    const publishes = await prisma.publish.count();

    console.log(`Current DB State:`);
    console.log(`NewsItems: ${news}`);
    console.log(`Scripts: ${scripts}`);
    console.log(`Renders: ${renders}`);
    console.log(`Publishes: ${publishes}`);
}

main().finally(() => process.exit(0));
