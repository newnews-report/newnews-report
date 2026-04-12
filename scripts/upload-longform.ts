/**
 * 롱폼 수동 업로드: 썸네일 생성 + YouTube 업로드 + 재생목록 + 댓글 + 자막
 */
import { PrismaClient } from '@news-pipeline/db';
import { google } from 'googleapis';
import { createCanvas } from 'canvas';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';

const prisma = new PrismaClient();

function getOAuthClient() {
    const oauth2Client = new google.auth.OAuth2(
        process.env.YOUTUBE_CLIENT_ID,
        process.env.YOUTUBE_CLIENT_SECRET
    );
    oauth2Client.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });
    return oauth2Client;
}

// ── 1. 썸네일 생성 ───────────────────────────────────────────────────
function generateThumbnail(outPath: string) {
    const W = 1280;
    const H = 720;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    // 배경 그라데이션
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#0b1120');
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 빨간 악센트 라인
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(0, 0, 8, H);

    // 메인 타이틀
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 62px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('삼성전자 직원들은', 60, 200);
    ctx.fillText('왜 이렇게', 60, 280);

    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 80px sans-serif';
    ctx.fillText('화가 났는가?', 60, 390);

    // 서브 타이틀
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText('성과급 · 복지 · 영업이익 완전 비교', 60, 460);

    // VS 배지
    ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
    ctx.fillRect(60, 510, 260, 60);
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.strokeRect(60, 510, 260, 60);
    ctx.fillStyle = '#60a5fa';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('삼성전자 DS', 190, 548);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText('VS', 370, 548);

    ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
    ctx.fillRect(420, 510, 260, 60);
    ctx.strokeStyle = '#ef4444';
    ctx.strokeRect(420, 510, 260, 60);
    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('SK하이닉스', 550, 548);

    // 강조 숫자
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 120px sans-serif';
    ctx.fillText('3.2배', W - 60, 300);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('성과급 격차', W - 60, 340);

    // 채널명
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '22px sans-serif';
    ctx.fillText('뉴뉴스리포트', 60, H - 30);

    fs.writeFileSync(outPath, canvas.toBuffer('image/jpeg', { quality: 0.95 }));
    console.log(`🖼️ 썸네일 생성: ${outPath}`);
}

