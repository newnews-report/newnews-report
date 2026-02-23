import axios from 'axios';
import path from 'path';
import { uploadToMinioAndGetUrl } from '../utils/minio';

// Instagram Reels Publishing API implementation
export async function uploadToInstagram(accessToken: string, igUserId: string, videoPathOrUrl: string, caption: string) {
    let videoUrl = videoPathOrUrl;

    // If it's a local file path, upload to MinIO and get a public pre-signed URL
    if (videoPathOrUrl.startsWith('/')) {
        console.log(`   Local file detected. Uploading to MinIO for public access...`);
        videoUrl = await uploadToMinioAndGetUrl(videoPathOrUrl);
        console.log(`   MinIO Public URL: ${videoUrl.substring(0, 50)}...`);
    }

    // Step 1: Create container

    console.log('   Creating Instagram Reels container...');
    try {
        const containerRes = await axios.post(`https://graph.facebook.com/v19.0/${igUserId}/media`, {
            media_type: 'REELS',
            video_url: videoUrl,
            caption: caption,
        }, {
            params: { access_token: accessToken }
        });

        const creationId = containerRes.data.id;
        console.log(`   Container created (ID: ${creationId}). Waiting for processing...`);

        // Step 2: Wait for processing (Polling status)
        let ready = false;
        let attempts = 0;
        while (!ready && attempts < 30) {
            attempts++;
            await new Promise(r => setTimeout(r, 5000)); // Wait 5s
            const statusRes = await axios.get(`https://graph.facebook.com/v19.0/${creationId}`, {
                params: {
                    fields: 'status_code,status',
                    access_token: accessToken
                }
            });

            const status = statusRes.data.status_code;
            console.log(`   Processing status: ${status} (Attempt ${attempts})`);

            if (status === 'FINISHED') {
                ready = true;
            } else if (status === 'ERROR') {
                throw new Error(`Instagram processing failed: ${JSON.stringify(statusRes.data)}`);
            }
        }

        if (!ready) throw new Error('Instagram processing timed out after 150s');

        // Step 3: Publish
        console.log('   Publishing Reels...');
        const publishRes = await axios.post(`https://graph.facebook.com/v19.0/${igUserId}/media_publish`, {
            creation_id: creationId,
        }, {
            params: { access_token: accessToken }
        });

        console.log(`   ✅ Instagram Reel published! ID: ${publishRes.data.id}`);
        return publishRes.data.id;
    } catch (err: any) {
        const errData = err?.response?.data ? JSON.stringify(err.response.data) : err.message;
        console.error(`   Instagram upload error: ${errData}`);
        throw err;
    }
}
