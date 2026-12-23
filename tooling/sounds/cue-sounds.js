// @ts-check
/**
 * Generates the workout beeps (Sprint 3, S3-13, ADR-006 §T5): plain sine tones written as 16-bit
 * mono PCM WAV files into `assets/sounds/` (`npm run sounds:generate`). Generated in-repo, so the
 * sounds carry the project's own licence and no third-party asset is bundled. A test checks that
 * the committed files equal this output.
 */
const path = require('node:path');

const SAMPLE_RATE = 22050;
/** Peak amplitude as a share of full scale: loud at media volume, with headroom. */
const BEEP_VOLUME = 0.6;
/** Linear fade at both ends, so a beep starts and stops without a click. */
const FADE_MS = 5;
const MAX_SAMPLE = 32767;
const HEADER_BYTES = 44;

/** @typedef {{ frequencyHz: number, durationMs: number }} BeepSpec */

/** Short: 3-2-1 ticks; long: every step start (A6). */
const CUE_SOUNDS = Object.freeze({
  'beep-short.wav': Object.freeze({ frequencyHz: 1000, durationMs: 90 }),
  'beep-long.wav': Object.freeze({ frequencyHz: 880, durationMs: 450 }),
});

/** @param {BeepSpec} spec @returns {Int16Array} */
function beepSamples({ frequencyHz, durationMs }) {
  const count = Math.round((SAMPLE_RATE * durationMs) / 1000);
  const fade = Math.round((SAMPLE_RATE * FADE_MS) / 1000);
  return Int16Array.from({ length: count }, (_, index) => {
    const envelope = Math.min(1, index / fade, (count - 1 - index) / fade);
    const tone = Math.sin((2 * Math.PI * frequencyHz * index) / SAMPLE_RATE);
    return Math.round(BEEP_VOLUME * MAX_SAMPLE * envelope * tone);
  });
}

/** @param {Int16Array} samples @returns {Buffer} */
function encodeWav(samples) {
  const dataBytes = samples.length * 2;
  const wav = Buffer.alloc(HEADER_BYTES + dataBytes);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVEfmt ', 8, 'ascii');
  wav.writeUInt32LE(16, 16); // fmt chunk size
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  wav.writeUInt16LE(2, 32); // block align
  wav.writeUInt16LE(16, 34); // bits per sample
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(dataBytes, 40);
  samples.forEach((sample, index) => wav.writeInt16LE(sample, HEADER_BYTES + index * 2));
  return wav;
}

/** @param {BeepSpec} spec @returns {Buffer} */
function createBeepWav(spec) {
  return encodeWav(beepSamples(spec));
}

/**
 * @param {string} outputDir
 * @param {(file: string, content: Buffer) => void} writeFile
 */
function writeCueSounds(outputDir, writeFile) {
  Object.entries(CUE_SOUNDS).forEach(([name, spec]) => {
    writeFile(path.join(outputDir, name), createBeepWav(spec));
  });
}

module.exports = { BEEP_VOLUME, CUE_SOUNDS, SAMPLE_RATE, createBeepWav, writeCueSounds };
