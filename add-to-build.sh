#!/bin/sh
set -eu

REPO_URL="${1:-${Q5G_REPO:-https://github.com/CHIENNT97/quantum-5g-dashboard.git}}"
BRANCH="${2:-${Q5G_BRANCH:-main}}"

if [ ! -d "package" ] || [ ! -f "rules.mk" ]; then
	echo "Error: Please run this script from the root of your ImmortalWrt / OpenWrt source directory." >&2
	exit 1
fi

TMP_DIR="$(mktemp -d)"
cleanup() {
	rm -rf "$TMP_DIR"
}
trap cleanup EXIT INT TERM

echo "[1/4] Cloning $REPO_URL (branch: $BRANCH)..."
git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$TMP_DIR/repo"

PKG_SRC="$TMP_DIR/repo/build-ready/package/quantum-5g-dashboard"
PKG_DST="package/quantum-5g-dashboard"

if [ ! -f "$PKG_SRC/Makefile" ]; then
	echo "Error: Package Makefile not found at $PKG_SRC" >&2
	exit 1
fi

echo "[2/4] Installing package into $PKG_DST..."
rm -rf "$PKG_DST"
cp -r "$PKG_SRC" "$PKG_DST"
chmod +x \
	"$PKG_DST/files/usr/sbin/q5g-watchdog" \
	"$PKG_DST/files/usr/sbin/q5g-led" \
	"$PKG_DST/files/etc/init.d/q5g-watchdog" \
	"$PKG_DST/files/etc/init.d/q5g-led" \
	"$PKG_DST/files/etc/uci-defaults/99-quantum-5g-dashboard"

echo "[3/4] Updating .config..."
if [ -f ".config" ]; then
	sed -i '/^# CONFIG_PACKAGE_quantum-5g-dashboard is not set$/d' .config
	if ! grep -qx 'CONFIG_PACKAGE_quantum-5g-dashboard=y' .config; then
		echo 'CONFIG_PACKAGE_quantum-5g-dashboard=y' >> .config
	fi
	echo "[4/4] Running make defconfig..."
	make defconfig
else
	echo 'CONFIG_PACKAGE_quantum-5g-dashboard=y' > .config
	echo "[4/4] Created .config with CONFIG_PACKAGE_quantum-5g-dashboard=y (select your target in 'make menuconfig' then run 'make defconfig')."
fi

echo "Done! quantum-5g-dashboard has been added to your build."
