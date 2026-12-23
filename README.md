# Twin Beacons

A cyberpunk battle-arena game (MOBA) that you play in the browser. One road, two crews, one rainy neon city. Play 1v1 against one computer hero, or 3v3 with two teammates: computer heroes or your friends. Break the towers and destroy the enemy Beacon before yours goes dark.

**[Play it here](https://temasarkisov.github.io/twin-beacons/)**

## How to run it on your computer

Download the project and open `index.html` in a browser. There is nothing to install or build.

You need a keyboard and a mouse or trackpad. The page loads its fonts from Google Fonts. Without internet, the game still works with your system fonts.

If the game runs slowly, open **Settings** and choose a lower graphics quality. "Auto" does this for you.

## Play with friends

You and one or two friends play in one team against three computer heroes.

1. Click **Play with friends** in the menu. You are the host now.
2. Send the link to your friends. They open it and choose a hero.
3. Click **Start battle**. A bot plays every free place.

Good to know:

- The match runs in the host's browser. If the host closes the page, the match ends for everybody. Using another tab is fine.
- If a friend leaves, a bot plays their hero. The friend can open the same link again and come back.
- The menu does not pause a match with friends.
- Send a link from the online version of the game. A link from your own computer works only there.
- The browsers connect directly to each other, so players can technically see each other's internet (IP) address. Play with people you know.
- Some networks (offices, schools, some mobile networks and VPNs) block direct connections. Then try another network, or turn off the VPN.

The free [PeerJS](https://peerjs.com) server helps the browsers find each other, and Google and Cloudflare servers tell them their own internet address. The match itself does not go through these servers.

## Controls

| Key | Action |
|---|---|
| Click | Move, or attack an enemy |
| Hold click | Keep walking toward the pointer |
| Q W E R | Abilities. Hold the key to aim, release it to use |
| D | Your gadget |
| F | Stim: heal yourself (2 charges, they refill at home) |
| A, then click | Walk and attack everything on the way |
| S | Stop |
| B | Go home (stand still for 4 seconds) |
| P | Open or close the shop |
| Tab | Hold to see the score table |
| Mouse wheel | Move the camera closer or farther |
| M | Sound on or off |
| Esc | Menu: pause, settings, leave the match |

## Heroes

- **Kaya, Ember Archer.** Shoots from far away. Weak up close.
- **Bram, Riot Guard.** Fights up close, is hard to kill, and can stun enemies.
- **Sola, Cryo Hacker.** Strong abilities that slow and freeze. Can heal herself.
- **Nix, Ghost Blade.** Becomes invisible, strikes, and is gone. Best against weak enemies.
- **Juno, Street Medic.** Heals and protects teammates.
- **Otto, Drone Engineer.** Builds a turret, pulls enemies together, and calls a laser from the sky.

Before a match you also choose one of five gadgets (for example a short jump or a shield) and a paint job.

## What happens in a match

- **Drones** walk down the road for both teams. The last hit on a drone gives you credits.
- **Rogue machines** stand in camps beside the road. Break them for credits. The big ones also make you stronger for 75 seconds.
- **Power-ups** appear on the canal: speed, damage, healing or a shield.
- **The Warden** wakes up at 3:30. Defeat this big machine, and it walks down the road and breaks towers for your team. A new one wakes up 3:30 after the last one falls.
- **Blackout.** At 5:30, and then every 3:30, all towers go offline for 14 seconds. This is a good time to attack.

## Items

- You have 6 item slots. You can buy at home, or while you wait to come back after a defeat.
- There are 9 simple parts and 12 upgrades. Two parts make one upgrade. If you already own a part, the upgrade costs less.
- Each upgrade has a special effect.
- Click an item in your bar to sell it for 60% of its price.

## Match sizes and enemy skill

- **1v1 Duel.** You against one enemy hero.
- **3v3 Team fight.** You and two computer teammates against three enemy heroes. A kill gives 220 credits, and helping with a kill gives 110.
- Enemy skill: Easy, Normal, Hard or Full Chrome. New to this kind of game? Start on Easy.

After each match you get a grade and reputation points. Reputation opens new paint jobs. There are also 10 achievements. Your progress is saved in your browser.

## Tips

- A yellow health bar means one attack from you will finish this drone.
- Attack a tower only when your drones are near it. Each shot on you hurts more than the one before.
- In 3v3, your teammates leave last hits to you when you are close.

## How the code is organized

Plain JavaScript and no build step. The only library is [PeerJS](https://github.com/peers/peerjs) (MIT license), and it loads only when you play with friends. The files load in this order:

| File | What is inside |
|---|---|
| `js/data.js` | All numbers and texts: heroes, items, gadgets, map, enemy skill |
| `js/game.js` | The rules: movement, damage, drones, towers, Warden, blackout |
| `js/bots.js` | How computer heroes think |
| `js/orders.js` | Everything a real player can tell their hero to do |
| `js/audio.js` | Settings, sound effects and music (made in code, no sound files) |
| `js/post.js` | Final picture effects with WebGL: glow, color split, glitches |
| `js/world.js` | The city: ground, buildings, signs, light, rain |
| `js/units.js` | Heroes, drones, towers, effects, health bars |
| `js/portraits.js` | Hero portraits and icons |
| `js/ui.js` | Menu, shop, score table, keyboard and mouse |
| `js/net.js` | Playing with friends: room, connection, sending the match |
| `js/main.js` | Starting and ending a match, the main loop |
| `css/style.css` | The look of the menus and panels |

To change the balance, start with `js/data.js`.
