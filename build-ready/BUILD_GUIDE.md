# Hướng dẫn tích hợp Quantum 5G Dashboard vào bản Build ImmortalWrt 24.10

Thư mục `build-ready/` đã được chuẩn hóa sẵn định dạng dòng Unix (`LF`) cho cả **2 cách build**:

---

## Cách 0: Cài từ GitHub bằng 1 lệnh (Nhanh nhất)

Tại thư mục gốc mã nguồn `<immortalwrt>` (chứa `package/`, `rules.mk`):

```bash
curl -fsSL https://raw.githubusercontent.com/CHIENNT97/quantum-5g-dashboard/main/add-to-build.sh | sh
```

Hoặc dùng `feeds.conf.default` (phù hợp cả build local lẫn GitHub Actions):

```bash
grep -q 'quantum-5g-dashboard' feeds.conf.default || echo 'src-git q5g https://github.com/CHIENNT97/quantum-5g-dashboard.git' >> feeds.conf.default && ./scripts/feeds update q5g && ./scripts/feeds install quantum-5g-dashboard && echo 'CONFIG_PACKAGE_quantum-5g-dashboard=y' >> .config && make defconfig
```

---

## Cách 1: Đóng thành Package riêng trong Buildroot (Thủ công)

Ưu điểm: Tự động phân quyền `+x`, tự động kéo đủ gói phụ thuộc (`DEPENDS`), hỗ trợ giữ cấu hình khi nâng cấp firmware (`sysupgrade`).

1. Copy thư mục `build-ready/package/quantum-5g-dashboard` vào mã nguồn ImmortalWrt:
   ```bash
   cp -r package/quantum-5g-dashboard <immortalwrt>/package/
   ```
2. Chọn gói trong `make menuconfig` → **LuCI → 3. Applications → `quantum-5g-dashboard`**, hoặc thêm vào `.config`:
   ```ini
   CONFIG_PACKAGE_quantum-5g-dashboard=y
   ```
3. Build firmware bình thường (`make -j$(nproc)`). Khi nạp xong, lần boot đầu `/etc/uci-defaults/99-quantum-5g-dashboard` sẽ tự động:
   - Đặt **Web Dashboard làm trang mặc định** khi mở trực tiếp IP router (`http://<IP>/` → `/dashboard/`, vẫn giữ LuCI ở `http://<IP>/cgi-bin/luci/` và sao lưu file gốc tại `/www/index.luci.bak.html` — xử lý trong `uci-defaults` nên **không xung đột file với `luci-base`** khi build).
   - Mở thêm cổng riêng **`:8080`** (`http://<IP>:8080/`).
   - Bật `q5g-led` tự động điều khiển đèn phần cứng: **khi có 5G** → LED `4G` sáng cố định, LED `5G` nháy data (`netdev` trên `wwan0`); **khi chỉ có 4G** → LED `4G` nháy data, LED `5G` tắt; **khi mất mạng** → tắt cả hai.
   - Bật `q5g-watchdog` (mặc định ping **30s**, tự reboot card EM9191 sau 3 lần mất ping + tự reboot modem sau 3 lần nữa; đồng thời tự kiểm tra một lần và tắt `AT!IMSCONFIG` / `AT!SMSDOMAINPREF` trên EM9191 Generic để gửi/nhận SMS ổn định trên 4G/5G).
   - Khởi tạo cấu hình **Chỉnh TTL / Hop Limit** (`/etc/q5g-ttl.json`, `/etc/nftables.d/91-q5g-ttl.nft`), **Chặn MAC** (`/etc/q5g-blocked.json`, `/etc/nftables.d/90-q5g-block.nft`), MTU `1420`, DNS, TCP BBR và tự động ghi vào `/etc/sysupgrade.conf` để giữ cấu hình khi nâng cấp firmware.

---

## Cách 2: Nhúng trực tiếp bằng thư mục `files/` (Buildroot hoặc ImageBuilder)

1. Copy toàn bộ nội dung `build-ready/files/` vào `<immortalwrt>/files/`:
   ```bash
   cp -r files/* <immortalwrt>/files/
   chmod +x <immortalwrt>/files/usr/sbin/q5g-watchdog \
            <immortalwrt>/files/usr/sbin/q5g-led \
            <immortalwrt>/files/etc/init.d/q5g-watchdog \
            <immortalwrt>/files/etc/init.d/q5g-led \
            <immortalwrt>/files/etc/uci-defaults/99-quantum-5g-dashboard
   ```
