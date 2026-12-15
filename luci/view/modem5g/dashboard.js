'use strict';
'require view';

return view.extend({
	render: function() {
		var iframe = E('iframe', {
			src: '/5g/?embed=1',
			style: 'width:100%;height:calc(100vh - 115px);min-height:760px;border:none;border-radius:14px;background:#080d17;display:block;'
		});

		var sendSid = function() {
			try {
				if (iframe.contentWindow && L.env && L.env.sessionid) {
					iframe.contentWindow.postMessage({
						type: 'luci-sid',
						sid: L.env.sessionid
					}, window.location.origin);
				}
			} catch (e) {}
		};

		window.addEventListener('message', function(ev) {
			if (ev.origin === window.location.origin && ev.data && ev.data.type === 'q5g-ready') {
				sendSid();
			}
		});

		iframe.addEventListener('load', function() {
			sendSid();
		});

		return E('div', { 'style': 'display:flex;flex-direction:column;gap:10px;' }, [
			E('div', { 'style': 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;' }, [
				E('h2', { 'style': 'margin:0;' }, _('Quantum 5G CPE v3 — Dashboard')),
				E('a', {
					'href': '/5g/',
					'target': '_blank',
					'class': 'cbi-button cbi-button-action'
				}, _('Mở toàn màn hình (/5g/) ↗'))
			]),
			iframe
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
