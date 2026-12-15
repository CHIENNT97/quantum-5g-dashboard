param(
    [string]$HostIp = "192.168.6.1",
    [string]$User = "root",
    [int]$Port = 8080
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Target = "$User@$HostIp"

$files = @(
    @{ Local = "$Root\rpcd\luci.modem5g"; Remote = "/usr/share/rpcd/ucode/luci.modem5g"; Mode = "644" },
    @{ Local = "$Root\acl\luci-app-modem5g.json"; Remote = "/usr/share/rpcd/acl.d/luci-app-modem5g.json"; Mode = "644" },
    @{ Local = "$Root\www\dashboard\index.html"; Remote = "/www/dashboard/index.html"; Mode = "644" },
    @{ Local = "$Root\www\dashboard\style.css"; Remote = "/www/dashboard/style.css"; Mode = "644" },
    @{ Local = "$Root\www\dashboard\app.js"; Remote = "/www/dashboard/app.js"; Mode = "644" },
    @{ Local = "$Root\system\q5g-watchdog"; Remote = "/usr/sbin/q5g-watchdog"; Mode = "755" },
    @{ Local = "$Root\system\q5g-watchdog.init"; Remote = "/etc/init.d/q5g-watchdog"; Mode = "755" },
    @{ Local = "$Root\system\q5g-led"; Remote = "/usr/sbin/q5g-led"; Mode = "755" },
    @{ Local = "$Root\system\q5g-led.init"; Remote = "/etc/init.d/q5g-led"; Mode = "755" },
    @{ Local = "$Root\system\99-q5g-tuning.conf"; Remote = "/etc/sysctl.d/99-q5g-tuning.conf"; Mode = "644" }
)

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append("set -e`n")

foreach ($f in $files) {
    $text = [System.IO.File]::ReadAllText($f.Local, [System.Text.Encoding]::UTF8) -replace "`r`n", "`n"
    $raw = $utf8NoBom.GetBytes($text)
    $b64 = [Convert]::ToBase64String($raw)
    $dir = ($f.Remote -replace '/[^/]+$', '')
    [void]$sb.Append("mkdir -p '$dir'`n")
    [void]$sb.Append("ucode -e 'import { stdin, writefile } from `"fs`"; writefile(ARGV[0], b64dec(replace(stdin.read(`"all`"), /\s+/g, `"`")));' '$($f.Remote)' <<'__Q5G_EOF__'`n")
    [void]$sb.Append("$b64`n")
    [void]$sb.Append("__Q5G_EOF__`n")
    [void]$sb.Append("chmod $($f.Mode) '$($f.Remote)'`n")
    [void]$sb.Append("echo 'Deployed $($f.Remote) ($($raw.Length) bytes)'`n")
}

# Keep /www/5g redirecting cleanly to /dashboard/ and keep LuCI separate
$tail = @'
rm -f /usr/share/luci/menu.d/luci-app-modem5g.json
rm -rf /www/luci-static/resources/view/modem5g
rm -rf /www/5g
mkdir -p /www/5g
cat > /www/5g/index.html <<'__REDIR__'
<!DOCTYPE html><html><head><meta charset="UTF-8"><meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate"><meta http-equiv="Pragma" content="no-cache"><meta http-equiv="Expires" content="0"><meta http-equiv="refresh" content="0;url=/dashboard/"></head><body><a href="/dashboard/">Quantum 5G Dashboard</a></body></html>
__REDIR__

