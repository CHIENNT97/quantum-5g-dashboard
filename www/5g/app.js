(() => {
	'use strict';

	const UBUS_URL = '/ubus';
	const HISTORY_LEN = 60;
	const VN_LTE_BANDS = new Set(['eutran-1', 'eutran-3', 'eutran-7', 'eutran-8', 'eutran-28', 'eutran-40', 'eutran-41']);
	const VN_NR_BANDS = new Set(['ngran-28', 'ngran-41', 'ngran-77', 'ngran-78']);

	const I18N = {
		vi: {
			login_sub: 'Đăng nhập quản trị ImmortalWrt (192.168.6.1)',
			username: 'Tài khoản',
			password: 'Mật khẩu',
			sign_in: 'Đăng nhập',
			cancel: 'Hủy',
			confirm: 'Xác nhận',
			tab_overview: 'Tổng quan',
			tab_rf: 'Tín hiệu & Băng tần',
			tab_clients: 'Thiết bị',
			tab_sms: 'SMS & USSD',
			tab_tools: 'Công cụ & AT',
			paused: 'Tạm dừng',
			conn_uptime: 'Thời gian kết nối',
			check_pub_ip: 'Xem IP Public',
			reconnect_5g: 'Đổi IP / Kết nối lại',
			nr_standby: '5G NR chưa kích hoạt',
			nr_standby_desc: 'Modem đang hoạt động trên 4G LTE hoặc đang ở chế độ chờ 5G NSA. Sóng 5G NR sẽ tự kết nối khi phát sinh lưu lượng hoặc trong vùng phủ sóng 5G.',
			live_traffic: 'Lưu lượng 5G thời gian thực',
			download: 'Tải xuống',
			upload: 'Tải lên',
			rf_history: 'Biểu đồ cường độ sóng (RSRP)',
			rf_history_sub: 'Theo dõi độ ổn định 4G LTE & 5G NR (60 mẫu gần nhất)',
			sys_health: 'Hệ thống & Nhiệt độ',
			storage: 'Bộ nhớ Overlay',
			eth_ports: 'Cổng Ethernet',
			align_title: 'Hỗ trợ căn chỉnh ăng-ten 5G / 4G',
			align_sub: 'Xoay vị trí đặt CPE và theo dõi chỉ số Cao nhất (Peak) để tìm hướng thu sóng tốt nhất',
			reset_peak: 'Đặt lại Peak',
			rat_title: 'Chế độ mạng (RAT Mode)',
			band_title: 'Khóa băng tần (Band Lock)',
			band_sub: 'Chọn các băng tần LTE & 5G NR muốn khóa (★ là băng tần phổ biến tại Việt Nam)',
			apply_bands: 'Áp dụng khóa băng tần',
			reset_bands: 'Mở khóa tất cả',
			cells_title: 'Trạm phát phục vụ, CA SCell & Cell lân cận',
			clients_title: 'Thiết bị kết nối mạng LAN / Wi-Fi',
			col_device: 'Thiết bị',
			col_conn: 'Kết nối',
			col_speed: 'Tốc độ (↓ / ↑)',
			col_total: 'Tổng lưu lượng (↓ / ↑)',
			col_status: 'Trạng thái',
			sms_inbox: 'Hộp thư SMS',
			refresh: 'Tải lại',
			delete_all: 'Xóa hết',
			sms_empty: 'Chưa có tin nhắn SMS nào.',
			sms_compose: 'Gửi tin nhắn SMS',
			phone_number: 'Số điện thoại nhận',
			message_content: 'Nội dung',
			send_sms: 'Gửi SMS',
			send: 'Gửi',
			hw_sim_title: 'Thông tin Modem & SIM',
			ping_title: 'Kiểm tra độ trễ (Ping)',
			power_actions: 'Điều khiển kết nối & nguồn',
			copy: 'Sao chép',
			run_cmd: 'Thực thi',
			connected: 'Đã kết nối',
			disconnected: 'Mất kết nối',
			q_exc: 'Xuất sắc',
			q_good: 'Tốt',
			q_fair: 'Trung bình',
			q_poor: 'Yếu'
		},
		en: {
			login_sub: 'ImmortalWrt Admin Login (192.168.6.1)',
			username: 'Username',
			password: 'Password',
			sign_in: 'Sign In',
			cancel: 'Cancel',
			confirm: 'Confirm',
			tab_overview: 'Overview',
			tab_rf: 'Signal & Bands',
			tab_clients: 'Clients',
			tab_sms: 'SMS & USSD',
			tab_tools: 'Tools & AT',
			paused: 'Paused',
			conn_uptime: 'Connection Uptime',
			check_pub_ip: 'Check Public IP',
			reconnect_5g: 'Reconnect / Renew IP',
			nr_standby: '5G NR Standby',
			nr_standby_desc: 'Modem is currently on 4G LTE or 5G NSA idle. 5G NR activates automatically with data traffic or 5G coverage.',
			live_traffic: 'Real-Time 5G Throughput',
			download: 'Download',
			upload: 'Upload',
			rf_history: 'Signal Strength History (RSRP)',
			rf_history_sub: 'Live 4G LTE & 5G NR signal stability (last 60 samples)',
			sys_health: 'System & Thermals',
			storage: 'Overlay Storage',
			eth_ports: 'Ethernet Ports',
			align_title: '5G / 4G Antenna Alignment Helper',
			align_sub: 'Rotate the CPE and watch Peak values to find the optimal cellular tower orientation',
			reset_peak: 'Reset Peaks',
			rat_title: 'Network Mode (RAT)',
			band_title: 'Band Locking',
			band_sub: 'Select LTE & 5G NR bands to lock (★ indicates common Vietnam carrier bands)',
			apply_bands: 'Apply Band Lock',
			reset_bands: 'Unlock All Bands',
			cells_title: 'Serving Cell, CA SCells & Neighbor Cells',
			clients_title: 'Connected LAN / Wi-Fi Clients',
			col_device: 'Device',
			col_conn: 'Connection',
			col_speed: 'Live Speed (↓ / ↑)',
			col_total: 'Total Usage (↓ / ↑)',
			col_status: 'Status',
			sms_inbox: 'SMS Inbox',
			refresh: 'Refresh',
			delete_all: 'Delete All',
			sms_empty: 'No SMS messages found.',
			sms_compose: 'Send SMS',
			phone_number: 'Recipient Phone',
			message_content: 'Message',
			send_sms: 'Send SMS',
			send: 'Send',
			hw_sim_title: 'Modem & SIM Hardware',
			ping_title: 'Ping / Latency Test',
			power_actions: 'Connection & Power Controls',
			copy: 'Copy',
			run_cmd: 'Execute',
			connected: 'Connected',
			disconnected: 'Disconnected',
			q_exc: 'Excellent',
			q_good: 'Good',
			q_fair: 'Fair',
			q_poor: 'Poor'
		}
	};

	const state = {
		sid: null,
		rpcId: 1,
		embed: new URLSearchParams(window.location.search).get('embed') === '1',
		lang: localStorage.getItem('q5g_lang') || 'vi',
		theme: localStorage.getItem('q5g_theme') || 'dark',
		pollMs: 2000,
		pollTimer: null,
		polling: false,
		activeTab: 'overview',
		showPrivacy: false,
		lastCpu: null,
		lastNet: null,
		peakDl: 0,
		peakUl: 0,
		trafficHist: [],
		rfHist: [],
		alignPeaks: { lteRsrp: null, lteSinr: null, nrRsrp: null, nrSinr: null },
		lastStatus: null,
		modemInfo: null,
		selectedBands: new Set(),
		bandsInitialized: false,
		smsLoaded: false
	};

	const $ = (id) => document.getElementById(id);
	const t = (k) => (I18N[state.lang] && I18N[state.lang][k]) || I18N.vi[k] || k;

	function esc(s) {
		return String(s ?? '').replace(/[&<>"']/g, (c) => ({
			'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
		}[c]));
	}

	function toast(msg, type = 'info') {
		const box = $('toast-container');
		const el = document.createElement('div');
		el.className = `toast ${type}`;
		el.textContent = msg;
		box.appendChild(el);
		setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 220); }, 3600);
	}

	function confirmDialog(title, msg) {
		return new Promise((resolve) => {
			$('confirm-title').textContent = title;
			$('confirm-msg').textContent = msg;
			$('confirm-modal').classList.remove('hidden');
			const done = (val) => {
				$('confirm-modal').classList.add('hidden');
				$('confirm-ok').onclick = null;
				$('confirm-cancel').onclick = null;
				resolve(val);
			};
			$('confirm-ok').onclick = () => done(true);
			$('confirm-cancel').onclick = () => done(false);
		});
	}

	// ==================== UBUS RPC ====================
	async function ubusCall(object, method, params = {}, sidOverride = null) {
		const sid = sidOverride !== null ? sidOverride : (state.sid || '00000000000000000000000000000000');
		const resp = await fetch(UBUS_URL, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				jsonrpc: '2.0',
				id: state.rpcId++,
				method: 'call',
				params: [sid, object, method, params]
			})
		});
		if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
		const data = await resp.json();
		if (data.error) {
			const err = new Error(data.error.message || 'UBUS RPC Error');
			err.code = data.error.code;
			throw err;
		}
		const res = data.result;
		if (!Array.isArray(res) || res[0] !== 0) {
			const code = Array.isArray(res) ? res[0] : -1;
			const err = new Error(`UBUS status ${code}`);
			err.ubusCode = code;
			throw err;
		}
		return res[1] || {};
	}

	async function loginUbus(username, password) {
		const res = await ubusCall('session', 'login', { username, password }, '00000000000000000000000000000000');
		if (!res.ubus_rpc_session) throw new Error('Không nhận được session');
		state.sid = res.ubus_rpc_session;
		if (!state.embed) sessionStorage.setItem('q5g_sid', state.sid);
		return state.sid;
	}

	async function verifySid(sid) {
		if (!sid) return false;
		try {
			const r = await ubusCall('session', 'access', {
				scope: 'ubus', object: 'luci.modem5g', function: 'status'
			}, sid);
			return !!r.access;
		} catch (e) {
			return false;
		}
	}

	function showLogin(msg = '') {
		stopPolling();
		$('auth-overlay').classList.remove('hidden');
		if (msg) {
			$('login-error').textContent = msg;
			$('login-error').classList.remove('hidden');
		} else {
			$('login-error').classList.add('hidden');
		}
		setTimeout(() => $('login-pass').focus(), 50);
	}

	function hideLogin() {
		$('auth-overlay').classList.add('hidden');
		$('login-error').classList.add('hidden');
	}

	// ==================== FORMATTERS ====================
	function fmtBytes(b) {
		if (b == null || isNaN(b)) return '—';
		const units = ['B', 'KB', 'MB', 'GB', 'TB'];
		let v = Number(b), i = 0;
		while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
		return `${v >= 100 || i === 0 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
	}

	function fmtSpeedBps(bytesPerSec) {
		const bits = Math.max(0, Number(bytesPerSec || 0)) * 8;
		if (bits >= 1e9) return `${(bits / 1e9).toFixed(2)} Gbps`;
		if (bits >= 1e6) return `${(bits / 1e6).toFixed(1)} Mbps`;
		if (bits >= 1e3) return `${(bits / 1e3).toFixed(0)} Kbps`;
		return `${bits.toFixed(0)} bps`;
	}

	function fmtUptime(sec) {
		sec = Math.max(0, Math.floor(Number(sec || 0)));
		const d = Math.floor(sec / 86400);
		const h = Math.floor((sec % 86400) / 3600);
		const m = Math.floor((sec % 3600) / 60);
		const s = sec % 60;
		if (d > 0) return `${d}d ${h}h ${m}m`;
		if (h > 0) return `${h}h ${m}m ${s}s`;
		return `${m}m ${s}s`;
	}

	function clampPct(v, min, max) {
		if (v == null || isNaN(v)) return 0;
		return Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));
	}

	function rsrpGrade(v) {
		if (v == null) return { cls: '', bar: 'bar-cyan', label: '—' };
		if (v >= -85) return { cls: 'q-exc', bar: 'bar-emerald', label: t('q_exc') };
		if (v >= -98) return { cls: 'q-good', bar: 'bar-cyan', label: t('q_good') };
		if (v >= -110) return { cls: 'q-fair', bar: 'bar-amber', label: t('q_fair') };
		return { cls: 'q-poor', bar: 'bar-rose', label: t('q_poor') };
	}

	function rsrqGrade(v) {
		if (v == null) return 'bar-cyan';
		if (v >= -9) return 'bar-emerald';
		if (v >= -12) return 'bar-cyan';
		if (v >= -16) return 'bar-amber';
		return 'bar-rose';
	}

	function sinrGrade(v) {
		if (v == null) return 'bar-cyan';
		if (v >= 20) return 'bar-emerald';
		if (v >= 13) return 'bar-cyan';
		if (v >= 0) return 'bar-amber';
		return 'bar-rose';
	}

	function tempBarClass(c) {
		if (c == null) return 'bar-cyan';
		if (c >= 75) return 'bar-rose';
		if (c >= 60) return 'bar-amber';
		return 'bar-emerald';
	}

	function maskSecret(str) {
		if (!str) return '—';
		if (state.showPrivacy) return str;
		if (str.length <= 6) return '••••••';
		return str.slice(0, 4) + '••••••••' + str.slice(-4);
	}

	function setBar(id, pct, cls) {
		const el = $(id);
		if (!el) return;
		el.style.width = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
		el.className = `bar-fill ${cls || 'bar-cyan'}`;
	}

	// ==================== SVG CHARTS ====================
	function renderTrafficChart() {
		const svg = $('chart-traffic');
		const hist = state.trafficHist;
		const W = 600, H = 160, padT = 16, padB = 18;
		const maxVal = Math.max(5, ...hist.map((p) => Math.max(p.dl, p.ul))) * 1.15;
		const step = W / (HISTORY_LEN - 1);

		let grid = '';
		for (let i = 0; i <= 3; i++) {
			const y = padT + ((H - padT - padB) * i) / 3;
			const lbl = ((maxVal * (3 - i)) / 3).toFixed(maxVal >= 100 ? 0 : 1);
			grid += `<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="4 4"/>`;
			grid += `<text x="6" y="${(y - 3).toFixed(1)}" fill="rgba(148,163,184,0.7)" font-size="10" font-family="monospace">${lbl} Mbps</text>`;
		}

		if (hist.length < 2) {
			svg.innerHTML = grid;
			return;
		}

		const pts = (key) => hist.map((p, i) => {
			const x = (HISTORY_LEN - hist.length + i) * step;
			const y = H - padB - ((H - padT - padB) * p[key]) / maxVal;
			return `${x.toFixed(1)},${y.toFixed(1)}`;
		}).join(' ');

		const firstX = ((HISTORY_LEN - hist.length) * step).toFixed(1);
		const baseY = (H - padB).toFixed(1);

		svg.innerHTML = `
			<defs>
				<linearGradient id="dlArea" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0%" stop-color="#22d3ee" stop-opacity="0.34"/>
					<stop offset="100%" stop-color="#22d3ee" stop-opacity="0.01"/>
				</linearGradient>
				<linearGradient id="ulArea" x1="0" y1="0" x2="0" y2="1">
					<stop offset="0%" stop-color="#a78bfa" stop-opacity="0.28"/>
					<stop offset="100%" stop-color="#a78bfa" stop-opacity="0.01"/>
				</linearGradient>
			</defs>
			${grid}
			<polygon points="${firstX},${baseY} ${pts('dl')} ${W},${baseY}" fill="url(#dlArea)"/>
			<polygon points="${firstX},${baseY} ${pts('ul')} ${W},${baseY}" fill="url(#ulArea)"/>
			<polyline points="${pts('ul')}" fill="none" stroke="#a78bfa" stroke-width="2" stroke-linejoin="round"/>
			<polyline points="${pts('dl')}" fill="none" stroke="#22d3ee" stroke-width="2.4" stroke-linejoin="round"/>
		`;
	}

	function renderRfChart() {
		const svg = $('chart-rf');
		const hist = state.rfHist;
		const W = 600, H = 160, padT = 16, padB = 18;
		const minDb = -130, maxDb = -65;
		const step = W / (HISTORY_LEN - 1);

		let grid = '';
		const ticks = [-70, -90, -110, -125];
		for (const db of ticks) {
			const y = H - padB - ((H - padT - padB) * (db - minDb)) / (maxDb - minDb);
			grid += `<line x1="0" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="4 4"/>`;
			grid += `<text x="6" y="${(y - 3).toFixed(1)}" fill="rgba(148,163,184,0.7)" font-size="10" font-family="monospace">${db} dBm</text>`;
		}

		const buildLine = (key) => {
			const segs = [];
			hist.forEach((p, i) => {
				if (p[key] == null) return;
				const x = (HISTORY_LEN - hist.length + i) * step;
				const clamped = Math.max(minDb, Math.min(maxDb, p[key]));
				const y = H - padB - ((H - padT - padB) * (clamped - minDb)) / (maxDb - minDb);
				segs.push(`${x.toFixed(1)},${y.toFixed(1)}`);
			});
			return segs.join(' ');
		};

		const ltePts = buildLine('lte');
		const nrPts = buildLine('nr');

		svg.innerHTML = `
			${grid}
			${nrPts ? `<polyline points="${nrPts}" fill="none" stroke="#a78bfa" stroke-width="2.3" stroke-linejoin="round"/>` : ''}
			${ltePts ? `<polyline points="${ltePts}" fill="none" stroke="#22d3ee" stroke-width="2.3" stroke-linejoin="round"/>` : ''}
		`;
	}

	// ==================== RENDER STATUS ====================
	function renderStatus(d) {
		state.lastStatus = d;
		const sys = d.system || {};
		const rf = d.rf || {};
		const lte = rf.lte || {};
		const nr = rf.nr5g || {};
		const net5g = (d.networks && d.networks['5G']) || {};
		const netLan = (d.networks && d.networks.lan) || {};
		const mi = state.modemInfo || {};

		// Header
		$('hdr-model').textContent = sys.model || 'Quantum 5G CPE v3';
		$('hdr-sub').textContent = `${mi.model ? mi.model.replace('Sierra Wireless ', '') : 'EM9191'} · ${sys.hostname || 'ImmortalWrt'} · ${sys.kernel ? 'Linux ' + sys.kernel : ''}`;

		// Hero Banner
		const is5g = !!nr.active;
		const isOnline = !!net5g.up;
		const techEl = $('hero-tech');
		if (!isOnline && !lte.band && !nr.band) {
			techEl.textContent = 'OFFLINE';
			techEl.className = 'tech-badge tech-off';
		} else if (is5g) {
			techEl.textContent = `5G ${nr.mode || 'NSA'} · ${rf.system_mode || 'EN-DC'}`;
			techEl.className = 'tech-badge tech-5g';
		} else {
			techEl.textContent = rf.system_mode || '4G LTE';
			techEl.className = 'tech-badge tech-4g';
		}

		const connEl = $('hero-conn-state');
		connEl.textContent = isOnline ? t('connected') : t('disconnected');
		connEl.className = `status-pill ${isOnline ? 'online' : 'offline'}`;

		// Spectrum summary
		const lteBwNum = parseFloat(lte.bw) || 0;
		const nrBwNum = is5g ? (parseFloat(nr.dl_bw) || 0) : 0;
		const totalBw = lteBwNum + nrBwNum;
		const bandsTxt = [lte.band, is5g ? nr.band : null].filter(Boolean).join(' + ');
		$('hero-spectrum').textContent = totalBw > 0 ? `${totalBw} MHz (${bandsTxt})` : (bandsTxt || '—');

		$('hero-operator').textContent = mi.operator_name || (rf.cells?.serving ? `${rf.cells.serving.mcc}${rf.cells.serving.mnc}` : '—');
		$('hero-plmn').textContent = mi.operator_code ? `PLMN ${mi.operator_code}` : (rf.cells?.serving ? `PLMN ${rf.cells.serving.mcc}${rf.cells.serving.mnc}` : '');
		$('hero-wan-ip').textContent = (net5g.ipv4 && net5g.ipv4[0]) || '—';
		$('hero-gw').textContent = net5g.gateway || '—';
		$('hero-dns').textContent = (net5g.dns && net5g.dns.length) ? net5g.dns.join(', ') : '—';
		$('hero-wan-uptime').textContent = net5g.up ? fmtUptime(net5g.uptime) : '—';

		// LTE RF Card
		$('lte-band-chip').textContent = lte.band ? `${lte.band}${lte.bw ? ' · ' + lte.bw : ''}` : 'LTE —';
		$('lte-cell-summary').textContent = `PCI ${lte.pci ?? '—'} · EARFCN ${lte.rx_chan ?? '—'}${lte.tx_chan ? ' / ' + lte.tx_chan : ''}`;
		const lq = rsrpGrade(lte.rsrp);
		$('lte-quality').textContent = lq.label;
		$('lte-quality').className = `quality-badge ${lq.cls}`;

		$('lte-rsrp').textContent = lte.rsrp != null ? `${lte.rsrp} dBm` : '—';
		setBar('lte-rsrp-bar', clampPct(lte.rsrp, -135, -65), lq.bar);
		$('lte-rsrq').textContent = lte.rsrq != null ? `${lte.rsrq} dB` : '—';
		setBar('lte-rsrq-bar', clampPct(lte.rsrq, -20, -3), rsrqGrade(lte.rsrq));
		$('lte-sinr').textContent = lte.sinr != null ? `${lte.sinr} dB` : '—';
		setBar('lte-sinr-bar', clampPct(lte.sinr, -5, 30), sinrGrade(lte.sinr));
		$('lte-rssi-tx').textContent = `${lte.rssi != null ? lte.rssi : '—'} / ${lte.tx_power != null ? lte.tx_power : '—'}`;
		setBar('lte-rssi-bar', clampPct(lte.rssi, -110, -45), 'bar-cyan');

		$('lte-cid').textContent = lte.cell_hex || '—';
		$('lte-enb').textContent = lte.enb_id != null ? `${lte.enb_id} / S${lte.sector_id}` : '—';
		$('lte-tac').textContent = lte.tac_dec != null ? `${lte.tac_dec} (0x${lte.tac_hex})` : '—';
		$('lte-rrc').textContent = (rf.rrc_state || '—').replace('RRC ', '');

		// LTE 4-antenna diversity
		const lteMimo = $('lte-mimo-bars');
		lteMimo.innerHTML = (lte.pcc_rx || []).map((a) => {
			const active = a.rsrp != null || a.rssi != null;
			const pct = clampPct(a.rsrp ?? a.rssi, -130, -60);
			const gr = rsrpGrade(a.rsrp);
			return `<div class="mimo-cell ${active ? '' : 'inactive'}">
				<div class="mimo-cell-head"><span>Rx${a.id}</span><span class="mono">${a.rssi != null ? a.rssi : '—'}</span></div>
				<div class="mimo-cell-val mono">${a.rsrp != null ? a.rsrp + ' dBm' : '—'}</div>
				<div class="bar-track"><div class="bar-fill ${active ? gr.bar : ''}" style="width:${active ? pct.toFixed(0) : 0}%"></div></div>
			</div>`;
		}).join('');

		// 5G NR Card
		$('nr-band-chip').textContent = is5g ? `${nr.band}${nr.dl_bw ? ' · ' + nr.dl_bw : ''}` : '5G NR';
		$('nr-mode-label').textContent = is5g ? `(${nr.mode || 'NSA'})` : '(Standby)';
		$('nr-cell-summary').textContent = is5g
			? `ARFCN ${nr.rx_chan ?? '—'} · MIMO ${nr.dl_mimo ?? '—'}×${nr.ul_mimo ?? '—'}`
			: '—';

		if (is5g) {
			$('nr-active-body').classList.remove('hidden');
			$('nr-idle-body').classList.add('hidden');
			const nq = rsrpGrade(nr.rsrp);
			$('nr-quality').textContent = nq.label;
			$('nr-quality').className = `quality-badge ${nq.cls}`;

			$('nr-rsrp').textContent = nr.rsrp != null ? `${nr.rsrp} dBm` : '—';
			setBar('nr-rsrp-bar', clampPct(nr.rsrp, -135, -65), nq.bar);
			$('nr-rsrq').textContent = nr.rsrq != null ? `${nr.rsrq} dB` : '—';
			setBar('nr-rsrq-bar', clampPct(nr.rsrq, -20, -3), rsrqGrade(nr.rsrq));
			$('nr-sinr').textContent = nr.sinr != null ? `${nr.sinr} dB` : '—';
			setBar('nr-sinr-bar', clampPct(nr.sinr, -5, 30), sinrGrade(nr.sinr));
			$('nr-tx').textContent = nr.tx_power != null ? `${nr.tx_power} dBm` : '—';
			setBar('nr-tx-bar', clampPct(nr.tx_power, -20, 26), 'bar-violet');

			$('nr-bw').textContent = `${nr.dl_bw || '—'} / ${nr.ul_bw || '—'}`;
			$('nr-mimo').textContent = nr.dl_mimo != null ? `DL ${nr.dl_mimo}× / UL ${nr.ul_mimo ?? 1}×` : '—';
			$('nr-arfcn').textContent = nr.rx_chan ?? '—';
			$('nr-ims').textContent = rf.ims_reg || '—';

			const nrRx = nr.rx_rssi || [null, null, null, null];
			$('nr-mimo-bars').innerHTML = nrRx.map((val, idx) => {
				const active = val != null;
				const pct = clampPct(val, -115, -50);
				return `<div class="mimo-cell ${active ? '' : 'inactive'}">
					<div class="mimo-cell-head"><span>Rx${idx}</span><span>Sub-6</span></div>
					<div class="mimo-cell-val mono">${active ? val + ' dBm' : '—'}</div>
					<div class="bar-track"><div class="bar-fill bar-violet" style="width:${active ? pct.toFixed(0) : 0}%"></div></div>
				</div>`;
			}).join('');
		} else {
			$('nr-active-body').classList.add('hidden');
			$('nr-idle-body').classList.remove('hidden');
			$('nr-quality').textContent = 'Idle';
			$('nr-quality').className = 'quality-badge';
		}

		// Traffic calculation
		const nowMs = Date.now();
		const rx = net5g.rx_bytes || 0;
		const tx = net5g.tx_bytes || 0;
		let dlMbps = 0, ulMbps = 0;
		if (state.lastNet) {
			const dt = (nowMs - state.lastNet.t) / 1000;
			if (dt >= 0.4) {
				const dlBps = Math.max(0, rx - state.lastNet.rx) / dt;
				const ulBps = Math.max(0, tx - state.lastNet.tx) / dt;
				dlMbps = (dlBps * 8) / 1e6;
				ulMbps = (ulBps * 8) / 1e6;
				if (dlMbps > state.peakDl) state.peakDl = dlMbps;
				if (ulMbps > state.peakUl) state.peakUl = ulMbps;
				state.trafficHist.push({ dl: dlMbps, ul: ulMbps });
				if (state.trafficHist.length > HISTORY_LEN) state.trafficHist.shift();
				$('speed-dl').textContent = fmtSpeedBps(dlBps);
				$('speed-ul').textContent = fmtSpeedBps(ulBps);
				$('peak-dl').textContent = `Peak ${state.peakDl.toFixed(1)} Mbps`;
				$('peak-ul').textContent = `Peak ${state.peakUl.toFixed(1)} Mbps`;
				renderTrafficChart();
				state.lastNet = { t: nowMs, rx, tx };
			}
		} else {
			state.lastNet = { t: nowMs, rx, tx };
			renderTrafficChart();
		}
		$('traffic-iface').textContent = `${net5g.device || 'wwan0'} · ↓ ${fmtBytes(rx)} / ↑ ${fmtBytes(tx)}`;

		// RF history chart
		state.rfHist.push({ lte: lte.rsrp, nr: is5g ? nr.rsrp : null });
		if (state.rfHist.length > HISTORY_LEN) state.rfHist.shift();
		$('hist-lte-val').textContent = lte.rsrp != null ? `${lte.rsrp} dBm` : '—';
		$('hist-nr-val').textContent = (is5g && nr.rsrp != null) ? `${nr.rsrp} dBm` : '—';
		renderRfChart();

		// System & Thermal
		$('sys-uptime').textContent = `Up ${fmtUptime(sys.uptime)}`;
		const cTemp = sys.cpu_temp;
		const mTemp = rf.temperature;
		$('temp-cpu').textContent = cTemp != null ? `${cTemp.toFixed(1)}°C` : '—';
		setBar('temp-cpu-bar', clampPct(cTemp, 25, 95), tempBarClass(cTemp));
		$('temp-modem').textContent = mTemp != null ? `${mTemp.toFixed(1)}°C` : '—';
		setBar('temp-modem-bar', clampPct(mTemp, 25, 95), tempBarClass(mTemp));

		// CPU %
		if (sys.cpu && sys.cpu.total) {
			if (state.lastCpu) {
				const dTot = sys.cpu.total - state.lastCpu.total;
				const dIdle = sys.cpu.idle - state.lastCpu.idle;
				if (dTot > 0) {
					const pct = Math.max(0, Math.min(100, ((dTot - dIdle) / dTot) * 100));
					$('sys-cpu').textContent = `${pct.toFixed(1)}%`;
					setBar('sys-cpu-bar', pct, pct > 80 ? 'bar-rose' : 'bar-cyan');
				}
			}
			state.lastCpu = sys.cpu;
		}

		// Memory
		const mem = sys.memory || {};
		const memPct = mem.total ? (mem.used / mem.total) * 100 : 0;
		$('sys-ram').textContent = `${fmtBytes(mem.used)} / ${fmtBytes(mem.total)} (${memPct.toFixed(0)}%)`;
		setBar('sys-ram-bar', memPct, memPct > 85 ? 'bar-rose' : 'bar-violet');

		// Storage
		const stg = sys.storage || {};
		$('sys-storage').textContent = `${fmtBytes(stg.used)} / ${fmtBytes(stg.total)} (${stg.pct || 0}%)`;
		setBar('sys-storage-bar', stg.pct || 0, (stg.pct || 0) > 85 ? 'bar-rose' : 'bar-emerald');

		// Conntrack
		const ct = sys.conntrack || {};
		const ctPct = ct.max ? (ct.count / ct.max) * 100 : 0;
		$('sys-ct').textContent = `${ct.count || 0} / ${ct.max || 0}`;
		setBar('sys-ct-bar', ctPct, ctPct > 80 ? 'bar-rose' : 'bar-amber');

		if (Array.isArray(sys.load)) {
			$('sys-load').textContent = sys.load.map((v) => Number(v).toFixed(2)).join('  ');
		}

		// Ethernet Ports
		$('lan-ip-pill').textContent = `LAN ${(netLan.ipv4 && netLan.ipv4[0]) || '192.168.6.1'}`;
		$('ports-grid').innerHTML = (d.ports || []).map((p) => `
			<div class="port-tile ${p.up ? 'up' : ''}">
				<div class="port-head">
					<span class="port-name">${esc(p.name)}</span>
					<span class="port-dot"></span>
				</div>
				<div class="port-speed mono">${p.up ? (p.speed ? p.speed + ' Mbps' : 'UP') : 'Không kết nối'}</div>
				<div class="port-bytes mono">↓ ${fmtBytes(p.rx_bytes)} · ↑ ${fmtBytes(p.tx_bytes)}</div>
			</div>
		`).join('');

		// Wi-Fi
		const radios = d.wifi || [];
		const wifiTotal = radios.reduce((acc, r) => acc + (r.clients || 0), 0);
		$('wifi-total-clients').textContent = `${wifiTotal} thiết bị`;
		$('wifi-stack').innerHTML = radios.map((r) => {
			const isOpen = !r.encryption || r.encryption.toLowerCase() === 'none';
			return `<div class="wifi-tile">
				<div class="wifi-top">
					<span class="wifi-ssid">${esc(r.ssid || r.dev)}</span>
					<span class="wifi-band ${r.band.includes('5') ? 'b5' : ''}">${esc(r.band)} · ${esc(r.htmode || '')}</span>
				</div>
				<div class="wifi-meta mono">
					<span>CH ${esc(r.channel || '—')}</span>
					<span>${esc(r.bitrate || '—')}</span>
					<span>${esc(r.txpower || '—')}</span>
					<span>${r.clients} clients</span>
				</div>
				<div class="wifi-meta">
					<span class="${isOpen ? 'wifi-warn' : ''}">${isOpen ? '⚠ Wi-Fi mở (chưa đặt mật khẩu)' : '🔒 ' + esc(r.encryption)}</span>
				</div>
			</div>`;
		}).join('');

		// Antenna Alignment HUD
		updateAlignment(lte.rsrp, lte.sinr, is5g ? nr.rsrp : null, is5g ? nr.sinr : null);

		// Cells Table
		renderCellsTable(rf.cells, lte, nr);

		// Clients Table
		renderClients(d.clients || []);

		// AT port label
		if (d.at_port) $('at-port-label').textContent = `Cổng: ${d.at_port}`;
	}

	function updateAlignment(lRsrp, lSinr, nRsrp, nSinr) {
		const pk = state.alignPeaks;
		if (lRsrp != null && (pk.lteRsrp == null || lRsrp > pk.lteRsrp)) pk.lteRsrp = lRsrp;
		if (lSinr != null && (pk.lteSinr == null || lSinr > pk.lteSinr)) pk.lteSinr = lSinr;
		if (nRsrp != null && (pk.nrRsrp == null || nRsrp > pk.nrRsrp)) pk.nrRsrp = nRsrp;
		if (nSinr != null && (pk.nrSinr == null || nSinr > pk.nrSinr)) pk.nrSinr = nSinr;

		$('al-lte-rsrp').textContent = lRsrp != null ? `${lRsrp} dBm` : '—';
		$('al-lte-rsrp-pk').textContent = pk.lteRsrp != null ? `${pk.lteRsrp} dBm` : '—';
		$('al-lte-sinr').textContent = lSinr != null ? `${lSinr} dB` : '—';
		$('al-lte-sinr-pk').textContent = pk.lteSinr != null ? `${pk.lteSinr} dB` : '—';
		$('al-nr-rsrp').textContent = nRsrp != null ? `${nRsrp} dBm` : '—';
		$('al-nr-rsrp-pk').textContent = pk.nrRsrp != null ? `${pk.nrRsrp} dBm` : '—';
		$('al-nr-sinr').textContent = nSinr != null ? `${nSinr} dB` : '—';
		$('al-nr-sinr-pk').textContent = pk.nrSinr != null ? `${pk.nrSinr} dB` : '—';
	}

	function renderCellsTable(cells, lte, nr) {
		const rows = [];
		if (cells?.serving) {
			const s = cells.serving;
			rows.push(`<tr>
				<td><span class="tag tag-cyan">LTE Serving</span></td>
				<td class="mono">B${s.band ?? '—'} · ${s.earfcn ?? '—'}</td>
				<td class="mono"><strong>${s.pci ?? '—'}</strong></td>
				<td class="mono">${s.rsrp ?? '—'}</td>
				<td class="mono">${s.rsrq ?? '—'}</td>
				<td class="mono">${s.rssi ?? '—'}</td>
				<td class="mono">${lte.sinr ?? s.snr ?? '—'}</td>
			</tr>`);
		}
		if (nr?.active) {
			rows.push(`<tr>
				<td><span class="tag tag-violet">5G NR ${esc(nr.mode || 'NSA')}</span></td>
				<td class="mono">${esc(nr.band || '—')} · ${nr.rx_chan ?? '—'}</td>
				<td class="mono">—</td>
				<td class="mono">${nr.rsrp ?? '—'}</td>
				<td class="mono">${nr.rsrq ?? '—'}</td>
				<td class="mono">${(nr.rx_rssi && nr.rx_rssi[0] != null) ? nr.rx_rssi[0] : '—'}</td>
				<td class="mono">${nr.sinr ?? '—'}</td>
			</tr>`);
		}
		for (const sc of (cells?.scells || [])) {
			rows.push(`<tr>
				<td><span class="tag tag-emerald">CA SCell</span></td>
				<td class="mono">B${sc.band ?? '—'} · ${sc.earfcn ?? '—'}</td>
				<td class="mono">${sc.pci ?? '—'}</td>
				<td class="mono">${sc.rsrp ?? '—'}</td>
				<td class="mono">—</td>
				<td class="mono">${sc.rssi ?? '—'}</td>
				<td class="mono">${sc.sinr ?? '—'}</td>
			</tr>`);
		}
		for (const n of (cells?.intrafreq || [])) {
			rows.push(`<tr>
				<td><span class="tag tag-muted">IntraFreq</span></td>
				<td class="mono">${cells?.serving?.earfcn ?? '—'}</td>
				<td class="mono">${n.pci ?? '—'}</td>
				<td class="mono">${n.rsrp ?? '—'}</td>
				<td class="mono">${n.rsrq ?? '—'}</td>
				<td class="mono">${n.rssi ?? '—'}</td>
				<td class="mono">—</td>
			</tr>`);
		}
		for (const n of (cells?.interfreq || [])) {
			rows.push(`<tr>
				<td><span class="tag tag-muted">InterFreq</span></td>
				<td class="mono">${n.earfcn ?? '—'}</td>
				<td class="mono">${n.pci ?? '—'}</td>
				<td class="mono">${n.rsrp ?? '—'}</td>
				<td class="mono">${n.rsrq ?? '—'}</td>
				<td class="mono">${n.rssi ?? '—'}</td>
				<td class="mono">—</td>
			</tr>`);
		}
		$('cells-tbody').innerHTML = rows.length
			? rows.join('')
			: '<tr><td colspan="7" class="muted center">Không có dữ liệu cell</td></tr>';
	}

	function renderClients(clients) {
		const q = ($('client-search')?.value || '').trim().toLowerCase();
		$('nav-client-count').textContent = clients.length;
		const sumIn = clients.reduce((a, c) => a + (c.total_in || 0), 0);
		const sumOut = clients.reduce((a, c) => a + (c.total_out || 0), 0);
		$('clients-summary').textContent = `${clients.length} thiết bị · Tổng: ↓ ${fmtBytes(sumIn)} / ↑ ${fmtBytes(sumOut)}`;

		const filtered = clients.filter((c) => {
			if (!q) return true;
			return (c.hostname || '').toLowerCase().includes(q)
				|| (c.ip || '').toLowerCase().includes(q)
				|| (c.mac || '').toLowerCase().includes(q);
		}).sort((a, b) => (b.total_in + b.total_out) - (a.total_in + a.total_out));

		$('clients-tbody').innerHTML = filtered.length ? filtered.map((c) => {
			const connTag = c.wifi
				? `<span class="tag tag-violet">Wi-Fi ${esc(c.wifi.band)} (${c.wifi.signal} dBm)</span>`
				: `<span class="tag tag-cyan">LAN (${esc(c.iface || 'br-lan')})</span>`;
			const isOnline = c.state === 'REACHABLE' || c.state === 'DELAY';
			const stTag = isOnline
				? '<span class="tag tag-emerald">Online</span>'
				: `<span class="tag tag-muted">${esc(c.state || 'Idle')}</span>`;
			return `<tr>
				<td><strong>${esc(c.hostname || 'Thiết bị không tên')}</strong></td>
				<td class="mono">${esc(c.ip || '—')}</td>
				<td class="mono muted">${esc(c.mac)}</td>
				<td>${connTag}</td>
				<td class="mono">↓ ${fmtSpeedBps(c.speed_in)} / ↑ ${fmtSpeedBps(c.speed_out)}</td>
				<td class="mono">↓ ${fmtBytes(c.total_in)} / ↑ ${fmtBytes(c.total_out)}</td>
				<td>${stTag}</td>
			</tr>`;
		}).join('') : '<tr><td colspan="7" class="muted center">Không tìm thấy thiết bị phù hợp</td></tr>';
	}

	// ==================== MODEM INFO & BANDS ====================
	function renderModemInfo(m) {
		state.modemInfo = m;
		$('rat-current').textContent = `Hiện tại: ${m.current_modes || '—'}`;

		// Highlight active RAT button
		const cm = (m.current_modes || '').toLowerCase();
		document.querySelectorAll('#rat-grid .rat-btn').forEach((btn) => {
			const mode = btn.dataset.mode;
			let active = false;
			if (mode === 'auto' && cm.includes('3g') && cm.includes('4g') && cm.includes('5g')) active = true;
			else if (mode === '4g5g' && !cm.includes('3g') && cm.includes('4g') && cm.includes('5g')) active = true;
			else if (mode === '5g' && cm === 'allowed: 5g; preferred: none') active = true;
			else if (mode === '4g' && cm === 'allowed: 4g; preferred: none') active = true;
			else if (mode === '3g' && cm === 'allowed: 3g; preferred: none') active = true;
			btn.classList.toggle('active', active);
		});

		// Render band lock matrix
		const sup = m.supported_bands || [];
		const cur = new Set(m.current_bands || []);
		if (!state.bandsInitialized) {
			state.selectedBands = new Set(cur);
			state.bandsInitialized = true;
		}
		const nrBands = sup.filter((b) => b.startsWith('ngran-')).sort((a, b) => parseInt(a.slice(6)) - parseInt(b.slice(6)));
		const lteBands = sup.filter((b) => b.startsWith('eutran-')).sort((a, b) => parseInt(a.slice(7)) - parseInt(b.slice(7)));

		const makePills = (list, isNr) => list.map((b) => {
			const num = b.split('-')[1];
			const label = isNr ? `n${num}` : `B${num}`;
			const isVn = isNr ? VN_NR_BANDS.has(b) : VN_LTE_BANDS.has(b);
			const sel = state.selectedBands.has(b);
			return `<button type="button" class="band-pill ${isNr ? 'nr' : ''} ${sel ? 'selected' : ''}" data-band="${esc(b)}">${label}${isVn ? '<span class="star">★</span>' : ''}</button>`;
		}).join('');

		$('bands-5g').innerHTML = makePills(nrBands, true) || '<span class="muted">—</span>';
		$('bands-4g').innerHTML = makePills(lteBands, false) || '<span class="muted">—</span>';

		// Hardware & SIM table
		const rows = [
			['Nhà sản xuất', m.manufacturer || '—'],
			['Model Modem', m.model || '—'],
			['Firmware Modem', m.revision || '—'],
			['IMEI', maskSecret(m.imei)],
			['Số điện thoại SIM', maskSecret((m.own_numbers || []).join(', '))],
			['Nhà mạng', `${m.operator_name || '—'} (${m.operator_code || '—'})`],
			['Trạng thái đăng ký', `${m.registration || '—'} / ${m.packet_service || '—'}`],
			['SIM ICCID', maskSecret(m.sim?.iccid)],
			['SIM IMSI', maskSecret(m.sim?.imsi)],
			['APN đang dùng', m.bearer?.apn || '—'],
			['Chế độ IP Bearer', m.bearer?.ip_type || '—'],
			['Cổng AT', m.at_port || '/dev/ttyUSB0']
		];
		$('modem-hw-info').innerHTML = rows.map(([k, v]) =>
			`<div class="info-row"><span>${esc(k)}</span><strong class="mono">${esc(v)}</strong></div>`
		).join('');
	}

	// ==================== POLLING ====================
	async function loadModemInfo() {
		try {
			const info = await ubusCall('luci.modem5g', 'modem_info');
			renderModemInfo(info);
		} catch (e) {
			handleRpcError(e);
		}
	}

	async function pollOnce(manual = false) {
		if (state.polling || !state.sid) return;
		state.polling = true;
		if (manual) $('btn-refresh').classList.add('spinning');
		try {
			const data = await ubusCall('luci.modem5g', 'status');
			renderStatus(data);
			$('live-dot').className = state.pollMs > 0 ? 'pulse-dot' : 'pulse-dot paused';
		} catch (e) {
			$('live-dot').className = 'pulse-dot err';
			handleRpcError(e);
		} finally {
			state.polling = false;
			if (manual) $('btn-refresh').classList.remove('spinning');
		}
	}

	function handleRpcError(e) {
		if (e && (e.ubusCode === 6 || e.code === -32002)) {
			state.sid = null;
			if (!state.embed) sessionStorage.removeItem('q5g_sid');
			showLogin('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
		}
	}

	function startPolling() {
		stopPolling();
		if (state.pollMs > 0) {
			$('live-dot').className = 'pulse-dot';
			state.pollTimer = setInterval(() => pollOnce(false), state.pollMs);
		} else {
			$('live-dot').className = 'pulse-dot paused';
		}
	}

	function stopPolling() {
		if (state.pollTimer) {
			clearInterval(state.pollTimer);
			state.pollTimer = null;
		}
	}

	// ==================== SMS ====================
	async function loadSms() {
		$('sms-list').innerHTML = '<div class="empty-box"><p class="muted">Đang tải hộp thư SMS...</p></div>';
		try {
			const res = await ubusCall('luci.modem5g', 'sms_list');
			$('sms-storage').textContent = `Bộ nhớ ${res.storage || 'ME'}: ${res.used || 0} / ${res.total || 0}`;
			const msgs = res.messages || [];
			if (!msgs.length) {
				$('sms-list').innerHTML = `<div class="empty-box"><p class="muted">${esc(t('sms_empty'))}</p></div>`;
				return;
			}
			$('sms-list').innerHTML = msgs.map((m) => `
				<div class="sms-item">
					<div class="sms-head">
						<div>
							<span class="sms-sender mono">${esc(m.sender || 'Unknown')}</span>
							<span class="sms-time mono"> · ${esc(m.timestamp || '')}</span>
						</div>
						<button class="btn btn-sm btn-danger-soft sms-del-btn" data-idx="${esc(m.index)}">Xóa</button>
					</div>
					<div class="sms-body">${esc(m.content || '')}</div>
				</div>
			`).join('');
		} catch (e) {
			$('sms-list').innerHTML = '<div class="empty-box"><p class="txt-rose">Không thể đọc SMS từ modem.</p></div>';
		}
	}

	// ==================== APPLY THEME & LANG ====================
	function applyTheme() {
		document.documentElement.setAttribute('data-theme', state.theme);
		localStorage.setItem('q5g_theme', state.theme);
		$('icon-sun').classList.toggle('hidden', state.theme !== 'dark');
		$('icon-moon').classList.toggle('hidden', state.theme === 'dark');
	}

	function applyLang() {
		localStorage.setItem('q5g_lang', state.lang);
		$('btn-lang').textContent = state.lang.toUpperCase();
		document.querySelectorAll('[data-i18n]').forEach((el) => {
			el.textContent = t(el.dataset.i18n);
		});
		if (state.lastStatus) renderStatus(state.lastStatus);
	}

	// ==================== EVENTS ====================
	function bindEvents() {
		// Tabs
		$('nav-tabs').addEventListener('click', (ev) => {
			const btn = ev.target.closest('.nav-tab');
			if (!btn) return;
			const tab = btn.dataset.tab;
			state.activeTab = tab;
			document.querySelectorAll('.nav-tab').forEach((b) => b.classList.toggle('active', b === btn));
			document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tab}`));
			if (tab === 'sms' && !state.smsLoaded) {
				state.smsLoaded = true;
				loadSms();
			}
		});

		// Poll rate & refresh
		$('poll-rate').addEventListener('change', (ev) => {
			state.pollMs = parseInt(ev.target.value, 10) || 0;
			startPolling();
		});
		$('btn-refresh').addEventListener('click', () => {
			pollOnce(true);
			loadModemInfo();
		});

		// Theme & Lang
		$('btn-theme').addEventListener('click', () => {
			state.theme = state.theme === 'dark' ? 'light' : 'dark';
			applyTheme();
		});
		$('btn-lang').addEventListener('click', () => {
			state.lang = state.lang === 'vi' ? 'en' : 'vi';
			applyLang();
		});

		// Logout
		$('btn-logout').addEventListener('click', () => {
			state.sid = null;
			sessionStorage.removeItem('q5g_sid');
			showLogin();
		});

		// Login submit
		$('login-form').addEventListener('submit', async (ev) => {
			ev.preventDefault();
			const btn = $('login-btn');
			btn.disabled = true;
			$('login-error').classList.add('hidden');
			try {
				await loginUbus($('login-user').value.trim(), $('login-pass').value);
				hideLogin();
				$('login-pass').value = '';
				await bootAuthenticated();
			} catch (e) {
				$('login-error').textContent = 'Sai tài khoản hoặc mật khẩu!';
				$('login-error').classList.remove('hidden');
			} finally {
				btn.disabled = false;
			}
		});

		// Hero Quick Actions
		$('btn-check-pubip').addEventListener('click', async () => {
			const btn = $('btn-check-pubip');
			btn.disabled = true;
			$('hero-pub-ip').textContent = 'Đang kiểm tra...';
			try {
				const r = await ubusCall('luci.modem5g', 'public_ip');
				if (r.ok) {
					$('hero-pub-ip').textContent = `${r.ip}${r.city ? ' · ' + r.city : ''}`;
					toast(`IP Public: ${r.ip}${r.org ? ' (' + r.org + ')' : ''}`, 'ok');
				} else {
					$('hero-pub-ip').textContent = 'Lỗi';
					toast(r.error || 'Không kiểm tra được IP Public', 'err');
				}
			} catch (e) {
				$('hero-pub-ip').textContent = 'Lỗi';
			} finally {
				btn.disabled = false;
			}
		});

		$('btn-quick-ping').addEventListener('click', async () => {
			const btn = $('btn-quick-ping');
			btn.disabled = true;
			$('quick-ping-label').textContent = 'Pinging...';
			try {
				const r = await ubusCall('luci.modem5g', 'ping_test', { host: '1.1.1.1', count: 3 });
				if (r.ok) {
					$('quick-ping-label').textContent = `1.1.1.1 · ${r.avg_ms.toFixed(0)} ms`;
					toast(`Ping 1.1.1.1: avg ${r.avg_ms.toFixed(1)} ms (loss ${r.loss}%)`, 'ok');
				} else {
					$('quick-ping-label').textContent = 'Ping thất bại';
					toast('Ping 1.1.1.1 không phản hồi', 'err');
				}
			} finally {
				btn.disabled = false;
			}
		});

		$('btn-quick-reconnect').addEventListener('click', () => triggerAction('reconnect_5g'));

		// Alignment Reset Peak
		$('btn-reset-peak').addEventListener('click', () => {
			state.alignPeaks = { lteRsrp: null, lteSinr: null, nrRsrp: null, nrSinr: null };
			if (state.lastStatus) renderStatus(state.lastStatus);
			toast('Đã đặt lại giá trị Peak', 'ok');
		});

		// RAT Mode
		$('rat-grid').addEventListener('click', async (ev) => {
			const btn = ev.target.closest('.rat-btn');
			if (!btn) return;
			const mode = btn.dataset.mode;
			const ok = await confirmDialog('Đổi chế độ mạng', `Chuyển modem sang chế độ "${btn.querySelector('strong').textContent}"? Kết nối có thể gián đoạn vài giây.`);
			if (!ok) return;
			try {
				const r = await ubusCall('luci.modem5g', 'set_mode', { mode });
				toast(r.ok ? 'Đã cập nhật chế độ mạng thành công!' : (r.output || r.error || 'Lỗi đổi chế độ'), r.ok ? 'ok' : 'err');
				setTimeout(() => { loadModemInfo(); pollOnce(true); }, 2000);
			} catch (e) {
				toast('Lỗi gửi lệnh đổi chế độ mạng', 'err');
			}
		});

		// Band Pills toggle
		['bands-5g', 'bands-4g'].forEach((id) => {
			$(id).addEventListener('click', (ev) => {
				const pill = ev.target.closest('.band-pill');
				if (!pill) return;
				const b = pill.dataset.band;
				if (state.selectedBands.has(b)) state.selectedBands.delete(b);
				else state.selectedBands.add(b);
				pill.classList.toggle('selected', state.selectedBands.has(b));
			});
		});

		$('btn-apply-bands').addEventListener('click', async () => {
			const selected = Array.from(state.selectedBands);
			if (!selected.length) return toast('Hãy chọn ít nhất 1 băng tần!', 'warn');
			const ok = await confirmDialog('Áp dụng khóa băng tần', `Khóa modem vào ${selected.length} băng tần đã chọn?`);
			if (!ok) return;
			try {
				const r = await ubusCall('luci.modem5g', 'set_bands', { bands: selected.join('|') });
				toast(r.ok ? 'Đã áp dụng khóa băng tần!' : (r.output || r.error || 'Thất bại'), r.ok ? 'ok' : 'err');
				setTimeout(() => { state.bandsInitialized = false; loadModemInfo(); pollOnce(true); }, 2500);
			} catch (e) {
				toast('Lỗi áp dụng băng tần', 'err');
			}
		});

		$('btn-reset-bands').addEventListener('click', async () => {
			const ok = await confirmDialog('Mở khóa tất cả băng tần', 'Khôi phục tất cả băng tần 3G/4G/5G mặc định của modem EM9191?');
			if (!ok) return;
			try {
				const r = await ubusCall('luci.modem5g', 'set_bands', { bands: 'all' });
				toast(r.ok ? 'Đã mở khóa toàn bộ băng tần!' : (r.output || r.error || 'Thất bại'), r.ok ? 'ok' : 'err');
				setTimeout(() => { state.bandsInitialized = false; loadModemInfo(); pollOnce(true); }, 2500);
			} catch (e) {
				toast('Lỗi khôi phục băng tần', 'err');
			}
		});

		// Client Search
		$('client-search').addEventListener('input', () => {
			if (state.lastStatus) renderClients(state.lastStatus.clients || []);
		});

		// SMS events
		$('btn-sms-refresh').addEventListener('click', loadSms);
		$('btn-sms-clear').addEventListener('click', async () => {
			const ok = await confirmDialog('Xóa toàn bộ SMS', 'Bạn có chắc muốn xóa TẤT CẢ tin nhắn SMS trên modem?');
			if (!ok) return;
			await ubusCall('luci.modem5g', 'sms_delete', { index: 'all' });
			toast('Đã xóa toàn bộ SMS', 'ok');
			loadSms();
		});
		$('sms-list').addEventListener('click', async (ev) => {
			const btn = ev.target.closest('.sms-del-btn');
			if (!btn) return;
			await ubusCall('luci.modem5g', 'sms_delete', { index: btn.dataset.idx });
			toast('Đã xóa tin nhắn', 'ok');
			loadSms();
		});
		$('sms-body').addEventListener('input', (ev) => {
			$('sms-char-count').textContent = ev.target.value.length;
		});
		$('sms-form').addEventListener('submit', async (ev) => {
			ev.preventDefault();
			const btn = $('btn-sms-send');
			btn.disabled = true;
			try {
				const r = await ubusCall('luci.modem5g', 'sms_send', {
					phone: $('sms-phone').value.trim(),
					message: $('sms-body').value.trim()
				});
				if (r.ok) {
					toast('Đã gửi tin nhắn SMS thành công!', 'ok');
					$('sms-body').value = '';
					$('sms-char-count').textContent = '0';
				} else {
					toast(r.error || r.output || 'Gửi SMS thất bại', 'err');
				}
			} finally {
				btn.disabled = false;
			}
		});

		// USSD
		document.querySelectorAll('.ussd-preset').forEach((b) => {
			b.addEventListener('click', () => {
				$('ussd-code').value = b.dataset.ussd;
				$('ussd-form').requestSubmit();
			});
		});
		$('ussd-form').addEventListener('submit', async (ev) => {
			ev.preventDefault();
			const btn = $('btn-ussd-send');
			btn.disabled = true;
			$('ussd-out').textContent = 'Đang gửi mã USSD...';
			try {
				const r = await ubusCall('luci.modem5g', 'ussd', { code: $('ussd-code').value.trim() });
				$('ussd-out').textContent = r.output || r.error || '(Không có phản hồi)';
			} catch (e) {
				$('ussd-out').textContent = 'Lỗi thực thi USSD';
			} finally {
				btn.disabled = false;
			}
		});

		// Privacy toggle
		$('btn-toggle-privacy').addEventListener('click', () => {
			state.showPrivacy = !state.showPrivacy;
			$('btn-toggle-privacy').textContent = state.showPrivacy ? 'Ẩn IMEI/ICCID' : 'Hiện IMEI/ICCID';
			if (state.modemInfo) renderModemInfo(state.modemInfo);
		});

		// Ping tool
		document.querySelectorAll('.ping-preset').forEach((b) => {
			b.addEventListener('click', () => {
				$('ping-host').value = b.dataset.host;
				$('ping-form').requestSubmit();
			});
		});
		$('ping-form').addEventListener('submit', async (ev) => {
			ev.preventDefault();
			const btn = $('btn-ping-run');
			btn.disabled = true;
			$('ping-out').textContent = `Đang ping ${$('ping-host').value.trim()}...`;
			try {
				const r = await ubusCall('luci.modem5g', 'ping_test', { host: $('ping-host').value.trim(), count: 4 });
				$('ping-out').textContent = r.raw || r.error || 'Không có kết quả';
				if (r.ok) {
					$('ping-stats').classList.remove('hidden');
					$('p-min').textContent = `${r.min_ms.toFixed(1)} ms`;
					$('p-avg').textContent = `${r.avg_ms.toFixed(1)} ms`;
					$('p-max').textContent = `${r.max_ms.toFixed(1)} ms`;
					$('p-loss').textContent = `${r.loss}%`;
				}
			} finally {
				btn.disabled = false;
			}
		});

		// Power & Network Actions
		document.querySelectorAll('.action-tile').forEach((b) => {
			b.addEventListener('click', () => triggerAction(b.dataset.action));
		});

		// AT Console
		document.querySelectorAll('.at-preset').forEach((b) => {
			b.addEventListener('click', () => {
				$('at-input').value = b.dataset.at;
				$('at-form').requestSubmit();
			});
		});
		$('at-form').addEventListener('submit', async (ev) => {
			ev.preventDefault();
			const cmd = $('at-input').value.trim();
			const btn = $('btn-at-send');
			btn.disabled = true;
			$('at-out').textContent = `> ${cmd}\nĐang thực thi...`;
			try {
				const r = await ubusCall('luci.modem5g', 'at_exec', { cmd });
				$('at-out').textContent = `> ${cmd}\n\n${r.ok ? (r.output || 'OK') : (r.error || 'Lỗi')}`;
			} catch (e) {
				$('at-out').textContent = `> ${cmd}\nLỗi kết nối RPC`;
			} finally {
				btn.disabled = false;
			}
		});
		$('btn-at-copy').addEventListener('click', async () => {
			try {
				await navigator.clipboard.writeText($('at-out').textContent);
				toast('Đã sao chép kết quả AT', 'ok');
			} catch (e) {
				toast('Không thể sao chép vào clipboard', 'warn');
			}
		});
	}

	async function triggerAction(name) {
		const labels = {
			reconnect_5g: ['Kết nối lại 5G / Đổi IP', 'Giao diện 5G (wwan0) sẽ ngắt và kết nối lại trong khoảng 5–10 giây để nhận IP mới.'],
			reset_modem: ['Khởi động lại Modem EM9191', 'Module 5G Sierra EM9191 sẽ khởi động lại (mất mạng 5G khoảng 20–30 giây).'],
			reboot_router: ['Khởi động lại Router', 'Toàn bộ Quantum 5G CPE v3 sẽ reboot (mất kết nối khoảng 45–60 giây).']
		};
		const [title, msg] = labels[name] || ['Xác nhận', 'Thực hiện thao tác này?'];
		const ok = await confirmDialog(title, msg);
		if (!ok) return;
		try {
			const r = await ubusCall('luci.modem5g', 'action', { name });
			toast(r.message || r.error || 'Đã thực thi', r.ok ? 'ok' : 'err');
		} catch (e) {
			toast('Đã gửi lệnh (kết nối đang khởi động lại)', 'warn');
		}
	}

	// ==================== BOOT ====================
	async function bootAuthenticated() {
		await loadModemInfo();
		await pollOnce(false);
		startPolling();
	}

	async function init() {
		if (state.embed) document.body.classList.add('embed-mode');
		applyTheme();
		applyLang();
		bindEvents();

		// Listen for LuCI parent session handoff in embed mode (strict same-origin)
		if (state.embed) {
			window.addEventListener('message', async (ev) => {
				if (ev.origin !== window.location.origin) return;
				if (ev.data && ev.data.type === 'luci-sid' && ev.data.sid) {
					if (state.sid === ev.data.sid) return;
					state.sid = ev.data.sid;
					hideLogin();
					await bootAuthenticated();
				}
			});
			window.parent.postMessage({ type: 'q5g-ready' }, window.location.origin);
			// Fallback timeout if parent didn't pass sid
			setTimeout(() => {
				if (!state.sid) tryStandaloneAuth();
			}, 1200);
			return;
		}

		await tryStandaloneAuth();
	}

	async function tryStandaloneAuth() {
		// 1. Check saved session token
		const saved = sessionStorage.getItem('q5g_sid');
		if (saved && await verifySid(saved)) {
			state.sid = saved;
			hideLogin();
			return bootAuthenticated();
		}
		// 2. Try passwordless root (fresh OpenWrt default)
		try {
			await loginUbus('root', '');
			hideLogin();
			return bootAuthenticated();
		} catch (e) {
			showLogin();
		}
	}

	init();
})();
