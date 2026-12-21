# Orbit Stray

A cozy low-poly sandbox for an alien, two cats, and graffiti hangouts.

The neighborhood GLB includes the community garden, Substation Alpha, the
control yard, launderette, lock-up garages, and retro arcade. Their authored
mesh geometry supplies collision and walkable surfaces; location zones, Comfy
Spots, and garage graffiti are registered from the loaded scene.

The distant hills and skyline are generated outside the playable ground by
`src/world-dressing.js`, with a sealed hillside, grounded lampposts, and windows
and lights that respond to the time of day. Its unified road and pavement
network follows the terrain around the central green and connects the bus stop,
shop, flats, billboard, skatepark, and chippy. A glowing phone box near the
flats and a drinks machine outside the shop give Blip more places to inspect.
Graff Shop is a separate storefront and destination for the whole trio.
Roadworks cones can be kicked by the player and trio, while moths and drifting
litter bring small movements to the estate. A low brick-and-steel perimeter
fence follows the measured ground-plane edge; solid colliders and shared
playable bounds keep the player and all three characters safely inside it.
The 24-hour launderette offers a close-up 50p wash cycle that refreshes Blip's
hoodie for ten minutes, unless he paints again first. Procedural soundscapes
around the laundry, substations, arcade and garden soften with distance.
The community garden has a close-up rainwater butt and four raised beds where
cosmic sprouts grow over real time, with watering and rainy weather speeding
their growth. At night, blooming flowers can draw Blip over to sketch and Binx
over to sniff.

The host checks public ISS telemetry roughly every 15 minutes. The radio archive
and rooftop telescope show the latest reading; when offline, they keep the last
reading and mark it as such. This automatic request contacts wheretheiss.at
directly without game state or credentials; the service receives the host's IP
address as with any web request.

After the scene loads, semantic recall can download a quantized Transformers.js
model and run embeddings in a browser worker. Semantic recall keeps vectors in
session memory and does not send memory text to the model download services;
the model and library downloads contact Hugging Face and jsDelivr. Battery Saver
skips the model, and keyword recall remains available when download or
inference is unavailable.

When Blip has gathered enough inspiration, he can publish an Orbit Stray zine
at the mailbox beside the underpass noticeboard. Collect issues up close to
read or download them; the shared archive keeps the latest twelve and resets
with Blip's mind. Publication and collection are managed by the live host.

## Static deployment

Publish this folder as a static site using GitHub Pages or Cloudflare Pages.
For GitHub Pages, choose **Settings > Pages > Deploy from a branch**, select
the branch and `/ (root)`, then open the HTTPS URL shown by Pages. On
Cloudflare Pages, use no build command and select the repository root as the
output directory. The relative asset paths also work beneath a project
subpath.

Install Git, then use VS Code's Source Control view to initialize the
repository, review and commit the files below, and publish the branch to
GitHub. Enable Pages in the repository settings after publishing.

The current working `assets/models/graffworld_neighborhood.glb` is
approximately 34.4 MiB. It is below GitHub's 100 MiB per-file limit, but above
Cloudflare Pages' 25 MiB asset limit; use GitHub Pages or reduce/externally
host the model for Cloudflare Pages. The model includes the community garden, substation yard, control yard,
launderette, lock-up garages and retro arcade. Blip learns their names after
encountering each structure. The flats are embedded at their Blender positions;
do not load a separate flats model on top of them. The original Blender export
remains in the local-only `source_blender/` folder.
After the existing world alignment, the flat ground's top is at approximately
`y = 0.04365`; roads follow the actual terrain and use offsets above it.

The unused `assets/models/shop.glb` is excluded by `.gitignore`. If it was
already tracked, remove it from the Git index without deleting the local file
using `git rm --cached -- assets/models/shop.glb`; existing commits may still
contain it. GitHub Pages does not have Cloudflare's 25 MiB asset limit.

Commit `index.html`, `src/`, `.nojekyll`, `vendor/`, the required `assets/`, and
`assets/audio/tracks.json`. Before publishing any music or other assets,
ensure you have permission to distribute them. Raw Blender sources, local
saves, backups and generated LAN links are excluded by `.gitignore`.

