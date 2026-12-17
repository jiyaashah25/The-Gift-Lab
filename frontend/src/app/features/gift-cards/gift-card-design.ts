import { GiftCardTemplate, GiftCardTheme, GiftCardTone } from '../../core/models/gift.models';

/* ------------------------------------------------------------------ */
/* Background palettes                                                 */
/* ------------------------------------------------------------------ */

export interface GiftCardThemeOption {
    value: GiftCardTheme;
    label: string;
    swatchClass: string;
    /** Tailwind classes for the card background. Kept literal so Tailwind can detect them. */
    cardClass: string;
    /** Gradient stops and default text colour, mirrored for the PNG export. */
    from: string;
    to: string;
    text: string;
}

export const GIFT_CARD_THEMES: GiftCardThemeOption[] = [
    {
        value: 'terracotta-warm',
        label: 'Warm Sienna',
        swatchClass: 'bg-[#795747]',
        cardClass: 'bg-gradient-to-br from-[#795747] to-[#52392E] text-[#F8F3EC]',
        from: '#795747',
        to: '#52392E',
        text: '#F8F3EC',
    },
    {
        value: 'botanical-sage',
        label: 'Botanical Olive',
        swatchClass: 'bg-[#3B5242]',
        cardClass: 'bg-gradient-to-br from-[#3B5242] to-[#26372C] text-[#F8F3EC]',
        from: '#3B5242',
        to: '#26372C',
        text: '#F8F3EC',
    },
    {
        value: 'midnight-gold',
        label: 'Espresso Noir',
        swatchClass: 'bg-[#35251F]',
        cardClass: 'bg-gradient-to-br from-[#35251F] to-[#1D1310] text-[#F8F3EC]',
        from: '#35251F',
        to: '#1D1310',
        text: '#F8F3EC',
    },
    {
        value: 'berry-blush',
        label: 'Rosewood Velvet',
        swatchClass: 'bg-[#683745]',
        cardClass: 'bg-gradient-to-br from-[#683745] to-[#47232E] text-[#F8F3EC]',
        from: '#683745',
        to: '#47232E',
        text: '#F8F3EC',
    },
    {
        value: 'prussian-navy',
        label: 'Prussian Navy',
        swatchClass: 'bg-[#23394D]',
        cardClass: 'bg-gradient-to-br from-[#23394D] to-[#142331] text-[#F8F3EC]',
        from: '#23394D',
        to: '#142331',
        text: '#F8F3EC',
    },
    {
        value: 'plum-burgundy',
        label: 'Mulberry Plum',
        swatchClass: 'bg-[#4D2C49]',
        cardClass: 'bg-gradient-to-br from-[#4D2C49] to-[#321B30] text-[#F8F3EC]',
        from: '#4D2C49',
        to: '#321B30',
        text: '#F8F3EC',
    },
    {
        value: 'burnished-amber',
        label: 'Burnished Honey',
        swatchClass: 'bg-[#9C6635]',
        cardClass: 'bg-gradient-to-br from-[#9C6635] to-[#6E451F] text-[#F8F3EC]',
        from: '#9C6635',
        to: '#6E451F',
        text: '#F8F3EC',
    },
    {
        value: 'slate-charcoal',
        label: 'Slate Graphite',
        swatchClass: 'bg-[#3E4347]',
        cardClass: 'bg-gradient-to-br from-[#3E4347] to-[#24282B] text-[#F8F3EC]',
        from: '#3E4347',
        to: '#24282B',
        text: '#F8F3EC',
    },
    {
        value: 'dusty-rose',
        label: 'Dusty Blush',
        swatchClass: 'bg-[#D9A7A0]',
        cardClass: 'bg-gradient-to-br from-[#F4DFDB] to-[#E6C7C2] text-[#35251F]',
        from: '#F4DFDB',
        to: '#E6C7C2',
        text: '#35251F',
    },
    {
        value: 'ivory-parchment',
        label: 'Ivory Linen',
        swatchClass: 'bg-[#E2D3BE]',
        cardClass: 'bg-gradient-to-br from-[#FCF9F4] to-[#EFE5D7] text-[#35251F]',
        from: '#FCF9F4',
        to: '#EFE5D7',
        text: '#35251F',
    },
];

const THEME_BY_VALUE = new Map(GIFT_CARD_THEMES.map((t) => [t.value, t]));
const DEFAULT_THEME = GIFT_CARD_THEMES[0];

/* ------------------------------------------------------------------ */
/* Colour tones (border, corner accent, text)                          */
/* ------------------------------------------------------------------ */

export interface GiftCardToneOption {
    value: GiftCardTone;
    label: string;
    /** null means "auto": derived from the theme's text colour. */
    hex: string | null;
}

