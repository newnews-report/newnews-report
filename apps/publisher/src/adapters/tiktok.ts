import axios from 'axios';
import fs from 'fs';

// TikTok Content Posting API implementation
export async function uploadToTikTok(accessToken: string, videoPath: string, title: string) {
    // Step 1: Initialize upload
    const initRes = await axios.post('https://open.tiktokapis.com/v2/post/publish/video/init/', {
        post_info: {
            title: title,
            privacy_level: 'SELF_ONLY',
        },
        source_info: {
            source: 'FILE_UPLOAD',
            video_size: fs.statSync(videoPath).size,
            chunk_size: fs.statSync(videoPath).size,
            total_chunk_count: 1,
        }
    }, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
    });

    // Step 2: Upload file (Official TikTok API handles this through the returned URL)
    const uploadUrl = initRes.data.data.upload_url;
    const fileData = fs.readFileSync(videoPath);

    await axios.put(uploadUrl, fileData, {
        headers: {
            'Content-Type': 'video/mp4',
            'Content-Range': `bytes 0-${fileData.length - 1}/${fileData.length}`
        }
    });

    return initRes.data.data.publish_id;
}
