/* AGY-Tavern iOS overlay: MiniMax dialogue-only TTS + MVU status panel.
   Injected into web/index.html at build time. Settings live in localStorage
   on-device only; the API key is sent only to MiniMax. */
(function () {
  'use strict';
  var LS = 'agy_ios_overlay_v1';
  var cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { cfg = {}; }
  cfg.region = cfg.region || 'cn';            // cn | intl
  cfg.model = cfg.model || 'speech-2.8-turbo';
  cfg.voices = cfg.voices || {};              // character name -> {voiceId, desc}
  cfg.mvu = cfg.mvu || {};                    // key -> {value, max, kind}
  function save() { localStorage.setItem(LS, JSON.stringify(cfg)); }
  function base() { return cfg.region === 'intl' ? 'https://api.minimax.io' : 'https://api.minimaxi.com'; }

  /* ---------- dialogue extraction: quoted speech only, no narration ---------- */
  function extractDialogue(text) {
    if (!text) return '';
    var parts = [];
    var re = /[“「『]([^”」』]{1,300})[”」』]/g, m;
    while ((m = re.exec(text)) !== null) parts.push(m[1].trim());
    if (!parts.length) {
      // fallback: strip *action* and （action） segments
      var t = text.replace(/\*[^*]*\*/g, '').replace(/（[^）]*）/g, '').trim();
      if (t && t.length <= 300) parts.push(t);
    }
    return parts.join(' ');
  }

  function hexToBlob(hex) {
    var bytes = new Uint8Array(hex.length / 2);
    for (var i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
    return new Blob([bytes], { type: 'audio/mpeg' });
  }

  var audio = null;
  function playHex(hex) {
    if (audio) { audio.pause(); }
    audio = new Audio(URL.createObjectURL(hexToBlob(hex)));
    audio.play();
  }

  function defaultVoice(name) {
    var v = cfg.voices[name];
    if (v && v.voiceId) return v.voiceId;
    return cfg.region === 'intl' ? 'Chinese (Mandarin)_Warm_Girl' : 'female-yujie';
  }

  async function speak(text, characterName) {
    if (!cfg.key) { openPanel(); toast('先在面板里填 MiniMax Key'); return; }
    var line = extractDialogue(text);
    if (!line) { toast('这条没有对白'); return; }
    toast('生成语音中…');
    try {
      var resp = await fetch(base() + '/v1/t2a_v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify({
          model: cfg.model, text: line, stream: false,
          voice_setting: { voice_id: defaultVoice(characterName || ''), speed: 1.0, vol: 1.0, pitch: 0 },
          audio_setting: { sample_rate: 32000, bitrate: 128000, format: 'mp3', channel: 1 }
        })
      });
      var data = await resp.json();
      if (data.base_resp && data.base_resp.status_code !== 0) {
        toast('MiniMax: ' + (data.base_resp.status_msg || data.base_resp.status_code)); return;
      }
      if (data.data && data.data.audio) { playHex(data.data.audio); toast(''); }
      else toast('MiniMax 未返回音频');
    } catch (e) { toast('语音请求失败: ' + e.message); }
  }

  async function designVoice(name, desc) {
    if (!cfg.key) { toast('先填 MiniMax Key'); return; }
    toast('生成音色中…');
    try {
      var resp = await fetch(base() + '/v1/voice_design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.key },
        body: JSON.stringify({ prompt: desc, preview_text: '你好，我是' + (name || '她') + '，很高兴见到你。' })
      });
      var data = await resp.json();
      if (data.base_resp && data.base_resp.status_code !== 0) {
        toast('MiniMax: ' + (data.base_resp.status_msg || data.base_resp.status_code)); return;
      }
      if (data.voice_id) {
        cfg.voices[name] = { voiceId: data.voice_id, desc: desc }; save(); renderVoices();
        toast('音色已绑定: ' + name);
        if (data.trial_audio) playHex(data.trial_audio);
      } else toast('未返回 voice_id');
    } catch (e) { toast('音色生成失败: ' + e.message); }
  }

  /* ---------- MVU status variables ---------- */
  function applyMvu(text) {
    if (!text) return false;
    var changed = false;
    var block = text.match(/<UpdateVariable>([\s\S]*?)<\/UpdateVariable>/);
    var src = block ? block[1] : text;
    var re = /_\.(?:set|add)\(\s*['"]([^'"]+)['"]\s*,\s*(?:[^,]+,\s*)?(-?[\d.]+|true|false)\s*\)/g, m;
    while ((m = re.exec(src)) !== null) {
      var key = m[1].split('.').pop();
      var val = m[2] === 'true' ? true : m[2] === 'false' ? false : parseFloat(m[2]);
      var cur = cfg.mvu[key] || { value: typeof val === 'boolean' ? false : 0, max: 100 };
      cur.value = /_\.add/.test(m[0]) && typeof val === 'number' ? (cur.value || 0) + val : val;
      cfg.mvu[key] = cur; changed = true;
    }
    if (changed) { save(); renderMvu(); }
    return changed;
  }

  /* ---------- UI ---------- */
  var style = document.createElement('style');
  style.textContent =
    '#agy-ios-fab{position:fixed;right:14px;bottom:96px;z-index:99999;width:46px;height:46px;border-radius:50%;' +
    'background:#2b2135;color:#f5d9a8;border:1px solid #6b5578;font-size:20px;box-shadow:0 4px 14px rgba(0,0,0,.45)}' +
    '#agy-ios-panel{position:fixed;inset:auto 0 0 0;z-index:100000;background:#1d1626;color:#eee;' +
    'border-top:1px solid #6b5578;border-radius:16px 16px 0 0;padding:14px 16px 26px;max-height:78vh;overflow:auto;' +
    'font:14px/1.5 -apple-system,sans-serif;display:none}' +
    '#agy-ios-panel h3{margin:6px 0 10px;font-size:16px;color:#f5d9a8}' +
    '#agy-ios-panel input,#agy-ios-panel select,#agy-ios-panel textarea{width:100%;box-sizing:border-box;margin:4px 0 10px;' +
    'padding:9px;border-radius:8px;border:1px solid #55456a;background:#2b2135;color:#eee}' +
    '#agy-ios-panel button{background:#6b4f8a;color:#fff;border:0;border-radius:8px;padding:9px 14px;margin:2px 4px 8px 0}' +
    '.agy-bar{height:8px;background:#3a2d4d;border-radius:4px;overflow:hidden;margin:2px 0 8px}' +
    '.agy-bar i{display:block;height:100%;background:linear-gradient(90deg,#b07cc6,#f5d9a8)}' +
    '#agy-ios-toast{position:fixed;left:50%;bottom:160px;transform:translateX(-50%);z-index:100001;background:rgba(20,14,28,.92);' +
    'color:#f5d9a8;padding:8px 16px;border-radius:20px;display:none;font:13px -apple-system,sans-serif}';
  document.head.appendChild(style);

  var fab = document.createElement('button');
  fab.id = 'agy-ios-fab'; fab.textContent = '🎙'; fab.title = 'MiniMax 对白语音 / 状态栏';
  document.body.appendChild(fab);
  var toastEl = document.createElement('div'); toastEl.id = 'agy-ios-toast';
  document.body.appendChild(toastEl);
  var toastTimer = null;
  function toast(msg) {
    if (!msg) { toastEl.style.display = 'none'; return; }
    toastEl.textContent = msg; toastEl.style.display = 'block';
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.style.display = 'none'; }, 3200);
  }

  var panel = document.createElement('div');
  panel.id = 'agy-ios-panel';
  panel.innerHTML =
    '<h3>🎙 MiniMax 对白语音（仅对白）</h3>' +
    '<label>API Key（只存本机）</label><input id="agy-key" type="password" placeholder="MiniMax API Key">' +
    '<label>站点</label><select id="agy-region"><option value="cn">国内站 api.minimaxi.com</option>' +
    '<option value="intl">国际站 api.minimax.io</option></select>' +
    '<label>模型</label><select id="agy-model"><option>speech-2.8-turbo</option><option>speech-2.8-hd</option></select>' +
    '<button id="agy-save">保存设置</button>' +
    '<h3>角色音色（按描述生成并绑定）</h3>' +
    '<input id="agy-vname" placeholder="角色名，如：沈三娘">' +
    '<textarea id="agy-vdesc" rows="2" placeholder="音色描述，如：三十岁左右成熟女声，低柔微哑，语速慢，带笑意，说普通话"></textarea>' +
    '<button id="agy-design">生成并绑定音色</button><div id="agy-voices"></div>' +
    '<h3>📊 状态栏（MVU 变量）</h3><div id="agy-mvu"></div>' +
    '<button id="agy-mvu-clear">清空状态</button><button id="agy-close">关闭</button>' +
    '<p style="color:#9a8bab;font-size:12px">用法：长按/点选消息旁的 🎙 只朗读引号内对白；AI 回复中的 ' +
    '&lt;UpdateVariable&gt; / _.set() 会自动更新状态栏。</p>';
  document.body.appendChild(panel);

  function renderVoices() {
    var el = panel.querySelector('#agy-voices');
    el.innerHTML = Object.keys(cfg.voices).map(function (n) {
      return '<div>' + n + ' → ' + cfg.voices[n].voiceId + '</div>';
    }).join('') || '<div style="color:#9a8bab">尚未绑定角色音色，未绑定的用默认女声</div>';
  }
  function renderMvu() {
    var el = panel.querySelector('#agy-mvu');
    var keys = Object.keys(cfg.mvu);
    el.innerHTML = keys.length ? keys.map(function (k) {
      var v = cfg.mvu[k];
      if (typeof v.value === 'boolean')
        return '<div>' + k + '：' + (v.value ? '开' : '关') + '</div>';
      var pct = Math.max(0, Math.min(100, (v.value / (v.max || 100)) * 100));
      return '<div>' + k + '：' + v.value + ' / ' + (v.max || 100) + '</div>' +
        '<div class="agy-bar"><i style="width:' + pct + '%"></i></div>';
    }).join('') : '<div style="color:#9a8bab">暂无状态变量</div>';
  }
  function openPanel() {
    panel.querySelector('#agy-key').value = cfg.key || '';
    panel.querySelector('#agy-region').value = cfg.region;
    panel.querySelector('#agy-model').value = cfg.model;
    renderVoices(); renderMvu();
    panel.style.display = 'block';
  }
  fab.addEventListener('click', function () {
    panel.style.display === 'block' ? panel.style.display = 'none' : openPanel();
  });
  panel.querySelector('#agy-close').addEventListener('click', function () { panel.style.display = 'none'; });
  panel.querySelector('#agy-save').addEventListener('click', function () {
    cfg.key = panel.querySelector('#agy-key').value.trim();
    cfg.region = panel.querySelector('#agy-region').value;
    cfg.model = panel.querySelector('#agy-model').value;
    save(); toast('已保存');
  });
  panel.querySelector('#agy-design').addEventListener('click', function () {
    var name = panel.querySelector('#agy-vname').value.trim();
    var desc = panel.querySelector('#agy-vdesc').value.trim();
    if (!name || !desc) { toast('填角色名和音色描述'); return; }
    cfg.key = panel.querySelector('#agy-key').value.trim() || cfg.key; save();
    designVoice(name, desc);
  });
  panel.querySelector('#agy-mvu-clear').addEventListener('click', function () {
    cfg.mvu = {}; save(); renderMvu();
  });

  /* Attach a 🎙 button to message-like blocks; observe DOM for new replies. */
  function decorate(root) {
    var blocks = root.querySelectorAll ? root.querySelectorAll('p, .message, .msg, .bubble, [class*=message]') : [];
    blocks.forEach(function (b) {
      if (b.dataset.agyIos || !b.textContent || b.textContent.length < 4) return;
      if (!/[“「『]/.test(b.textContent)) return;
      b.dataset.agyIos = '1';
      var btn = document.createElement('button');
      btn.textContent = '🎙';
      btn.style.cssText = 'margin-left:6px;background:none;border:0;font-size:15px;opacity:.75';
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var nameEl = b.closest('[data-character],[data-name]');
        speak(b.textContent, nameEl ? (nameEl.dataset.character || nameEl.dataset.name) : '');
      });
      b.appendChild(btn);
    });
  }
  var seen = '';
  var observer = new MutationObserver(function () {
    decorate(document.body);
    var t = document.body.innerText || '';
    if (t !== seen) { seen = t; applyMvu(t); }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  decorate(document.body);

  window.AgyIosOverlay = { speak: speak, extractDialogue: extractDialogue, applyMvu: applyMvu };
})();
