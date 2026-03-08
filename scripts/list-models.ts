import 'dotenv/config';
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

async function main() {
    console.log('Listing available models...');
    // Note: The standard SDK doesn't have a direct listModels method on the genAI object.
    // It's usually done via a fetch to the REST API.
    // However, we can try common names.
    const models = [
        'gemini-1.5-flash',
        'gemini-1.5-flash-001',
        'gemini-1.5-flash-002',
        'gemini-1.5-pro',
        'gemini-1.5-pro-001',
        'gemini-1.5-pro-002',
        'gemini-pro'
    ];

    for (const m of models) {
        try {
            const model = genAI.getGenerativeModel({ model: m });
            await model.generateContent('test');
            console.log(`✅ Model ${m} is available.`);
        } catch (e: any) {
            console.log(`❌ Model ${m} failed: ${e.message}`);
        }
    }
}

main().catch(console.error).finally(() => process.exit(0));
