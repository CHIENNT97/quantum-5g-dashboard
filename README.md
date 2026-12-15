# Quantum 5G CPE Dashboard (ImmortalWrt 24.10)

Standalone mobile-first 5G Web Dashboard (`/` & `:8080`, giữ nguyên LuCI ở `/cgi-bin/luci/`) cho router **5G CPE ZX7981PG** (`5g,cpe,V2` / MediaTek MT7981) + module **Sierra Wireless EM9191**.

## Tính năng chính
- **Theo dõi sóng 4G/5G (NSA EN-DC & SA)**: RSRP, RSRQ, SINR, RSSI, 4×4 MIMO, băng tần, băng thông tổng, Cell lân cận và ước tính khoảng cách trạm.
- **Điều khiển Modem 5G**: Khóa RAT (`Auto / 4G+5G / 5G / 4G / 3G`), Khóa băng tần (4G/5G), SMS/USSD (ModemManager + tự tắt IMS SMS trên EM9191 Generic), AT Console (`sms_tool` hoặc `atinout`).
- **5G Watchdog (`q5g-watchdog`)**: Ping giữ kết nối 30s, tự reboot card EM9191 và tự reboot CPE chống treo mạng.
- **Smart 4G/5G LED (`q5g-led`) & LED LAN/WAN**: Tự động bật đèn `4gblue` / `5gblue` (xác minh `AT!GSTATUS?` khi MBIM báo thiếu `5gnr`) và cấu hình LED `lan2`, `lan3`, `wan`.
- **Quạt làm mát & Tối ưu**: Tự kích hoạt chân quạt `GPIO 517` (`/etc/rc.local`), chỉnh TTL/Hop Limit IPv4+IPv6 (`nftables`), chặn MAC, TCP BBR, quản lý Wi-Fi `mtwifi`.

---

## Tích hợp vào bản Build ImmortalWrt bằng 1 lệnh

Đứng tại thư mục gốc mã nguồn ImmortalWrt/OpenWrt (chứa `package/`, `rules.mk`), chạy **1 trong 2 cách** sau (thay `CHIENNT97/quantum-5g-dashboard` bằng repo GitHub của bạn nếu đổi tên):

### Cách 1: Chạy trực tiếp 1 lệnh `curl | sh` (Khuyên dùng)
Tự động tải package `quantum-5g-dashboard` vào `package/`, phân quyền `+x`, thêm `CONFIG_PACKAGE_quantum-5g-dashboard=y` vào `.config` và chạy `make defconfig`:
```bash
curl -fsSL https://raw.githubusercontent.com/CHIENNT97/quantum-5g-dashboard/main/add-to-build.sh | sh
```
*(Nếu dùng repo/nhánh khác: `curl -fsSL https://raw.githubusercontent.com/<USER>/<REPO>/main/add-to-build.sh | sh -s -- https://github.com/<USER>/<REPO>.git main`)*

### Cách 2: Thêm qua `feeds.conf.default` (chuẩn OpenWrt / GitHub Actions)
```bash
grep -q 'quantum-5g-dashboard' feeds.conf.default || echo 'src-git q5g https://github.com/CHIENNT97/quantum-5g-dashboard.git' >> feeds.conf.default && ./scripts/feeds update q5g && ./scripts/feeds install quantum-5g-dashboard && echo 'CONFIG_PACKAGE_quantum-5g-dashboard=y' >> .config && make defconfig
```

Sau đó build firmware bình thường:
```bash
make -j$(nproc)
```

---

## Cài trực tiếp lên Router đang chạy (Windows PowerShell)
```powershell
.\deploy.ps1 -HostIp 192.168.6.1 -User root -Port 8080
```
Mở trình duyệt: `http://192.168.6.1/` hoặc `http://192.168.6.1:8080/` (LuCI vẫn ở `http://192.168.6.1/cgi-bin/luci/`).
