# Steel and Sky: game spec

A 3D tank and plane battle game for the web browser, inspired by War Thunder, with simple blocky graphics.

## Status
| Step | What | Status |
|---|---|---|
| 1 | Bot mode | Built, waiting for playtest feedback |
| 2 | Unlocks: points, more vehicles, saved progress | Not started |
| 3 | Multiplayer: same Wi-Fi first, then internet | Not started |

Each step needs approval before it is built.

## Main decisions
- 3D, with the camera behind the vehicle
- Multiplayer with other people, plus a separate bot mode
- Most important features: dogfights (bombs were later replaced by missiles), unlockable vehicles, realistic damage
- **Vehicles are changed through a menu, never with a single key**

## Battle
- Two teams of 6, each with a mix of tanks and planes
- Three capture points: A, B, and C. Only tanks can capture.
- Each team starts with 400 tickets. Holding fewer points than the enemy drains them, and each lost vehicle costs 10 (abandoned tanks are free).
- A team with no tickets loses. After 15 minutes, the team with more tickets wins.
- One map with hills, trees, rocks, a village, and a base and airfield for each team
- Flak guns protect each base and airfield from enemy planes

## Vehicle menu
- Opens at the start and after being destroyed
- Also available when stopped in your base circle, or landed and stopped at your airfield: press Esc, then click "Change vehicle"
- Not available in the field or in the air
- The battle keeps going while it is open, and a parked vehicle can still be hit
- 5 second wait after being destroyed
- **Abandon tank:** 100 m or more from the middle of your base, press Esc and click "Abandon tank" to give it up and pick a new vehicle. It asks if you are sure first. The screen reminds you while you drive, and closer to base the button is grayed out and says how much farther to go. It costs no tickets, but you still wait for a new vehicle. An enemy who hit you in the last 15 seconds gets the kill.

## Vehicles
**Tanks:** four tanks, all available from the start. They are the same except for what the table shows: 58 km/h, 76 mm cannon, 40 shells, machine gun with 1000 bullets, crew of 4. The gun adjusts for shell drop by itself. Bots get a random tank each time.

| Tank | Special | Armor (front / side / rear) |
|---|---|---|
| Badger | All-round | 80 / 45 / 35 mm |
| Panzer IV | More armor, on the turret too | 100 / 60 / 45 mm |
| Sherman | Second wind | 80 / 45 / 35 mm |
| T-34 | Shells that get through have a 40% chance to damage a third thing inside instead of two | 80 / 45 / 35 mm |

**Anti-tank vehicles:** three vehicles built to destroy tanks. They follow the same rules as tanks: they start at the base, capture points, have a machine gun, and can be abandoned. Bots use them too, as part of their team's tanks.

| Vehicle | Good at | Bad at | Top speed | Armor (front / side / rear) | Cannon gets through | Reload |
|---|---|---|---|---|---|---|
| Hellcat | Speed and quick shots | Almost no armor | 86 km/h | 30 / 20 / 20 mm | 165 mm | 3.8 s |
| Jagdpanther | Its front stops normal tank shells. 40% chance to damage a third thing inside | No turret, weak sides | 50 km/h | 130 / 50 / 40 mm | 185 mm | 5.5 s |
| SU-100 | Always damages three things inside | No turret, slow reload, 30 shells | 54 km/h | 90 / 45 / 40 mm | 220 mm | 7 s |

A normal tank cannon gets through 122 mm. With no turret, the gun only swings about 11 degrees to each side. When you stop, the whole vehicle turns by itself to where you aim; while driving, you steer it. Broken tracks or a broken engine stop it from turning. Bots without a turret stop and face an enemy tank before shooting.

**Second wind (Sherman):** the first time a Sherman is destroyed, it comes back instantly, on the spot and fully repaired, but 25% worse: armor, speed, turning, cannon power, reload time, machine gun damage, ammo, and crew (3 instead of 4). It happens by itself, once per Sherman, and lasts until you get a new vehicle. The first time costs no tickets and doesn't count as a kill; the second is a normal loss. Abandoning skips it. Bots get it too.