export const GIFT_CARD_TONE_OPTIONS: GiftCardToneOption[] = [
    { value: 'auto', label: 'Auto', hex: null },
    { value: 'gold', label: 'Gold', hex: '#D4B06A' },
    { value: 'ivory', label: 'Ivory', hex: '#F8F3EC' },
    { value: 'espresso', label: 'Espresso', hex: '#35251F' },
    { value: 'rose', label: 'Rose', hex: '#E3B2AA' },
    { value: 'sage', label: 'Sage', hex: '#A7BFA1' },
    { value: 'copper', label: 'Copper', hex: '#C47F4F' },
    { value: 'sky', label: 'Sky', hex: '#A9C4D8' },
    { value: 'plum', label: 'Plum', hex: '#C9A0C4' },
];

const TONE_HEX = new Map(GIFT_CARD_TONE_OPTIONS.map((t) => [t.value, t.hex]));

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

export interface GiftCardTemplateOption {
    value: GiftCardTemplate;
    label: string;
    description: string;
}

export const GIFT_CARD_TEMPLATE_OPTIONS: GiftCardTemplateOption[] = [
    { value: 'classic', label: 'Classic Frame', description: 'Inner border, letter-style sign-off' },
    { value: 'minimal', label: 'Minimal Letter', description: 'Open layout, accent rule' },
    { value: 'corners', label: 'Corner Ornaments', description: 'Framed by corner brackets' },
    { value: 'centered', label: 'Centered Note', description: 'Symmetrical, card-like' },
];

/* ------------------------------------------------------------------ */
/* Resolution                                                          */
/* ------------------------------------------------------------------ */

export interface GiftCardDesignInput {
    theme?: GiftCardTheme;
    template?: GiftCardTemplate;
    borderTone?: GiftCardTone;
    accentTone?: GiftCardTone;
    textTone?: GiftCardTone;
}

export interface GiftCardContent {
    occasion: string;
    recipientName: string;
    senderName: string;
    message: string;
    disclaimer?: string;
}

export interface ResolvedGiftCardDesign {
    template: GiftCardTemplate;
    bgClass: string;
    from: string;
    to: string;
    text: string;
    border: string;
    accent: string;
}

/** Returns an rgba() string so "auto" tones stay subtle on any background. */
export function withAlpha(hex: string, alpha: number): string {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16);
    const g = parseInt(h.substring(2, 4), 16);
    const b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveGiftCardDesign(input: GiftCardDesignInput): ResolvedGiftCardDesign {
    const theme = THEME_BY_VALUE.get(input.theme as GiftCardTheme) ?? DEFAULT_THEME;
    const text = TONE_HEX.get(input.textTone ?? 'auto') ?? theme.text;
    const border = TONE_HEX.get(input.borderTone ?? 'auto') ?? null;
    const accent = TONE_HEX.get(input.accentTone ?? 'auto') ?? null;

    const template = GIFT_CARD_TEMPLATE_OPTIONS.some((t) => t.value === input.template)
        ? (input.template as GiftCardTemplate)
        : 'classic';

    return {
        template,
        bgClass: theme.cardClass,
        from: theme.from,
        to: theme.to,
        text,
        border: border ?? withAlpha(text, 0.35),
        accent: accent ?? withAlpha(text, 0.7),
    };
}

/* ------------------------------------------------------------------ */
/* PNG export                                                          */
/* ------------------------------------------------------------------ */

const W = 1600;
const H = 1000;
const SERIF = 'Fraunces, Georgia, serif';
const SANS = '"Plus Jakarta Sans", system-ui, sans-serif';

