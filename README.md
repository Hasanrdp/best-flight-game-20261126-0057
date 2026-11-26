[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Hasanrdp/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Hasanrdp/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

# Ridgeline Mail Run

A bush-plane mail run over the Kestrel Isles, built for [make.fun's best flight game bounty](https://make.fun/bounty/best-flight-game-20261126-0057).

You fly the Kestrel K-9, a red-and-cream bush plane, out of Home Strip. Thread the
golden mail rings over the ridges, watch your fuel and your speed, and bring her
down gentle on the strip the sortie asks for. Three sorties cross one archipelago:
a dawn ring run, an island hop between two grass strips, and a dusk run on tight fuel.

## How it plays

- **↑ / ↓** — pitch up and down. **← / →** — bank left and right (the bank turns you).
- **SHIFT** — throttle up, **CTRL** — throttle down. Mind the stall speed: below it the
  nose drops and the wings stop holding you up.
- **F** — flaps (slower landings), **G** — landing gear, **B** — brakes on the ground.
- **C** — switch between the chase camera and the cockpit camera. **P** — pause.
- **M** — mute. **R** — restart the sortie.
- Fly through a golden ring to clear it; cleared rings turn green. Land only when
  every ring is done, on the strip the mission names, lined up with it — a gentle
  touchdown pays extra, a hard one bends the airframe, and a fast or gear-up arrival
  ends the sortie.

## The aeroplane and the sky

Everything is drawn by a small hand-written WebGL renderer: seeded island terrain
with beaches, valleys, ridges and snow caps, a harbour village, a lighthouse, three
airstrips, drifting clouds and three times of day — dawn, noon and dusk. The
instruments are lit amber on dark glass: compass tape, airspeed and altitude tapes,
an artificial horizon, throttle, fuel and damage bars. Engine and wind sounds are
synthesised with WebAudio; there are no audio files and nothing loads over the
network.

## Play it

No build step, no network. Serve `game/` with any static server and open it in a
desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

Screenshots are staged moments of the real game (`?shot=start|play|cockpit|end`),
listed in `shots.json`. The hand-in program is `main.ts`: it copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
`buildDossier` from `vendor/makefun-game.ts`.
