import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
async function main() {
    const script = await prisma.script.findFirst({
        orderBy: { createdAt: 'desc' }
    });
    if (script) {
        console.log(`최신 스크립트 ID: ${script.id}`);
        console.log(`생성 시간: ${script.createdAt}`);
        console.log('내용 요약:', script.hook.substring(0, 50));
    }
    else {
        console.log('스크립트를 찾을 수 없습니다.');
    }
    process.exit(0);
}
main().catch(console.error);
//# sourceMappingURL=get-latest-script.js.map