The six approved MP3s in the audio manifest are available to hosted and local
players; other MP3s remain ignored by Git. The boombox uses a bundled six-track
catalog and loads each MP3 only when playback is requested. Play All loops the
crate, and the track menu can cycle forwards or backwards. Older saves and
world links still load after the retired collectible is removed.
Blip can also compose up to three eight-bar procedural beats for the same
crate. Their patterns are saved with the world, reset with Blip's mind, and
play through the boombox's spatial audio and volume controls. Audio defaults
to on and starts after the visitor's first interaction, as required by browser
autoplay policies; the SOUND menu can mute it or adjust the volume.

Blip can assemble up to four salvaged-part sculptures at clear, level sites.
Walk close to a plaque to read its title and inspiration. Sculpture recipes
are saved with the world and cleared when Blip's mind is reset.
`python server.py --export-tracks`
lists every local MP3, including ignored files: do not commit its output unless
the corresponding audio is actually included and you have distribution rights.

Run `python server.py` and open its HTTP URL for file saves in `saves/` and
local file saves. Local mode keeps its existing file saves and does not join
the live world. Direct `file:` sessions remain in memory. The app does not
access browser localStorage or delete old browser-storage keys.

Local autonomous Earth Research can read `/api/cosmic-feed`. The endpoint
returns cached or curated facts immediately while a background worker refreshes
`saves/cosmic_feed.json` at most once per 12 hours, including failed attempts.
Wikimedia receives the server's IP address and the requested UTC calendar date;
no game state or credentials are sent. The browser labels cached history by
its feed date and uses curated space facts if no online feed is available.
Historical excerpts are attributed to Wikipedia under CC BY-SA 4.0, with a
source link in Earth Research.

Shared YouTube links use public oEmbed metadata and Wikipedia topic research.
In local server mode, `/api/youtube-summary` may also fetch the public video
description or available captions directly from YouTube; no key is required.
The video ID is sent to YouTube, and failures fall back to title and topic
research. When Gemini is enabled, the public title and summary are sent to
Gemini for a reaction; the API key remains in browser memory.
Blip also collects individual words from chat, video titles and research into
his saved, shared dictionary. In a live world a guest sends extracted words,
not the full chat message, to the host. If Gemini is enabled, those words may
be sent to Gemini for imagined definitions; local definitions work offline.

When Gemini is ready and this tab has a key, newly snapped photos and finished
graffiti may be downscaled and sent to Gemini for a visual reaction, at most
once per 45 seconds per tab. Without Gemini, Blip uses local commentary.
Photo notes remain in the local scrapbook; reaction text and diary entries are
shared with the live world, but photo images are not sent through live sync.
Guest tabs need their own session key and a Gemini-ready live host for vision.

Public HTTP hosting connects to the `last-stop-somewhere` Supabase Realtime
channel and loads `world_state` row `main` (`id text`, `data jsonb`,
`updated_at timestamptz`). The row must exist, allow public select/update via
RLS, and have public Realtime Presence and Broadcast enabled. The earliest
visible tab hosts character AI; guests follow its updates, and another tab
takes over when the host leaves or is hidden. Election uses client timestamps,
so incorrect device clocks can affect host selection. Wall images, diary entries, guestbook entries,
and track selection are shared. The host saves changes approximately every
five seconds. The Supabase
client has session persistence disabled. If the connection fails, the HUD
reports offline and changes in that session are not saved to Supabase.

