import { createCanvas } from 'canvas';
import { writeFileSync } from 'fs';
import { join } from 'path';

const W = 1920;
const H = 1080;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

// 배경
ctx.fillStyle = '#0b1120';
ctx.fillRect(0, 0, W, H);

// 타이틀
ctx.fillStyle = '#f1f5f9';
ctx.font = 'bold 36px sans-serif';
ctx.textAlign = 'center';
ctx.fillText('성과급 제도 비교: 삼성전자 DS vs SK하이닉스', W / 2, 70);

ctx.fillStyle = '#64748b';
ctx.font = '18px sans-serif';
ctx.fillText('2025년 기준', W / 2, 105);

// ── 테이블 ──────────────────────────────────────────────────────────
const startY = 150;
const rowH = 75;
const colW = [360, 680, 680];
const colX = [100, 460, 1140];

function drawRow(y: number, cells: string[], isHeader = false, highlights: number[] = []) {
    // 배경
    if (isHeader) {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
    } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
    }
    ctx.fillRect(colX[0], y, colW[0] + colW[1] + colW[2], rowH);

    // 구분선
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(colX[0], y + rowH);
    ctx.lineTo(colX[0] + colW[0] + colW[1] + colW[2], y + rowH);
    ctx.stroke();

    // 세로 구분선
    for (let i = 1; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(colX[i], y);
        ctx.lineTo(colX[i], y + rowH);
        ctx.stroke();
    }

    // 텍스트
    for (let i = 0; i < 3; i++) {
        if (isHeader) {
            ctx.fillStyle = i === 1 ? '#60a5fa' : i === 2 ? '#f87171' : '#e2e8f0';
            ctx.font = 'bold 22px sans-serif';
        } else {
            ctx.fillStyle = highlights.includes(i) ? '#fbbf24' : '#cbd5e1';
            ctx.font = highlights.includes(i) ? 'bold 20px sans-serif' : '20px sans-serif';
        }
        ctx.textAlign = 'center';
        ctx.fillText(cells[i], colX[i] + colW[i] / 2, y + rowH / 2 + 7);
    }
}

const rows: [string[], number[]][] = [
    [['항목', '삼성전자 DS', 'SK하이닉스'], []],
    [['성과급 명칭', 'OPI (초과이익성과급)', 'PS (이익배분)'], []],
    [['산정 기준', 'EVA (경제적 부가가치)', '영업이익의 10%'], [2]],
    [['산정 공식', '비공개 (불투명)', '공개 (투명)'], [1, 2]],
    [['상한', '연봉의 50% (고정)', '없음 (2025~ 폐지)'], [1, 2]],
    [['지급 주기', '연 1회', '연 1회'], []],
    [['직원 검증 가능', '불가능', '가능'], [1, 2]],
    [['이익 증가 시', '상한에 막힘', '성과급도 같이 증가'], [1, 2]],
];

rows.forEach(([cells, highlights], i) => {
    drawRow(startY + i * rowH, cells, i === 0, highlights);
});

// 하단 핵심 요약
const summaryY = startY + rows.length * rowH + 50;

ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
ctx.fillRect(100, summaryY, W - 200, 120);
ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
ctx.lineWidth = 2;
ctx.strokeRect(100, summaryY, W - 200, 120);

ctx.fillStyle = '#f87171';
ctx.font = 'bold 24px sans-serif';
ctx.textAlign = 'center';
ctx.fillText('핵심: 삼성은 이익이 아무리 커져도 성과급이 상한에 막히고,', W / 2, summaryY + 45);
ctx.fillText('하이닉스는 이익이 커질수록 성과급도 함께 커진다', W / 2, summaryY + 85);

// 출력
const outPath = join(import.meta.dirname || '.', '..', 'apps', 'renderer', 'out', 'infographic', '12_bonus_system.png');
writeFileSync(outPath, canvas.toBuffer('image/png'));
console.log(`✅ 성과급 제도 비교 인포그래픽: ${outPath}`);
