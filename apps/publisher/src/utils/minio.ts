import { S3Client, PutObjectCommand, HeadBucketCommand, CreateBucketCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import fs from "fs";
import path from "path";

// In Docker, Minio is reachable at "minio:9000". But for the presigned URL to work on the internet,
// we still need a public tunnel. Let's use ngrok from outside or keep serveo URL.
// Since serveo was working, we can just use the serveo URL directly. BUT, serving the file via Express
// was timing out. Minio's Go server is much faster and might handle the 59MB download better.

const IS_DOCKER = process.env.REDIS_URL?.includes('redis');
// For the actual S3 commands inside Docker, we still need to reach 'minio:9000' physically, 
// but we want the presigned URL to be signed using the public domain. 
// However, AWS SDK signs the endpoint URL. 
// Alternatively, we can just make the bucket public again, but this time using mc (MinIO CLI) or 
// simple raw HTTP request because AWS SDK sometimes struggles with MinIO bucket policies.

const MINIO_ENDPOINT = IS_DOCKER ? 'http://minio:9000' : 'http://localhost:9000';
const s3Client = new S3Client({
    region: 'us-east-1',
    endpoint: MINIO_ENDPOINT,
    forcePathStyle: true,
    credentials: {
        accessKeyId: process.env.MINIO_ROOT_USER || 'minioadmin',
        secretAccessKey: process.env.MINIO_ROOT_PASSWORD || 'minioadmin',
    },
});

export async function uploadToMinioAndGetUrl(filePath: string): Promise<string> {
    const bucketName = 'newspipeline-videos';
    const filename = path.basename(filePath);
    const key = `videos/${filename}`;

    console.log(`Uploading ${filename} to MinIO bucket ${bucketName}...`);

    try {
        await s3Client.send(new HeadBucketCommand({ Bucket: bucketName }));
    } catch (error) {
        console.log(`MinIO bucket '${bucketName}' not found. Creating...`);
        try {
            await s3Client.send(new CreateBucketCommand({ Bucket: bucketName }));
        } catch (e: any) {
            if (e.name !== 'BucketAlreadyOwnedByYou') throw e;
        }
    }

    // Set bucket policy via AWS SDK to allow public read access
    const publicPolicy = {
        Version: "2012-10-17",
        Statement: [
            {
                Effect: "Allow",
                Principal: "*",
                Action: ["s3:GetObject"],
                Resource: [`arn:aws:s3:::${bucketName}/*`]
            }
        ]
    };

    const { PutBucketPolicyCommand } = await import("@aws-sdk/client-s3");
    try {
        await s3Client.send(new PutBucketPolicyCommand({
            Bucket: bucketName,
            Policy: JSON.stringify(publicPolicy)
        }));
        console.log(`MinIO bucket '${bucketName}' made public (download/upload).`);
    } catch (e) {
        console.error('Failed to set bucket policy:', e);
    }

    const fileStream = fs.createReadStream(filePath);
    await s3Client.send(new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: fileStream,
        ContentType: 'video/mp4',
    }));

    // Generate direct public URL instead of presigned (since bucket is public)
    const publicUrlBase = process.env.PUBLIC_URL || 'http://localhost:9000';
    const publicUrl = `${publicUrlBase}/${bucketName}/${key}`;

    console.log(`Upload to MinIO complete. Public URL: ${publicUrl}`);
    return publicUrl;
}