**Moving tracks:** tank and anti-tank tracks are made of links that roll around the wheels, and the wheels turn with them. In a turn the outer side runs faster, and turning on the spot runs the two sides in opposite directions. Broken tracks stop moving. It is only for looks.

**Tank machine gun:** press 2 for the machine gun and 1 for the cannon. It sits beside the cannon, is good against planes, and can't get through tank armor. It can wear down a tank's tracks from the side: about 5 seconds of steady hits breaks them. An orange "Aim here" circle shows where to aim at a moving plane up to 700 m away. If there are none, the screen says so. The cannon keeps reloading while the machine gun is in use, and the machine gun still works if the cannon breaks. Bullets refill at base. Bot tanks use both: the cannon on tanks, and the machine gun on nearby planes when there is no tank to shoot or the cannon is reloading.

**Kestrel (fighter):** 290 km/h, machine guns, 4 lock-on missiles. It can stall and crash. Landing and stopping at the airfield repairs and rearms it.

**Missiles (planes):** hold the cursor over an enemy plane or tank for 1 second to lock on (650 m range, with a clear view), then press F. Each missile needs its own lock, and there is a 2 second cooldown between missiles. One hit destroys a plane; a healthy tank takes two. Bot pilots use them too.

**Dodge roll (planes):** Space does a full barrel roll that slides sideways and shakes off missiles 35 to 230 m away. It then needs 4 seconds. A or D picks the side. A well-timed hard turn can also dodge a missile. Bot pilots roll away from about a third of missiles.

**Boost (planes):** hold left Shift to boost for up to 5 seconds, and release to stop early. The 7 second cooldown starts when the boost ends. Top speed goes from about 290 to 450 km/h. It doesn't work with a broken engine. Bot pilots boost to chase planes and escape missiles.

## Damage
- Steeper hits face thicker armor, and very steep hits (over 70 degrees) bounce
- Tank parts: engine, tracks, gun, and crew. A hit on the ammo can destroy the tank.
- A tank is destroyed when only one crew member is left
- Plane parts: engine, wings, and tail
- Tanks repair by stopping and holding F. Crew only recover at base.

**Buildings:** tank cannons can knock them down; rockets, missiles, and bullets can't. A house takes 2 shells. The screen says how many more it needs. A destroyed building leaves flat rubble that everyone can drive, shoot, and see over. Shells from either team count, bot tanks included, but bots don't aim at buildings on purpose. Every building is back at the start of the next battle.

**Hit marks:** when you are hit, a small curved mark near the crosshair points to where the shot came from, then fades in about a second. Red means damage, white means your armor stopped it.

## Controls
| | Tank | Plane |
|---|---|---|
| Move | WASD | Mouse steers, W/S changes power |
| Shoot | Left click, right click to zoom | Left click for guns, F for a locked missile |
| Switch weapon | 1 for cannon, 2 for machine gun | |
| Dodge | | Space to roll |
| Boost | | Hold left Shift |
| Repair | Stop and hold F | Land at your airfield and stop |

Esc frees the mouse. M mutes.

## Next steps
**Step 2, unlocks:** earn points in battle to unlock vehicles. Planned: light, medium, and heavy tanks, plus a fighter, an attacker, and a bomber (needs a new idea now that bombs are gone). Progress is saved.

**Step 3, multiplayer:** needs a small server program. A Mac can run it for the same Wi-Fi. Internet play needs online hosting, which may cost money, so check before setting it up.

## Files
- `index.html`: the page, menus, and styles. Double-click to play.
- `js/config.js`: vehicle stats and battle settings, the easiest place to change things
- `js/sim.js`: all game rules and bots, with no graphics, so a multiplayer server can reuse it
- `js/render.js`: 3D graphics
- `js/main.js`: controls, menus, on-screen display, and sound
- `lib/three.min.js`: Three.js 0.160.0, the 3D library
- `soldier-game.html`: the earlier top-down soldier game
