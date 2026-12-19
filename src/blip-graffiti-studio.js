// Coordinates are in a 1024 × 512 logical canvas. The caller supplies any
// transform needed to fit that canvas into its destination.
const PALETTES = [
  ['#52d9b8', '#b5ff8b', '#fc77b6', '#6e65cf'],
  ['#75cfff', '#a8ffcb', '#ffbc68', '#7668d8'],
  ['#c19aff', '#92f4d0', '#ff8b9b', '#5289c9']
];

const LETTERS = [
  // B, L, I and P are drawn as shapes, not font glyphs.
  [['M', 135, 165], ['C', 112, 137, 130, 105, 163, 108], ['L', 230, 114], ['C', 286, 119, 290, 174, 256, 190], ['C', 302, 209, 287, 280, 235, 291], ['L', 144, 300], ['C', 119, 303, 114, 281, 120, 256], ['Z']],
  [['M', 273, 125], ['C', 276, 99, 323, 100, 337, 119], ['L', 334, 245], ['L', 386, 237], ['C', 418, 234, 426, 276, 399, 289], ['L', 290, 303], ['C', 265, 305, 258, 285, 263, 260], ['Z']],
  [['M', 413, 125], ['C', 414, 100, 461, 98, 470, 122], ['L', 466, 277], ['C', 463, 305, 417, 310, 408, 282], ['Z']],
  [['M', 492, 126], ['C', 491, 105, 514, 98, 536, 102], ['L', 591, 108], ['C', 672, 114, 681, 220, 608, 237], ['L', 559, 239], ['L', 557, 279], ['C', 555, 310, 505, 310, 493, 285], ['Z']]
];

function motifFor(value) {
  const text = String(value || '').toLowerCase();
  if (/\b(cat|kitten|kitty|feline)\b/.test(text)) return 'cat';
  if (/\b(radar|signal|beacon|sonar)\b/.test(text)) return 'radar';
  if (/\b(saucer|ufo|spaceship)\b/.test(text)) return 'saucer';
  if (/\b(lightning|thunder|bolt)\b/.test(text)) return 'lightning';
  if (/\b(crystal|gem|diamond)\b/.test(text)) return 'crystal';
  if (/\b(star|stars|stellar)\b/.test(text)) return 'star';
  if (/\b(crown|royal|king)\b/.test(text)) return 'crown';
  if (/\b(eye|eyes|eyeball)\b/.test(text)) return 'eye';
  if (/\b(skateboard|skateboarding|skater|skate)\b/.test(text)) return 'skateboard';
  if (/\b(planet|space|orbit|saturn)\b/.test(text)) return 'planet';
  if (/\b(research|science|scientist|lab|flask|experiment|biology)\b/.test(text)) return 'research';
  if (/\b(alien|blip|extraterrestrial|martian)\b/.test(text)) return 'alien';
  return null;
}

function tierFor(level) {
  if (typeof level === 'number') return level >= 2 ? 2 : level >= 1 ? 1 : 0;
  const name = String(level || '').toLowerCase();
  return name === 'king' ? 2 : name === 'bomber' ? 1 : 0;
}

function translated(commands, x, y, scale = 1) {
  return commands.map(([op, ...values]) => [op, ...values.map((v, i) => v * scale + (i % 2 ? y : x))]);
}

/**
 * Create independently drawable, JSON-serializable marks.
 * Topic takes precedence over learned motifs. learnedMotif is the canonical
 * motif actually used (alien is the fallback).
 */