2. Đảm bảo đã chọn đủ các gói phụ thuộc dưới đây trong `.config` (hoặc `PACKAGES="..."` nếu dùng ImageBuilder).

---

## Danh sách đầy đủ các gói (App / Package) cần cài theo

### 1. Bắt buộc cho Web Dashboard & API `ubus`
- `uhttpd`
- `uhttpd-mod-ubus`
- `rpcd`
- `rpcd-mod-ucode`
- `ucode`
- `ucode-mod-fs`
- `ucode-mod-ubus`
- `ucode-mod-uci`

### 2. Bắt buộc cho Modem 5G (Sierra EM9191 — MBIM + AT + SMS + USSD)
- `modemmanager` *(cung cấp `mmcli`: đọc SIM/IMEI, đổi RAT, khóa băng tần, reset card)*
- `luci-proto-modemmanager` *(khuyến nghị để cấu hình interface `5G` trên LuCI)*
- `atinout` *(hoặc `sms-tool` — đọc `AT!GSTATUS?`, `AT!NRINFO?`, `AT!LTEINFO?`, `AT+CSQ`; `luci.modem5g`/`q5g-watchdog`/`q5g-led` tự nhận cả hai)*
- `kmod-usb-net-cdc-mbim` + `mbim-utils` *(kết nối mạng `wwan0` / `/dev/cdc-wdm0`)*
- `kmod-usb-serial-option` + `kmod-usb-serial-wwan` *(tạo cổng AT `/dev/ttyUSB0`)*

### 3. Bắt buộc cho Thiết bị kết nối (Wi-Fi / LAN chính xác), Lưu lượng & Chặn MAC
- `iwinfo` *(nhận diện thiết bị kết nối Wi-Fi `ra0`/`rax0` + dBm)*
- `ip-bridge` *(cung cấp `/usr/sbin/bridge` đọc bảng FDB phân biệt chính xác cổng `LAN 1/2/3`)*
- `wrtbwmon` *(đo tốc độ tức thời & tổng dung lượng từng máy trong `/tmp/usage.db`)*
- `firewall4` *(có sẵn mặc định trên ImmortalWrt 24.10 — dùng `/etc/nftables.d/90-q5g-block.nft` để chặn MAC và `/etc/nftables.d/91-q5g-ttl.nft` để chỉnh TTL/Hop Limit IPv4+IPv6)*

### 4. Tối ưu 5G & Tiện ích phụ trợ
- `kmod-tcp-bbr` *(bật TCP BBR trong `/etc/sysctl.d/99-q5g-tuning.conf` giúp 5G mượt, giảm giật ping)*
- `curl` + `ca-bundle` *(dùng cho nút Xem IP Public HTTPS)*
- `luci-app-mtwifi-cfg` *(driver & cấu hình Wi-Fi MediaTek MT7981 `mtwifi` cho tab cài đặt Wi-Fi)*

---

## Đoạn cấu hình `.config` copy-paste nhanh

```ini
# Web Dashboard & RPC
CONFIG_PACKAGE_uhttpd=y
CONFIG_PACKAGE_uhttpd-mod-ubus=y
CONFIG_PACKAGE_rpcd=y
CONFIG_PACKAGE_rpcd-mod-ucode=y
CONFIG_PACKAGE_ucode=y
CONFIG_PACKAGE_ucode-mod-fs=y
CONFIG_PACKAGE_ucode-mod-ubus=y
CONFIG_PACKAGE_ucode-mod-uci=y

# Modem 5G (EM9191 / MBIM / AT / SMS)
CONFIG_PACKAGE_modemmanager=y
CONFIG_PACKAGE_luci-proto-modemmanager=y
CONFIG_PACKAGE_atinout=y
CONFIG_PACKAGE_mbim-utils=y
CONFIG_PACKAGE_kmod-usb-net-cdc-mbim=y
CONFIG_PACKAGE_kmod-usb-serial-option=y
CONFIG_PACKAGE_kmod-usb-serial-wwan=y

# Thiết bị kết nối (Wi-Fi/LAN), lưu lượng & chặn MAC
CONFIG_PACKAGE_iwinfo=y
CONFIG_PACKAGE_ip-bridge=y
CONFIG_PACKAGE_wrtbwmon=y
CONFIG_PACKAGE_firewall4=y

# Tối ưu 5G & Tiện ích
CONFIG_PACKAGE_kmod-tcp-bbr=y
CONFIG_PACKAGE_curl=y
CONFIG_PACKAGE_ca-bundle=y
```
