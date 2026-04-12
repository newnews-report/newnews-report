import { createCanvas, loadImage, registerFont } from 'canvas';
import { writeFileSync, readFileSync } from 'fs';
import { join } from 'path';

const W = 1280;
const H = 720;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
const OUT = join(process.cwd(), 'apps', 'renderer', 'out');

// ── 배경: 깊은 그라데이션 ────────────────────────────────────────────
const bgGrad = ctx.createLinearGradient(0, 0, W, H);
bgGrad.addColorStop(0, '#050a18');
bgGrad.addColorStop(0.5, '#0a1628');
bgGrad.addColorStop(1, '#10061a');
ctx.fillStyle = bgGrad;
ctx.fillRect(0, 0, W, H);

// ── 대각선 분할 효과 (삼성 파랑 vs 하이닉스 빨강) ─────────────────────
// 왼쪽 아래: 삼성 블루 글로우
const blueGlow = ctx.createRadialGradient(0, H, 0, 0, H, 500);
blueGlow.addColorStop(0, 'rgba(59, 130, 246, 0.25)');
blueGlow.addColorStop(1, 'transparent');
ctx.fillStyle = blueGlow;
ctx.fillRect(0, 0, W, H);

// 오른쪽 위: 하이닉스 레드 글로우
const redGlow = ctx.createRadialGradient(W, 0, 0, W, 0, 500);
redGlow.addColorStop(0, 'rgba(239, 68, 68, 0.25)');
redGlow.addColorStop(1, 'transparent');
ctx.fillStyle = redGlow;
ctx.fillRect(0, 0, W, H);

// ── 중앙 대각선 ───────────────────────────────────────────────────────
ctx.save();
ctx.beginPath();
ctx.moveTo(W * 0.52, 0);
ctx.lineTo(W * 0.48, H);
ctx.lineWidth = 3;
ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
ctx.stroke();
ctx.restore();

// ── 왼쪽: 삼성 ───────────────────────────────────────────────────────
ctx.textAlign = 'center';

// 삼성 라벨
ctx.fillStyle = '#3b82f6';
ctx.font = 'bold 28px sans-serif';
ctx.fillText('삼성전자', W * 0.25, 90);

// 삼성 성과급 바
const sBar = { x: W * 0.25 - 80, y: 380, w: 160, h: 200 };
const sGrad = ctx.createLinearGradient(sBar.x, sBar.y + sBar.h, sBar.x, sBar.y);
sGrad.addColorStop(0, '#1e40af');
sGrad.addColorStop(1, '#3b82f6');
ctx.fillStyle = sGrad;
ctx.fillRect(sBar.x, sBar.y, sBar.w, sBar.h);

ctx.fillStyle = '#93c5fd';
ctx.font = 'bold 36px sans-serif';
ctx.fillText('940%', W * 0.25, sBar.y - 15);

// ── 오른쪽: 하이닉스 ──────────────────────────────────────────────────
ctx.fillStyle = '#ef4444';
ctx.font = 'bold 28px sans-serif';
ctx.fillText('SK하이닉스', W * 0.75, 90);

// 하이닉스 성과급 바 (훨씬 높음)
const hBar = { x: W * 0.75 - 80, y: 140, w: 160, h: 440 };
const hGrad = ctx.createLinearGradient(hBar.x, hBar.y + hBar.h, hBar.x, hBar.y);
hGrad.addColorStop(0, '#991b1b');
hGrad.addColorStop(1, '#ef4444');
ctx.fillStyle = hGrad;
ctx.fillRect(hBar.x, hBar.y, hBar.w, hBar.h);

ctx.fillStyle = '#fca5a5';
ctx.font = 'bold 36px sans-serif';
ctx.fillText('2964%', W * 0.75, hBar.y - 15);

// ── 중앙: 핵심 메시지 ─────────────────────────────────────────────────
// "성과급" 라벨
ctx.fillStyle = '#94a3b8';
ctx.font = 'bold 24px sans-serif';
ctx.textAlign = 'center';
ctx.fillText('성과급', W * 0.5, 140);

// 격차 숫자 - 큰 임팩트
ctx.fillStyle = '#fbbf24';
ctx.font = 'bold 140px sans-serif';
ctx.fillText('3.2', W * 0.5, 310);

ctx.font = 'bold 60px sans-serif';
ctx.fillText('배', W * 0.5 + 140, 310);

// 격차 화살표
ctx.fillStyle = 'rgba(251, 191, 36, 0.3)';
ctx.beginPath();
ctx.moveTo(W * 0.35, 340);
ctx.lineTo(W * 0.65, 340);
ctx.lineTo(W * 0.65, 330);
ctx.lineTo(W * 0.70, 350);
ctx.lineTo(W * 0.65, 370);
ctx.lineTo(W * 0.65, 360);
ctx.lineTo(W * 0.35, 360);
ctx.closePath();
ctx.fill();

// ── 하단: 메인 타이틀 ─────────────────────────────────────────────────
// 반투명 배경
ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
ctx.fillRect(0, H - 120, W, 120);

// 빨간 하단 악센트
ctx.fillStyle = '#ef4444';
ctx.fillRect(0, H - 120, W, 4);

ctx.textAlign = 'center';
ctx.fillStyle = '#ffffff';
ctx.font = 'bold 48px sans-serif';
ctx.fillText('삼성전자 직원들은 왜 화가 났는가', W * 0.5, H - 50);

// ── 저장 ──────────────────────────────────────────────────────────────
const outPath = join(OUT, 'thumb_final.jpg');
writeFileSync(outPath, canvas.toBuffer('image/jpeg', { quality: 0.95 }));
console.log(`✅ 썸네일: ${outPath}`);
