
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

async function main() {
    try {
        const result = await model.generateContent("Say hello world in Korean");
        console.log('Gemini says:', result.response.text());
    } catch (e: any) {
        console.error('Gemini failed:', e.message, 'Status:', e.status);
    }
}
main();
