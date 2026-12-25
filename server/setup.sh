#!/bin/sh
# Makes this computer the own server of Twin Beacons (Ubuntu or Debian). Run it as root:
#   sh setup.sh            it finds the internet address by itself
#   sh setup.sh 203.0.113.5
# It installs coturn, a free TURN server: it passes messages between two browsers that cannot talk directly.
# You can run it again. This makes a new password.
# It is safe next to other programs, for example a VPN: it changes no network settings and no other service, and it does not
# take a port that is in use. It adds one firewall rule, only for coturn itself (see GUARD), and removes it when coturn stops.
set -eu
[ "$(id -u)" = 0 ] || { echo 'Run this as root: sudo sh setup.sh' >&2; exit 1; }
# Ports that other programs use already. busy udp 3478 3478: is one of these ports taken on our address?
# A VPN can hold the same port number on addresses of other computers. That is no problem.
busy() {
  ss -Hlnp"$(printf %.1s "$1")" 2>/dev/null | grep -v turnserver | awk -v a="$2" -v b="$3" -v ip="$LOCAL" '
    {n = split($4, q, ":"); port = q[n] + 0; host = substr($4, 1, length($4) - length(q[n]) - 1)}
    (host == "*" || host == "0.0.0.0" || host == "[::]" || host == ip) && port >= a && port <= b {f = 1} END {exit !f}'
}

# Without NEEDRESTART_SUSPEND Ubuntu can restart other services after an installation. Without the mask coturn starts at once with open settings.
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1
[ -d /run/systemd/system ] && SYSTEMD=1 || SYSTEMD=
apt-get update -qq
command -v ss >/dev/null || apt-get install -y -qq --no-upgrade --no-install-recommends iproute2 >/dev/null
command -v curl >/dev/null || apt-get install -y -qq --no-upgrade --no-install-recommends curl ca-certificates >/dev/null
IP="${1:-$(curl -4 -fsS --max-time 10 https://ifconfig.me || true)}"
[ -n "$IP" ] || { echo 'Could not find the internet address. Give it to the script: sh setup.sh 203.0.113.5' >&2; exit 1; }
# The address inside, on the network card that leads to the internet. Not the one of a VPN or of Docker.
LOCAL="$(ip -4 route get 1.1.1.1 | sed -n 's/.* src \([0-9.]*\).*/\1/p')"
if ip -4 -o addr | grep -q " $IP/"; then LOCAL="$IP"; fi
[ "$LOCAL" = "$IP" ] && OUTSIDE="$IP" || OUTSIDE="$IP/$LOCAL"          # in some clouds the computer has another address inside
if busy udp 3478 3478 || busy tcp 3478 3478; then echo 'Another program uses port 3478. Nothing was changed.' >&2; exit 1; fi
FIRST=
for p in 49160 52160 55160 58160; do busy udp "$p" $((p + 799)) || { FIRST=$p; break; }; done
[ -n "$FIRST" ] || { echo 'No free UDP ports for the matches. Nothing was changed.' >&2; exit 1; }
LAST=$((FIRST + 799))
if ! command -v turnserver >/dev/null; then
  [ -z "$SYSTEMD" ] || systemctl mask coturn >/dev/null 2>&1
  apt-get install -y -qq --no-upgrade --no-install-recommends coturn >/dev/null
  [ -z "$SYSTEMD" ] || systemctl unmask coturn >/dev/null 2>&1
fi

# Some networks let only port 443 through, so we use it too. But never take it away from another program, for example a website.
if busy tcp 443 443; then PORT443='# Port 443 belongs to another program here'; PORTS='3478'; else PORT443='alt-listening-port=443'; PORTS='3478, 443'; fi
PASSWORD="$(od -An -N12 -tx1 /dev/urandom | tr -d ' \n')"

cat > /etc/turnserver.conf <<CONF
# Made by server/setup.sh of Twin Beacons
# Only this address, so the server does not appear inside a VPN
listening-ip=$LOCAL
relay-ip=$LOCAL
listening-port=3478
$PORT443
external-ip=$OUTSIDE
min-port=$FIRST
max-port=$LAST
realm=twin-beacons
lt-cred-mech
user=twin:$PASSWORD
fingerprint
no-tls
no-dtls
no-cli
no-multicast-peers
no-tcp-relay
# Everybody can read the password in the game, so there are limits, in bytes per second: for one connection and for all together.
# A match needs about 31000 for each friend. The rest of the line of this server stays free for other programs.
user-quota=50
total-quota=50
max-bps=60000
bps-capacity=3000000
# Nobody may use this server to look into a private network
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
allowed-peer-ip=$IP
allowed-peer-ip=$LOCAL
CONF
chown root:turnserver /etc/turnserver.conf
chmod 640 /etc/turnserver.conf
sed -i 's/^#*TURNSERVER_ENABLED=.*/TURNSERVER_ENABLED=1/' /etc/default/coturn 2>/dev/null || true

if [ -n "$SYSTEMD" ]; then
  # Port 443 needs a permission, because coturn does not run as root
  mkdir -p /etc/systemd/system/coturn.service.d
  # GUARD: two players meet inside this server, on the ports of the matches. Coturn may reach only these ports here.
  # Without this rule a stranger with the password could send messages to other programs on this server.
  GUARD="OUTPUT -o lo -p udp -m owner --uid-owner turnserver -m multiport ! --dports $FIRST:$LAST -j DROP"
  cat > /etc/systemd/system/coturn.service.d/ports.conf <<CONF
[Service]
AmbientCapabilities=CAP_NET_BIND_SERVICE
ExecStartPre=+-$(command -v iptables) -w -D $GUARD
ExecStartPre=+$(command -v iptables) -w -I $GUARD
ExecStopPost=+-$(command -v iptables) -w -D $GUARD
CONF
  systemctl daemon-reload
  systemctl enable coturn >/dev/null 2>&1
  systemctl restart coturn
  sleep 2
  systemctl is-active --quiet coturn || { journalctl -u coturn -n 20 --no-pager >&2; exit 1; }
fi

echo
echo 'The server is ready. Open these ports in the firewall of the server and of your cloud, if there is one:'
echo "  TCP: $PORTS"
echo '  UDP: 3478'
echo 'With ufw: ufw allow 3478'
echo
echo 'Put this line into js/relay.js, in the place of the old line "const OWN_SERVER = …":'
echo
echo "const OWN_SERVER = { host: '$IP', user: 'twin', password: '$PASSWORD', ports: [$PORTS] };"