Wall sync uses lossy WebP snapshots (up to 4 million data-URL characters).
Concurrent edits to the same wall use the host's completion order: a later
snapshot replaces the earlier whole wall, rather than merging strokes.
Realtime messages and database storage are subject to Supabase quotas and
network availability. Without a server-enforced lease, overlapping host saves
during a handoff can overwrite newer state. The public publishable key and anonymous policies allow
any visitor to modify shared data or impersonate a host; they do not prevent
vandalism. Shared messages and guestbook names are visible to visitors.
Music can play on another device only if that device has the selected track
available and audio has been enabled there. A Gemini API key is kept only in
memory and is never included in file saves or shared world state.
Server backups are written to `backups/server/`; existing `saves/backups/`
directories are moved to a separate `backups/legacy*` directory on startup.
The stop launcher is in the root; generated PC/phone links are in `tools/`.
GitHub Pages skips the file-save API probe. The app does not rewrite `blob:`
or `data:` texture URLs; if ImageBitmap decoding fails, it retries with a
regular image element. Any hosting CSP must allow `blob:` and `data:` in
`img-src` and `blob:` in `connect-src` for embedded GLB textures.

PHONE LINK shares the current hosted URL; it is not a live device connection
and does not use a signaling server. The QR image is generated by
`api.qrserver.com`, which receives the link and requires network access. The
page URL's query string and fragment are excluded. When using the local server
on localhost, PHONE LINK uses its LAN address; the phone must be on the same
network. Opening the page directly as `file:` requires that local server for
a shareable link.

**COPY SHAREABLE WORLD LINK** includes Blip's needs, name, discovered track,
beacons, pocket change, Can Control XP, familiarity and latest diary entry.
The compressed link is not encrypted: anyone with it can read those details.
Opening it starts a temporary world without changing the recipient's saved
progress; remove the `#world=...` fragment and reload to return to their world.
Changes made in a shared world are not saved, including guestbook posts.
Creating and opening links requires browser Compression Streams support.
Links do not include audio files; tracks must already be available on the site.

The **Leave a Little Something** panel still creates offerings. Its separate
guestbook form keeps a visitor name and up to 40 one-line messages; the latest
five appear in the panel and on the noticeboard beside the south underpass
entrance. The local server saves these in `saves/`. On GitHub Pages they last
only for the current session and are not shared with other visitors.

The bus stop uses a simulated 52 service, not live transit data.
Use **WAIT AT BUS STOP** to bring it forward; otherwise it arrives periodically.
The door hiss follows the sound and ambient-volume settings.

In Orbit mode, left-click an empty part of the view to look around with the
mouse; press Tab or Escape to release the cursor. WASD or arrow keys fly, Q/E
move vertically, and the mouse wheel zooms. Click interactive objects directly
to use them, or turn on the spray can to paint.

Use **Follow Trio** or press **F** to cycle through Blip, Binx, Chip, and free
camera. Click the view and move the mouse or use the arrow keys to orbit; scroll
to zoom, or use WASD or Q/E to return to flying. On touch devices, drag the
right side to orbit, use + / − to zoom, and use the thumbstick to switch to
Walk Around.

After the world loads, a controls hint appears once per browser tab session;
it closes after eight seconds, on dismissal, or when the view is clicked.
The **?** button opens About & Controls at any time, with an overview, links,
and desktop and touch controls. The hint uses
sessionStorage rather than localStorage; if storage is unavailable, it may
reappear after a reload.

On a touch device, Walk Around shows a left thumbstick, right-side drag-to-look,
and Jump and Spray / Use buttons. Turn on the spray can in the top bar, then
hold Spray / Use while aiming at a nearby paintable surface; nearby shop
prompts take priority. With the can off, the button also uses other
nearby interactions. The controls hide in photo mode,
dialogs and mobile drawers.

Blip's needs stay in the top-left HUD; use the collapse control to tuck them
away. Open **Earth Familiarity** on the card to see discoveries, personality,
comfy spots, spatial and music preferences, and recent memorable moments.
Blip's host-owned Brain learns favored hangouts and coin spots, pairs nearby
boombox tracks with his mood, and keeps a bounded episodic memory across local
file saves and hosted world sync. Five sustained hobbies progress gradually
through repeated autonomous activities; their mastery unlocks radio visits,
cat strolls and signature billboard burners. Blip can independently inspect
guestbook notes, tossed treats and nearby player graffiti, treasuring aligned
offerings and building a shared standing tier over time. His attention spotlight
tracks only nearby sights and sounds within his vision cone or hearing radius.
Quiet moments can cross-link memories into daydreams that inspire a later mural,
while shared visitor rituals unlock personalized greetings for trusted visitors.
Blip walks, jogs or sprints for nearby discoveries, shelter and social moments,
then slows near destinations and recovers between bursts. The Brain Scan shows
his current gait and reason; guests receive the gait with his live pose.