export function generateAlienPiece({ level = 'Toy', topic = '', motifs = [], clean = false, random = Math.random } = {}) {
  const tier = tierFor(level);
  const rand = () => {
    const n = Number(random());
    return Number.isFinite(n) ? Math.min(0.999999, Math.max(0, n)) : 0;
  };
  const available = (Array.isArray(motifs) ? motifs : [motifs]).map(motifFor).filter(Boolean);
  const discoveries = tier === 0 ? ['alien', 'radar', 'planet'] :
    ['alien', 'radar', 'planet', 'saucer', 'cat', 'star', 'skateboard'];
  const choices = [...new Set([...available, ...discoveries])];
  const learnedMotif = motifFor(topic) || choices[Math.floor(rand() * choices.length)];
  const palette = PALETTES[Math.floor(rand() * PALETTES.length)];
  const strokes = [];
  const path = (role, commands, options = {}) => {
    let tip = { x: 0, y: 0 }, start = tip;
    for (const [op, ...coords] of commands) {
      if (op === 'Z') tip = start;
      else if (coords.length >= 2) {
        tip = { x: coords[coords.length - 2], y: coords[coords.length - 1] };
        if (op === 'M') start = tip;
      }
    }
    strokes.push({ type: 'path', role, commands, tip, ...options });
  };
  const dot = (role, x, y, radius, fill) => {
    strokes.push({ type: 'dot', role, x, y, radius, fill: tier === 0 ? '#18243d' : fill, tip: { x, y } });
  };
  const ink = '#18243d';
  const line = (role, commands, color = ink, width = 5) =>
    path(role, commands, { stroke: tier === 0 ? ink : color, width });
  const shape = (role, commands, fill, width = 5) =>
    path(role, commands, { fill, stroke: ink, width });
  const gradient = (top, bottom, fade = false) => ({
    type: 'linear', x0: 0, y0: 105, x1: 0, y1: 305,
    stops: fade ? [[0, '#fff7c9'], [0.45, top], [1, bottom]] : [[0, top], [1, bottom]]
  });
  const outline = (commands, color, width, letterIndex) => {
    let current, start;
    for (const [op, ...coords] of commands) {
      if (op === 'M') { current = coords; start = coords; continue; }
      const segment = op === 'Z' ? ['L', ...start] : [op, ...coords];
      path('letter-outline', [['M', ...current], segment], { stroke: color, width, letterIndex });
      current = segment.slice(-2);
    }
  };
  const wobble = commands => commands.map(([op, ...values]) =>
    [op, ...values.map(value => value + (rand() - 0.5) * 9)]);

  // Mist is laid down as small independent droplets, never one opaque layer.
  const sprayCount = Math.round([18, 38, 70][tier] * (clean ? .5 : 1));
  for (let i = 0; i < sprayCount; i++) {
    dot('spray', 75 + rand() * 685, 78 + rand() * 270, 1 + rand() * (tier + 2), tier ? palette[i % 3] : ink);
  }
  if (tier > 0) {
    const layers = tier === 2 ? [[24, 24, '#211c49'], [16, 16, '#42346d'], [8, 8, '#72558e']] : [[12, 14, '#372b63']];
    for (const [x, y, color] of layers) {
      for (const letter of LETTERS) path('shadow', translated(letter, x, y), { fill: color });
    }
  }
  LETTERS.forEach((letter, i) => {
    const drawn = tier === 0 ? wobble(letter) : letter;
    if (tier) path('letter-fill', drawn, { fill: gradient(palette[i], palette[(i + 1) % palette.length], tier === 2), letterIndex: i });
    outline(drawn, ink, tier === 0 ? 5 : 8, i);
  });

  // Counters give the bubble letters their characteristic openings.
  for (const commands of [
    [['M', 166, 142], ['C', 205, 137, 228, 143, 225, 160], ['C', 223, 175, 198, 177, 164, 174], ['Z']],
    [['M', 163, 210], ['C', 210, 204, 235, 207, 234, 229], ['C', 233, 245, 208, 253, 162, 252], ['Z']],
    [['M', 555, 142], ['C', 601, 137, 619, 155, 615, 174], ['C', 612, 192, 589, 199, 555, 195], ['Z']]
  ]) {
    if (tier === 0) line('letter-detail', wobble(commands), ink, 3);
    else shape('letter-detail', commands, ink, 2);
  }

  if (tier === 0) {
    const x = 186 + Math.round(rand() * 25);
    line('drip', [['M', x, 294], ['C', x - 3, 305, x + 3, 316, x, 326]], ink, 4);
    dot('drip', x, 326, 2.5, ink);
  } else {
    for (const x of [173, 327, 440, 523, 596]) {
      line('highlight', [['M', x, 131], ['C', x - 12, 142, x - 12, 156, x - 10, 168]], '#faffeb', 5);
    }
    for (const [x, y, length] of [[190, 294, 35], [359, 294, 28], [515, 300, 41], [608, 237, 25]]) {
      line('drip', [['M', x, y], ['C', x - 3, y + 12, x + 5, y + length, x, y + length]], palette[0], 9);
      dot('drip', x, y + length, 5, palette[0]);
    }
    line('arrow', [['M', 99, 222], ['C', 80, 207, 74, 188, 86, 169], ['M', 75, 173], ['L', 87, 165], ['L', 91, 180]], palette[2], 7);
    line('arrow', [['M', 649, 267], ['C', 674, 260, 690, 249, 700, 229], ['M', 686, 232], ['L', 702, 225], ['L', 704, 241]], palette[2], 7);
  }
  if (tier > 1) {
    line('halo', [['M', 89, 205], ['C', 84, 5, 692, -5, 713, 205], ['C', 716, 362, 85, 366, 89, 205]], '#ffdb72', 4);
    for (const [x, y] of [[95, 122], [700, 95], [700, 289], [85, 300]]) {
      line('sparkle', [['M', x - 12, y], ['Q', x, y - 2, x, y - 13], ['Q', x + 2, y, x + 12, y], ['Q', x, y + 2, x, y + 13], ['Q', x - 2, y, x - 12, y]], '#fff4af', 4);
    }
    line('crown', [['M', 357, 91], ['L', 344, 54], ['L', 378, 71], ['L', 393, 40], ['L', 410, 69], ['L', 444, 51], ['L', 432, 91], ['Z']], '#ffdb72', 7);
    line('king-accent', [['M', 127, 322], ['C', 280, 346, 482, 340, 660, 315]], '#fff4af', 4);
  }

  // Doodles share a small area at the right edge, so they remain recognizable.
  const doodle = (commands, fill = null, width = 5) => {
    const options = { stroke: ink, width };
    if (fill && tier > 0) options.fill = fill;
    path('motif-' + learnedMotif, translated(commands, 750, 123), options);
  };
  if (learnedMotif === 'alien') {
    doodle([['M', 22, 38], ['C', 7, -7, 126, -7, 112, 38], ['C', 103, 70, 81, 92, 67, 94], ['C', 49, 91, 29, 68, 22, 38], ['Z']], '#a8ffcb');
    doodle([['M', 35, 38], ['Q', 50, 29, 58, 52], ['Q', 43, 58, 35, 38], ['Z']], ink);
    doodle([['M', 99, 38], ['Q', 84, 29, 76, 52], ['Q', 91, 58, 99, 38], ['Z']], ink);
    doodle([['M', 54, 72], ['Q', 67, 79, 80, 72]]);
    doodle([['M', 44, 8], ['L', 35, -11], ['M', 91, 8], ['L', 100, -11]]);
  } else if (learnedMotif === 'radar') {
    doodle([['M', 68, 0], ['C', 30, 0, 0, 30, 0, 68], ['C', 0, 106, 30, 136, 68, 136], ['C', 106, 136, 136, 106, 136, 68], ['C', 136, 30, 106, 0, 68, 0], ['Z']], '#a8ffcb');
    doodle([['M', 68, 12], ['L', 68, 124], ['M', 12, 68], ['L', 124, 68], ['M', 68, 68], ['L', 112, 24]]);
    doodle([['M', 40, 68], ['C', 40, 31, 96, 31, 96, 68], ['C', 96, 105, 40, 105, 40, 68], ['Z']], null, 3);
    dot('motif-radar', 847, 168, 5, '#fc77b6');
  } else if (learnedMotif === 'planet') {
    doodle([['M', 28, 63], ['C', 28, 9, 110, 9, 110, 63], ['C', 110, 117, 28, 117, 28, 63], ['Z']], '#ffbc68');
    doodle([['M', 13, 81], ['C', -5, 95, 12, 102, 43, 94], ['C', 88, 82, 131, 56, 125, 45], ['C', 123, 41, 118, 41, 109, 43]]);
    doodle([['M', 39, 38], ['Q', 54, 30, 67, 36]], null, 3);
    doodle([['M', 61, 72], ['Q', 75, 66, 88, 68]], null, 3);
  } else if (learnedMotif === 'saucer') {
    doodle([['M', 34, 52], ['C', 36, 8, 100, 8, 102, 52], ['Z']], '#a8ffcb');
    doodle([['M', 2, 60], ['C', 2, 36, 134, 36, 134, 60], ['C', 134, 89, 2, 89, 2, 60], ['Z']], '#bba5ff');
    doodle([['M', 21, 64], ['Q', 68, 78, 115, 64]], null, 3);
    for (const x of [36, 68, 100]) dot('motif-saucer', 750 + x, 184, 4, '#fff4af');
    doodle([['M', 48, 86], ['L', 28, 118], ['M', 88, 86], ['L', 108, 118]], null, 3);
  } else if (learnedMotif === 'lightning') {
    doodle([['M', 74, 0], ['L', 25, 68], ['L', 61, 64], ['L', 48, 125], ['L', 112, 47], ['L', 76, 51], ['Z']], '#ffdb72');
    doodle([['M', 15, 15], ['L', 3, 5], ['M', 108, 5], ['L', 120, -5]], null, 3);
    doodle([['M', 13, 97], ['L', 2, 104], ['M', 115, 97], ['L', 129, 106]], null, 3);
  } else if (learnedMotif === 'crystal') {
    doodle([['M', 22, 38], ['L', 48, 0], ['L', 90, 0], ['L', 116, 38], ['L', 69, 119], ['Z']], '#a8e8ff');
    doodle([['M', 22, 38], ['L', 116, 38], ['M', 48, 0], ['L', 53, 38], ['L', 69, 119], ['L', 85, 38], ['L', 90, 0]]);
    doodle([['M', 4, 17], ['L', 4, 1], ['M', -4, 9], ['L', 12, 9]], null, 3);
  } else if (learnedMotif === 'star') {
    doodle([['M', 68, 0], ['L', 83, 39], ['L', 125, 42], ['L', 93, 69], ['L', 104, 110], ['L', 68, 87], ['L', 32, 110], ['L', 43, 69], ['L', 11, 42], ['L', 53, 39], ['Z']], '#ffdb72');
    doodle([['M', 58, 52], ['L', 60, 53], ['M', 77, 52], ['L', 79, 53]]);
    doodle([['M', 58, 68], ['Q', 68, 77, 78, 68]], null, 3);
  } else if (learnedMotif === 'crown') {
    doodle([['M', 12, 27], ['L', 42, 48], ['L', 68, 7], ['L', 94, 48], ['L', 124, 27], ['L', 113, 96], ['L', 23, 96], ['Z']], '#ffdb72');
    doodle([['M', 25, 78], ['L', 111, 78]], null, 3);
    for (const x of [44, 68, 92]) dot('motif-crown', 750 + x, 190, 4, '#fc77b6');
  } else if (learnedMotif === 'eye') {
    doodle([['M', 4, 62], ['C', 32, 8, 104, 8, 132, 62], ['C', 104, 116, 32, 116, 4, 62], ['Z']], '#f8fff2');
    doodle([['M', 68, 30], ['C', 26, 30, 26, 94, 68, 94], ['C', 110, 94, 110, 30, 68, 30], ['Z']], '#75cfff');
    dot('motif-eye', 818, 185, 13, ink);
    dot('motif-eye', 823, 180, 4, '#ffffff');
    doodle([['M', 26, 28], ['L', 17, 15], ['M', 68, 19], ['L', 68, 4], ['M', 110, 28], ['L', 119, 15]], null, 3);
  } else if (learnedMotif === 'skateboard') {
    doodle([['M', 4, 39], ['Q', 8, 57, 28, 58], ['L', 108, 58], ['Q', 128, 57, 132, 39], ['Q', 119, 46, 108, 46], ['L', 28, 46], ['Q', 17, 46, 4, 39], ['Z']], '#fc77b6');
    doodle([['M', 35, 59], ['L', 35, 72], ['L', 49, 72], ['M', 87, 59], ['L', 87, 72], ['L', 101, 72]]);
    for (const x of [42, 94]) dot('motif-skateboard', 750 + x, 201, 7, ink);
    doodle([['M', 45, 37], ['L', 72, 22], ['L', 63, 38], ['L', 91, 24]], null, 3);
  } else if (learnedMotif === 'cat') {
    doodle([['M', 17, 35], ['L', 14, 0], ['L', 43, 16], ['Q', 68, 8, 92, 16], ['L', 121, 0], ['L', 118, 36], ['C', 128, 99, 8, 99, 17, 35], ['Z']], '#fcafcf');
    doodle([['M', 32, 45], ['C', 32, 28, 57, 28, 57, 45], ['C', 57, 62, 32, 62, 32, 45], ['Z'],
      ['M', 79, 45], ['C', 79, 28, 104, 28, 104, 45], ['C', 104, 62, 79, 62, 79, 45], ['Z'],
      ['M', 62, 62], ['L', 68, 67], ['L', 74, 62], ['M', 68, 67], ['Q', 68, 79, 56, 73],
      ['M', 68, 67], ['Q', 68, 79, 80, 73]]);
    doodle([['M', 27, 60], ['L', 3, 55], ['M', 27, 69], ['L', 2, 72], ['M', 108, 60], ['L', 132, 55], ['M', 108, 69], ['L', 133, 72]], null, 3);
  } else {
    doodle([['M', 49, 0], ['L', 87, 0], ['M', 57, 0], ['L', 57, 38], ['L', 25, 100], ['Q', 20, 112, 35, 112], ['L', 101, 112], ['Q', 116, 112, 111, 100], ['L', 79, 38], ['L', 79, 0]], '#a8ffcb');
    doodle([['M', 39, 76], ['Q', 54, 67, 68, 76], ['Q', 82, 85, 97, 76]]);
    dot('motif-research', 814, 179, 4, '#fc77b6');
    dot('motif-research', 828, 166, 3, '#fc77b6');
  }

  // A small handwritten BLIP tag and radar sweep underline.
  const tag = [
    [['M', 752, 361], ['L', 753, 407], ['C', 791, 412, 791, 386, 755, 386], ['C', 784, 386, 788, 360, 752, 361]],
    [['M', 797, 360], ['L', 796, 407], ['L', 821, 405]],
    [['M', 831, 362], ['L', 830, 406]],
    [['M', 844, 408], ['L', 845, 361], ['C', 885, 355, 884, 389, 846, 388]]
  ];
  tag.forEach(commands => line('signature', commands, '#fdf8e7', 5));
  line('radar-underline', [['M', 739, 423], ['C', 777, 437, 845, 438, 897, 418], ['M', 883, 420], ['L', 899, 417], ['L', 891, 430]], '#fdf8e7', 4);
  return { strokes, learnedMotif };
}

