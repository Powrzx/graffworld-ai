// Coordinates are in a 1024 × 512 logical canvas. The caller supplies any
// transform needed to fit that canvas into its destination.
export const BLIP_GRAFFITI_SURFACE_IDS=Object.freeze([
  'east','west','billboard','skate','halfpipe','funbox',
  'garage-door-2','garage-door-3','garage-door-4','garage-left-side','garage-right-side','garage-back-wall'
]);
export const GARAGE_GRAFFITI_PANEL_IDS=Object.freeze([
  'garage-door-2','garage-door-3','garage-door-4','garage-left-side','garage-right-side','garage-back-wall'
]);
export const GARAGE_COOP_BAY_COUNT=5;

export function isGarageGraffitiPanelId(value){
  return GARAGE_GRAFFITI_PANEL_IDS.includes(value);
}

export function validGarageCoOpState(value){
  return value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).sort().join(',')==='completedDoors,version'&&value.version===1&&
    Array.isArray(value.completedDoors)&&value.completedDoors.length<=40&&
    value.completedDoors.every(door=>door&&typeof door==='object'&&!Array.isArray(door)&&
      Object.keys(door).sort().join(',')==='at,id'&&
      typeof door.id==='string'&&
      (/^garages(?:\.\d+)?:bay-\d{1,2}$/i.test(door.id)||isGarageGraffitiPanelId(door.id))&&
      Number.isFinite(door.at)&&door.at>=0)&&
    new Set(value.completedDoors.map(door=>door.id)).size===value.completedDoors.length;
}

export function isGarageBayDoorHit({normal,point,bounds}={}){
  if(!normal||!point||!bounds||
    !['x','y','z'].every(axis=>Number.isFinite(normal[axis])&&Number.isFinite(point[axis])&&
      Number.isFinite(bounds.min?.[axis])&&Number.isFinite(bounds.max?.[axis])))return false;
  const normalLength=Math.hypot(normal.x,normal.y,normal.z);
  if(normalLength<.9||Math.abs(normal.y/normalLength)>.22||Math.abs(normal.z/normalLength)<.65)return false;
  const height=bounds.max.y-bounds.min.y;
  return height>0&&point.y>=bounds.min.y+height*.12&&point.y<=bounds.min.y+height*.72&&
    point.x>=bounds.min.x&&point.x<=bounds.max.x&&point.z>=bounds.min.z&&point.z<=bounds.max.z;
}

