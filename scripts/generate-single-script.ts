import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';

async function main() {
    const prisma = new PrismaClient();
    const source = await prisma.source.findFirst({ orderBy: { createdAt: 'desc' } });

    if (!source || !source.title) {
        console.log("No source found in DB.");
        return;
    }

    console.log("==> Selected Article:", source.title);
    console.log("Generating script via Gemini...\n");

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
    const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" });

    const prompt = `
    # 지시사항: 당신은 뉴스 숏폼 콘텐츠 전문 제작 AI입니다. 아래 내용을 바탕으로 **30~45초** 분량의 숏폼 영상을 위한 고임팩트 스크립트를 작성하세요.
    (실제 파이프라인과 동일하게 기사 제목만으로 대본을 씁니다.)
    
    # 핵심 요구사항:
    1. **반드시 한국어(KOREAN)로만 작성하세요.**
    2. 뉴스 채널 특유의 신뢰감은 유지하되, 속도감 있고 군더더기 없는 스타일로 작성하세요.
    3. 전체 영상 길이는 읽었을 때 **반드시 30~45초**가 되어야 합니다 (공백 제외 **약 300~400자**).
    
    # 영상 구성 규칙:
    - **오프닝 훅 (Hook)**: 유튜브 시청층이 스크롤을 멈추게 할 강력하고 자극적인 첫 문장.
    - **본문 요약 (Body)**: 핵심 3포인트를 깔끔하고 속도감 있게 정리한 4~5문장.
    - **클로징 (Outro)**: 질문형이나 의견 유도로 시청자 반응 유도 (예: "여러분 생각은?", "찬성 vs 반대?").

    **[최신 기사 제목]**
    "${source.title}"

    위 규칙을 바탕으로 당장 녹음할 수 있는 자연스럽고 맛깔나는 한국어 대본을 마크다운 포맷으로 작성해주세요. JSON 형식 없이 바로 텍스트로만 출력해주세요.
    `;

    const result = await model.generateContent(prompt);
    console.log(result.response.text());
}

main().catch(console.error);