export function captureSharedGraffiti(canvas) {
  const image = canvas.toDataURL('image/webp', 0.8);
  if (!image.startsWith('data:image/webp;')) throw new Error('WebP canvas encoding is unavailable');
  return image;
}

/** Paint one mark without altering the caller's canvas state or transform. */
export function drawBlipStroke(ctx, stroke) {
  ctx.save();
  try {
    ctx.beginPath();
    if (stroke.type === 'dot') {
      ctx.arc(stroke.x, stroke.y, stroke.radius, 0, Math.PI * 2);
    } else if (stroke.type === 'path') {
      for (const [op, ...args] of stroke.commands) {
        if (op === 'M') ctx.moveTo(...args);
        else if (op === 'L') ctx.lineTo(...args);
        else if (op === 'C') ctx.bezierCurveTo(...args);
        else if (op === 'Q') ctx.quadraticCurveTo(...args);
        else if (op === 'Z') ctx.closePath();
      }
    } else {
      throw new TypeError('Unknown BLIP stroke type');
    }
    if (stroke.fill) {
      if (typeof stroke.fill === 'object' && stroke.fill.type === 'linear') {
        const { x0, y0, x1, y1, stops } = stroke.fill;
        const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
        for (const [offset, color] of stops) gradient.addColorStop(offset, color);
        ctx.fillStyle = gradient;
      } else {
        ctx.fillStyle = stroke.fill;
      }
      ctx.fill();
    }
    if (stroke.stroke) {
      ctx.strokeStyle = stroke.stroke;
      ctx.lineWidth = stroke.width || 1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }
}
