import axios from 'axios';
import fs from 'fs';
import path from 'path';

export async function generateGeminiImage(
    visualPrompt: string,
    outputPath: string,
): Promise<string> {
    if (fs.existsSync(outputPath)) return outputPath;

    const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
    if (!GEMINI_API_KEY) return '';

    const refinedPrompt = `Produce a high-quality, cinematic background image. Professional broadcast aesthetic, realistic and vibrant. No text or logos. Topic: ${visualPrompt}`;

    try {
        const response = await axios.post(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${GEMINI_API_KEY}`,
            {
                contents: [{ parts: [{ text: refinedPrompt }] }],
                generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
            },
            { headers: { 'Content-Type': 'application/json' } }
        );

        const parts = response.data?.candidates?.[0]?.content?.parts || [];
        const imagePart = parts.find((p: any) => p.inlineData);
        if (imagePart) {
            fs.writeFileSync(outputPath, Buffer.from(imagePart.inlineData.data, 'base64'));
            return outputPath;
        }
        return '';
    } catch (err: any) {
        console.error(`이미지 생성 실패:`, err?.response?.data?.error?.message || err.message);
        return '';
    }
}