// ── 2. 메인 ──────────────────────────────────────────────────────────
async function main() {
    const project = await prisma.longformProject.findFirst({
        orderBy: { createdAt: 'desc' },
        include: {
            chapters: { orderBy: { chapterIndex: 'asc' } },
            render: true,
        },
    });

    if (!project || !project.render) {
        console.error('렌더링된 프로젝트 없음');
        process.exit(1);
    }

    console.log(`📦 프로젝트: ${project.id}`);
    console.log(`   제목: ${project.seoTitle}`);
    console.log(`   영상: ${project.render.videoPath}`);

    // 썸네일 생성
    const thumbPath = path.join(path.dirname(project.render.videoPath), `thumb_${project.id}.jpg`);
    generateThumbnail(thumbPath);

    // 챕터 타임스탬프
    let acc = 0;
    const timestamps: string[] = [];
    for (const ch of project.chapters) {
        const min = Math.floor(acc / 60);
        const sec = Math.floor(acc % 60);
        timestamps.push(`${min}:${String(sec).padStart(2, '0')} ${ch.title}`);
        acc += (ch.ttsDurationSec || 60) + 2;
    }

    const hashtags = Array.isArray(project.hashtags) ? project.hashtags as string[] : [];
    const tagStr = hashtags.map(t => `#${String(t).replace('#', '')}`).join(' ');

    const title = (project.seoTitle || project.topic).substring(0, 100);
    const description = [
        project.description || project.topic,
        '',
        '📌 챕터',
        timestamps.join('\n'),
        '',
        '📍 매일 핵심 뉴스를 깊이 있게 분석합니다.',
        '🔔 구독하면 놓치지 않습니다 → @뉴뉴스리포트',
        '',
        tagStr,
        '#뉴스해설 #딥다이브 #뉴스분석 #한국뉴스',
    ].join('\n');

    const tags = [
        ...hashtags.map(t => String(t).replace('#', '')),
        '뉴스해설', '딥다이브', '뉴스분석', '한국뉴스', '시사',
    ].filter(Boolean);

    console.log('\n📄 설명:\n' + description);

    // YouTube 업로드
    const oauth = getOAuthClient();
    const youtube = google.youtube({ version: 'v3', auth: oauth });

    console.log('\n🎬 YouTube 업로드 시작...');
    const uploadRes = await youtube.videos.insert({
        part: ['snippet', 'status'],
        requestBody: {
            snippet: {
                title,
                description,
                tags,
                categoryId: '25',
                defaultLanguage: 'ko',
                defaultAudioLanguage: 'ko',
            },
            status: {
                privacyStatus: 'public',
                selfDeclaredMadeForKids: false,
            },
        },
        media: {
            body: fs.createReadStream(project.render.videoPath),
        },
    }, {
        onUploadProgress: (evt) => {
            process.stdout.write(`\r   업로드: ${(evt.bytesRead / 1_000_000).toFixed(1)} MB`);
        },
    });
    console.log('');

    const videoId = uploadRes.data.id!;
    console.log(`✅ 업로드 완료: https://youtu.be/${videoId}`);

    // 썸네일 업로드
    console.log('🖼️ 썸네일 업로드...');
    try {
        await youtube.thumbnails.set({
            videoId,
            media: {
                mimeType: 'image/jpeg',
                body: fs.createReadStream(thumbPath),
            },
        });
        console.log('✅ 썸네일 설정 완료');
    } catch (err: any) {
        console.warn('⚠️ 썸네일 업로드 실패 (채널 인증 필요할 수 있음):', err.message);
    }

    // 재생목록
    console.log('📁 재생목록 추가...');
    try {
        const listRes = await youtube.playlists.list({ part: ['snippet'], mine: true, maxResults: 50 });
        const deepdive = listRes.data.items?.find(p => p.snippet?.title?.includes('딥다이브'));
        let playlistId = deepdive?.id;

        if (!playlistId) {
            const createRes = await youtube.playlists.insert({
                part: ['snippet', 'status'],
                requestBody: {
                    snippet: { title: '🔍 뉴스 딥다이브 | 한 주제 완전 분석' },
                    status: { privacyStatus: 'public' },
                },
            });
            playlistId = createRes.data.id!;
        }

        await youtube.playlistItems.insert({
            part: ['snippet'],
            requestBody: {
                snippet: { playlistId, resourceId: { kind: 'youtube#video', videoId } },
            },
        });
        console.log('✅ 재생목록 추가 완료');
    } catch (err: any) {
        console.warn('⚠️ 재생목록:', err.message);
    }

    // 첫 댓글
    console.log('💬 첫 댓글...');
    try {
        await youtube.commentThreads.insert({
            part: ['snippet'],
            requestBody: {
                snippet: {
                    videoId,
                    topLevelComment: {
                        snippet: {
                            textOriginal: '📌 삼성전자와 SK하이닉스, 여러분이라면 어디서 일하고 싶으신가요?\n\n성과급 3.2배 차이, 어떻게 생각하시나요? 댓글로 의견 남겨주세요!',
                        },
                    },
                },
            },
        });
        console.log('✅ 댓글 완료');
    } catch (err: any) {
        console.warn('⚠️ 댓글:', err.message);
    }

    // 자막
    console.log('📝 자막 업로드...');
    try {
        const totalDur = project.render.durationSec || 600;
        const perChDur = totalDur / project.chapters.length;
        let srtEntries: string[] = [];
        let idx = 1;
        let offset = 0;

        for (const ch of project.chapters) {
            const dur = ch.ttsDurationSec || perChDur;
            const sentences = ch.narration.split(/(?<=[.!?])\s*/).filter(s => s.trim());
            const secPer = dur / Math.max(1, sentences.length);

            for (let i = 0; i < sentences.length; i++) {
                const s = offset + i * secPer;
                const e = offset + (i + 1) * secPer;
                srtEntries.push(`${idx}\n${fmtSRT(s)} --> ${fmtSRT(e)}\n${sentences[i].trim()}`);
                idx++;
            }
            offset += dur + 2;
        }

        await youtube.captions.insert({
            part: ['snippet'],
            requestBody: {
                snippet: { videoId, language: 'ko', name: '한국어', isDraft: false },
            },
            media: {
                mimeType: 'application/x-subrip',
                body: Readable.from(Buffer.from(srtEntries.join('\n\n') + '\n', 'utf-8')),
            },
        });
        console.log('✅ 자막 완료');
    } catch (err: any) {
        console.warn('⚠️ 자막:', err.message);
    }

    // DB 기록
    await prisma.longformPublish.upsert({
        where: { projectId: project.id },
        create: { projectId: project.id, platform: 'youtube', status: 'published', remoteId: videoId },
        update: { status: 'published', remoteId: videoId },
    });
    await prisma.longformProject.update({ where: { id: project.id }, data: { status: 'published' } });

    console.log(`\n🎉 전체 완료!`);
    console.log(`   영상: https://youtu.be/${videoId}`);
    console.log(`   제목: ${title}`);

    await prisma.$disconnect();
}

function fmtSRT(t: number) {
    const h = String(Math.floor(t / 3600)).padStart(2, '0');
    const m = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
    const s = String(Math.floor(t % 60)).padStart(2, '0');
    const ms = String(Math.round((t % 1) * 1000)).padStart(3, '0');
    return `${h}:${m}:${s},${ms}`;
}

main().catch(err => {
    console.error('❌ 업로드 실패:', err.message);
    process.exit(1);
});