Each page load starts at a randomly selected safe estate viewpoint facing
clear space. Switching to Walk Around drops you onto clear ground beneath the
current camera while keeping your horizontal facing. If there is no safe ground
nearby, the camera stays in its current mode.
The top-left subtitle follows your current area in Walk or Orbit mode and
continues to show the time of day.
Click the clock pill to cycle Auto, Day, Dusk, and Retro Night. Its **SYNC**
action toggles synchronization with the local device clock.

Press **P** to enter Photo Mode and use the shutter to save a high-resolution
PNG card to the Scrapbook. **SAVE PNG** downloads the card, including its
caption and date. Capture resolution may be reduced by the device's graphics
limits; the capture renders the scene without the gameplay post-processing
filter. Captions include Blip's current discovered area name and time-of-day
phase. Toggle the 2-bit pixel stickers on each card to add them to the preview
and exported PNG. Scrapbook persistence follows the file-save rules above.

In Walk Around, face a ladder and move forward near its base or top to climb.
Keep moving forward to climb in the entered direction, move backward to
reverse, or press Jump to drop off. The billboard gantry provides a guarded
elevated viewpoint.

Pigeons peck around the chippy and shop during the day and dusk, then roost on
the billboard and shop roof at night. Nearby characters and the football can
startle them; their flutter sounds follow the ambient audio controls.

The trio remembers recent actions and places during the current session. Their
current vibe changes roughly every ten minutes and biases, rather than forces,
their choices; urgent needs still take priority. Nearby cats may join Blip at
estate zones or watch a skate session.

New scene objects can join the zone registry automatically by setting
`object.userData.worldZone` to `{ id, label, tags, radius }`, with a unique
string ID, string label, array of descriptive string tags, and positive radius.
Place the object at a safe, walkable approach point. Zones are discovered
periodically; use tags such as `skate`, `food`, `pigeons`, `shade`, `taggable`,
`signal`, or `highGround` to influence behavior.

Bossman's counter is on the textured shopfront. Stand close to the counter in
Walk Around or Follow and press E / F, or use SPRAY / USE on mobile, to buy
snacks and drinks.
Both billboard faces show the same poster and graffiti, oriented to read
normally from either side. Spray-painting either face updates both.
Blip buys affordable snacks autonomously without opening the player's shop
menus; he waits until he has enough Pocket Change before making a hunger run.

At Graff Shop, stand close to the storefront in Walk Around or Follow and press
E / F (or use SPRAY / USE on mobile) to buy Blip a Budget Matte can for £2.50, Pro Bomber for £3.50, or
Cosmic Glow for £4.50. Blip starts with a full can, uses paint as he works,
and patrols the neighbourhood for nearby coins or the best affordable refill
when empty. Pro cans produce
faster, cleaner work; Cosmic accents glow after dark. The player's manual
spray tool is unlimited. Paint and Pocket Change are saved with the world and
shared with connected players.

The host scatters four or five Pocket Change pickups when the world has no saved
drops, then checks for replenishment every 45–75 seconds up to a seven-drop cap.
Denominations use integer pence: 5p (35%), 10p (28%), 20p (18%), 50p (10%),
£1 (5%), £2 (3%), and a £5 note (1%). Ordinary drops favor busy POIs, while
70% of ordinary drops favor busy POIs and 30% use roads or underpass paths;
£1-and-up finds are placed only at POIs. £1 and £2 coins are bimetallic, and
£5 notes are creased teal polymer with a gentle flutter. Active drops, their
denomination and kind, and recent hiding spots are saved and shared with the balance.

Blip scans visible drops within 11m (up to 14m as his scavenging hobby or
curiosity grows) and can spot currency just outside his forward view nearby.
He earns Scavenging experience and Earth familiarity for each find; £2 coins
and £5 notes prompt special memories, and the £5 note is added to Treasured
Memories.

