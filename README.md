# Match Day III Team Builder

Turn **your own copy** of *Match Day II* (Commodore 64, 1987) into *Match Day III*: a fan-made EasyFlash cartridge with 40 clubs of your choice, a goalkeeper you control, penalty shoot-outs, cup and league with saving, match stats and far less flicker.

![Team Builder](docs/images/builder.png)

## How to use it

1. Download `matchday3-builder.html` and open it in your browser. It works offline: nothing is installed and nothing is uploaded.
2. Drop in your copy of Match Day II (`.d64`, `.t64` or `.prg`).
3. Pick a ready-made set (European clubs, Galician clubs, England, France, Germany, Italy, Netherlands, Portugal or Spain), mix them, or make your own: name, kits and a crest from any picture.
4. Download the `.crt` and play it in VICE or on a PAL C64 with an EasyFlash-compatible cartridge.

You can save your teams as a small file and share it. The page is in English and Spanish.

**The game is not included, and please don't ask for it here.**

## Which copies work?

Eight of the nine releases tried so far work directly. One is a different edition of the game and is not supported yet; the page tells you if yours is like that.
If the page can't find the game in your file, open your copy in VICE, wait for the first menu, save a snapshot (`.vsf`) and drop that instead.
Many releases left out the original loading screen. In that case the title uses our own lettering.

## Limits

Always 40 teams, up to 21 different shirt designs, and names of up to 12 letters, without digits. Tested in Chrome and VICE.

## How it works

- `src/cpu.js`, `src/c64.js`: a tiny C64. Your copy runs its own intro and unpacks itself in there.
- `src/build.js`: recognises the game by page checksums, applies our code, paints the kits on the game's own sprites, draws the crests and writes the cartridge.
- `src/data.json`: our code, screens, crests and club tables, plus the few system bytes, variables and loader bytes needed to bring every release to the same state.
- `tools/page.py` puts everything into the page. `tools/copies.js FILE...` says what the builder makes of a copy.

## Credits and legal

Unofficial, free fan project, not connected with the owners of Match Day II or with any club. *Match Day II* is by Jon Ritman, Bernie Drummond and John Darnell. Club names and crests belong to their owners.
Saving uses the EasyFlash EAPI by Thomas Giesel. The MIT licence covers only this project's own code. Written with a lot of help from AI (Claude).