# Make Dashboard the default page when opening router IP directly (keep LuCI at /cgi-bin/luci/)
[ -f /www/index.html ] && [ ! -f /www/index.luci.bak.html ] && cp /www/index.html /www/index.luci.bak.html
cat > /www/index.html <<'__ROOT_INDEX__'
<!DOCTYPE html>
<html lang="vi">
<head>
	<meta charset="UTF-8">
	<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />
	<meta http-equiv="Pragma" content="no-cache" />
	<meta http-equiv="Expires" content="0" />
	<meta http-equiv="refresh" content="0; URL=/dashboard/" />
	<title>Quantum 5G CPE Dashboard</title>
	<style>body{background:#f6f8fc;color:#0f172a;font-family:sans-serif;display:grid;place-items:center;min-height:100vh;margin:0}a{color:#0284c7;text-decoration:none;font-weight:700}</style>
</head>
<body><a href="/dashboard/">Quantum 5G Dashboard...</a></body>
</html>
__ROOT_INDEX__

# Configure dedicated uhttpd instance on port __PORT__
uci -q delete uhttpd.dashboard || true
uci set uhttpd.dashboard=uhttpd
uci add_list uhttpd.dashboard.listen_http="0.0.0.0:__PORT__"
uci add_list uhttpd.dashboard.listen_http="[::]:__PORT__"
uci set uhttpd.dashboard.home="/www/dashboard"
uci set uhttpd.dashboard.index_page="index.html"
uci set uhttpd.dashboard.rfc1918_filter="1"
uci set uhttpd.dashboard.max_requests="10"
uci set uhttpd.dashboard.max_connections="100"
uci set uhttpd.dashboard.http_keepalive="20"
uci set uhttpd.dashboard.tcp_keepalive="1"
uci set uhttpd.dashboard.ubus_prefix="/ubus"
uci commit uhttpd

# Initialize default configs & sysupgrade preservation idempotently
if [ ! -f /etc/q5g-watchdog.conf ]; then
	cat > /etc/q5g-watchdog.conf <<'__WD_CONF__'
AUTO_REBOOT_CARD=1
AUTO_REBOOT_MODEM=1
INTERVAL=30
__WD_CONF__
fi
[ -f /etc/q5g-blocked.json ] || echo '{}' > /etc/q5g-blocked.json
[ -f /etc/q5g-ttl.json ] || echo '{"enabled":false,"ttl":65,"ipv6":true,"incoming":false,"iface":"wwan0"}' > /etc/q5g-ttl.json
mkdir -p /etc/nftables.d
[ -f /etc/nftables.d/90-q5g-block.nft ] || echo '# Managed by Quantum 5G Dashboard' > /etc/nftables.d/90-q5g-block.nft
[ -f /etc/nftables.d/91-q5g-ttl.nft ] || echo '# Managed by Quantum 5G Dashboard' > /etc/nftables.d/91-q5g-ttl.nft
for f in /etc/q5g-watchdog.conf /etc/q5g-blocked.json /etc/q5g-ttl.json /etc/nftables.d/90-q5g-block.nft /etc/nftables.d/91-q5g-ttl.nft; do
	grep -qxF "$f" /etc/sysupgrade.conf 2>/dev/null || echo "$f" >> /etc/sysupgrade.conf
done

# Enable cooling fan on GPIO 517 (ZX7981PG) and persist in /etc/rc.local
if [ -d /sys/class/gpio/gpiochip512 ]; then
	[ -d /sys/class/gpio/gpio517 ] || echo 517 > /sys/class/gpio/export 2>/dev/null || true
	if [ -d /sys/class/gpio/gpio517 ]; then
		echo out > /sys/class/gpio/gpio517/direction 2>/dev/null || true
		echo 1 > /sys/class/gpio/gpio517/value 2>/dev/null || true
	fi
	if [ ! -f /etc/rc.local ]; then
		printf '[ -d /sys/class/gpio/gpio517 ] || echo 517 > /sys/class/gpio/export\necho out > /sys/class/gpio/gpio517/direction\necho 1 > /sys/class/gpio/gpio517/value\nexit 0\n' > /etc/rc.local
	elif ! grep -q 'gpio517' /etc/rc.local 2>/dev/null; then
		if grep -q '^exit 0$' /etc/rc.local 2>/dev/null; then
			sed -i '/^exit 0$/i [ -d /sys/class/gpio/gpio517 ] || echo 517 > /sys/class/gpio/export\necho out > /sys/class/gpio/gpio517/direction\necho 1 > /sys/class/gpio/gpio517/value' /etc/rc.local
		else
			printf '\n[ -d /sys/class/gpio/gpio517 ] || echo 517 > /sys/class/gpio/export\necho out > /sys/class/gpio/gpio517/direction\necho 1 > /sys/class/gpio/gpio517/value\n' >> /etc/rc.local
		fi
	fi
fi

# Configure LAN/WAN LEDs if unconfigured (ZX7981PG / 5g,cpe,V2)
led_changed=0
for spec in "led_lan2:lede:blue:lan2:lan2" "led_lan3:lede:blue:lan3:lan3" "led_wan:lede:blue:wan:wan"; do
	sec="${spec%%:*}"; rest="${spec#*:}"; sysfs="${rest%:*}"; dev="${spec##*:}"
	if [ -d "/sys/class/leds/$sysfs" ] && ! uci -q get "system.$sec" >/dev/null 2>&1; then
		uci set "system.$sec=led"
		uci set "system.$sec.name=$dev"
		uci set "system.$sec.sysfs=$sysfs"
		uci set "system.$sec.trigger=netdev"
		uci set "system.$sec.dev=$dev"
		uci set "system.$sec.mode=link tx rx"
		led_changed=1
	fi
done
if uci -q get system.led_wifi >/dev/null 2>&1; then
	uci -q delete system.led_wifi
	led_changed=1
fi
if [ -d /sys/class/leds/lede:blue:wifi ]; then
	echo none > /sys/class/leds/lede:blue:wifi/trigger 2>/dev/null || true
	echo 0 > /sys/class/leds/lede:blue:wifi/brightness 2>/dev/null || true
fi
[ "$led_changed" = "1" ] && uci commit system

ucode -c /usr/share/rpcd/ucode/luci.modem5g && echo "ucode syntax OK"
rm -rf /tmp/luci-indexcache* /tmp/luci-modulecache
/etc/init.d/rpcd restart
/etc/init.d/uhttpd restart
sysctl -p /etc/sysctl.d/99-q5g-tuning.conf >/dev/null 2>&1 || true
/etc/init.d/led restart 2>/dev/null || true
/etc/init.d/q5g-watchdog enable
/etc/init.d/q5g-watchdog restart
/etc/init.d/q5g-led enable
/etc/init.d/q5g-led restart
sleep 1
ubus -v list luci.modem5g
exit 0
'@
$tail = (($tail -replace "`r`n", "`n") -replace "__PORT__", "$Port") + "`n"
[void]$sb.Append($tail)

$script = $sb.ToString()
$script | ssh -o StrictHostKeyChecking=accept-new $Target sh -s
if ($LASTEXITCODE -ne 0) { throw "Deployment failed with exit code $LASTEXITCODE" }
Write-Host ""
Write-Host "Deployment complete!" -ForegroundColor Green
Write-Host "  Standalone Web Dashboard: http://${HostIp}:${Port}/" -ForegroundColor Cyan
Write-Host "  Alternate URL (port 80) : http://${HostIp}/dashboard/" -ForegroundColor Cyan
Write-Host "  LuCI Admin (untouched)  : http://${HostIp}/cgi-bin/luci/" -ForegroundColor Gray
