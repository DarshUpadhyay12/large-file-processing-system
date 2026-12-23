import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getStorageStatus, isRemoteStorageEnabled } from '../../shared/storage/googleDrive.js';

const ENV_KEYS = ['STORAGE_PROVIDER', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'];

function withEnv(values, callback) {
  const previous = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  for (const key of ENV_KEYS) {
    if (Object.prototype.hasOwnProperty.call(values, key)) process.env[key] = values[key];
    else delete process.env[key];
  }
  try {
    return callback();
  } finally {
    for (const key of ENV_KEYS) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

describe('Google Drive storage configuration', () => {
  it('defaults to local storage when STORAGE_PROVIDER is unset', () => {
    withEnv({}, () => {
      assert.deepEqual(getStorageStatus(), {
        provider: 'local',
        persistent: false,
        configured: true,
        missingVariables: []
      });
      assert.equal(isRemoteStorageEnabled(), false);
    });
  });

  it('lists missing OAuth variable names without exposing credential values', () => {
    withEnv({ STORAGE_PROVIDER: 'google_drive', GOOGLE_CLIENT_SECRET: 'must-not-leak' }, () => {
      const status = getStorageStatus();
      assert.equal(status.provider, 'google_drive');
      assert.equal(status.persistent, true);
      assert.equal(status.configured, false);
      assert.deepEqual(status.missingVariables, ['GOOGLE_CLIENT_ID', 'GOOGLE_REFRESH_TOKEN']);
      assert.equal(JSON.stringify(status).includes('must-not-leak'), false);
      assert.equal(isRemoteStorageEnabled(), true);
    });
  });

  it('is configured only when every required OAuth value is present', () => {
    withEnv({
      STORAGE_PROVIDER: 'google_drive',
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      GOOGLE_REFRESH_TOKEN: 'refresh-token'
    }, () => {
      assert.equal(getStorageStatus().configured, true);
      assert.deepEqual(getStorageStatus().missingVariables, []);
    });
  });

  it('treats whitespace-only credentials as missing', () => {
    withEnv({
      STORAGE_PROVIDER: 'google_drive',
      GOOGLE_CLIENT_ID: '   ',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      GOOGLE_REFRESH_TOKEN: 'refresh-token'
    }, () => {
      assert.deepEqual(getStorageStatus().missingVariables, ['GOOGLE_CLIENT_ID']);
    });
  });
});
