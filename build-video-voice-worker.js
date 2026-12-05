// THE VOICE, OFF TO THE SIDE (jb, 5 Dec 2026: "still on 1 of 35 after couple
// minutes"). Making speech is heavy number work; done on the page it froze the
// page, so the count could not move and STOP could not be pressed. Here, in a
// worker of its own, the page stays live while each line is made.
//
// Messages in:  { type: 'load', device, dtype }  { type: 'say', id, text }
// Messages out: { type: 'progress', file, loaded, total }  { type: 'loaded', device }
//               { type: 'said', id, audio, rate }  { type: 'error', id, message }
import { KokoroTTS } from './vendor/kokoro-js-1.2.1/kokoro.web.js';

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const VOICE = 'am_michael';
let tts = null;

const load = async (device, dtype) => {
  tts = await KokoroTTS.from_pretrained(MODEL, {
    device,
    dtype,
    progress_callback: p => {
      if (p && p.status === 'progress') {
        self.postMessage({ type: 'progress', file: p.file, loaded: p.loaded || 0, total: p.total || 0 });
      }
    },
  });
};

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      // THE GRAPHICS CARD FIRST where the browser offers one (many times
      // faster), else the processor.
      let device = data.device || 'wasm';
      if (device === 'auto') {
        let gpu = null;
        try { gpu = self.navigator.gpu ? await self.navigator.gpu.requestAdapter() : null; } catch { gpu = null; }
        device = gpu ? 'webgpu' : 'wasm';
      }
      try {
        await load(device, device === 'webgpu' ? 'fp32' : (data.dtype || 'q8'));
      } catch (error) {
        if (device !== 'webgpu') throw error;
        device = 'wasm';
        await load(device, data.dtype || 'q8');
      }
      self.postMessage({ type: 'loaded', device });
      return;
    }
    if (data.type === 'say') {
      const out = await tts.generate(data.text, { voice: VOICE });
      const audio = out.audio instanceof Float32Array ? out.audio : Float32Array.from(out.audio);
      self.postMessage({ type: 'said', id: data.id, audio, rate: out.sampling_rate }, [audio.buffer]);
    }
  } catch (error) {
    self.postMessage({ type: 'error', id: data && data.id, message: String((error && error.message) || error) });
  }
};
