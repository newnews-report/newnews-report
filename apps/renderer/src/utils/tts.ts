import axios from 'axios';
import fs from 'fs';
import path from 'path';

export async function generateTTS(
    text: string,
    filename: string,
    outDir: string,
    voiceName: string = 'ko-KR-Neural2-C',
    speakingRate: number = 1.0,
): Promise<string> {
    if (!process.env.GOOGLE_API_KEY) {
        console.warn('Google TTS API key missing.');
        return '';
    }
    try {
        const response = await axios.post(
            `https://texttospeech.googleapis.com/v1/text:synthesize?key=${process.env.GOOGLE_API_KEY}`,
            {
                input: { text },
                voice: { languageCode: 'ko-KR', name: voiceName },
                audioConfig: {
                    audioEncoding: 'MP3',
                    speakingRate,
                    pitch: 0.0,
                },
            }
        );

        const outPath = path.resolve(outDir, filename);
        if (response.data?.audioContent) {
            fs.writeFileSync(outPath, Buffer.from(response.data.audioContent, 'base64'));
            return outPath;
        }
        return '';
    } catch (err: any) {
        console.error(`TTS 생성 실패 (${filename}):`, err?.response?.data || err?.message);
        return '';
    }
}
