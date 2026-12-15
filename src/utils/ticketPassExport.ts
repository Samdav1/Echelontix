import QRCode from 'qrcode';
import { PurchasedTicket } from '../types';
import { formatDate, formatNaira } from './formatters';
import {
  deriveSecurityCode,
  LuxuryTicketTheme,
  resolveTicketTierTheme,
} from './ticketThemes';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        while (i + 1 < words.length && ctx.measureText(`${current} ${words[i + 1]}`).width <= maxWidth) {
          i += 1;
          current = `${current} ${words[i]}`;
        }
        break;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

async function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  if (!url) return null;

  const loadFromSrc = (src: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });

  if (url.startsWith('data:')) {
    return loadFromSrc(url);
  }

  try {
    const res = await fetch(url, { mode: 'cors' });
    if (res.ok) {
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const img = await loadFromSrc(objUrl);
      URL.revokeObjectURL(objUrl);
      if (img) return img;
    }
  } catch {
    // Fallback to direct Image element with CORS
  }

  return loadFromSrc(url);
}

function drawMaterialPattern(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: LuxuryTicketTheme
) {
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 1;

  if (theme.patternType === 'grid') {
    for (let x = 0; x <= w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (theme.patternType === 'concentric') {
    for (const r of [160, 240, 320, 420]) {
      ctx.beginPath();
      ctx.arc(w / 2, 420, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (theme.patternType === 'crystal') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, h);
    ctx.moveTo(w, 0);
    ctx.lineTo(0, h);
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    for (const r of [180, 260]) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.strokeRect(26, 26, w - 52, h - 52);
    ctx.strokeRect(42, 42, w - 84, h - 84);
  }
  ctx.restore();
}

export async function downloadTicketPassPdf(
  ticket: PurchasedTicket,
  allTierPrices?: number[]
): Promise<void> {
  const theme = resolveTicketTierTheme(ticket.tierName, ticket.pricePaid, allTierPrices);
  const securityCode = deriveSecurityCode(ticket.ticketId);
  const qrValue = ticket.qrCodeValue || ticket.ticketId;

  const [qrDataUrl, heroImg] = await Promise.all([
    QRCode.toDataURL(qrValue, {
      width: 360,
      margin: 1,
      color: { dark: '#080808', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    }),
    loadImageSafe(ticket.eventImage),
  ]);
  const qrImg = await loadImageSafe(qrDataUrl);

  const W = 780;
  const H = 1540;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize canvas context for ticket export.');
  }

  // 1. Background gradient & subtle material pattern
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, theme.bgStart);
  bgGrad.addColorStop(0.52, theme.bgMid);
  bgGrad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);
  drawMaterialPattern(ctx, W, H, theme);

  // Outer metallic frame
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 10, 10, W - 20, H - 20, 28);
  ctx.stroke();

  // 2. Top Header Strip (0 -> 112)
  ctx.fillStyle = 'rgba(8, 8, 12, 0.85)';
  ctx.fillRect(12, 12, W - 24, 100);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(12, 112);
  ctx.lineTo(W - 12, 112);
  ctx.stroke();

  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('✦', 44, 58);

  ctx.fillStyle = '#F5F3EE';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('E C H E L O N T I X', 76, 58);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('D I G I T A L   A C C E S S   P A S S', 44, 86);

  // Tier Badge Pill on Top Right
  ctx.font = 'bold 18px monospace';
  const badgeText = `✦ ${theme.badgeLabel}`;
  const badgeWidth = Math.max(150, ctx.measureText(badgeText).width + 44);
  const badgeX = W - 44 - badgeWidth;
  const badgeY = 36;
  const badgeH = 44;

  const badgeGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeWidth, badgeY + badgeH);
  badgeGrad.addColorStop(0, theme.badgeBgStart);
  badgeGrad.addColorStop(1, theme.badgeBgEnd);
  ctx.fillStyle = badgeGrad;
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, badgeX, badgeY, badgeWidth, badgeH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = theme.highlight;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, badgeX + badgeWidth / 2, badgeY + badgeH / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // 3. Hero Banner (112 -> 500)
  const heroTop = 112;
  const heroH = 388;
  ctx.save();
  ctx.beginPath();
  ctx.rect(12, heroTop, W - 24, heroH);
  ctx.clip();

  if (heroImg && heroImg.naturalWidth > 0) {
    const scale = Math.max((W - 24) / heroImg.naturalWidth, heroH / heroImg.naturalHeight);
    const dw = heroImg.naturalWidth * scale;
    const dh = heroImg.naturalHeight * scale;
    ctx.drawImage(heroImg, (W - dw) / 2, heroTop + (heroH - dh) / 2, dw, dh);
  } else {
    const fallbackGrad = ctx.createRadialGradient(W / 2, heroTop + heroH / 2, 40, W / 2, heroTop + heroH / 2, 380);
    fallbackGrad.addColorStop(0, theme.badgeBgStart);
    fallbackGrad.addColorStop(1, '#09090C');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(12, heroTop, W - 24, heroH);
  }

  const heroOverlay = ctx.createLinearGradient(0, heroTop, 0, heroTop + heroH);
  heroOverlay.addColorStop(0, 'rgba(8,8,10,0.35)');
  heroOverlay.addColorStop(0.55, 'rgba(8,8,10,0.45)');
  heroOverlay.addColorStop(1, theme.bgStart);
  ctx.fillStyle = heroOverlay;
  ctx.fillRect(12, heroTop, W - 24, heroH);

  // Circular Authentication Seal (Top Right of Hero)
  const sealCx = W - 110;
  const sealCy = heroTop + 92;
  const sealR = 62;
  ctx.fillStyle = 'rgba(8, 8, 12, 0.92)';
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, sealR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = theme.mutedAccent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sealCx, sealCy, sealR - 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#A1A1AA';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('ECHELONTIX', sealCx, sealCy - 18);
  ctx.fillStyle = theme.highlight;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(theme.badgeLabel, sealCx, sealCy + 4);
  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 10px monospace';
  ctx.fillText('VERIFIED PASS', sealCx, sealCy + 22);
  ctx.fillText('✦', sealCx, sealCy + 38);
  ctx.textAlign = 'left';

  // Event Title & Admit One
  ctx.fillStyle = theme.highlight;
  ctx.font = 'bold 16px monospace';
  ctx.fillText('✦ EXCLUSIVE EVENT', 44, heroTop + heroH - 102);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 38px Georgia, serif';
  const titleLines = wrapTextLines(ctx, ticket.eventTitle, W - 88, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, 44, heroTop + heroH - 58 + idx * 42);
  });

  const admitText =
    ticket.quantity > 1
      ? `ADMIT ${ticket.quantity} • ${formatNaira(ticket.pricePaid)}`
      : `ADMIT ONE • ${formatNaira(ticket.pricePaid)}`;
  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(admitText, 44, heroTop + heroH - 12);
  ctx.restore();

  // 4. 3-Column Info Card (DATE | TIME | VENUE)
  const infoX = 40;
  const infoY = 530;
  const infoW = W - 80;
  const infoH = 165;
  ctx.fillStyle = 'rgba(10, 10, 14, 0.85)';
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, infoX, infoY, infoW, infoH, 20);
  ctx.fill();
  ctx.stroke();

  const colW = infoW / 3;
  ctx.strokeStyle = theme.innerBorder;
  ctx.lineWidth = 1.5;
  for (const colIdx of [1, 2]) {
    ctx.beginPath();
    ctx.moveTo(infoX + colW * colIdx, infoY + 24);
    ctx.lineTo(infoX + colW * colIdx, infoY + infoH - 24);
    ctx.stroke();
  }

  const infoCols = [
    { label: 'DATE', value: formatDate(ticket.eventDate) },
    { label: 'TIME', value: ticket.eventTime || '08:00 PM' },
    { label: 'VENUE', value: ticket.venue || ticket.city },
  ];

  ctx.textAlign = 'center';
  infoCols.forEach((col, i) => {
    const cx = infoX + colW * i + colW / 2;
    ctx.fillStyle = theme.glow;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, infoY + 42, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.highlight;
    ctx.font = 'bold 14px monospace';
    ctx.fillText(i === 0 ? '📅' : i === 1 ? '🕒' : '📍', cx, infoY + 47);

    ctx.fillStyle = '#9CA3AF';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(col.label, cx, infoY + 84);

    ctx.fillStyle = '#F5F3EE';
    ctx.font = 'bold 19px Georgia, serif';
    const valLines = wrapTextLines(ctx, col.value, colW - 28, 2);
    valLines.forEach((l, li) => {
      ctx.fillText(l, cx, infoY + 114 + li * 24);
    });
  });
  ctx.textAlign = 'left';

  // 5. Attendee & Credential Card
  const credX = 40;
  const credY = 720;
  const credW = W - 80;
  const credH = 210;
  ctx.fillStyle = 'rgba(18, 18, 24, 0.85)';
  ctx.strokeStyle = theme.innerBorder;
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, credX, credY, credW, credH, 20);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.beginPath();
  ctx.moveTo(credX + 28, credY + 104);
  ctx.lineTo(credX + credW - 28, credY + 104);
  ctx.stroke();

  ctx.fillStyle = '#9CA3AF';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('ATTENDEE', credX + 28, credY + 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(wrapTextLines(ctx, ticket.holderName, 360, 1)[0], credX + 28, credY + 76);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('ACCESS TIER', credX + credW - 28, credY + 40);
  ctx.fillStyle = theme.highlight;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(
    ticket.seatNumber ? `${ticket.seatNumber} • ${theme.badgeLabel}` : theme.badgeLabel,
    credX + credW - 28,
    credY + 76
  );

  ctx.textAlign = 'left';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('TICKET ID', credX + 28, credY + 142);
  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(ticket.ticketId, credX + 28, credY + 178);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#9CA3AF';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('SECURITY CODE', credX + credW - 28, credY + 142);
  ctx.fillStyle = theme.highlight;
  ctx.font = 'bold 20px monospace';
  ctx.fillText(securityCode, credX + credW - 28, credY + 178);
  ctx.textAlign = 'left';

  // 6. Entry Pass QR White Card
  const qrCardX = 40;
  const qrCardY = 958;
  const qrCardW = W - 80;
  const qrCardH = 445;
  ctx.fillStyle = '#F8F7F4';
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, qrCardX, qrCardY, qrCardW, qrCardH, 24);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#080808';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('YOUR ENTRY PASS', W / 2, qrCardY + 42);

  // Inner white QR container
  const qrBoxSize = 276;
  const qrBoxX = (W - qrBoxSize) / 2;
  const qrBoxY = qrCardY + 62;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E5E7EB';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 18);
  ctx.fill();
  ctx.stroke();

  if (qrImg) {
    ctx.drawImage(qrImg, qrBoxX + 18, qrBoxY + 18, qrBoxSize - 36, qrBoxSize - 36);
  }

  ctx.fillStyle = '#52525B';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('SCAN AT ENTRANCE FOR VERIFIED ACCESS', W / 2, qrCardY + 375);

  const codePillW = 240;
  const codePillH = 34;
  ctx.fillStyle = '#E4E4E7';
  drawRoundedRect(ctx, (W - codePillW) / 2, qrCardY + 392, codePillW, codePillH, 17);
  ctx.fill();

  ctx.fillStyle = '#18181B';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(`ETX • ${securityCode}`, W / 2, qrCardY + 415);

  // 7. Verified Footer
  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('✦ VERIFIED DIGITAL CREDENTIAL', W / 2, 1448);

  ctx.fillStyle = '#A1A1AA';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('THIS TICKET IS UNIQUE & NON-TRANSFERABLE', W / 2, 1478);

  ctx.fillStyle = '#71717A';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('ECHELONTIX • WWW.ECHELONTIX.COM', W / 2, 1506);

  const { default: jsPDF } = await import('jspdf');
  const imgData = canvas.toDataURL('image/png', 1.0);
  const pdfWidth = 108;
  const pdfHeight = (H * pdfWidth) / W;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [pdfWidth, pdfHeight],
  });

  pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
  pdf.save(`Echelontix-Pass-${ticket.ticketId}.pdf`);
}
