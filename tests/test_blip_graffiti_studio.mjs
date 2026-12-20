import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Import as an ES module even when the host project has no package.json.
const source = await readFile(new URL('../src/blip-graffiti-studio.js', import.meta.url), 'utf8');
const { generateAlienPiece, drawBlipStroke, BLIP_GRAFFITI_SURFACE_IDS,
  normalizeGeminiGraffitiDirective,createDirectedGraffitiArtConcept,isGarageBayDoorHit,
  GARAGE_GRAFFITI_PANEL_IDS,isGarageGraffitiPanelId,garageBayDoorId,createGarageCoOpRegion,
  createCoOpSprayPalette,validGarageCoOpState } = await import(
  `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
);

test('garage graffiti has six independently addressed panel canvases',()=>{
  assert.deepEqual(GARAGE_GRAFFITI_PANEL_IDS,[
    'garage-door-2','garage-door-3','garage-door-4',
    'garage-left-side','garage-right-side','garage-back-wall'
  ]);
  assert.ok(GARAGE_GRAFFITI_PANEL_IDS.every(id=>BLIP_GRAFFITI_SURFACE_IDS.includes(id)));
  assert.ok(GARAGE_GRAFFITI_PANEL_IDS.every(isGarageGraffitiPanelId));
  assert.equal(isGarageGraffitiPanelId('garage'),false);
  assert.equal(new Set(BLIP_GRAFFITI_SURFACE_IDS).size,BLIP_GRAFFITI_SURFACE_IDS.length);
});

test('garage bay hit classification and adjacent co-op painting regions stay within one bay',()=>{
  const bounds={min:{x:0,y:0,z:0},max:{x:10,y:4,z:3}};
  assert.equal(isGarageBayDoorHit({normal:{x:0,y:0,z:-1},point:{x:5,y:2,z:0},bounds}),true);
  assert.equal(isGarageBayDoorHit({normal:{x:0,y:1,z:0},point:{x:5,y:3,z:0},bounds}),false);
  assert.equal(isGarageBayDoorHit({normal:{x:1,y:0,z:0},point:{x:5,y:2,z:0},bounds}),false);
  assert.equal(isGarageBayDoorHit({normal:{x:0,y:0,z:-1},point:{x:5,y:.1,z:0},bounds}),false);
  assert.equal(garageBayDoorId('garages.001',{x:220}), 'garages.001:bay-2');
  const region=createGarageCoOpRegion({x:100,y:250},{doorIndex:0});
  assert.equal(region.blipHalf,'right');
  assert.ok(region.center.x>102.4&&region.center.x<204.8);
  assert.ok(region.center.y>=region.height/2&&region.center.y<=512-region.height/2);
  assert.equal(createGarageCoOpRegion({x:180,y:250},{doorIndex:0}).blipHalf,'left');
  assert.throws(()=>garageBayDoorId('arcade',{x:1}),/Invalid garage bay/);
  const panelRegion=createGarageCoOpRegion({x:450,y:200},{width:512,height:512});
  assert.equal(panelRegion.blipHalf,'left');
  assert.ok(panelRegion.center.x<256);
  assert.ok(panelRegion.width<256);
});

test('co-op palette keeps the active spray color and validates persisted completion IDs',()=>{
  const palette=createCoOpSprayPalette('#12a4ef');
  assert.equal(palette[0],'#12a4ef');
  assert.equal(new Set(palette).size,3);
  assert.throws(()=>createCoOpSprayPalette('red'),/Invalid co-op spray/);
  assert.equal(validGarageCoOpState({version:1,completedDoors:[{id:'garages.001:bay-3',at:10}]}),true);
  assert.equal(validGarageCoOpState({version:1,completedDoors:[{id:'garage-back-wall',at:10}]}),true);
  assert.equal(validGarageCoOpState({version:1,completedDoors:[{id:'garage-roof',at:10}]}),false);
  assert.equal(validGarageCoOpState({version:1,completedDoors:[
    {id:'garages.001:bay-3',at:10},{id:'garages.001:bay-3',at:11}
  ]}),false);
});

test('Gemini graffiti directions are normalized into a valid art concept',()=>{
  const directive=normalizeGeminiGraffitiDirective({
    wallId:'east',concept:' Moonlit cats ',palette:['#AABBCC','#112233']
  });
  const art=createDirectedGraffitiArtConcept(directive,{
    style:'bubble',word:'ORBIT',complexity:2,glowAccent:false
  });
  assert.equal(art.motif,'cats');
  assert.deepEqual(art.palette,['#aabbcc','#112233']);
  assert.equal(art.inspirationNote,'Moonlit cats');
  assert.throws(()=>normalizeGeminiGraffitiDirective({
    wallId:'roof',concept:'A moon',palette:['#112233','#445566']
  }),/Invalid Gemini graffiti/);
});

function randomSeed(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function context() {
  const calls = [];
  let depth = 0;
  const ctx = new Proxy({globalAlpha: 1}, {
    get(target, property) {
      if (property === 'calls') return calls;
      if (property === 'depth') return depth;
      if (property === 'fillText' || property === 'strokeText' || property === 'setTransform' || property === 'resetTransform') {
        return () => { throw new Error(`Unexpected ${property}`); };
      }
      if (property === 'createLinearGradient' || property === 'createRadialGradient') return (...args) => {
        calls.push([property, ...args]);
        return { addColorStop: (...stop) => calls.push(['addColorStop', ...stop]) };
      };
      if (!(property in target)) {
        target[property] = (...args) => {
          calls.push([property, ...args]);
          if (property === 'save') depth++;
          if (property === 'restore') depth--;
        };
      }
      return target[property];
    }
  });
  return ctx;
}

test('seeded pieces are deterministic, serializable, and contain drawable incremental marks', () => {
  const make = seed => generateAlienPiece({ level: 'Bomber', topic: 'alien', random: randomSeed(seed) });
  const piece = make(42);
  assert.deepEqual(piece, make(42));
  assert.notDeepEqual(piece, make(43));
  assert.deepEqual(JSON.parse(JSON.stringify(piece)), piece);
  assert.ok(piece.strokes.length > 40);
  assert.ok(piece.strokes.every(s => Number.isFinite(s.tip.x) && Number.isFinite(s.tip.y)));
  assert.ok(piece.strokes.some(s => s.type === 'dot'));
  assert.ok(piece.strokes.some(s => s.commands?.some(command => command[0] === 'C')));

  const ctx = context();
  for (const stroke of JSON.parse(JSON.stringify(piece.strokes))) drawBlipStroke(ctx, stroke);
  assert.equal(ctx.depth, 0);
  assert.equal(ctx.calls.filter(([name]) => name === 'save').length, piece.strokes.length);
  assert.equal(ctx.calls.filter(([name]) => name === 'restore').length, piece.strokes.length);
  assert.ok(ctx.calls.some(([name]) => name === 'fill'));
  assert.ok(ctx.calls.some(([name]) => name === 'stroke'));
  const replay = context();
  for (const stroke of make(42).strokes) drawBlipStroke(replay, stroke);
  assert.deepEqual(ctx.calls, replay.calls);
});

test('clean can setting reduces overspray while retaining the main piece', () => {
  const normal=generateAlienPiece({level:'Bomber',random:randomSeed(9)});
  const clean=generateAlienPiece({level:'Bomber',clean:true,random:randomSeed(9)});
  assert.ok(clean.strokes.filter(stroke=>stroke.role==='spray').length<normal.strokes.filter(stroke=>stroke.role==='spray').length);
  assert.equal(clean.strokes.filter(stroke=>stroke.role==='letter-fill').length,4);
});

test('arcade-inspired graffiti includes a pixel trail around the UFO motif',()=>{
  const art=createDirectedGraffitiArtConcept({
    wallId:'east',concept:'pixel UFO from a retro arcade game',palette:['#aabbcc','#112233']
  },{style:'bubble',word:'ORBIT',complexity:2,glowAccent:false});
  const piece=generateAlienPiece({level:'Bomber',artConcept:art,random:randomSeed(21)});
  assert.equal(piece.strokes.filter(stroke=>stroke.role==='retro-pixel').length,10);
  assert.ok(piece.strokes.filter(stroke=>stroke.role==='retro-pixel')
    .every(stroke=>stroke.commands.length===5&&stroke.fill));
});

test('Toy, Bomber and King have progressively richer, distinct marks', () => {
  const pieces = ['Toy', 'Bomber', 'King'].map(level =>
    generateAlienPiece({ level, random: randomSeed(9) }));
  const roles = piece => new Set(piece.strokes.map(stroke => stroke.role));
  assert.ok(pieces[0].strokes.length < pieces[1].strokes.length);
  assert.ok(pieces[1].strokes.length < pieces[2].strokes.length);
  assert.ok(!roles(pieces[0]).has('shadow'));
  assert.equal(pieces[0].strokes.filter(s => s.role === 'letter-fill').length, 4);
  assert.equal(new Set(pieces[0].strokes.filter(s => s.role === 'letter-fill').map(s => s.fill)).size, 1);
  const toyOutlines = pieces[0].strokes.filter(s => s.role === 'letter-outline');
  assert.equal(new Set(toyOutlines.map(s => s.stroke)).size, 1);
  assert.ok(roles(pieces[0]).has('drip'));
  assert.notDeepEqual(toyOutlines, generateAlienPiece({ level: 'Toy', random: randomSeed(10) }).strokes.filter(s => s.role === 'letter-outline'));
  for (const role of ['cloud', 'splatter', 'nozzle', 'forcefield', 'shadow', 'highlight', 'drip', 'arrow']) assert.ok(roles(pieces[1]).has(role));
  for (const role of ['crown', 'sparkle', 'king-accent']) assert.ok(roles(pieces[2]).has(role));
  assert.ok(pieces[0].strokes.filter(s => s.role === 'drip').length > pieces[2].strokes.filter(s => s.role === 'drip').length);
  const gradients = piece => piece.strokes.filter(s => s.role === 'letter-fill').map(s => s.fill);
  assert.equal(gradients(pieces[1]).length, 4);
  assert.ok(gradients(pieces[1]).every(g => g.type === 'linear' && g.stops.length === 2 && g.stops[0][1] !== g.stops[1][1]));
  assert.ok(gradients(pieces[2]).every(g => g.type === 'linear' && g.stops.length >= 3));
  assert.equal(pieces[1].strokes.filter(s => s.role === 'shadow').length, 4);
  assert.equal(pieces[2].strokes.filter(s => s.role === 'shadow').length, 12);
  const ctx = context();
  for (const stroke of JSON.parse(JSON.stringify(pieces[2].strokes))) drawBlipStroke(ctx, stroke);
  assert.equal(ctx.calls.filter(([name]) => name === 'createLinearGradient').length, 4);
  assert.ok(ctx.calls.filter(([name]) => name === 'createRadialGradient').length > 0);
  for (const piece of pieces) {
    assert.ok(roles(piece).has('signature'));
    assert.ok(roles(piece).has('radar-underline'));
  }
});

test('each letter outline advances one connected curve or line at a time', () => {
  for (const level of ['Toy', 'Bomber', 'King']) {
    const piece = generateAlienPiece({ level, random: randomSeed(17) });
    for (let i = 0; i < 4; i++) {
      const segments = piece.strokes.filter(s => s.role === 'letter-outline' && s.letterIndex === i);
      assert.ok(segments.length >= 4);
      assert.ok(segments.some(s => ['L', 'C'].includes(s.commands[1][0])));
      for (let j = 0; j < segments.length; j++) {
        const segment = segments[j];
        assert.equal(segment.commands.length, 2);
        assert.equal(segment.commands[0][0], 'M');
        assert.ok(!segment.fill);
        assert.deepEqual([segment.tip.x, segment.tip.y], segment.commands[1].slice(-2));
        if (j) assert.deepEqual(segment.commands[0].slice(1), [segments[j - 1].tip.x, segments[j - 1].tip.y]);
      }
    }
  }
});

test('style, motif and mood options produce distinct layered and serializable murals', () => {
  const generate = options => generateAlienPiece({level:'King',random:randomSeed(12),...options});
  const bubble=generate({style:'bubble',motif:'boombox',mood:'cozy'});
  const block=generate({style:'blockbuster',motif:'ufo',wonder:90});
  const wild=generate({style:'wildstyle',motif:'cats',palette:['#123456','#abcdef']});
  assert.equal(bubble.style,'bubble');
  assert.equal(bubble.learnedMotif,'boombox');
  assert.equal(bubble.palette[0],'#ffbd70');
  assert.ok(bubble.strokes.some(s=>s.role==='motif-boombox'));
  assert.equal(block.learnedMotif,'saucer');
  assert.equal(block.palette[0],'#52d9b8');
  assert.notDeepEqual(bubble.strokes.find(s=>s.role==='letter-fill').commands,
    block.strokes.find(s=>s.role==='letter-fill').commands);
  assert.ok(wild.strokes.some(s=>s.role==='wildstyle-arrow'));
  assert.deepEqual(wild.palette,['#123456','#abcdef','#123456','#abcdef']);
  for(const role of ['motif-alien','motif-cat','motif-saucer'])
    assert.ok(wild.strokes.some(s=>s.role===role),role);
  assert.ok(wild.strokes.filter(s=>s.role==='motif-cat').length>=6);
  assert.deepEqual(JSON.parse(JSON.stringify(wild)),wild);
  assert.throws(()=>generate({style:'unknown'}),/Unknown graffiti style/);
  assert.throws(()=>generate({motif:'unknown'}),/Unknown graffiti motif/);
  assert.throws(()=>generate({palette:['red']}),/palette/);
});

test('daydream concepts render their linked cat and cosmic motifs together',()=>{
  const piece=generateAlienPiece({artConcept:{style:'blockbuster',word:'MEOW',
    palette:['#52d9b8','#a88bff'],motif:'cats',motifs:['cats','cosmic'],complexity:2,
    glowAccent:false,inspirationNote:'A daydream joined Binx and the stars.'},random:randomSeed(5)});
  assert.ok(piece.strokes.some(stroke=>stroke.role==='motif-cat'));
  assert.ok(piece.strokes.some(stroke=>stroke.role==='motif-planet'));
});

test('cosmic cans add an emissive-ready forcefield even at Toy rank', () => {
  const ordinary=generateAlienPiece({level:'Toy',random:randomSeed(4)});
  const cosmic=generateAlienPiece({level:'Toy',canTier:'cosmic',random:randomSeed(4)});
  assert.ok(!ordinary.strokes.some(s=>s.role==='forcefield'));
  assert.ok(cosmic.strokes.some(s=>s.role==='forcefield'));
  for(const level of ['Toy','Bomber','King']) {
    const piece=generateAlienPiece({level,motif:'boombox',random:randomSeed(4)});
    assert.ok(piece.strokes.length<=200,`${level} cannot finish with a full can`);
  }
});

test('brain art concepts render the chosen vector word, palette, motif and glow without fallback motifs',()=>{
  const artConcept={style:'wildstyle',word:'NEBULA',palette:['#52d9b8','#a88bff','#75cfff','#c8ffb5'],
    motif:'ufo',complexity:3,glowAccent:true,inspirationNote:'A ship beacon still hums in memory'};
  const piece=generateAlienPiece({level:'King',artConcept,random:randomSeed(8)});
  assert.equal(piece.style,artConcept.style);
  assert.equal(piece.word,artConcept.word);
  assert.deepEqual(piece.palette,artConcept.palette);
  assert.equal(piece.learnedMotif,'saucer');
  assert.equal(piece.complexity,3);
  assert.equal(piece.glowAccent,true);
  assert.equal(piece.strokes.filter(stroke=>stroke.role==='letter-fill').length,6);
  assert.ok(piece.strokes.some(stroke=>stroke.role==='motif-saucer'));
  assert.ok(piece.strokes.some(stroke=>stroke.role==='forcefield'));
  assert.ok(!piece.strokes.some(stroke=>stroke.role==='motif-cat'||stroke.role==='motif-alien'));
  assert.deepEqual(JSON.parse(JSON.stringify(piece)),piece);
  assert.throws(()=>generateAlienPiece({level:'King',artConcept:{...artConcept,word:'UNKNOWN'}}),/Invalid graffiti art concept/);
});

test('the hidden deep-orbit signal unlocks a dedicated procedural glyph',()=>{
  const artConcept={style:'blockbuster',word:'VOID',palette:['#52d9b8','#a88bff'],
    motif:'deep_orbit',complexity:2,glowAccent:true,inspirationNote:'A decoded carrier at 108.4 MHz'};
  const piece=generateAlienPiece({level:'Bomber',artConcept,random:randomSeed(22)});
  assert.equal(piece.learnedMotif,'deep_orbit');
  assert.ok(piece.strokes.some(stroke=>stroke.role==='motif-deep_orbit'));
});

test('recognized motifs and unknown topics choose a visible canonical doodle', () => {
  for (const [topic, expected] of [
    ['friendly alien', 'alien'], ['radar beacon', 'radar'], ['planet', 'planet'],
    ['flying saucer', 'saucer'], ['cat', 'cat'], ['science research', 'research'],
    ['lightning', 'lightning'], ['crystal', 'crystal'], ['star', 'star'],
    ['crown', 'crown'], ['eye', 'eye'], ['skateboard', 'skateboard'],
    ['something unexpected', 'alien']
  ]) {
    const piece = generateAlienPiece({ topic, random: randomSeed(1) });
    assert.equal(piece.learnedMotif, expected);
    assert.ok(piece.strokes.filter(stroke => stroke.role === `motif-${expected}`).length >= 3);
  }
  assert.equal(generateAlienPiece({ topic: 'cat', motifs: ['unknown', 'radar'], random: () => 0 }).learnedMotif, 'cat');
  assert.equal(generateAlienPiece({ topic: 'unknown', motifs: ['unknown', 'radar'], random: () => 0 }).learnedMotif, 'radar');
});

test('drawing restores context even if an operation fails', () => {
  const ctx = context();
  ctx.bezierCurveTo = () => { throw new Error('paint failed'); };
  const stroke = generateAlienPiece({ random: () => 0 }).strokes.find(s =>
    s.commands?.some(command => command[0] === 'C'));
  assert.throws(() => drawBlipStroke(ctx, stroke), /paint failed/);
  assert.equal(ctx.depth, 0);
  assert.throws(() => drawBlipStroke(ctx, { type: 'unknown' }), /Unknown BLIP stroke/);
  assert.equal(ctx.depth, 0);
});
