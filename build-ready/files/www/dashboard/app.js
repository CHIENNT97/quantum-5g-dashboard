(() => {
	'use strict';

	const UBUS_URL = '/ubus';
	const VN_LTE_BANDS = new Set(['eutran-1', 'eutran-3', 'eutran-7', 'eutran-8', 'eutran-28', 'eutran-40', 'eutran-41']);
	const VN_NR_BANDS = new Set(['ngran-1', 'ngran-3', 'ngran-28', 'ngran-41', 'ngran-77', 'ngran-78']);

	const state = {
		sid: null,
		rpcId: 1,
		theme: localStorage.getItem('q5g_web_theme') || 'light',
		pollMs: 2000,
		pollTimer: null,
		polling: false,
		pollStartedAt: 0,
		autoReloginTried: false,
		reconnectWatch: null,
		activeTab: 'overview',
		clientFilter: 'online',
		showAllBands: false,
		showPrivacy: false,
		wifiLoaded: false,
		lastCpu: null,
		lastCpuPct: null,
		lastNet: null,
		alignPeaks: { lteRsrp: null, lteSinr: null, nrRsrp: null, nrSinr: null },
		lastStatus: null,
		modemInfo: null,
		selectedBands: new Set(),
		bandsInitialized: false,
		smsLoaded: false
	};

	const $ = (id) => document.getElementById(id);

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
		setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 220); }, 3200);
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
	async function ubusCall(object, method, params = {}, sidOverride = null, timeoutMs = 8000) {
		const sid = sidOverride !== null ? sidOverride : (state.sid || '00000000000000000000000000000000');
		const ctrl = new AbortController();
		const timer = setTimeout(() => ctrl.abort(), timeoutMs);
		let resp;
		try {
			resp = await fetch(UBUS_URL, {
				method: 'POST',
				cache: 'no-store',
				signal: ctrl.signal,
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					jsonrpc: '2.0',
					id: state.rpcId++,
					method: 'call',
					params: [sid, object, method, params]
				})
			});
		} finally {
			clearTimeout(timer);
		}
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
		if (!res.ubus_rpc_session) throw new Error('No session');
		state.sid = res.ubus_rpc_session;
		sessionStorage.setItem('q5g_web_sid', state.sid);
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
		if (d > 0) return `${d}d ${h}h`;
		if (h > 0) return `${h}h ${m}m`;
		return `${m}m ${sec % 60}s`;
	}

	function clampPct(v, min, max) {
		if (v == null || isNaN(v)) return 0;
		return Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));
	}

	function rsrpGrade(v) {
		if (v == null) return { cls: '', bar: 'bar-sky', label: '—' };
		if (v >= -85) return { cls: 'q-exc', bar: 'bar-emerald', label: 'Xuất sắc' };
		if (v >= -98) return { cls: 'q-good', bar: 'bar-sky', label: 'Tốt' };
		if (v >= -110) return { cls: 'q-fair', bar: 'bar-amber', label: 'Trung bình' };
		return { cls: 'q-poor', bar: 'bar-rose', label: 'Yếu' };
	}

	function sinrBar(v) {
		if (v == null) return 'bar-sky';
		if (v >= 20) return 'bar-emerald';
		if (v >= 13) return 'bar-sky';
		if (v >= 0) return 'bar-amber';
		return 'bar-rose';
	}

	function rsrqBar(v) {
		if (v == null) return 'bar-sky';
		if (v >= -9) return 'bar-emerald';
		if (v >= -12) return 'bar-sky';
		if (v >= -16) return 'bar-amber';
		return 'bar-rose';
	}

	// Standard 3GPP / Android / CPE RSRP -> percentage (0-100%)
	// -140 dBm = 0%, -120 = 15%, -110 = 35%, -100 = 58%, -90 = 80%, -80 = 95%, -70 = 100%
	function rsrpToPct(rsrp) {
		if (rsrp == null || isNaN(rsrp)) return null;
		const pts = [
			[-140, 0],
			[-120, 15],
			[-110, 35],
			[-100, 58],
			[-90, 80],
			[-80, 95],
			[-70, 100]
		];
		if (rsrp <= pts[0][0]) return 0;
		if (rsrp >= pts[pts.length - 1][0]) return 100;
		for (let i = 0; i < pts.length - 1; i++) {
			const [x0, y0] = pts[i];
			const [x1, y1] = pts[i + 1];
			if (rsrp >= x0 && rsrp <= x1) {
				return Math.round(y0 + ((rsrp - x0) / (x1 - x0)) * (y1 - y0));
			}
		}
		return 0;
	}

	function overallGrade(rsrp, pct) {
		if (pct == null) return { cls: '', lvl: '', bar: 'bar-sky', label: 'Mất sóng', bars: 0 };
		if (rsrp != null) {
			if (rsrp >= -85) return { cls: 'q-exc', lvl: 'lvl-exc', bar: 'bar-emerald', label: 'Rất tốt', bars: 5 };
			if (rsrp >= -95) return { cls: 'q-good', lvl: 'lvl-good', bar: 'bar-sky', label: 'Tốt', bars: 4 };
			if (rsrp >= -105) return { cls: 'q-good', lvl: 'lvl-good', bar: 'bar-sky', label: 'Khá', bars: 3 };
			if (rsrp >= -115) return { cls: 'q-fair', lvl: 'lvl-fair', bar: 'bar-amber', label: 'Trung bình', bars: 2 };
			return { cls: 'q-poor', lvl: 'lvl-poor', bar: 'bar-rose', label: 'Yếu', bars: 1 };
		}
		if (pct >= 80) return { cls: 'q-exc', lvl: 'lvl-exc', bar: 'bar-emerald', label: 'Rất tốt', bars: 5 };
		if (pct >= 60) return { cls: 'q-good', lvl: 'lvl-good', bar: 'bar-sky', label: 'Tốt', bars: 4 };
		if (pct >= 40) return { cls: 'q-good', lvl: 'lvl-good', bar: 'bar-sky', label: 'Khá', bars: 3 };
		if (pct >= 20) return { cls: 'q-fair', lvl: 'lvl-fair', bar: 'bar-amber', label: 'Trung bình', bars: 2 };
		return { cls: 'q-poor', lvl: 'lvl-poor', bar: 'bar-rose', label: 'Yếu', bars: 1 };
	}

	function bandFreqMhz(band, rxChan, isNr) {
		const b = String(band || '').trim().toUpperCase().replace(/^[BN]/, '');
		const map = {
			'1': 2140, '2': 1960, '3': 1840, '4': 2130, '5': 880, '7': 2650,
			'8': 940, '12': 737, '13': 751, '17': 740, '18': 867, '19': 882,
			'20': 806, '25': 1962, '26': 876, '28': 780, '32': 1474, '38': 2595,
			'39': 1900, '40': 2350, '41': 2590, '42': 3500, '46': 5537, '48': 3625,
			'66': 2155, '71': 634, '77': 3700, '78': 3500, '79': 4900
		};
		if (isNr && rxChan >= 600000 && rxChan <= 653333) {
			return 3000 + 0.015 * (rxChan - 600000);
		}
		if (map[b]) return map[b];
		return isNr ? 3500 : 1800;
	}

	function estimateDistanceKm(band, rxChan, rsrp, isNr) {
		if (rsrp == null || !Number.isFinite(Number(rsrp))) return null;
		const f = bandFreqMhz(band, Number(rxChan), isNr);
		const pl = 18 - Number(rsrp);
		const plRef = 128.1 + 21 * Math.log10(f / 2000);
		const km = Math.pow(10, (pl - plRef) / 37.6);
		return Math.max(0.05, Math.min(35, km));
	}

	function fmtDistance(km) {
		if (km == null || !Number.isFinite(km)) return '—';
		if (km < 1) return `~${Math.max(50, Math.round(km * 100) * 10)} m`;
		return `~${km.toFixed(1)} km`;
	}

	function setBar(id, pct, cls) {
		const el = $(id);
		if (!el) return;
		el.style.width = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
		el.className = `bar-fill ${cls || 'bar-sky'}`;
	}

	function maskSecret(str) {
		if (!str) return '—';
		if (state.showPrivacy) return str;
		if (str.length <= 6) return '••••••';
		return str.slice(0, 4) + '••••••••' + str.slice(-4);
	}

	// ==================== NAVIGATION ====================
	function switchTab(tab) {
		state.activeTab = tab;
		document.querySelectorAll('#desk-nav .nav-pill, #bottom-nav .bnav-btn').forEach((b) => {
			b.classList.toggle('active', b.dataset.tab === tab);
		});
		document.querySelectorAll('.tab-panel').forEach((p) => {
			p.classList.toggle('active', p.id === `tab-${tab}`);
		});
		window.scrollTo({ top: 0, behavior: 'instant' });
		if (tab === 'wifi' && !state.wifiLoaded) {
			state.wifiLoaded = true;
			loadWifiConfig();
		}
		if (tab === 'more') {
			state.smsLoaded = true;
			loadSms();
		}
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

		const is5g = !!nr.active;
		const has5gCap = Array.isArray(mi.access_tech) && mi.access_tech.includes('5gnr');
		const isOnline = !!net5g.up;
		const operator = mi.operator_name || (rf.cells?.serving ? `${rf.cells.serving.mcc}${rf.cells.serving.mnc}` : '—');
		const bandsTxt = [lte.band, is5g ? nr.band : null].filter(Boolean).join(' + ');

		// Header
		$('hdr-model').textContent = (sys.model || 'Quantum 5G CPE').replace(' v3', ' v3');
		$('hdr-sub').textContent = `${mi.model ? mi.model.replace('Sierra Wireless ', '') : 'EM9191'} · ${bandsTxt || '—'}`;

		// Hero
		const techEl = $('hero-tech');
		if (!isOnline && !lte.band && !nr.band) {
			techEl.textContent = 'OFFLINE';
			techEl.className = 'tech-badge tech-off';
		} else if (is5g) {
			techEl.textContent = `5G ${nr.mode || 'NSA'}`;
			techEl.className = 'tech-badge tech-5g';
		} else if (has5gCap && lte.band) {
			techEl.textContent = '5G NSA · Chờ';
			techEl.className = 'tech-badge tech-5g';
		} else {
			techEl.textContent = rf.system_mode || '4G LTE';
			techEl.className = 'tech-badge tech-4g';
		}

		const connEl = $('hero-conn-state');
		connEl.textContent = isOnline ? 'Online' : 'Offline';
		connEl.className = `status-pill ${isOnline ? 'online' : 'offline'}`;

		const totalBw = (parseFloat(lte.bw) || 0) + (is5g ? (parseFloat(nr.dl_bw) || 0) : 0);
		$('hero-spectrum').textContent = totalBw > 0 ? `${bandsTxt} · ${totalBw}MHz` : (bandsTxt || '—');
		$('hero-operator').textContent = operator;
		const wanIp = (net5g.ipv4 && net5g.ipv4[0]) ? net5g.ipv4[0].split('/')[0] : '';
		$('hero-wan-ip').textContent = wanIp || '—';
		$('hero-uptime-line').textContent = net5g.up ? `Kết nối 5G: ${fmtUptime(net5g.uptime)}` : 'Chưa kết nối 5G';

		if (state.reconnectWatch) {
			const rw = state.reconnectWatch;
			const elapsed = Date.now() - rw.startedAt;
			if (!net5g.up || !wanIp) {
				rw.sawDown = true;
			} else if (rw.sawDown || (wanIp && wanIp !== rw.oldIp) || elapsed > 5000) {
				state.reconnectWatch = null;
				toast(`Đã kết nối lại 5G · IP WAN: ${wanIp}`, 'ok');
				loadModemInfo();
				if (rw.hadPubIp) {
					$('hero-pub-ip').textContent = 'Đang cập nhật IP Public...';
					ubusCall('luci.modem5g', 'public_ip', {}, null, 12000).then((r) => {
						$('hero-pub-ip').textContent = r.ok ? `Public: ${r.ip}${r.city ? ' (' + r.city + ')' : ''}` : '';
					}).catch(() => {
						$('hero-pub-ip').textContent = '';
					});
				}
			} else if (elapsed > 30000) {
				state.reconnectWatch = null;
			}
		}

		// Live Speed
		const nowMs = Date.now();
		const rx = net5g.rx_bytes || 0;
		const tx = net5g.tx_bytes || 0;
		$('session-total').textContent = `↓ ${fmtBytes(rx)} / ↑ ${fmtBytes(tx)}`;
		if (state.lastNet) {
			const dt = (nowMs - state.lastNet.t) / 1000;
			if (dt >= 0.4) {
				const dlBps = Math.max(0, rx - state.lastNet.rx) / dt;
				const ulBps = Math.max(0, tx - state.lastNet.tx) / dt;
				$('speed-dl').textContent = fmtSpeedBps(dlBps);
				$('speed-ul').textContent = fmtSpeedBps(ulBps);
				state.lastNet = { t: nowMs, rx, tx };
			}
		} else {
			state.lastNet = { t: nowMs, rx, tx };
		}

		// Unified Overall Signal (Sóng tổng — chuẩn 3GPP RSRP của carrier chính / mạnh nhất)
		const lteRsrp = lte.rsrp;
		const nrRsrp = is5g ? nr.rsrp : null;
		let primaryRsrp = null, primarySinr = null, primaryRsrq = null;

		if (nrRsrp != null && (lteRsrp == null || nrRsrp >= lteRsrp)) {
			primaryRsrp = nrRsrp;
			primarySinr = nr.sinr;
			primaryRsrq = nr.rsrq;
		} else if (lteRsrp != null) {
			primaryRsrp = lteRsrp;
			primarySinr = lte.sinr;
			primaryRsrq = lte.rsrq;
		}

		let totalPct = rsrpToPct(primaryRsrp);
		if (totalPct == null && rf.csq != null) {
			totalPct = Math.round((rf.csq / 31) * 100);
		}

		const og = overallGrade(primaryRsrp, totalPct);
		const lteDistKm = estimateDistanceKm(lte.band, lte.rx_chan, lte.rsrp, false);
		const nrDistKm = is5g ? estimateDistanceKm(nr.band, nr.rx_chan, nr.rsrp, true) : null;
		const mainDistKm = lteDistKm ?? nrDistKm;

		$('ov-sig-bands').textContent = totalBw > 0 ? `${bandsTxt} · ${totalBw}MHz` : (bandsTxt || '—');
		$('ov-sig-dist').textContent = mainDistKm != null ? `Trạm ${fmtDistance(mainDistKm)}` : 'Trạm —';
		$('ov-sig-pct').textContent = totalPct != null ? `${totalPct}%` : '—%';
		$('ov-sig-grade').textContent = `${og.label} (${og.bars}/5)`;
		$('ov-sig-grade').className = `quality-badge ${og.cls}`;
		setBar('ov-sig-bar', totalPct ?? 0, og.bar);

		const barsWrap = $('ov-sig-bars');
		barsWrap.className = `sig-bars-big ${og.lvl}`;
		barsWrap.querySelectorAll('.sbar').forEach((el, idx) => {
			el.classList.toggle('on', idx < og.bars);
		});

		const csqTxt = rf.csq != null ? ` · CSQ ${rf.csq}/31` : '';
		$('ov-sig-meta').textContent = `RSRP ${primaryRsrp ?? '—'} dBm · SINR ${primarySinr ?? '—'} dB · RSRQ ${primaryRsrq ?? '—'} dB${csqTxt}`;

		$('lte-band-chip').textContent = lte.band ? `4G ${lte.band}${lte.bw ? ' · ' + lte.bw : ''}` : '4G LTE';
		$('lte-short').textContent = lte.rsrp != null
			? `${lte.rsrp} dBm · SINR ${lte.sinr ?? '—'}${lteDistKm != null ? ' · ' + fmtDistance(lteDistKm) : ''}`
			: 'Không có sóng';

		$('nr-band-chip').textContent = is5g ? `5G ${nr.band}${nr.dl_bw ? ' · ' + nr.dl_bw : ''}` : '5G NR';
		$('nr-short').textContent = is5g
			? `${nr.rsrp ?? '—'} dBm · SINR ${nr.sinr ?? '—'}${nrDistKm != null ? ' · ' + fmtDistance(nrDistKm) : ''}`
			: (has5gCap ? 'Sẵn sàng (Chờ)' : 'Chưa kết nối');

		// Compact System
		$('sys-uptime').textContent = `Up ${fmtUptime(sys.uptime)}`;
		$('temp-modem').textContent = rf.temperature != null ? `${rf.temperature.toFixed(0)}°C` : '—';
		$('temp-cpu').textContent = sys.cpu_temp != null ? `${sys.cpu_temp.toFixed(1)}°C` : '—';

		if (sys.cpu && sys.cpu.total) {
			if (state.lastCpu) {
				const dTot = sys.cpu.total - state.lastCpu.total;
				const dIdle = sys.cpu.idle - state.lastCpu.idle;
				if (dTot > 0) state.lastCpuPct = Math.max(0, Math.min(100, ((dTot - dIdle) / dTot) * 100));
			}
			state.lastCpu = sys.cpu;
		}
		const mem = sys.memory || {};
		const ramPct = mem.total ? Math.round((mem.used / mem.total) * 100) : 0;
		const cpuTxt = state.lastCpuPct != null ? `${Math.round(state.lastCpuPct)}%` : '—';
		$('sys-cpu-ram').textContent = `${cpuTxt} / ${ramPct}%`;

		const clients = d.clients || [];
		const onlineCount = clients.filter((c) => c.online).length;
		const wifiCount = clients.filter((c) => c.online && c.conn_type === 'wifi').length;
		const lanCount = clients.filter((c) => c.online && c.conn_type === 'lan').length;
		$('ov-clients').textContent = `${onlineCount} máy (W:${wifiCount} · L:${lanCount}) ›`;
		$('desk-client-count').textContent = onlineCount;
		$('mob-client-count').textContent = onlineCount;

		// Compact Wi-Fi & Ports
		$('wifi-compact').innerHTML = (d.wifi || []).map((r) => {
			const isOpen = !r.encryption || r.encryption.toLowerCase() === 'none';
			return `<div class="wifi-row">
				<div class="wifi-row-left">
					<span class="wifi-pill ${r.band.includes('5') ? 'b5' : ''}">${esc(r.band)}</span>
					<span class="wifi-row-ssid">${esc(r.ssid || r.dev)}</span>
				</div>
				${!r.enabled ? '<span class="muted small-txt">Tắt</span>' : (isOpen ? '<span class="wifi-warn">⚠ Mở</span>' : `<span class="muted mono small-txt">${r.clients} máy</span>`)}
			</div>`;
		}).join('');

		$('ports-strip').innerHTML = (d.ports || []).map((p) =>
			`<span class="port-chip ${p.up ? 'up' : ''}"><i></i>${esc(p.name)}${p.up && p.speed ? ' ' + (p.speed >= 1000 ? (p.speed / 1000) + 'G' : p.speed + 'M') : ''}</span>`
		).join('');

		// Tab 2: Alignment + Deep RF Details
		updateAlignment(lte.rsrp, lte.sinr, is5g ? nr.rsrp : null, is5g ? nr.sinr : null);
		$('rf-detail-sub').textContent = `eNB ${lte.enb_id ?? '—'}/S${lte.sector_id ?? '—'} · Cell ${lte.cell_hex || '—'} · TAC ${lte.tac_dec ?? '—'}`;

		$('lte-mimo-bars').innerHTML = (lte.pcc_rx || []).map((a) => {
			const active = a.rsrp != null || a.rssi != null;
			return `<div class="mimo-cell ${active ? '' : 'inactive'}">
				<span>Rx${a.id}</span>
				<strong class="mono">${a.rsrp != null ? a.rsrp + ' dBm' : '—'}</strong>
			</div>`;
		}).join('');

		$('nr-mimo-bars').innerHTML = (nr.rx_rssi || [null, null, null, null]).map((v, i) => `
			<div class="mimo-cell ${v != null ? '' : 'inactive'}">
				<span>Rx${i}</span>
				<strong class="mono">${v != null ? v + ' dBm' : '—'}</strong>
			</div>
		`).join('');

		renderCellsList(rf.cells, lte, nr);
		renderClients(clients);
		renderWatchdog(d.watchdog);
		renderTtl(d.ttl);
		if (d.at_port) $('at-port-label').textContent = d.at_port;
	}

	function renderWatchdog(w) {
		if (!w) return;
		const stMap = {
			online: 'Ổn định',
			degraded: 'Mất ping (kiểm tra lại)',
			reboot_card: 'Đang reboot Card 5G',
			recovering: 'Đang kết nối lại 5G',
			reboot_modem: 'Đang reboot Modem',
			starting: 'Đang khởi động',
			stopped: 'Đã tắt'
		};
		$('wd-toggle').checked = !!w.running;
		$('wd-reboot-card').checked = !!w.auto_reboot_card;
		$('wd-reboot-modem').checked = !!w.auto_reboot_modem;
		const iv = w.interval || 30;
		if (document.activeElement !== $('wd-interval')) {
			$('wd-interval').value = String(iv);
		}
		$('wd-state').textContent = stMap[w.status] || (w.running ? 'Đang chạy' : 'Đã tắt');
		$('wd-rtt').textContent = w.last_rtt != null ? `${Number(w.last_rtt).toFixed(0)} ms` : '—';
		$('wd-recovers').textContent = `${w.recovers || 0} lần`;
		$('wd-last').textContent = w.last_recover || 'Chưa có';
		if (w.bbr) $('wd-sub').textContent = `Ping mỗi ${iv}s · TCP ${w.bbr.toUpperCase()} · Chống lặp reboot`;
		$('wd-log').textContent = w.log || 'Chưa có nhật ký.';
	}

	function renderTtl(t) {
		if (!t) return;
		const en = !!t.enabled;
		const val = Number(t.ttl) || 65;
		const v6 = t.ipv6 !== false;
		const inc = !!t.incoming;
		const p4 = Number(t.packets_v4) || 0;
		const p6 = Number(t.packets_v6) || 0;
		$('ttl-toggle').checked = en;
		$('ttl-ipv6').checked = v6;
		$('ttl-incoming').checked = inc;
		if (document.activeElement !== $('ttl-value')) {
			$('ttl-value').value = String(val);
		}
		$('ttl-sub').textContent = en
			? `TTL = ${val} (${v6 ? 'IPv4+IPv6' : 'IPv4'}${inc ? ' · 2 chiều' : ''}) · Đã xử lý ${p4.toLocaleString('vi-VN')} gói v4${v6 ? ' / ' + p6.toLocaleString('vi-VN') + ' gói v6' : ''}`
			: 'Mặc định hệ thống (chưa bật)';
		document.querySelectorAll('#ttl-presets .rat-pill').forEach((b) => {
			b.classList.toggle('active', en && Number(b.dataset.ttl) === val);
		});
	}

	function updateAlignment(lRsrp, lSinr, nRsrp, nSinr) {
		const pk = state.alignPeaks;
		if (lRsrp != null && (pk.lteRsrp == null || lRsrp > pk.lteRsrp)) pk.lteRsrp = lRsrp;
		if (lSinr != null && (pk.lteSinr == null || lSinr > pk.lteSinr)) pk.lteSinr = lSinr;
		if (nRsrp != null && (pk.nrRsrp == null || nRsrp > pk.nrRsrp)) pk.nrRsrp = nRsrp;
		if (nSinr != null && (pk.nrSinr == null || nSinr > pk.nrSinr)) pk.nrSinr = nSinr;

		$('al-lte-rsrp').textContent = lRsrp != null ? `${lRsrp}` : '—';
		$('al-lte-rsrp-pk').textContent = pk.lteRsrp != null ? `${pk.lteRsrp}` : '—';
		$('al-lte-sinr').textContent = lSinr != null ? `${lSinr}` : '—';
		$('al-lte-sinr-pk').textContent = pk.lteSinr != null ? `${pk.lteSinr}` : '—';
		$('al-nr-rsrp').textContent = nRsrp != null ? `${nRsrp}` : '—';
		$('al-nr-rsrp-pk').textContent = pk.nrRsrp != null ? `${pk.nrRsrp}` : '—';
		$('al-nr-sinr').textContent = nSinr != null ? `${nSinr}` : '—';
		$('al-nr-sinr-pk').textContent = pk.nrSinr != null ? `${pk.nrSinr}` : '—';
	}

	function renderCellsList(cells, lte, nr) {
		const items = [];
		if (cells?.serving) {
			const s = cells.serving;
			const sDist = estimateDistanceKm(s.band ? `B${s.band}` : lte.band, s.earfcn ?? lte.rx_chan, s.rsrp ?? lte.rsrp, false);
			items.push(`<div class="cell-card">
				<div class="cell-card-top"><span class="tag tag-sky">LTE Serving</span><strong class="mono">B${s.band ?? '—'} · PCI ${s.pci ?? '—'}</strong></div>
				<div class="cell-card-vals mono"><span>EARFCN ${s.earfcn ?? '—'}</span><span>RSRP ${s.rsrp ?? '—'}</span><span>RSRQ ${s.rsrq ?? '—'}</span><span>SINR ${lte.sinr ?? '—'}</span><span>Trạm ${fmtDistance(sDist)}</span></div>
			</div>`);
		}
		if (nr?.active) {
			const nDist = estimateDistanceKm(nr.band, nr.rx_chan, nr.rsrp, true);
			items.push(`<div class="cell-card">
				<div class="cell-card-top"><span class="tag tag-indigo">5G NR ${esc(nr.mode || 'NSA')}</span><strong class="mono">${esc(nr.band || '—')} · ${esc(nr.dl_bw || '')}</strong></div>
				<div class="cell-card-vals mono"><span>ARFCN ${nr.rx_chan ?? '—'}</span><span>RSRP ${nr.rsrp ?? '—'}</span><span>RSRQ ${nr.rsrq ?? '—'}</span><span>SINR ${nr.sinr ?? '—'}</span><span>Trạm ${fmtDistance(nDist)}</span></div>
			</div>`);
		}
		for (const sc of (cells?.scells || [])) {
			items.push(`<div class="cell-card">
				<div class="cell-card-top"><span class="tag tag-emerald">CA SCell</span><strong class="mono">B${sc.band ?? '—'} · PCI ${sc.pci ?? '—'}</strong></div>
				<div class="cell-card-vals mono"><span>EARFCN ${sc.earfcn ?? '—'}</span><span>RSRP ${sc.rsrp ?? '—'}</span><span>SINR ${sc.sinr ?? '—'}</span></div>
			</div>`);
		}
		for (const n of (cells?.intrafreq || [])) {
			items.push(`<div class="cell-card">
				<div class="cell-card-top"><span class="tag tag-muted">IntraFreq</span><strong class="mono">PCI ${n.pci ?? '—'}</strong></div>
				<div class="cell-card-vals mono"><span>RSRP ${n.rsrp ?? '—'}</span><span>RSRQ ${n.rsrq ?? '—'}</span><span>RSSI ${n.rssi ?? '—'}</span></div>
			</div>`);
		}
		for (const n of (cells?.interfreq || [])) {
			items.push(`<div class="cell-card">
				<div class="cell-card-top"><span class="tag tag-muted">InterFreq</span><strong class="mono">EARFCN ${n.earfcn ?? '—'} · PCI ${n.pci ?? '—'}</strong></div>
				<div class="cell-card-vals mono"><span>RSRP ${n.rsrp ?? '—'}</span><span>RSRQ ${n.rsrq ?? '—'}</span></div>
			</div>`);
		}
		$('cells-list').innerHTML = items.length ? items.join('') : '<div class="empty-note">Không có dữ liệu cell</div>';
	}

	function renderClients(clients) {
		const q = ($('client-search')?.value || '').trim().toLowerCase();
		const onlineList = clients.filter((c) => c.online);
		const wifiTotal = onlineList.filter((c) => c.conn_type === 'wifi').length;
		const lanTotal = onlineList.filter((c) => c.conn_type === 'lan').length;
		const blockedTotal = clients.filter((c) => c.blocked).length;

		$('online-count').textContent = onlineList.length;
		$('wifi-count').textContent = wifiTotal;
		$('lan-count').textContent = lanTotal;
		$('blocked-count').textContent = blockedTotal;
		$('clients-summary').textContent = `${onlineList.length} đang kết nối (${wifiTotal} Wi-Fi · ${lanTotal} LAN)${blockedTotal ? ' · ' + blockedTotal + ' đang chặn' : ''}`;

		const filtered = clients.filter((c) => {
			if (state.clientFilter === 'online' && !c.online) return false;
			if (state.clientFilter === 'wifi' && !(c.online && c.conn_type === 'wifi')) return false;
			if (state.clientFilter === 'lan' && !(c.online && c.conn_type === 'lan')) return false;
			if (state.clientFilter === 'blocked' && !c.blocked) return false;
			if (!q) return true;
			return (c.hostname || '').toLowerCase().includes(q)
				|| (c.ip || '').toLowerCase().includes(q)
				|| (c.mac || '').toLowerCase().includes(q)
				|| (c.conn_label || '').toLowerCase().includes(q);
		}).sort((a, b) => {
			if (!!b.online !== !!a.online) return b.online ? 1 : -1;
			if (a.conn_type !== b.conn_type) return a.conn_type === 'wifi' ? -1 : 1;
			return (b.total_in + b.total_out) - (a.total_in + a.total_out);
		});

		const emptyMsg = {
			online: 'Chưa có thiết bị nào đang kết nối.',
			wifi: 'Không có thiết bị nào đang kết nối qua Wi-Fi.',
			lan: 'Không có thiết bị nào đang cắm dây LAN.',
			blocked: 'Chưa có thiết bị nào bị chặn.'
		}[state.clientFilter] || 'Không tìm thấy thiết bị nào.';

		$('clients-list').innerHTML = filtered.length ? filtered.map((c) => {
			let connTag = '';
			if (c.conn_type === 'wifi') {
				const sig = c.signal != null ? ` (${c.signal} dBm)` : '';
				connTag = `<span class="tag tag-indigo">📶 ${esc(c.conn_label || 'Wi-Fi')}${sig}</span>`;
			} else if (c.conn_type === 'lan') {
				connTag = `<span class="tag tag-sky">🔌 ${esc(c.conn_label || 'LAN')}</span>`;
			} else {
				connTag = '<span class="tag tag-muted">Offline</span>';
			}

			const stTag = c.blocked
				? '<span class="tag tag-rose">Đã chặn</span>'
				: (c.online ? '<span class="tag tag-emerald">Online</span>' : '');

			const btnHtml = c.blocked
				? `<button type="button" class="btn btn-sm btn-emerald-soft client-block-btn" data-mac="${esc(c.mac)}" data-name="${esc(c.hostname || '')}" data-block="0">Bỏ chặn</button>`
				: `<button type="button" class="btn btn-sm btn-danger-soft client-block-btn" data-mac="${esc(c.mac)}" data-name="${esc(c.hostname || '')}" data-ip="${esc(c.ip || '')}" data-block="1">Chặn</button>`;

			return `<div class="client-card ${c.blocked ? 'is-blocked' : ''}">
				<div class="client-main">
					<div class="client-name-row">
						<span class="client-name">${esc(c.hostname || 'Thiết bị không tên')}</span>
						${connTag} ${stTag}
					</div>
					<div class="client-meta mono">${esc(c.ip || 'Chưa có IP')} · ${esc(c.mac)}</div>
				</div>
				<div class="client-right">
					<div class="client-traffic mono">
						<span class="client-speed">↓ ${fmtSpeedBps(c.speed_in)} · ↑ ${fmtSpeedBps(c.speed_out)}</span>
						<span class="muted">Tổng: ↓ ${fmtBytes(c.total_in)} / ↑ ${fmtBytes(c.total_out)}</span>
					</div>
					${btnHtml}
				</div>
			</div>`;
		}).join('') : `<div class="empty-note">${emptyMsg}</div>`;
	}

	// ==================== WI-FI SETTINGS ====================
	async function loadWifiConfig() {
		try {
			const res = await ubusCall('luci.modem5g', 'wifi_get');
			renderWifiSettings(res.radios || []);
		} catch (e) {
			$('wifi-settings-grid').innerHTML = '<div class="card"><div class="empty-note txt-rose">Không tải được cấu hình Wi-Fi.</div></div>';
		}
	}

	function renderWifiSettings(radios) {
		const ch2g = ['auto','1','2','3','4','5','6','7','8','9','10','11','12','13'];
		const ch5g = ['auto','36','40','44','48','52','56','60','64','149','153','157','161','165'];
		const bw2g = ['HE20', 'HE40'];
		const bw5g = ['HE20', 'HE40', 'HE80', 'HE160'];
		const encOpts = [
			['psk2', 'WPA2-PSK (Khuyên dùng)'],
			['sae-mixed', 'WPA2 / WPA3 Mixed'],
			['sae', 'WPA3-SAE'],
			['none', 'Mở (Không mật khẩu)']
		];

		$('wifi-settings-grid').innerHTML = radios.map((r) => {
			const is5 = r.id === '5g';
			const chList = is5 ? ch5g : ch2g;
			const bwList = is5 ? bw5g : bw2g;
			const encVal = encOpts.some(([v]) => v === r.encryption) ? r.encryption : (r.encryption.startsWith('psk') ? 'psk2' : 'none');
			const isOpen = encVal === 'none';

			return `<form class="card wifi-cfg-form" data-id="${esc(r.id)}">
				<div class="wifi-card-head">
					<div class="wifi-card-title">
						<span class="band-chip ${is5 ? 'chip-5g' : 'chip-lte'}">${is5 ? '5 GHz' : '2.4 GHz'}</span>
						<div>
							<h3>${esc(r.label)}</h3>
							<div class="card-sub mono">${esc(r.phy)} · ${r.enabled ? 'Đang bật' : 'Đang tắt'}</div>
						</div>
					</div>
					<label class="switch" title="Bật / Tắt Wi-Fi">
						<input type="checkbox" name="enabled" ${r.enabled ? 'checked' : ''}>
						<span class="slider"></span>
					</label>
				</div>

				<div class="field">
					<label>Tên Wi-Fi (SSID)</label>
					<input type="text" name="ssid" maxlength="32" value="${esc(r.ssid)}" required>
				</div>

				<div class="field">
					<label>Bảo mật</label>
					<select name="encryption" class="form-select wifi-enc-sel">
						${encOpts.map(([v, lbl]) => `<option value="${v}" ${v === encVal ? 'selected' : ''}>${lbl}</option>`).join('')}
					</select>
				</div>

				<div class="field wifi-key-field ${isOpen ? 'hidden' : ''}">
					<label>Mật khẩu (8–63 ký tự)</label>
					<div class="pass-wrap">
						<input type="password" name="key" maxlength="63" value="${esc(r.key)}" placeholder="Nhập mật khẩu Wi-Fi..." ${isOpen ? '' : 'minlength="8"'}>
						<button type="button" class="eye-btn" title="Hiện / Ẩn mật khẩu">
							<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
						</button>
					</div>
				</div>

				<details class="wifi-adv">
					<summary><span>Cài đặt nâng cao (Kênh, Băng thông, Công suất)</span><span>▾</span></summary>
					<div class="wifi-adv-body">
						<div class="field">
							<label>Kênh (Channel)</label>
							<select name="channel" class="form-select">
								${chList.map((c) => `<option value="${c}" ${String(r.channel) === c ? 'selected' : ''}>${c === 'auto' ? 'Tự động (Auto)' : 'Kênh ' + c}</option>`).join('')}
							</select>
						</div>
						<div class="field">
							<label>Độ rộng kênh</label>
							<select name="htmode" class="form-select">
								${bwList.map((b) => `<option value="${b}" ${r.htmode === b ? 'selected' : ''}>${b}</option>`).join('')}
							</select>
						</div>
						<div class="field">
							<label>Công suất phát</label>
							<select name="txpower" class="form-select">
								${[100, 75, 50, 25].map((p) => `<option value="${p}" ${Number(r.txpower) === p ? 'selected' : ''}>${p}%${p === 100 ? ' (Tối đa)' : ''}</option>`).join('')}
							</select>
						</div>
						<div class="wifi-adv-row">
							<span>Ẩn tên Wi-Fi (Hidden SSID)</span>
							<label class="switch">
								<input type="checkbox" name="hidden" ${r.hidden ? 'checked' : ''}>
								<span class="slider"></span>
							</label>
						</div>
					</div>
				</details>

				<button type="submit" class="btn btn-primary btn-block">Lưu cài đặt ${is5 ? 'Wi-Fi 5G' : 'Wi-Fi 2.4G'}</button>
			</form>`;
		}).join('');
	}

	// ==================== MODEM INFO & BANDS ====================
	function renderBands() {
		const m = state.modemInfo;
		if (!m) return;
		const sup = m.supported_bands || [];
		let nrBands = sup.filter((b) => b.startsWith('ngran-')).sort((a, b) => parseInt(a.slice(6)) - parseInt(b.slice(6)));
		let lteBands = sup.filter((b) => b.startsWith('eutran-')).sort((a, b) => parseInt(a.slice(7)) - parseInt(b.slice(7)));

		if (!state.showAllBands) {
			const vnNr = nrBands.filter((b) => VN_NR_BANDS.has(b));
			const vnLte = lteBands.filter((b) => VN_LTE_BANDS.has(b));
			if (vnNr.length) nrBands = vnNr;
			if (vnLte.length) lteBands = vnLte;
		}

		const makePills = (list, isNr) => list.map((b) => {
			const num = b.split('-')[1];
			const label = isNr ? `n${num}` : `B${num}`;
			const isVn = isNr ? VN_NR_BANDS.has(b) : VN_LTE_BANDS.has(b);
			const sel = state.selectedBands.has(b);
			return `<button type="button" class="band-pill ${isNr ? 'nr' : ''} ${sel ? 'selected' : ''}" data-band="${esc(b)}">${label}${isVn ? '<span class="star">★</span>' : ''}</button>`;
		}).join('');

		$('bands-5g').innerHTML = makePills(nrBands, true) || '<span class="muted">—</span>';
		$('bands-4g').innerHTML = makePills(lteBands, false) || '<span class="muted">—</span>';
		$('btn-toggle-all-bands').textContent = state.showAllBands ? 'Chỉ băng tần VN' : `Hiện tất cả (${sup.length})`;
	}

	function renderModemInfo(m) {
		state.modemInfo = m;
		$('rat-current').textContent = `Hiện tại: ${m.current_modes || '—'}`;

		const cm = (m.current_modes || '').toLowerCase();
		document.querySelectorAll('#rat-grid .rat-pill').forEach((btn) => {
			const mode = btn.dataset.mode;
			let active = false;
			if (mode === 'auto' && cm.includes('3g') && cm.includes('4g') && cm.includes('5g')) active = true;
			else if (mode === '4g5g' && !cm.includes('3g') && cm.includes('4g') && cm.includes('5g')) active = true;
			else if (mode === '5g' && cm === 'allowed: 5g; preferred: none') active = true;
			else if (mode === '4g' && cm === 'allowed: 4g; preferred: none') active = true;
			else if (mode === '3g' && cm === 'allowed: 3g; preferred: none') active = true;
			btn.classList.toggle('active', active);
		});

		if (!state.bandsInitialized) {
			state.selectedBands = new Set(m.current_bands || []);
			state.bandsInitialized = true;
		}
		renderBands();

		const rows = [
			['Modem', m.model || '—'],
			['Firmware', m.revision || '—'],
			['Nhà mạng', `${m.operator_name || '—'} (${m.operator_code || '—'})`],
			['IMEI', maskSecret(m.imei)],
			['Số SIM', maskSecret((m.own_numbers || []).join(', '))],
			['ICCID', maskSecret(m.sim?.iccid)],
			['IMSI', maskSecret(m.sim?.imsi)],
			['APN', m.bearer?.apn || '—']
		];
		$('modem-hw-info').innerHTML = rows.map(([k, v]) =>
			`<div class="info-row"><span>${esc(k)}</span><strong class="mono">${esc(v)}</strong></div>`
		).join('');
	}

	// ==================== POLLING ====================
	async function loadModemInfo() {
		try {
			renderModemInfo(await ubusCall('luci.modem5g', 'modem_info'));
		} catch (e) {
			handleRpcError(e);
		}
	}

	async function pollOnce(manual = false) {
		if (!state.sid) return;
		if (state.polling) {
			if (Date.now() - state.pollStartedAt < 10000) return;
			state.polling = false;
		}
		state.polling = true;
		state.pollStartedAt = Date.now();
		if (manual) $('btn-refresh').classList.add('spinning');
		try {
			const d = await ubusCall('luci.modem5g', 'status', {}, null, 6000);
			state.autoReloginTried = false;
			renderStatus(d);
			$('live-dot').className = state.pollMs > 0 ? 'pulse-dot' : 'pulse-dot paused';
		} catch (e) {
			if (e && (e.ubusCode === 6 || e.code === -32002) && !state.autoReloginTried) {
				state.autoReloginTried = true;
				try {
					await loginUbus('root', '');
					const d = await ubusCall('luci.modem5g', 'status', {}, null, 6000);
					state.autoReloginTried = false;
					renderStatus(d);
					$('live-dot').className = state.pollMs > 0 ? 'pulse-dot' : 'pulse-dot paused';
					return;
				} catch (re) {
					handleRpcError(re);
					return;
				}
			}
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
			sessionStorage.removeItem('q5g_web_sid');
			showLogin('Phiên đăng nhập đã hết hạn.');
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
		if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
	}

	// ==================== SMS ====================
	async function loadSms(silent = false) {
		if (!silent) $('sms-list').innerHTML = '<div class="empty-note">Đang tải SMS...</div>';
		try {
			const res = await ubusCall('luci.modem5g', 'sms_list');
			$('sms-storage').textContent = `${res.storage || 'MT'}: ${res.used || 0} / ${res.total || 255}`;
			const msgs = (res.messages || []).slice().sort((a, b) => {
				if (a.source === 'ModemManager' && b.source === 'ModemManager') {
					return (Number(b.id_num) || 0) - (Number(a.id_num) || 0);
				}
				const ta = String(a.timestamp || ''), tb = String(b.timestamp || '');
				if (ta && tb && ta !== tb) return tb.localeCompare(ta);
				return (Number(b.id_num) || 0) - (Number(a.id_num) || 0);
			});
			if (!msgs.length) {
				$('sms-list').innerHTML = '<div class="empty-note">Chưa có tin nhắn SMS.</div>';
				return;
			}
			$('sms-list').innerHTML = msgs.map((m) => {
				const dir = m.direction || 'received';
				const dirTag = dir === 'sent'
					? '<span class="tag tag-emerald">Đã gửi</span>'
					: (dir === 'receiving' ? '<span class="tag tag-muted">Đang nhận</span>' : '<span class="tag tag-sky">Tin đến</span>');
				const replyBtn = dir !== 'sent'
					? `<button class="btn btn-sm btn-soft sms-reply-btn" data-phone="${esc(m.sender || '')}">Trả lời</button>`
					: '';
				return `<div class="sms-item">
					<div class="sms-head">
						<div class="client-name-row">
							${dirTag}
							<span class="sms-sender mono">${esc(m.sender || 'Unknown')}</span>
							<span class="sms-time mono">${esc(m.timestamp || '')}</span>
						</div>
						<div class="btn-row">
							${replyBtn}
							<button class="btn btn-sm btn-danger-soft sms-del-btn" data-idx="${esc(m.index)}">Xóa</button>
						</div>
					</div>
					<div class="sms-body">${esc(m.content || '(Trống)')}</div>
				</div>`;
			}).join('');
		} catch (e) {
			if (!silent) $('sms-list').innerHTML = '<div class="empty-note txt-rose">Không đọc được SMS.</div>';
		}
	}

	function applyTheme() {
		document.documentElement.setAttribute('data-theme', state.theme);
		localStorage.setItem('q5g_web_theme', state.theme);
		$('icon-sun').classList.toggle('hidden', state.theme !== 'dark');
		$('icon-moon').classList.toggle('hidden', state.theme === 'dark');
	}

	// ==================== EVENTS ====================
	function bindEvents() {
		const luciUrl = `${window.location.protocol}//${window.location.hostname}/cgi-bin/luci/`;
		$('link-luci-top').href = luciUrl;
		$('link-luci-more').href = luciUrl;

		// Tab switching (Desktop + Mobile bottom nav + Clients shortcut)
		const handleNav = (ev) => {
			const btn = ev.target.closest('[data-tab]');
			if (btn) switchTab(btn.dataset.tab);
		};
		$('desk-nav').addEventListener('click', handleNav);
		$('bottom-nav').addEventListener('click', handleNav);
		$('btn-jump-clients').addEventListener('click', () => switchTab('clients'));
		$('btn-jump-wifi').addEventListener('click', () => switchTab('wifi'));
		$('btn-jump-rf').addEventListener('click', () => switchTab('rf'));

		// Segmented sub-tabs in Tiện ích
		$('more-seg').addEventListener('click', (ev) => {
			const btn = ev.target.closest('.seg-btn');
			if (!btn) return;
			const sub = btn.dataset.sub;
			document.querySelectorAll('#more-seg .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
			document.querySelectorAll('.sub-panel').forEach((p) => p.classList.toggle('active', p.id === `sub-${sub}`));
			if (sub === 'sms') loadSms(true);
		});

		$('poll-rate').addEventListener('change', (ev) => {
			state.pollMs = parseInt(ev.target.value, 10) || 0;
			startPolling();
		});
		$('btn-refresh').addEventListener('click', () => {
			pollOnce(true);
			loadModemInfo();
			if (state.activeTab === 'wifi') loadWifiConfig();
		});
		$('btn-theme').addEventListener('click', () => {
			state.theme = state.theme === 'light' ? 'dark' : 'light';
			applyTheme();
		});
		$('btn-logout').addEventListener('click', () => {
			state.sid = null;
			sessionStorage.removeItem('q5g_web_sid');
			showLogin();
		});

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
			$('hero-pub-ip').textContent = 'Đang kiểm tra IP...';
			try {
				const r = await ubusCall('luci.modem5g', 'public_ip', {}, null, 12000);
				if (r.ok) {
					$('hero-pub-ip').textContent = `Public: ${r.ip}${r.city ? ' (' + r.city + ')' : ''}`;
					toast(`IP Public: ${r.ip}`, 'ok');
				} else {
					$('hero-pub-ip').textContent = '';
					toast('Không kiểm tra được IP Public', 'err');
				}
			} catch (e) {
				$('hero-pub-ip').textContent = '';
				toast('Lỗi kiểm tra IP Public', 'err');
			} finally {
				btn.disabled = false;
			}
		});

		$('btn-quick-ping').addEventListener('click', async () => {
			const btn = $('btn-quick-ping');
			btn.disabled = true;
			$('quick-ping-label').textContent = '...';
			try {
				const r = await ubusCall('luci.modem5g', 'ping_test', { host: '1.1.1.1', count: 3 }, null, 20000);
				if (r.ok) {
					$('quick-ping-label').textContent = `${r.avg_ms.toFixed(0)} ms`;
					toast(`Ping 1.1.1.1: ${r.avg_ms.toFixed(1)} ms (loss ${r.loss}%)`, 'ok');
				} else {
					$('quick-ping-label').textContent = 'Lỗi';
					toast('Ping thất bại', 'err');
				}
			} catch (e) {
				$('quick-ping-label').textContent = 'Lỗi';
				toast('Ping hết thời gian chờ', 'err');
			} finally {
				btn.disabled = false;
			}
		});

		$('btn-quick-reconnect').addEventListener('click', () => triggerAction('reconnect_5g'));

		// Alignment & RAT & Bands & Watchdog
		const saveWatchdog = async () => {
			const payload = {
				enabled: $('wd-toggle').checked,
				auto_reboot_card: $('wd-reboot-card').checked,
				auto_reboot_modem: $('wd-reboot-modem').checked,
				interval: parseInt($('wd-interval').value, 10) || 30
			};
			try {
				const r = await ubusCall('luci.modem5g', 'watchdog_set', payload);
				toast(r.message || 'Đã cập nhật Watchdog 5G', r.ok ? 'ok' : 'err');
				setTimeout(() => pollOnce(true), 800);
			} catch (e) {
				toast('Lỗi lưu cài đặt Watchdog', 'err');
			}
		};
		$('wd-toggle').addEventListener('change', saveWatchdog);
		$('wd-reboot-card').addEventListener('change', saveWatchdog);
		$('wd-reboot-modem').addEventListener('change', saveWatchdog);
		$('wd-interval').addEventListener('change', saveWatchdog);

		// TTL / Hop Limit settings
		const saveTtl = async (override = {}) => {
			const enabled = 'enabled' in override ? !!override.enabled : $('ttl-toggle').checked;
			const ipv6 = 'ipv6' in override ? !!override.ipv6 : $('ttl-ipv6').checked;
			const incoming = 'incoming' in override ? !!override.incoming : $('ttl-incoming').checked;
			const ttl = parseInt('ttl' in override ? override.ttl : $('ttl-value').value, 10);
			if (isNaN(ttl) || ttl < 1 || ttl > 255) {
				return toast('Giá trị TTL phải từ 1 đến 255!', 'warn');
			}
			const btn = $('btn-ttl-apply');
			btn.disabled = true;
			try {
				const r = await ubusCall('luci.modem5g', 'ttl_set', { enabled, ttl, ipv6, incoming });
				toast(r.message || r.error || 'Đã cập nhật TTL', r.ok ? 'ok' : 'err');
				if (r.ok) renderTtl(r);
			} catch (e) {
				toast('Lỗi lưu cấu hình TTL', 'err');
			} finally {
				btn.disabled = false;
			}
		};
		$('ttl-toggle').addEventListener('change', () => saveTtl());
		$('ttl-ipv6').addEventListener('change', () => {
			if ($('ttl-toggle').checked) saveTtl();
		});
		$('ttl-incoming').addEventListener('change', () => {
			if ($('ttl-toggle').checked) saveTtl();
		});
		$('ttl-form').addEventListener('submit', (ev) => {
			ev.preventDefault();
			$('ttl-toggle').checked = true;
			saveTtl({ enabled: true });
		});
		$('ttl-presets').addEventListener('click', (ev) => {
			const btn = ev.target.closest('.rat-pill');
			if (!btn) return;
			const val = parseInt(btn.dataset.ttl, 10);
			$('ttl-value').value = String(val);
			$('ttl-toggle').checked = true;
			saveTtl({ enabled: true, ttl: val });
		});

		$('btn-reset-peak').addEventListener('click', () => {
			state.alignPeaks = { lteRsrp: null, lteSinr: null, nrRsrp: null, nrSinr: null };
			if (state.lastStatus) renderStatus(state.lastStatus);
			toast('Đã đặt lại Peak', 'ok');
		});

		$('rat-grid').addEventListener('click', async (ev) => {
			const btn = ev.target.closest('.rat-pill');
			if (!btn) return;
			const ok = await confirmDialog('Đổi chế độ mạng', `Chuyển sang "${btn.textContent}"?`);
			if (!ok) return;
			const r = await ubusCall('luci.modem5g', 'set_mode', { mode: btn.dataset.mode });
			toast(r.ok ? 'Đã đổi chế độ mạng!' : (r.output || 'Thất bại'), r.ok ? 'ok' : 'err');
			setTimeout(() => { loadModemInfo(); pollOnce(true); }, 2000);
		});

		$('btn-toggle-all-bands').addEventListener('click', () => {
			state.showAllBands = !state.showAllBands;
			renderBands();
		});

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
			if (!selected.length) return toast('Chọn ít nhất 1 băng tần!', 'warn');
			const ok = await confirmDialog('Khóa băng tần', `Áp dụng khóa ${selected.length} băng tần đã chọn?`);
			if (!ok) return;
			const r = await ubusCall('luci.modem5g', 'set_bands', { bands: selected.join('|') });
			toast(r.ok ? 'Đã khóa băng tần!' : (r.output || 'Thất bại'), r.ok ? 'ok' : 'err');
			setTimeout(() => { state.bandsInitialized = false; loadModemInfo(); pollOnce(true); }, 2500);
		});

		$('btn-reset-bands').addEventListener('click', async () => {
			const ok = await confirmDialog('Mở khóa băng tần', 'Khôi phục tất cả băng tần mặc định?');
			if (!ok) return;
			const r = await ubusCall('luci.modem5g', 'set_bands', { bands: 'all' });
			toast(r.ok ? 'Đã mở khóa tất cả băng tần!' : (r.output || 'Thất bại'), r.ok ? 'ok' : 'err');
			setTimeout(() => { state.bandsInitialized = false; loadModemInfo(); pollOnce(true); }, 2500);
		});

		$('client-search').addEventListener('input', () => {
			if (state.lastStatus) renderClients(state.lastStatus.clients || []);
		});

		// Client filter pills (Tất cả / Đang chặn)
		$('client-filter').addEventListener('click', (ev) => {
			const btn = ev.target.closest('.fpill');
			if (!btn) return;
			state.clientFilter = btn.dataset.filter;
			document.querySelectorAll('#client-filter .fpill').forEach((b) => b.classList.toggle('active', b === btn));
			if (state.lastStatus) renderClients(state.lastStatus.clients || []);
		});

		// Manual MAC block toggle & submit
		$('btn-toggle-manual-block').addEventListener('click', () => {
			$('manual-block-form').classList.toggle('hidden');
			if (!$('manual-block-form').classList.contains('hidden')) $('manual-mac').focus();
		});
		$('manual-block-form').addEventListener('submit', async (ev) => {
			ev.preventDefault();
			const mac = $('manual-mac').value.trim();
			const name = $('manual-name').value.trim();
			try {
				const r = await ubusCall('luci.modem5g', 'block_client', { mac, block: true, name });
				toast(r.message || r.error || 'Hoàn tất', r.ok ? 'ok' : 'err');
				if (r.ok) {
					$('manual-mac').value = '';
					$('manual-name').value = '';
					$('manual-block-form').classList.add('hidden');
					pollOnce(true);
				}
			} catch (e) {
				toast('Lỗi gửi lệnh chặn MAC', 'err');
			}
		});

		// Block / Unblock client button click
		$('clients-list').addEventListener('click', async (ev) => {
			const btn = ev.target.closest('.client-block-btn');
			if (!btn) return;
			const mac = btn.dataset.mac;
			const name = btn.dataset.name || mac;
			const ip = btn.dataset.ip || '';
			const doBlock = btn.dataset.block === '1';

			if (doBlock) {
				const ok = await confirmDialog(
					'Chặn thiết bị truy cập mạng',
					`Ngắt Internet của "${name}"${ip ? ' (' + ip + ')' : ''} [${mac}]? Bạn có thể bỏ chặn lại bất cứ lúc nào.`
				);
				if (!ok) return;
			}
			btn.disabled = true;
			try {
				const r = await ubusCall('luci.modem5g', 'block_client', { mac, block: doBlock, name });
				toast(r.message || r.error || 'Hoàn tất', r.ok ? 'ok' : 'err');
				await pollOnce(true);
			} catch (e) {
				toast('Không thể cập nhật trạng thái chặn', 'err');
			} finally {
				btn.disabled = false;
			}
		});

		// Wi-Fi Settings events (delegated)
		const wifiGrid = $('wifi-settings-grid');
		wifiGrid.addEventListener('change', (ev) => {
			if (ev.target.classList.contains('wifi-enc-sel')) {
				const form = ev.target.closest('.wifi-cfg-form');
				const keyField = form.querySelector('.wifi-key-field');
				const keyInput = form.querySelector('input[name="key"]');
				const isOpen = ev.target.value === 'none';
				keyField.classList.toggle('hidden', isOpen);
				if (isOpen) keyInput.removeAttribute('minlength');
				else keyInput.setAttribute('minlength', '8');
			}
		});
		wifiGrid.addEventListener('click', (ev) => {
			const eye = ev.target.closest('.eye-btn');
			if (!eye) return;
			const inp = eye.closest('.pass-wrap').querySelector('input');
			inp.type = inp.type === 'password' ? 'text' : 'password';
		});
		wifiGrid.addEventListener('submit', async (ev) => {
			const form = ev.target.closest('.wifi-cfg-form');
			if (!form) return;
			ev.preventDefault();
			const id = form.dataset.id;
			const payload = {
				id,
				enabled: form.querySelector('input[name="enabled"]').checked,
				ssid: form.querySelector('input[name="ssid"]').value.trim(),
				encryption: form.querySelector('select[name="encryption"]').value,
				key: form.querySelector('input[name="key"]').value,
				hidden: form.querySelector('input[name="hidden"]').checked,
				channel: form.querySelector('select[name="channel"]').value,
				htmode: form.querySelector('select[name="htmode"]').value,
				txpower: parseInt(form.querySelector('select[name="txpower"]').value, 10) || 100
			};
			if (payload.encryption !== 'none' && (payload.key.length < 8 || payload.key.length > 63)) {
				return toast('Mật khẩu Wi-Fi phải từ 8 đến 63 ký tự!', 'warn');
			}
			const ok = await confirmDialog(
				`Lưu cấu hình Wi-Fi ${id === '5g' ? '5 GHz' : '2.4 GHz'}`,
				`Áp dụng tên "${payload.ssid}" (${payload.enabled ? 'Bật' : 'Tắt'})? Wi-Fi sẽ khởi động lại khoảng 5 giây.`
			);
			if (!ok) return;
			const btn = form.querySelector('button[type="submit"]');
			btn.disabled = true;
			try {
				const r = await ubusCall('luci.modem5g', 'wifi_set', payload);
				toast(r.message || r.error || 'Đã lưu Wi-Fi', r.ok ? 'ok' : 'err');
				if (r.ok) setTimeout(() => { loadWifiConfig(); pollOnce(true); }, 4500);
			} catch (e) {
				toast('Lỗi lưu cấu hình Wi-Fi', 'err');
			} finally {
				btn.disabled = false;
			}
		});

		// SMS & USSD
		$('btn-sms-refresh').addEventListener('click', () => loadSms(false));
		$('btn-sms-clear').addEventListener('click', async () => {
			if (!await confirmDialog('Xóa hết SMS', 'Xóa tất cả tin nhắn trên modem?')) return;
			await ubusCall('luci.modem5g', 'sms_delete', { index: 'all' });
			toast('Đã xóa hết SMS', 'ok');
			loadSms(false);
		});
		$('sms-list').addEventListener('click', async (ev) => {
			const rep = ev.target.closest('.sms-reply-btn');
			if (rep) {
				$('sms-phone').value = rep.dataset.phone || '';
				$('sms-body').focus();
				return;
			}
			const btn = ev.target.closest('.sms-del-btn');
			if (!btn) return;
			btn.disabled = true;
			try {
				await ubusCall('luci.modem5g', 'sms_delete', { index: btn.dataset.idx });
				toast('Đã xóa tin nhắn', 'ok');
				loadSms(true);
			} finally { btn.disabled = false; }
		});
		$('sms-form').addEventListener('submit', async (ev) => {
			ev.preventDefault();
			const btn = $('btn-sms-send');
			const orig = btn.textContent;
			btn.disabled = true;
			btn.textContent = 'Đang gửi...';
			try {
				const r = await ubusCall('luci.modem5g', 'sms_send', {
					phone: $('sms-phone').value.trim(),
					message: $('sms-body').value.trim()
				}, null, 28000);
				if (r.ok) {
					toast('Đã gửi SMS thành công!', 'ok');
					$('sms-body').value = '';
					loadSms(true);
					setTimeout(() => loadSms(true), 5000);
					setTimeout(() => loadSms(true), 12000);
				} else {
					toast(r.error || r.output || 'Gửi SMS thất bại', 'err');
				}
			} catch (e) {
				toast('Lỗi gửi SMS', 'err');
			} finally {
				btn.disabled = false;
				btn.textContent = orig;
			}
		});

		document.querySelectorAll('.ussd-preset').forEach((b) => {
			b.addEventListener('click', () => { $('ussd-code').value = b.dataset.ussd; $('ussd-form').requestSubmit(); });
		});
		$('ussd-form').addEventListener('submit', async (ev) => {
			ev.preventDefault();
			const btn = $('btn-ussd-send');
			btn.disabled = true;
			$('ussd-out').textContent = 'Đang gửi USSD...';
			try {
				const r = await ubusCall('luci.modem5g', 'ussd', { code: $('ussd-code').value.trim() }, null, 20000);
				$('ussd-out').textContent = r.output || r.error || '(Không có phản hồi)';
			} catch (e) {
				$('ussd-out').textContent = 'Lỗi hoặc hết thời gian chờ USSD';
			} finally { btn.disabled = false; }
		});

		// Ping & AT & Power
		document.querySelectorAll('.ping-preset').forEach((b) => {
			b.addEventListener('click', () => { $('ping-host').value = b.dataset.host; $('ping-form').requestSubmit(); });
		});
		$('ping-form').addEventListener('submit', async (ev) => {
			ev.preventDefault();
			const btn = $('btn-ping-run');
			btn.disabled = true;
			$('ping-out').textContent = 'Đang ping...';
			try {
				const r = await ubusCall('luci.modem5g', 'ping_test', { host: $('ping-host').value.trim(), count: 4 }, null, 20000);
				$('ping-out').textContent = r.raw || r.error || 'Lỗi';
				if (r.ok) {
					$('ping-stats').classList.remove('hidden');
					$('p-min').textContent = `${r.min_ms.toFixed(0)}ms`;
					$('p-avg').textContent = `${r.avg_ms.toFixed(0)}ms`;
					$('p-max').textContent = `${r.max_ms.toFixed(0)}ms`;
					$('p-loss').textContent = `${r.loss}%`;
				}
			} catch (e) {
				$('ping-out').textContent = 'Lỗi hoặc hết thời gian chờ Ping';
			} finally { btn.disabled = false; }
		});

		document.querySelectorAll('.at-preset').forEach((b) => {
			b.addEventListener('click', () => { $('at-input').value = b.dataset.at; $('at-form').requestSubmit(); });
		});
		$('at-form').addEventListener('submit', async (ev) => {
			ev.preventDefault();
			const cmd = $('at-input').value.trim();
			const btn = $('btn-at-send');
			btn.disabled = true;
			$('at-out').textContent = `> ${cmd}\nĐang chạy...`;
			try {
				const r = await ubusCall('luci.modem5g', 'at_exec', { cmd }, null, 15000);
				$('at-out').textContent = `> ${cmd}\n\n${r.ok ? (r.output || 'OK') : (r.error || 'Lỗi')}`;
			} catch (e) {
				$('at-out').textContent = `> ${cmd}\n\nLỗi hoặc hết thời gian chờ AT`;
			} finally { btn.disabled = false; }
		});
		$('btn-at-copy').addEventListener('click', async () => {
			try { await navigator.clipboard.writeText($('at-out').textContent); toast('Đã sao chép', 'ok'); } catch (e) {}
		});

		$('btn-toggle-privacy').addEventListener('click', () => {
			state.showPrivacy = !state.showPrivacy;
			$('btn-toggle-privacy').textContent = state.showPrivacy ? 'Ẩn IMEI' : 'Hiện IMEI';
			if (state.modemInfo) renderModemInfo(state.modemInfo);
		});

		document.querySelectorAll('.action-tile').forEach((b) => {
			b.addEventListener('click', () => triggerAction(b.dataset.action));
		});

		const resumePolling = () => {
			if (!state.sid) return;
			if (state.polling && Date.now() - state.pollStartedAt > 5000) state.polling = false;
			pollOnce(false);
			if (state.pollMs > 0 && !state.pollTimer) startPolling();
		};
		window.addEventListener('online', resumePolling);
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'visible') resumePolling();
		});
	}

	async function triggerAction(name) {
		const labels = {
			reconnect_5g: ['Đổi IP / Kết nối lại 5G', 'Ngắt và kết nối lại wwan0 trong khoảng 5–10 giây?'],
			reset_modem: ['Reset Modem EM9191', 'Modem 5G sẽ khởi động lại (~25 giây)?'],
			reboot_router: ['Reboot Router', 'Toàn bộ Quantum 5G CPE sẽ khởi động lại (~50 giây)?']
		};
		const [title, msg] = labels[name] || ['Xác nhận', 'Thực hiện?'];
		if (!await confirmDialog(title, msg)) return;

		const qBtn = $('btn-quick-reconnect');
		const oldWanIp = state.lastStatus?.networks?.['5G']?.ipv4?.[0]?.split('/')[0] || '';
		const hadPubIp = !!$('hero-pub-ip').textContent.trim();
		if (name === 'reconnect_5g' && qBtn) {
			qBtn.disabled = true;
			qBtn.textContent = 'Đang đổi...';
			$('hero-pub-ip').textContent = '';
			state.lastNet = null;
			state.reconnectWatch = { oldIp: oldWanIp, hadPubIp, sawDown: false, startedAt: Date.now() };
		}

		try {
			const r = await ubusCall('luci.modem5g', 'action', { name }, null, 10000);
			toast(r.message || r.error || 'Đã thực thi', r.ok ? 'ok' : 'err');
		} catch (e) {
			toast('Đã gửi lệnh', 'warn');
		} finally {
			if (name === 'reconnect_5g' && qBtn) {
				qBtn.disabled = false;
				qBtn.textContent = 'Đổi IP';
			}
		}

		if (name === 'reconnect_5g') {
			if (state.pollMs > 0 && !state.pollTimer) startPolling();
			[1500, 3500, 6000, 9000, 13000].forEach((ms) => setTimeout(() => pollOnce(true), ms));
			setTimeout(() => loadModemInfo(), 8500);
		}
	}

	async function bootAuthenticated() {
		await loadModemInfo();
		await pollOnce(false);
		startPolling();
	}

	async function init() {
		applyTheme();
		bindEvents();

		const saved = sessionStorage.getItem('q5g_web_sid');
		if (saved && await verifySid(saved)) {
			state.sid = saved;
			hideLogin();
			return bootAuthenticated();
		}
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