The late-night chippy along the back wall near the DIY skate area opens from
5:30pm until 4am on the automatic clock, or throughout the Dusk and Retro
Night presets. Its shutter, lighting and nearby sizzling and fan sounds
transition with the opening hours; the sounds follow the ambient volume and
master sound controls. Stand close to the serving hatch and press E / F, or use
SPRAY / USE on mobile, to buy food and drinks using Pocket Change. Chip waits
at the hatch, and Blip can investigate the steam and buy an affordable snack
without opening the menu.

After all three antenna boosts, hidden deep signals can be found on the broken
ship's tuner at dusk or night, or at any time after finding all five beacons.
Locking one gathers the cats at a clear nearby spot and starts a 30-second
gravity leak. Each frequency has a recovered transmission; the memory is
saved when the leak settles. The normal 94.7 MHz ship-part signal remains
available.

The plaza skate ledge has a sprayable front face, saved locally like the
tunnel walls. Blip may paint it or, when his energy and wonder are high,
ride the nearby skateboard if the route is clear. Binx sometimes uses the
ledge as a lookout.

The lock-up garages use six transparent, independent graffiti canvases: three
closed front doors and three exterior walls. Blip may join a nearby painting
on the opposite half with colors sampled from your active spray. Shared garage
murals award standing and Street Art experience once per panel and sync from
the host.

With the local Python server running, wall, billboard, skate-area and garage
paintings, co-op milestones, Blip's drawing XP and learned motifs are stored in
`saves/blip_save.json`. Old browser graffiti keys are removed, not migrated;
legacy graffiti already in the server save can still be loaded. Blip
alternates between the inner tunnel walls and chooses less-painted sections.
His murals grow from bubble tags to layered blockbuster and wildstyle pieces
as his rank and painter personality evolve. His Brain chooses a word, palette,
motif, and glow accent from his mood, recent memories, favorite places, music,
and spray-can tier. Completed murals update his favorite motif and signature
style; the active concept and artistic preferences persist in saves and host
sync. The procedural generator accepts a deliberate `artConcept` alongside
the lower-level `style`, `motif`, and `palette` options.

The mini halfpipe sits in the back corner of the plaza, with the plaza floor
as its flat bottom. Its plywood sides can also be painted and saved locally.
When the path is clear, Blip may take the skateboard there for a ramp session,
while Binx can perch on a deck.
The skate spot also has a paintable funbox, flatbar, and overhead streetlamp
that lights the ramps at dusk and night. Blip can
ollie the funbox or grind the rail when his energy and wonder are high; Binx
can perch on the nearby crates.

## Stylized trees

The scene places a cluster on the UFO grassland, sampling the terrain height
and leaving the crater clear. Those trees are visual and do not add collisions.
Six matching trees frame the Estate Green, with solid trunks for players and
characters and clear sightlines across the pond's roadside bank.
`src/stylized-trees.js` can also be reused with the existing `three` import map:

```js
import { createStylizedTrees } from './src/stylized-trees.js';

const trees = createStylizedTrees(scene, {
  center: { x: 0, y: 0, z: 0 }, // y is the ground height
  count: 12, areaRadius: 20, clearCenterRadius: 6, minDistance: 3.5
});
// In the existing animation loop:
trees.update(clock.elapsedTime);
```

Placement uses a horizontal annulus in the parent's local coordinates. Supply
`getGroundHeight(x, z)` to return a height or `null` to reject a position; by
default the cluster uses `center.y`. Alternatively, pass `placements` as an
array of `{x, z, scale, rotation}` objects for fixed, ground-sampled positions.
Placement does not detect collisions and throws if the requested trees cannot
fit or a fixed position has no ground. Trunks and foliage use two draw
calls in the main render pass; shadow passes require additional calls. When
shadow-map auto-updates are disabled, set `renderer.shadowMap.needsUpdate`
when animated shadows should be refreshed. When removing a cluster, dispose
both geometries and visible materials, plus the shared `customDepthMaterial`
and `customDistanceMaterial`.