export function createCoOpSprayPalette(color){
  if(typeof color!=='string'||!/^#[\da-f]{6}$/i.test(color))throw new TypeError('Invalid co-op spray color');
  const channels=[1,3,5].map(index=>parseInt(color.slice(index,index+2),16));
  const mix=(target,ratio)=>`#${channels.map(channel=>Math.round(channel+(target-channel)*ratio)
    .toString(16).padStart(2,'0')).join('')}`;
  return[color.toLowerCase(),mix(255,.32),mix(0,.3)];
}

export function garageBayDoorId(siteName,pixel,canvasWidth=1024,doorCount=GARAGE_COOP_BAY_COUNT){
  if(typeof siteName!=='string'||!/^garages(?:\.\d+)?$/i.test(siteName)||
    !pixel||!Number.isFinite(pixel.x)||pixel.x<0||!Number.isFinite(canvasWidth)||canvasWidth<=0||
    !Number.isInteger(doorCount)||doorCount<1||doorCount>20){
    throw new TypeError('Invalid garage bay location');
  }
  const bay=Math.min(doorCount-1,Math.floor(Math.min(pixel.x,canvasWidth-Number.EPSILON)/canvasWidth*doorCount));
  return `${siteName.toLowerCase()}:bay-${bay+1}`;
}

export function createGarageCoOpRegion(pixel,{width=1024,height=512,doorIndex,doorCount=GARAGE_COOP_BAY_COUNT}={}){
  if(!pixel||!Number.isFinite(pixel.x)||!Number.isFinite(pixel.y)||
    !Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0||
    (doorIndex!==undefined&&(!Number.isInteger(doorIndex)||doorIndex<0||doorIndex>=doorCount))||
    !Number.isInteger(doorCount)||doorCount<1||doorCount>20){
    throw new TypeError('Invalid garage co-op paint region');
  }
  const left=doorIndex===undefined?0:doorIndex*width/doorCount;
  const regionWidth=(doorIndex===undefined?width:width/doorCount)*.44;
  const midpoint=left+(doorIndex===undefined?width:width/doorCount)/2;
  const regionHeight=doorIndex===undefined?Math.min(height*.48,regionWidth/2):height*.48;
  const centerX=pixel.x<midpoint?left+(doorIndex===undefined?width:width/doorCount)*.75:
    left+(doorIndex===undefined?width:width/doorCount)*.25;
  return{
    center:{
      x:Math.max(left+regionWidth/2,Math.min(left+(doorIndex===undefined?width:width/doorCount)-regionWidth/2,centerX)),
      y:Math.max(regionHeight/2,Math.min(height-regionHeight/2,pixel.y))
    },
    width:regionWidth,height:regionHeight,
    blipHalf:pixel.x<midpoint?'right':'left'
  };
}

export function normalizeGeminiGraffitiDirective(value){
  if(!value||typeof value!=='object'||Array.isArray(value)||
    !BLIP_GRAFFITI_SURFACE_IDS.includes(value.wallId)||
    typeof value.concept!=='string'||!value.concept.trim()||value.concept.trim().length>120||
    !Array.isArray(value.palette)||value.palette.length<2||value.palette.length>4||
    value.palette.some(color=>typeof color!=='string'||!/^#[\da-f]{6}$/i.test(color))){
    throw new TypeError('Invalid Gemini graffiti direction');
  }
  return {wallId:value.wallId,concept:value.concept.trim(),palette:value.palette.map(color=>color.toLowerCase())};
}

export function createDirectedGraffitiArtConcept(directive,base){
  const normalized=normalizeGeminiGraffitiDirective(directive);
  if(!base||!['bubble','blockbuster','wildstyle'].includes(base.style)||
    !/^(ORBIT|STRAY|BLIP|VOID|NEBULA|MEOW|COSMIC|DRIFT)$/.test(base.word)||
    !Number.isInteger(base.complexity)||base.complexity<1||base.complexity>3||
    typeof base.glowAccent!=='boolean'){
    throw new TypeError('A valid base graffiti concept is required');
  }
  const motifName=motifFor(normalized.concept);
  const motif={saucer:'ufo',alien:'ufo',cat:'cats',boombox:'boombox',skateboard:'skate',
    planet:'cosmic',radar:'deep_orbit',lightning:'deep_orbit',crystal:'cosmic',star:'cosmic'}[motifName]||'cosmic';
  return {style:base.style,word:base.word,palette:normalized.palette,motif,complexity:base.complexity,
    glowAccent:base.glowAccent,inspirationNote:normalized.concept};
}
const PALETTES = [
  ['#52d9b8', '#b5ff8b', '#fc77b6', '#6e65cf'],
  ['#75cfff', '#a8ffcb', '#ffbc68', '#7668d8'],
  ['#c19aff', '#92f4d0', '#ff8b9b', '#5289c9']
];
const COSMIC_PALETTE = ['#52d9b8', '#b5ff8b', '#a88bff', '#6e65cf'];
const COZY_PALETTE = ['#ffbd70', '#ffe1a0', '#f47f72', '#a95b80'];
const CONCEPT_MOTIF_GLYPHS = {
  ufo:'saucer',cats:'cat',boombox:'boombox',skate:'skateboard',cosmic:'planet',deep_orbit:'deep_orbit'
};

const LETTERS = [
  // B, L, I and P are drawn as shapes, not font glyphs.
  [['M', 135, 165], ['C', 112, 137, 130, 105, 163, 108], ['L', 230, 114], ['C', 286, 119, 290, 174, 256, 190], ['C', 302, 209, 287, 280, 235, 291], ['L', 144, 300], ['C', 119, 303, 114, 281, 120, 256], ['Z']],
  [['M', 273, 125], ['C', 276, 99, 323, 100, 337, 119], ['L', 334, 245], ['L', 386, 237], ['C', 418, 234, 426, 276, 399, 289], ['L', 290, 303], ['C', 265, 305, 258, 285, 263, 260], ['Z']],
  [['M', 413, 125], ['C', 414, 100, 461, 98, 470, 122], ['L', 466, 277], ['C', 463, 305, 417, 310, 408, 282], ['Z']],
  [['M', 492, 126], ['C', 491, 105, 514, 98, 536, 102], ['L', 591, 108], ['C', 672, 114, 681, 220, 608, 237], ['L', 559, 239], ['L', 557, 279], ['C', 555, 310, 505, 310, 493, 285], ['Z']]
];

const BLOCK_LETTERS = [
  [['M', 125, 108], ['L', 208, 108], ['C', 270, 108, 281, 158, 250, 188], ['C', 289, 207, 284, 292, 217, 292], ['L', 125, 292], ['Z']],
  [['M', 265, 108], ['L', 329, 108], ['L', 329, 237], ['L', 401, 237], ['L', 401, 292], ['L', 265, 292], ['Z']],
  [['M', 414, 108], ['L', 475, 108], ['L', 475, 292], ['L', 414, 292], ['Z']],
  [['M', 492, 108], ['L', 574, 108], ['C', 651, 108, 660, 231, 579, 231], ['L', 554, 231], ['L', 554, 292], ['L', 492, 292], ['Z']]
];

function motifFor(value) {
  const text = String(value || '').toLowerCase();
  if (/\bdeep[_ -]?orbit\b/.test(text)) return 'deep_orbit';
  if (/\b(cats?|binx|chip|kitten|kitty|feline)\b/.test(text)) return 'cat';
  if (/\b(boombox|radio|music|speaker)\b/.test(text)) return 'boombox';
  if (/\b(radar|signal|beacon|sonar)\b/.test(text)) return 'radar';
  if (/\b(saucer|ufo|spaceship)\b/.test(text)) return 'saucer';
  if (/\b(lightning|thunder|bolt)\b/.test(text)) return 'lightning';
  if (/\b(crystal|gem|diamond)\b/.test(text)) return 'crystal';
  if (/\b(star|stars|stellar)\b/.test(text)) return 'star';
  if (/\b(crown|royal|king)\b/.test(text)) return 'crown';
  if (/\b(eye|eyes|eyeball)\b/.test(text)) return 'eye';
  if (/\b(skateboard|skateboarding|skater|skate)\b/.test(text)) return 'skateboard';
  if (/\b(planet|space|orbit|saturn|cosmic)\b/.test(text)) return 'planet';
  if (/\b(research|science|scientist|lab|flask|experiment|biology)\b/.test(text)) return 'research';
  if (/\b(alien|blip|extraterrestrial|martian)\b/.test(text)) return 'alien';
  return null;
}

function tierFor(level) {
  if (typeof level === 'number') return level >= 2 ? 2 : level >= 1 ? 1 : 0;
  const name = String(level || '').toLowerCase();
  return name === 'king' ? 2 : name === 'bomber' ? 1 : 0;
}

const GLYPHS = {
  A:['01110','10001','10001','11111','10001','10001','10001'],B:['11110','10001','10001','11110','10001','10001','11110'],
  C:['01111','10000','10000','10000','10000','10000','01111'],D:['11110','10001','10001','10001','10001','10001','11110'],
  E:['11111','10000','10000','11110','10000','10000','11111'],F:['11111','10000','10000','11110','10000','10000','10000'],
  G:['01111','10000','10000','10111','10001','10001','01111'],H:['10001','10001','10001','11111','10001','10001','10001'],
  I:['11111','00100','00100','00100','00100','00100','11111'],J:['00111','00010','00010','00010','10010','10010','01100'],
  K:['10001','10010','10100','11000','10100','10010','10001'],L:['10000','10000','10000','10000','10000','10000','11111'],
  M:['10001','11011','10101','10101','10001','10001','10001'],N:['10001','11001','10101','10011','10001','10001','10001'],
  O:['01110','10001','10001','10001','10001','10001','01110'],P:['11110','10001','10001','11110','10000','10000','10000'],
  Q:['01110','10001','10001','10001','10101','10010','01101'],R:['11110','10001','10001','11110','10100','10010','10001'],
  S:['01111','10000','10000','01110','00001','00001','11110'],T:['11111','00100','00100','00100','00100','00100','00100'],
  U:['10001','10001','10001','10001','10001','10001','01110'],V:['10001','10001','10001','10001','10001','01010','00100'],
  W:['10001','10001','10001','10101','10101','10101','01010'],X:['10001','10001','01010','00100','01010','10001','10001'],
  Y:['10001','10001','01010','00100','00100','00100','00100'],Z:['11111','00001','00010','00100','01000','10000','11111']
};
function conceptGlyphs(word,style) {
  const cellWidth=Math.min(24,680/(word.length*5+(word.length-1)*.7)),cellHeight=27;
  const gap=cellWidth*.7,total=word.length*5*cellWidth+(word.length-1)*gap;
  const startX=40+(700-total)/2,startY=106,commandsByLetter=[];
  for(let letterIndex=0;letterIndex<word.length;letterIndex++){
    const glyph=GLYPHS[word[letterIndex]],commands=[];
    for(let row=0;row<7;row++)for(let column=0;column<5;column++){
      if(glyph[row][column]!=='1')continue;
      const shear=style==='wildstyle'?row*cellWidth*.13:style==='blockbuster'?row*cellWidth*.045:0;
      const x=startX+letterIndex*(5*cellWidth+gap)+column*cellWidth+shear;
      const y=startY+row*cellHeight,width=cellWidth*.88,height=cellHeight*.76;
      const radius=style==='bubble'?Math.min(width,height)*.32:0;
      commands.push(['M',x+radius,y],['L',x+width-radius,y]);
      if(radius)commands.push(['Q',x+width,y,x+width,y+radius]);else commands.push(['L',x+width,y]);
      commands.push(['L',x+width,y+height-radius]);
      if(radius)commands.push(['Q',x+width,y+height,x+width-radius,y+height]);else commands.push(['L',x+width,y+height]);
      commands.push(['L',x+radius,y+height]);
      if(radius)commands.push(['Q',x,y+height,x,y+height-radius]);else commands.push(['L',x,y+height]);
      commands.push(['L',x,y+radius]);
      if(radius)commands.push(['Q',x,y,x+radius,y]);
      commands.push(['Z']);
    }
    commandsByLetter.push(commands);
  }
  return commandsByLetter;
}

function translated(commands, x, y, scale = 1) {
  return commands.map(([op, ...values]) => [op, ...values.map((v, i) => v * scale + (i % 2 ? y : x))]);
}

/**
 * Create independently drawable, JSON-serializable marks.
 * Topic takes precedence over learned motifs. learnedMotif is the canonical
 * motif actually used (alien is the fallback).
 */
export function generateAlienPiece({ level = 'Toy', topic = '', motifs = [], style, motif,
  palette: requestedPalette, mood = '', vibe = '', wonder = 0, canTier = 'matte',
  clean = false, artConcept, random = Math.random } = {}) {
  const rankTier=tierFor(level);
  if(artConcept&&(!artConcept||!['bubble','blockbuster','wildstyle'].includes(artConcept.style)||
    !/^(ORBIT|STRAY|BLIP|VOID|NEBULA|MEOW|COSMIC|DRIFT)$/.test(artConcept.word)||
    !Array.isArray(artConcept.palette)||artConcept.palette.length<2||artConcept.palette.length>4||
    artConcept.palette.some(color=>typeof color!=='string'||!/^#[\da-f]{6}$/i.test(color))||
    !['ufo','cats','boombox','skate','cosmic','deep_orbit'].includes(artConcept.motif)||
    artConcept.motifs!==undefined&&(!Array.isArray(artConcept.motifs)||artConcept.motifs.length<2||
      artConcept.motifs.length>3||
      artConcept.motifs.some(value=>!['ufo','cats','boombox','skate','cosmic','deep_orbit'].includes(value)))||
    !Number.isInteger(artConcept.complexity)||artConcept.complexity<1||artConcept.complexity>3||
    typeof artConcept.glowAccent!=='boolean'||typeof artConcept.inspirationNote!=='string')) {
    throw new TypeError('Invalid graffiti art concept');
  }
  const tier=artConcept?Math.min(rankTier,artConcept.complexity-1):rankTier;
  const selectedStyle = artConcept?.style ?? style ?? ['bubble', 'blockbuster', 'wildstyle'][tier];
  if(artConcept){
    motif=artConcept.motif;
    requestedPalette=artConcept.palette;
    canTier=artConcept.glowAccent?'cosmic':canTier;
  }
  if (!['bubble', 'blockbuster', 'wildstyle'].includes(selectedStyle)) throw new TypeError('Unknown graffiti style');
  if (motif !== undefined && !motifFor(motif)) throw new TypeError('Unknown graffiti motif');
  if (requestedPalette !== undefined && (!Array.isArray(requestedPalette) || requestedPalette.length < 2 ||
    requestedPalette.length > 4 || requestedPalette.some(color => typeof color !== 'string' || !/^#[\da-f]{6}$/i.test(color)))) {
    throw new TypeError('Graffiti palette must contain two to four hex colors');
  }
  const rand = () => {
    const n = Number(random());
    return Number.isFinite(n) ? Math.min(0.999999, Math.max(0, n)) : 0;
  };
  const available = (Array.isArray(motifs) ? motifs : [motifs]).map(motifFor).filter(Boolean);
  const discoveries = tier === 0 ? ['alien', 'radar', 'planet'] :
    ['alien', 'radar', 'planet', 'saucer', 'cat', 'star', 'skateboard'];
  const choices = [...new Set([...available, ...discoveries])];
  const learnedMotif = motifFor(motif) || motifFor(topic) || choices[Math.floor(rand() * choices.length)];
  const moodText = `${mood} ${vibe}`.toLowerCase();
  const chosenPalette = requestedPalette || (/\b(cozy|cosy|warm)\b/.test(moodText) ? COZY_PALETTE :
    wonder >= 70 || /\b(cosmic|wonder)\b/.test(moodText) ? COSMIC_PALETTE :
      PALETTES[Math.floor(rand() * PALETTES.length)]);
  const palette = Array.from({length: 4}, (_, i) => chosenPalette[i % chosenPalette.length]);
  const word=artConcept?.word||'BLIP';
  const chosenGlyphs=artConcept?conceptGlyphs(word,selectedStyle):null;
  const glowAccent=artConcept?artConcept.glowAccent:canTier==='cosmic';
  clean = clean || canTier === 'pro' || canTier === 'cosmic';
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
  const dot = (role, x, y, radius, fill, options = {}) => {
    strokes.push({ type: 'dot', role, x, y, radius, fill: tier === 0 ? '#18243d' : fill, tip: { x, y }, ...options });
  };
  const ink = '#18243d';
  const line = (role, commands, color = ink, width = 5) =>
    path(role, commands, { stroke: tier === 0 ? ink : color, width });
  const shape = (role, commands, fill, width = 5) =>
    path(role, commands, { fill: tier === 0 ? palette[0] : fill, stroke: ink, width });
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
  const letters = (selectedStyle === 'bubble' ? LETTERS : BLOCK_LETTERS).map(commands =>
    selectedStyle === 'wildstyle'
      ? commands.map(([op, ...values]) => [op, ...values.map((value, i) =>
        i % 2 === 0 ? value + (305 - values[i + 1]) * .18 : value)])
      : commands);

  const cloudCount = [2, 4, 5][tier];
  for (let i = 0; i < cloudCount; i++) {
    const x = 170 + i * (470 / Math.max(1, cloudCount - 1)), y = 185 + (rand() - .5) * 80;
    const radius = 120 + rand() * 45, color = palette[tier ? i % 3 : 0];
    strokes.push({type: 'dot', role: 'cloud', x, y, radius, tip: {x, y}, opacity: .3,
      fill: {type: 'radial', x0: x, y0: y, r0: 0, x1: x, y1: y, r1: radius,
        stops: [[0, color], [1, 'transparent']]}});
  }
  for (let i = 0; i < [1, 3, 5][tier]; i++) {
    const x = 95 + i * 145 + rand() * 35, y = i % 2 ? 80 + rand() * 20 : 320 + rand() * 20;
    const r = 8 + rand() * 8;
    path('splatter', [['M', x - r, y], ['Q', x - r * 1.4, y - r, x, y - r * .55],
      ['Q', x + r * .8, y - r * 1.5, x + r, y], ['Q', x + r * 1.4, y + r, x, y + r * .6],
      ['Q', x - r * .8, y + r * 1.4, x - r, y], ['Z']], {fill: tier ? palette[i % 3] : ink});
  }
  const sprayCount = Math.round([18, 34, 54][tier] * (clean ? .5 : 1));
  for (let i = 0; i < sprayCount; i++) {
    dot('spray', 75 + rand() * 685, 78 + rand() * 270, 1 + rand() * (tier + 2), tier ? palette[i % 3] : ink);
  }
  for (let i = 0; i < [4, 8, 12][tier]; i++) {
    const x = 95 + rand() * 600, y = 95 + rand() * 230, radius = 5 + rand() * 12;
    const color = tier ? palette[i % 3] : ink;
    strokes.push({type: 'dot', role: 'nozzle', x, y, radius, tip: {x, y}, opacity: .35,
      fill: {type: 'radial', x0: x, y0: y, r0: 0, x1: x, y1: y, r1: radius,
        stops: [[0, color], [1, 'transparent']]}});
  }
  const drawingLetters=chosenGlyphs||letters;
  if (tier || glowAccent) {
    for (const letter of drawingLetters) path('forcefield', letter, {
      stroke: tier ? palette[1] : palette[0], width: tier === 2 ? 30 : tier === 1 ? 22 : 14
    });
  }
  if (tier > 0) {
    const layers = tier === 2 ? [[24, 24, '#211c49'], [16, 16, '#42346d'], [8, 8, '#72558e']] : [[12, 14, '#372b63']];
    for (const [x, y, color] of layers) {
      for (const letter of drawingLetters) path('shadow', translated(letter, x, y), { fill: color });
    }
  }
  if(chosenGlyphs){
    chosenGlyphs.forEach((glyph,i)=>{
      path('letter-fill',glyph,{fill:gradient(palette[i%palette.length],palette[(i+1)%palette.length],tier===2),letterIndex:i});
      path('letter-outline',glyph,{stroke:ink,width:tier===0?6:9,letterIndex:i});
    });
  }else{
    letters.forEach((letter, i) => {
      const drawn = tier === 0 ? wobble(letter) : letter;
      path('letter-fill', drawn, { fill: tier ? gradient(palette[i], palette[(i + 1) % palette.length], tier === 2) : palette[0], letterIndex: i });
      outline(drawn, ink, tier === 0 ? 5 : 8, i);
    });
  }

  // Counters give the bubble letters their characteristic openings.
  for (const commands of (chosenGlyphs?[]:[
    [['M', 166, 142], ['C', 205, 137, 228, 143, 225, 160], ['C', 223, 175, 198, 177, 164, 174], ['Z']],
    [['M', 163, 210], ['C', 210, 204, 235, 207, 234, 229], ['C', 233, 245, 208, 253, 162, 252], ['Z']],
    [['M', 555, 142], ['C', 601, 137, 619, 155, 615, 174], ['C', 612, 192, 589, 199, 555, 195], ['Z']]
  ])) {
    if (tier === 0) line('letter-detail', wobble(commands), ink, 3);
    else shape('letter-detail', commands, ink, 2);
  }

  if (tier === 0) {
    for (const [x, length] of [[169, 57], [222, 42], [322, 63], [446, 48], [529, 54]]) {
      line('drip', [['M', x, 289], ['C', x - 3, 306, x + 3, 289 + length, x, 289 + length]], ink, 6);
      dot('drip', x, 289 + length, 4, ink);
    }
  } else {
    for (const x of [173, 327, 440, 523, 596]) {
      line('highlight', [['M', x, 131], ['C', x - 12, 142, x - 12, 156, x - 10, 168]], '#faffeb', 5);
    }
    const drips = tier === 2 ? [[359, 294, 20], [515, 292, 23]] :
      [[190, 294, 35], [359, 294, 28], [515, 292, 41], [608, 237, 25]];
    for (const [x, y, length] of drips) {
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
  if (selectedStyle === 'wildstyle') {
    shape('wildstyle-bar', [['M', 285, 200], ['L', 359, 178], ['L', 341, 204], ['L', 270, 226], ['Z']], palette[2], 4);
    shape('wildstyle-arrow', [['M', 581, 114], ['L', 649, 75], ['L', 635, 102], ['L', 674, 100], ['L', 622, 148], ['Z']], palette[1], 4);
  }

  function addMotif(kind, x, y, scale = 1, catColor = '#fcafcf') {
    const doodle = (commands, fill = null, width = 5) => {
      const options = { stroke: ink, width: width * scale };
      if (fill && (tier > 0 || artConcept)) options.fill = artConcept ? palette[1] : fill;
      path('motif-' + kind, translated(commands, x, y, scale), options);
    };
    const motifDot = (dx, dy, radius, fill) => dot('motif-' + kind, x + dx * scale, y + dy * scale,
      radius * scale,artConcept?palette[2]:fill);
    if (kind === 'alien') {
      doodle([['M', 22, 38], ['C', 7, -7, 126, -7, 112, 38], ['C', 103, 70, 81, 92, 67, 94], ['C', 49, 91, 29, 68, 22, 38], ['Z']], '#a8ffcb');
      doodle([['M', 35, 38], ['Q', 50, 29, 58, 52], ['Q', 43, 58, 35, 38], ['Z']], ink);
      doodle([['M', 99, 38], ['Q', 84, 29, 76, 52], ['Q', 91, 58, 99, 38], ['Z']], ink);
      doodle([['M', 54, 72], ['Q', 67, 79, 80, 72]]);
      doodle([['M', 44, 8], ['L', 35, -11], ['M', 91, 8], ['L', 100, -11]]);
    } else if (kind === 'radar') {
      doodle([['M', 68, 0], ['C', 30, 0, 0, 30, 0, 68], ['C', 0, 106, 30, 136, 68, 136], ['C', 106, 136, 136, 106, 136, 68], ['C', 136, 30, 106, 0, 68, 0], ['Z']], '#a8ffcb');
      doodle([['M', 68, 12], ['L', 68, 124], ['M', 12, 68], ['L', 124, 68], ['M', 68, 68], ['L', 112, 24]]);
      doodle([['M', 40, 68], ['C', 40, 31, 96, 31, 96, 68], ['C', 96, 105, 40, 105, 40, 68], ['Z']], null, 3);
      motifDot(97, 45, 5, '#fc77b6');
    } else if (kind === 'planet') {
      doodle([['M', 28, 63], ['C', 28, 9, 110, 9, 110, 63], ['C', 110, 117, 28, 117, 28, 63], ['Z']], '#ffbc68');
      doodle([['M', 13, 81], ['C', -5, 95, 12, 102, 43, 94], ['C', 88, 82, 131, 56, 125, 45], ['C', 123, 41, 118, 41, 109, 43]]);
      doodle([['M', 39, 38], ['Q', 54, 30, 67, 36]], null, 3);
      doodle([['M', 61, 72], ['Q', 75, 66, 88, 68]], null, 3);
    } else if (kind === 'saucer') {
      doodle([['M', 48, 77], ['L', 28, 132], ['L', 108, 132], ['L', 88, 77], ['Z']], '#b5ff8b', 2);
      doodle([['M', 34, 52], ['C', 36, 8, 100, 8, 102, 52], ['Z']], '#a8ffcb');
      doodle([['M', 2, 60], ['C', 2, 36, 134, 36, 134, 60], ['C', 134, 89, 2, 89, 2, 60], ['Z']], '#bba5ff');
      doodle([['M', 21, 64], ['Q', 68, 78, 115, 64]], null, 3);
      for (const px of [36, 68, 100]) motifDot(px, 61, 4, '#fff4af');
      doodle([['M', 48, 86], ['L', 28, 118], ['M', 88, 86], ['L', 108, 118]], null, 3);
    } else if (kind === 'lightning') {
      doodle([['M', 74, 0], ['L', 25, 68], ['L', 61, 64], ['L', 48, 125], ['L', 112, 47], ['L', 76, 51], ['Z']], '#ffdb72');
      doodle([['M', 15, 15], ['L', 3, 5], ['M', 108, 5], ['L', 120, -5]], null, 3);
      doodle([['M', 13, 97], ['L', 2, 104], ['M', 115, 97], ['L', 129, 106]], null, 3);
    } else if (kind === 'crystal') {
      doodle([['M', 22, 38], ['L', 48, 0], ['L', 90, 0], ['L', 116, 38], ['L', 69, 119], ['Z']], '#a8e8ff');
      doodle([['M', 22, 38], ['L', 116, 38], ['M', 48, 0], ['L', 53, 38], ['L', 69, 119], ['L', 85, 38], ['L', 90, 0]]);
      doodle([['M', 4, 17], ['L', 4, 1], ['M', -4, 9], ['L', 12, 9]], null, 3);
    } else if (kind === 'star') {
      doodle([['M', 68, 0], ['L', 83, 39], ['L', 125, 42], ['L', 93, 69], ['L', 104, 110], ['L', 68, 87], ['L', 32, 110], ['L', 43, 69], ['L', 11, 42], ['L', 53, 39], ['Z']], '#ffdb72');
      doodle([['M', 58, 52], ['L', 60, 53], ['M', 77, 52], ['L', 79, 53]]);
      doodle([['M', 58, 68], ['Q', 68, 77, 78, 68]], null, 3);
    } else if (kind === 'deep_orbit') {
      doodle([['M', 68, 8], ['C', 30, 8, 8, 30, 8, 68], ['C', 8, 106, 30, 128, 68, 128],
        ['C', 106, 128, 128, 106, 128, 68], ['C', 128, 30, 106, 8, 68, 8], ['Z']], '#bba5ff');
      doodle([['M', 12, 72], ['C', 36, 44, 94, 44, 124, 66], ['C', 96, 93, 42, 97, 12, 72]], null, 4);
      motifDot(68, 68, 13, '#8deaff');
      for (const [px,py] of [[37,31],[100,39],[37,103],[99,100]]) motifDot(px,py,3,'#fff4af');
    } else if (kind === 'crown') {
      doodle([['M', 12, 27], ['L', 42, 48], ['L', 68, 7], ['L', 94, 48], ['L', 124, 27], ['L', 113, 96], ['L', 23, 96], ['Z']], '#ffdb72');
      doodle([['M', 25, 78], ['L', 111, 78]], null, 3);
      for (const px of [44, 68, 92]) motifDot(px, 67, 4, '#fc77b6');
    } else if (kind === 'eye') {
      doodle([['M', 4, 62], ['C', 32, 8, 104, 8, 132, 62], ['C', 104, 116, 32, 116, 4, 62], ['Z']], '#f8fff2');
      doodle([['M', 68, 30], ['C', 26, 30, 26, 94, 68, 94], ['C', 110, 94, 110, 30, 68, 30], ['Z']], '#75cfff');
      motifDot(68, 62, 13, ink);
      motifDot(73, 57, 4, '#ffffff');
      doodle([['M', 26, 28], ['L', 17, 15], ['M', 68, 19], ['L', 68, 4], ['M', 110, 28], ['L', 119, 15]], null, 3);
    } else if (kind === 'skateboard') {
      doodle([['M', 4, 39], ['Q', 8, 57, 28, 58], ['L', 108, 58], ['Q', 128, 57, 132, 39], ['Q', 119, 46, 108, 46], ['L', 28, 46], ['Q', 17, 46, 4, 39], ['Z']], '#fc77b6');
      doodle([['M', 35, 59], ['L', 35, 72], ['L', 49, 72], ['M', 87, 59], ['L', 87, 72], ['L', 101, 72]]);
      for (const px of [42, 94]) motifDot(px, 78, 7, ink);
      doodle([['M', 45, 37], ['L', 72, 22], ['L', 63, 38], ['L', 91, 24]], null, 3);
    } else if (kind === 'cat') {
      doodle([['M', 17, 35], ['L', 14, 0], ['L', 43, 16], ['Q', 68, 8, 92, 16], ['L', 121, 0], ['L', 118, 36], ['C', 128, 99, 8, 99, 17, 35], ['Z']], catColor);
      doodle([['M', 32, 45], ['C', 32, 28, 57, 28, 57, 45], ['C', 57, 62, 32, 62, 32, 45], ['Z'],
        ['M', 79, 45], ['C', 79, 28, 104, 28, 104, 45], ['C', 104, 62, 79, 62, 79, 45], ['Z'],
        ['M', 62, 62], ['L', 68, 67], ['L', 74, 62], ['M', 68, 67], ['Q', 68, 79, 56, 73],
        ['M', 68, 67], ['Q', 68, 79, 80, 73]], catColor === '#37334c' ? '#fff1aa' : null);
      doodle([['M', 27, 60], ['L', 3, 55], ['M', 27, 69], ['L', 2, 72], ['M', 108, 60], ['L', 132, 55], ['M', 108, 69], ['L', 133, 72]], null, 3);
    } else if (kind === 'boombox') {
      doodle([['M', 10, 28], ['L', 126, 28], ['L', 126, 100], ['L', 10, 100], ['Z']], '#75cfff');
      doodle([['M', 30, 45], ['C', 6, 45, 6, 84, 30, 84], ['C', 54, 84, 54, 45, 30, 45], ['Z'],
        ['M', 106, 45], ['C', 82, 45, 82, 84, 106, 84], ['C', 130, 84, 130, 45, 106, 45], ['Z']], '#42346d');
      doodle([['M', 54, 50], ['L', 82, 50], ['L', 82, 78], ['L', 54, 78], ['Z'],
        ['M', 31, 28], ['L', 39, 12], ['L', 97, 12], ['L', 105, 28]], '#ffbc68');
    } else {
      doodle([['M', 49, 0], ['L', 87, 0], ['M', 57, 0], ['L', 57, 38], ['L', 25, 100], ['Q', 20, 112, 35, 112], ['L', 101, 112], ['Q', 116, 112, 111, 100], ['L', 79, 38], ['L', 79, 0]], '#a8ffcb');
      doodle([['M', 39, 76], ['Q', 54, 67, 68, 76], ['Q', 82, 85, 97, 76]]);
      motifDot(64, 56, 4, '#fc77b6');
      motifDot(78, 43, 3, '#fc77b6');
    }
  }
  if(artConcept&&/\b(pixel|retro|arcade)\b/i.test(artConcept.inspirationNote)){
    const cells=[[0,4],[1,3],[2,3],[3,2],[4,2],[5,1],[6,1],[7,0],[8,0],[9,1]];
    cells.forEach(([column,row],index)=>{
      const x=680+column*8,y=80+row*8,size=6;
      path('retro-pixel',[['M',x,y],['L',x+size,y],['L',x+size,y+size],
        ['L',x,y+size],['Z']],{fill:palette[index%palette.length],opacity:.86});
    });
  }
  if(artConcept?.motifs?.length){
    const positions=[[760,26,.45],[850,145,.45],[760,263,.45]];
    artConcept.motifs.forEach((value,index)=>{
      const kind=CONCEPT_MOTIF_GLYPHS[value];
      const [x,y,scale]=positions[index];
      addMotif(kind,x,y,scale,index%2?'#f4aa6e':'#37334c');
    });
  }else if (tier === 2&&!artConcept) {
    addMotif('alien', 740, 112, .63);
    addMotif('cat', 850, 112, .63, '#37334c');
    addMotif('cat', 740, 235, .63, '#f4aa6e');
    addMotif('saucer', 850, 235, .63);
    if (!['alien', 'cat', 'saucer'].includes(learnedMotif)) addMotif(learnedMotif, 795, 24, .52);
  } else {
    addMotif(learnedMotif, 750, 123,.95,palette[1]);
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
  return { strokes, learnedMotif, style: selectedStyle, word,
    palette:artConcept?requestedPalette.slice():tier === 0 ? [palette[0], ink] : palette,
    glowAccent,complexity:tier+1 };
}

export function captureSharedGraffiti(canvas) {
  const image = canvas.toDataURL('image/webp', 0.8);
  if (!image.startsWith('data:image/webp;')) throw new Error('WebP canvas encoding is unavailable');
  return image;
}

export function captureVisionJpeg(canvas,region=null,createCanvas=()=>document.createElement('canvas')){
  if(!canvas||!Number.isFinite(canvas.width)||!Number.isFinite(canvas.height)||canvas.width<=0||canvas.height<=0)
    throw new TypeError('A drawable vision source is required');
  const bounds=region||{x:0,y:0,width:canvas.width,height:canvas.height};
  if(![bounds.x,bounds.y,bounds.width,bounds.height].every(Number.isFinite)||
    bounds.x<0||bounds.y<0||bounds.width<=0||bounds.height<=0||
    bounds.x+bounds.width>canvas.width||bounds.y+bounds.height>canvas.height)
    throw new TypeError('Invalid vision image bounds');
  const scale=Math.min(512/bounds.width,512/bounds.height);
  const image=createCanvas();
  image.width=Math.max(1,Math.round(bounds.width*scale));
  image.height=Math.max(1,Math.round(bounds.height*scale));
  const context=image.getContext('2d');
  if(!context)throw new Error('Vision image canvas is unavailable');
  context.fillStyle='#eee9dc';context.fillRect(0,0,image.width,image.height);
  context.drawImage(canvas,bounds.x,bounds.y,bounds.width,bounds.height,0,0,image.width,image.height);
  const data=image.toDataURL('image/jpeg',.78);
  if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data)||data.length>1000000)
    throw new Error('Vision JPEG encoding failed');
  return data;
}

export function captureZineMural(canvas,region=null,createCanvas=()=>document.createElement('canvas')){
  if(!canvas)throw new TypeError('A mural canvas is required');
  const thumbnail=createCanvas();thumbnail.width=96;thumbnail.height=48;
  const context=thumbnail.getContext('2d',{willReadFrequently:true});
  if(!context)throw new Error('Zine mural canvas is unavailable');
  context.fillStyle='#eee8c8';context.fillRect(0,0,96,48);
  if(region){
    if(![region.x,region.y,region.width,region.height].every(Number.isFinite)||
      region.width<=0||region.height<=0)throw new TypeError('Invalid zine mural bounds');
    context.drawImage(canvas,region.x,region.y,region.width,region.height,0,0,96,48);
  }else context.drawImage(canvas,0,0,96,48);
  const pixels=context.getImageData(0,0,96,48);
  const palette=[[19,28,37],[59,86,86],[135,180,158],[238,232,200]];
  for(let i=0;i<pixels.data.length;i+=4){
    const level=Math.min(3,Math.floor((pixels.data[i]*.299+pixels.data[i+1]*.587+
      pixels.data[i+2]*.114)/64));
    pixels.data[i]=palette[level][0];pixels.data[i+1]=palette[level][1];pixels.data[i+2]=palette[level][2];
    pixels.data[i+3]=255;
  }
  context.putImageData(pixels,0,0);
  const data=thumbnail.toDataURL('image/png');
  if(!data.startsWith('data:image/png;base64,')||data.length>12000)throw new Error('Zine mural thumbnail is too large');
  return data;
}

/** Paint one mark without altering the caller's canvas state or transform. */
export function drawBlipStroke(ctx, stroke) {
  ctx.save();
  try {
    if (stroke.opacity !== undefined) ctx.globalAlpha *= stroke.opacity;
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
      if (typeof stroke.fill === 'object') {
        const { type, x0, y0, x1, y1, stops } = stroke.fill;
        const gradient = type === 'linear' ? ctx.createLinearGradient(x0, y0, x1, y1) :
          type === 'radial' ? ctx.createRadialGradient(x0, y0, stroke.fill.r0, x1, y1, stroke.fill.r1) : null;
        if (!gradient) throw new TypeError('Unknown BLIP gradient type');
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
