import { google } from 'googleapis';
import fs from 'fs';
import { execSync } from 'child_process';
import path from 'path';

export async function uploadToYouTube(videoPath: string, metadata: { title: string, description: string, tags: string[] }) {
    const oauth2Client = new google.auth.OAuth2(
        process.env.YOUTUBE_CLIENT_ID,
        process.env.YOUTUBE_CLIENT_SECRET
    );

    oauth2Client.setCredentials({
        refresh_token: process.env.YOUTUBE_REFRESH_TOKEN
    });

    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    // 1. Upload Video
    console.log(`🎬 Uploading video: ${metadata.title}`);
    const res = await youtube.videos.insert({
        part: ['snippet', 'status'],
        requestBody: {
            snippet: {
                title: metadata.title,
                description: metadata.description,
                tags: metadata.tags,
                categoryId: '25', // News & Politics
            },
            status: {
                privacyStatus: 'public', // Set to public for production
            },
        },
        media: {
            body: fs.createReadStream(videoPath),
        },
    }, {
        onUploadProgress: (evt) => {
            const progress = (evt.bytesRead / 1000000).toFixed(2);
            console.log(`${progress} MB uploaded...`);
        }
    });

    const videoId = res.data.id;
    if (!videoId) throw new Error('Failed to get video ID after upload');

    // 2. Extract and Upload Thumbnail (1 second in)
    try {
        console.log(`🖼️ Extracting thumbnail at 1.0s for video ${videoId}...`);
        const thumbnailPath = path.join(path.dirname(videoPath), `${videoId}_thumb.jpg`);

        // Use ffmpeg to extract frame at 1s
        execSync(`ffmpeg -ss 00:00:01.000 -i "${videoPath}" -vframes 1 -q:v 2 "${thumbnailPath}" -y`);

        console.log(`📤 Uploading thumbnail...`);
        await youtube.thumbnails.set({
            videoId: videoId,
            media: {
                body: fs.createReadStream(thumbnailPath),
            },
        });

        // Clean up thumbnail file
        if (fs.existsSync(thumbnailPath)) fs.unlinkSync(thumbnailPath);
        console.log('✅ Thumbnail set successfully');
    } catch (err: any) {
        console.error('⚠️ Failed to set thumbnail:', err.message);
    }

    return res.data;
}
