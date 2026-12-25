# An own server for Twin Beacons

The game works without it. But many networks do not let two browsers talk directly. Then the match goes over free public message servers. They are far away: in our test a message and its answer needed about 260 ms. A small server near the players does the same job much faster.

The server does not run the match. It only passes messages between the browsers. It runs [coturn](https://github.com/coturn/coturn), a free TURN server.

## What you need

- The smallest virtual server (VPS): 1 processor core, 512 MB or 1 GB of memory, Ubuntu or Debian.
- **Near the players.** This is much more important than the power. For players in Moscow, take a server in Moscow.
- Its own public IPv4 address, and UDP must be allowed. You do not need a domain name.
- Traffic: about 31 KB per second for each friend. This is about 110 MB per hour in, and the same out.

## How to make it

1. Copy `setup.sh` to the server and run it as root:

   ```
   sudo sh setup.sh
   ```

2. Open the ports that the script prints, in the firewall of the server and of your cloud: 3478 UDP and TCP, and 443 TCP if it is free. With ufw this is `ufw allow 3478`.
3. The script prints a line that starts with `const OWN_SERVER`. Put it into `js/relay.js`, in the place of the old line. With `const OWN_SERVER = null;` the game has no own server.
4. In `index.html`, make the number in every `?v=` bigger, and publish the game.

Other programs can run on the same server, for example a VPN. The script takes no port that is in use, and it changes no network settings and no other service. One firewall rule keeps coturn away from the other programs on the server. It is there only while coturn runs. If port 443 is busy, it uses only port 3478.

To remove it: `sudo apt-get purge coturn`.

## Does it work?

Start a match with a friend. The corner at the bottom left shows the delay and the way: `direct` or `own server`. A direct way is still the first choice, so you see `own server` only when the direct way is not possible.

## Is the password a secret?

No. The game is a web page, so everybody can read it. It only lets a browser use this server. The server limits the speed and the number of connections, and does not open private networks. If somebody uses it too much, run `setup.sh` again: it makes a new password.
