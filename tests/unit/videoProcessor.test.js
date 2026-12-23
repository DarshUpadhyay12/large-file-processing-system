import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { VideoProcessor } from '../../services/worker/src/processors/VideoProcessor.js';

describe('VideoProcessor configuration validation', () => {
  const processor = new VideoProcessor();

  it('accepts every supported media operation with valid settings', () => {
    for (const action of ['compress', 'convert', 'thumbnail', 'metadata', 'extract_audio', 'resize', 'trim']) {
      const options = action === 'convert' ? { action, format: 'webm' }
        : action === 'resize' ? { action, width: 1280, height: 720 }
        : action === 'trim' ? { action, startSeconds: 1, durationSeconds: 5 }
        : { action };
      assert.equal(processor.validateConfig(options).valid, true, action);
    }
  });

  it('rejects unsupported formats and invalid dimensions', () => {
    assert.equal(processor.validateConfig({ action: 'convert', format: 'flv' }).valid, false);
    assert.equal(processor.validateConfig({ action: 'resize', width: 0, height: 720 }).valid, false);
  });

  it('rejects invalid trim ranges and negative thumbnail timestamps', () => {
    assert.equal(processor.validateConfig({ action: 'trim', startSeconds: -1, durationSeconds: 5 }).valid, false);
    assert.equal(processor.validateConfig({ action: 'trim', startSeconds: 0, durationSeconds: 0 }).valid, false);
    assert.equal(processor.validateConfig({ action: 'thumbnail', timestampSeconds: -1 }).valid, false);
  });
});
