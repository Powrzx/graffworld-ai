Create a clean Markdown reference file `E:\graffworld-ai\OWNER_GUIDE.md` containing this exact owner's cheat sheet so I can easily manage my local saves, GitHub Pages updates, and Supabase shared world:

# Last Stop, Somewhere — Owner's Quick Guide

## 1. How to Push Updates to the Live Website (`https://powrzx.github.io/graffworld-ai/`)
Whenever you or Copilot edit code on your PC, the live site won't update until you push it to GitHub:
1. Open **VS Code** → click the **Source Control** icon (branch symbol on the left sidebar).
2. Click **`+`** next to **Changes** to stage *all* modified and new files (always check that new files in `src/` are included).
3. Type a short commit message (e.g., `"Update"`), click **Commit**, then click **Sync Changes / Push**.
4. Wait **~60 seconds**, open your live link, and press **`Ctrl + Shift + R`** to force-refresh past browser cache.

---

## 2. How Local vs. Live Sync Works
* **Local PC (`Start_Graffworld.bat` / `127.0.0.1:8765`):**
  * Uses `server.py` to save your personal offline world directly inside **`E:\graffworld-ai\saves\`**.
  * Never touches browser `localStorage` (keeps your C: drive clean).
* **Live Website (`https://powrzx.github.io/graffworld-ai/`):**
  * Connects your PC, iPhone, and all public visitors to one shared live world via **Supabase** (`Powrzx's Project`).
  * **Host Election:** Whoever joins first becomes **`LIVE SYNC · HOST`** (running Blip, Binx & Chip's AI). Anyone else who joins becomes **`LIVE SYNC · GUEST`** and mirrors everything in real time.
  * **Offline Catch-Up:** When everyone closes the site and you return later, the first person back automatically fast-forwards Blip's time away—generating backdated Diary entries and new wall pieces.

---

## 3. How to Wipe / Reset the Shared Live World
If the community walls ever get too full or you want a fresh start online:
1. Log into [Supabase](https://supabase.com/) → open **`Powrzx's Project`** → click **SQL Editor** (`>_` icon on the left).
2. Paste this 1 line and click **Run**:
   ```sql
   update world_state set data = '{}'::jsonb where id = 'main';
