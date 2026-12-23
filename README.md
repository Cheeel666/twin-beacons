# Twin Beacons

A small battle-arena game (MOBA) that you play in the browser. One road, two teams, and one computer hero against you. Break the towers and destroy the enemy Beacon before yours falls.

**[Play it here](https://temasarkisov.github.io/twin-beacons/)**

This is an early version (MVP).

## How to run it on your computer

Download the project and open `index.html` in a browser. There is nothing to install or build.

You need a keyboard and a mouse or trackpad. The page loads its fonts from Google Fonts. Without internet, the game still works with your system fonts.

## Controls

| Key | Action |
|---|---|
| Click | Move, or attack an enemy |
| Hold click | Keep walking toward the pointer |
| Q W E R | Use abilities toward the pointer |
| B | Go home (stand still for 4 seconds) |
| P | Open or close the shop |
| S | Stop |
| M | Sound on or off |
| Esc | Pause |

## Heroes

- **Kaya, Ember Archer.** Shoots from far away and attacks fast. Weak up close.
- **Bram, Stone Guard.** Fights up close, is hard to kill, and can stun enemies.
- **Sola, Tide Mage.** Strong abilities that slow and freeze. Can heal herself.

## Tips

- Make the last hit on an enemy soldier to earn gold. A yellow health bar means one hit will kill it.
- Attack a tower only when your soldiers are near it. Each shot on you hurts more than the one before.
- You can buy items only at home, or while you wait to come back after a defeat.
- New to this kind of game? Start on Easy.

## How the code is organized

Everything is in `index.html`: the styles, the page, and the game code in plain JavaScript with a canvas. The numbers for heroes, items, soldiers and enemy skill are near the top of the script, so they are easy to change.