export async function downloadGiftCardPng(
    card: GiftCardDesignInput & GiftCardContent,
    filename?: string
): Promise<void> {
    const blob = await renderGiftCardPng(card);
    const safeName = (card.recipientName || 'friend').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename ?? `gift-card-for-${safeName}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function renderGiftCardPng(card: GiftCardDesignInput & GiftCardContent): Promise<Blob> {
    const d = resolveGiftCardDesign(card);

    try {
        await Promise.all([
            document.fonts.load(`400 96px Fraunces`),
            document.fonts.load(`400 40px "Plus Jakarta Sans"`),
        ]);
    } catch {
        // Fonts are optional; the export falls back to serif/sans system fonts.
    }

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('Your browser cannot create the card image.');
    }

    // Background gradient (approximates the on-screen 135deg-ish gradient).
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, d.from);
    bg.addColorStop(1, d.to);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const isCentered = d.template === 'centered';
    const left = d.template === 'minimal' ? 150 : 170;
    const right = W - left;
    const contentWidth = right - left;
    const centerX = W / 2;

    // Template ornaments
    if (d.template === 'classic') {
        ctx.strokeStyle = d.border;
        ctx.lineWidth = 3;
        ctx.strokeRect(56, 56, W - 112, H - 112);
    } else if (d.template === 'corners') {
        ctx.strokeStyle = d.accent;
        ctx.lineWidth = 6;
        const inset = 60;
        const arm = 130;
        const corners: Array<[number, number, number, number]> = [
            [inset, inset, 1, 1],
            [W - inset, inset, -1, 1],
            [inset, H - inset, 1, -1],
            [W - inset, H - inset, -1, -1],
        ];
        for (const [x, y, dx, dy] of corners) {
            ctx.beginPath();
            ctx.moveTo(x + dx * arm, y);
            ctx.lineTo(x, y);
            ctx.lineTo(x, y + dy * arm);
            ctx.stroke();
        }
    }

    const align: CanvasTextAlign = isCentered ? 'center' : 'left';
    const anchorX = isCentered ? centerX : left;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';

    // Occasion label
    ctx.fillStyle = d.text;
    ctx.globalAlpha = 0.85;
    setLetterSpacing(ctx, '8px');
    ctx.font = `600 26px ${SANS}`;
    const label = `${(card.occasion || 'Celebration').toUpperCase()} GREETING`;
    const labelY = d.template === 'minimal' ? 170 : 180;
    ctx.fillText(label, anchorX, labelY);
    setLetterSpacing(ctx, '0px');

    if (d.template === 'minimal') {
        ctx.fillStyle = d.accent;
        ctx.globalAlpha = 1;
        ctx.fillRect(left, 118, 80, 3);
        ctx.fillStyle = d.text;
    }

    // Heading, shrunk to fit one line
    ctx.globalAlpha = 1;
    ctx.fillStyle = d.text;
    let headingSize = isCentered ? 96 : 104;
    const headingText = `Dear ${card.recipientName || 'Friend'},`;
    do {
        ctx.font = `400 ${headingSize}px ${SERIF}`;
        if (ctx.measureText(headingText).width <= contentWidth) break;
        headingSize -= 4;
    } while (headingSize > 48);
    ctx.fillText(headingText, anchorX, 320);

    // Message, wrapped and shrunk to fit its block
    const paragraphs = (card.message || '').split('\n');
    const maxBlockHeight = 380;
    let bodySize = 50;
    let lines: string[] = [];
    let lineHeight = 0;
    for (; bodySize >= 26; bodySize -= 2) {
        ctx.font = `400 ${bodySize}px ${SANS}`;
        lines = [];
        for (const para of paragraphs) {
            lines.push(...wrapText(ctx, para, contentWidth));
        }
        lineHeight = Math.round(bodySize * 1.45);
        if (lines.length * lineHeight <= maxBlockHeight) break;
    }
    ctx.globalAlpha = 0.95;
    let y = 415;
    for (const line of lines) {
        ctx.fillText(line, anchorX, y);
        y += lineHeight;
    }
    ctx.globalAlpha = 1;

    // Divider + sign-off
    const ruleY = 800;
    if (isCentered) {
        ctx.fillStyle = d.accent;
        ctx.fillRect(centerX - 40, ruleY, 80, 3);
    } else {
        ctx.strokeStyle = d.border;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(left, ruleY);
        ctx.lineTo(right, ruleY);
        ctx.stroke();
    }

    ctx.fillStyle = d.text;
    ctx.font = `400 44px ${SERIF}`;
    ctx.fillText(`Warmly, ${card.senderName || 'You'}`, anchorX, 852);

    // Disclaimer (left) and watermark (bottom-right corner)
    ctx.globalAlpha = 0.7;
    ctx.font = `400 22px ${SANS}`;
    ctx.textAlign = isCentered ? 'center' : 'left';
    ctx.fillText(
        card.disclaimer ||
        'Personal digital greeting card by The Gift Lab (non-monetary; not a merchant voucher).',
        anchorX,
        908,
        contentWidth
    );

    ctx.globalAlpha = 0.5;
    ctx.textAlign = 'right';
    setLetterSpacing(ctx, '6px');
    ctx.font = `600 18px ${SANS}`;
    ctx.fillText('THE GIFT LAB', right, 908);
    setLetterSpacing(ctx, '0px');
    ctx.globalAlpha = 1;

    return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Could not create the card image.'));
        }, 'image/png');
    });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) return [''];
    const lines: string[] = [];
    let current = words[0];
    for (const word of words.slice(1)) {
        const candidate = `${current} ${word}`;
        if (ctx.measureText(candidate).width <= maxWidth) {
            current = candidate;
        } else {
            lines.push(current);
            current = word;
        }
    }
    lines.push(current);
    return lines;
}

function setLetterSpacing(ctx: CanvasRenderingContext2D, value: string): void {
    // letterSpacing is supported in current browsers but missing from some TS DOM typings.
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = value;
}