(() => {
  const form = document.getElementById('hoard-form');
  const clip = document.getElementById('clip');
  const name = document.getElementById('clip-name');
  const email = document.getElementById('destination');
  const status = document.getElementById('hoard-status');
  const button = form.querySelector('button');
  const wave = form.querySelector('canvas');
  let audio, version = 0;
  function tell(text, error = false) {
    status.classList.toggle('error', error);
    status.textContent = text;
  }
  function clear() {
    audio = null;
    wave.hidden = true;
    name.textContent = 'Choose a recording';
    button.disabled = true;
  }
  function encode(buffer) {
    const channels = Array.from({length: buffer.numberOfChannels}, (_, i) => buffer.getChannelData(i));
    const bytes = new Uint8Array(buffer.length * 2);
    const view = new DataView(bytes.buffer);
    const peaks = new Float32Array(180);
    for (let i = 0; i < buffer.length; i++) {
      let sample = 0;
      for (const channel of channels) sample += channel[i] / channels.length;
      view.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true);
      const k = Math.floor(i * peaks.length / buffer.length);
      peaks[k] = Math.max(peaks[k], Math.abs(sample));
    }
    const ctx = wave.getContext('2d');
    ctx.clearRect(0, 0, 720, 64);
    ctx.fillStyle = '#12685e';
    const scale = 31 / Math.max(0.01, ...peaks);
    peaks.forEach((p, i) => ctx.fillRect(4*i, 31-p*scale, 2, 2+p*scale*2));
    wave.hidden = false;
    let str = '';
    for (let i = 0; i < bytes.length; i += 8192)
      str += String.fromCharCode(...bytes.subarray(i, i+8192));
    return btoa(str);
  }

  clip.addEventListener('change', async () => {
    const id = ++version;
    clear();
    const file = clip.files[0];
    if (!file) return tell('');
    tell('Checking the recording on your device…');
    const format = /\.((?:wav|mp3))$/i.exec(file.name)?.[1].toLowerCase();
    const wrong = 'Choose a readable WAV or MP3 file.';
    const long = 'Your recording must be shorter than 60 seconds. Please choose a shorter clip.';
    try {
      const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const sig = String.fromCharCode(...header);
      const wav = format === 'wav' && /^(RIFF|RF64)/.test(sig) && sig.slice(8) === 'WAVE';
      const mp3 = format === 'mp3' && (sig.startsWith('ID3') ||
        (header[0] === 255 && (header[1] & 0xe6) === 0xe2));
      if (!wav && !mp3) throw Error(wrong);
      // Check metadata first so large recordings are rejected before decoding.
      const url = URL.createObjectURL(file);
      try {
        const duration = await new Promise(resolve => {
          const el = new Audio();
          el.preload = 'metadata';
          el.onloadedmetadata = () => resolve(el.duration);
          el.onerror = () => resolve(0);
          el.src = url;
          setTimeout(() => resolve(0), 3000);
        });
        if (duration >= (wav ? 60 : 60.25)) throw Error(long);
      } finally { URL.revokeObjectURL(url); }
      if (id !== version) return;
      const context = new OfflineAudioContext(1, 1, 16000);
      const buffer = await context.decodeAudioData(await file.arrayBuffer());
      if (id !== version) return;
      if (buffer.length >= 960000) throw Error(long);
      if (!buffer.length) throw Error(wrong);
      audio = { format, pcm: encode(buffer) };
      name.textContent = file.name + ' · ' + (Math.floor(buffer.duration*100)/100).toFixed(2) + ' s';
      tell('Ready to send. You’ll receive your RTTM by email.');
      button.disabled = false;
    } catch (err) {
      if (id !== version) return;
      clip.value = '';
      tell(err.message === long ? long : wrong, true);
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!audio || button.disabled || !form.reportValidity()) return;
    const recipient = email.value.trim();
    const data = { ...audio, email: recipient, consent: document.getElementById('permission').checked };
    for (const input of form.elements) input.disabled = true;
    tell('Submitting your recording…');
    try {
      const res = await fetch('/api/hoard', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
      });
      const result = await res.json();
      if (res.status !== 202 || !result.accepted)
        return tell(result.error || 'Please try again later.', true);
      form.reset();
      clear();
      tell('Recording accepted. Your RTTM file will be sent to ' + recipient + ' by email.');
    } catch {
      tell('Could not confirm submission. Please check your connection and try again.', true);
    } finally {
      for (const input of form.elements) input.disabled = false;
      button.disabled = !audio;
    }
  });
})();
