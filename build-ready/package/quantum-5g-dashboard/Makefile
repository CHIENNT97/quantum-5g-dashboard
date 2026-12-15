include $(TOPDIR)/rules.mk

PKG_NAME:=quantum-5g-dashboard
PKG_VERSION:=1.1.0
PKG_RELEASE:=1
PKG_ARCH:=all

include $(INCLUDE_DIR)/package.mk

define Package/quantum-5g-dashboard
  SECTION:=luci
  CATEGORY:=LuCI
  SUBMENU:=3. Applications
  TITLE:=Quantum 5G CPE v3 Standalone Web Dashboard & 5G Watchdog
  PKGARCH:=all
  DEPENDS:=+uhttpd +uhttpd-mod-ubus +rpcd +rpcd-mod-ucode \
    +ucode +ucode-mod-fs +ucode-mod-ubus +ucode-mod-uci \
    +modemmanager +atinout +iwinfo +ip-bridge +wrtbwmon \
    +firewall4 +curl +ca-bundle +kmod-tcp-bbr
endef

define Package/quantum-5g-dashboard/description
  Standalone bright mobile-first 5G Web Dashboard (default / & port 8080)
  with Sierra EM9191 RF telemetry, RAT/Band lock, TTL/Hop Limit (nftables),
  Wi-Fi mtwifi settings, MAC blocking, ModemManager SMS/USSD (auto EM9191
  IMS SMS fix), AT console, TCP BBR tuning, and 5G Auto-Reboot Watchdog.
endef

define Package/quantum-5g-dashboard/conffiles
/etc/q5g-watchdog.conf
/etc/q5g-blocked.json
/etc/q5g-ttl.json
/etc/nftables.d/90-q5g-block.nft
/etc/nftables.d/91-q5g-ttl.nft
endef

define Build/Compile
endef

define Package/quantum-5g-dashboard/install
	$(INSTALL_DIR) $(1)/www/dashboard
	$(INSTALL_DATA) ./files/www/dashboard/index.html $(1)/www/dashboard/
	$(INSTALL_DATA) ./files/www/dashboard/style.css $(1)/www/dashboard/
	$(INSTALL_DATA) ./files/www/dashboard/app.js $(1)/www/dashboard/

	$(INSTALL_DIR) $(1)/usr/share/rpcd/ucode
	$(INSTALL_DATA) ./files/usr/share/rpcd/ucode/luci.modem5g $(1)/usr/share/rpcd/ucode/

	$(INSTALL_DIR) $(1)/usr/share/rpcd/acl.d
	$(INSTALL_DATA) ./files/usr/share/rpcd/acl.d/luci-app-modem5g.json $(1)/usr/share/rpcd/acl.d/

	$(INSTALL_DIR) $(1)/usr/sbin
	$(INSTALL_BIN) ./files/usr/sbin/q5g-watchdog $(1)/usr/sbin/
	$(INSTALL_BIN) ./files/usr/sbin/q5g-led $(1)/usr/sbin/

	$(INSTALL_DIR) $(1)/etc/init.d
	$(INSTALL_BIN) ./files/etc/init.d/q5g-watchdog $(1)/etc/init.d/
	$(INSTALL_BIN) ./files/etc/init.d/q5g-led $(1)/etc/init.d/

	$(INSTALL_DIR) $(1)/etc/sysctl.d
	$(INSTALL_DATA) ./files/etc/sysctl.d/99-q5g-tuning.conf $(1)/etc/sysctl.d/

	$(INSTALL_DIR) $(1)/etc/uci-defaults
	$(INSTALL_BIN) ./files/etc/uci-defaults/99-quantum-5g-dashboard $(1)/etc/uci-defaults/

	$(INSTALL_DIR) $(1)/etc $(1)/etc/nftables.d
	printf 'AUTO_REBOOT_CARD=1\nAUTO_REBOOT_MODEM=1\nINTERVAL=30\n' > $(1)/etc/q5g-watchdog.conf
	printf '{}\n' > $(1)/etc/q5g-blocked.json
	printf '{"enabled":false,"ttl":65,"ipv6":true,"incoming":false,"iface":"wwan0"}\n' > $(1)/etc/q5g-ttl.json
	printf '# Managed by Quantum 5G Dashboard\n' > $(1)/etc/nftables.d/90-q5g-block.nft
	printf '# Managed by Quantum 5G Dashboard\n' > $(1)/etc/nftables.d/91-q5g-ttl.nft
endef

$(eval $(call BuildPackage,quantum-5g-dashboard))
