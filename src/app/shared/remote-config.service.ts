import { Injectable, Injector } from '@angular/core';
import { RemoteConfig, fetchAndActivate, getValue, isSupported } from '@angular/fire/remote-config';
import { setMapboxToken } from './mapbox';

/**
 * Secrets/config fetched from Firebase Remote Config instead of being
 * hardcoded in the bundle — values can be rotated from the Firebase console
 * without a rebuild/redeploy. `init()` is awaited by an APP_INITIALIZER
 * (see app.module.ts) before the app finishes bootstrapping.
 *
 * `RemoteConfig` is resolved lazily via `Injector.get` (not `inject()` in a
 * field initializer) because AngularFire itself needs to `await isSupported()`
 * before the `RemoteConfig` token can be provided; injecting it eagerly here
 * races that check and throws "APP_INITIALIZER ... has not resolved".
 */
@Injectable({ providedIn: 'root' })
export class RemoteConfigService {
  private rc: RemoteConfig | undefined;

  constructor(private readonly injector: Injector) {}

  async init(): Promise<void> {
    if (!(await isSupported())) {
      return;
    }
    this.rc = this.injector.get(RemoteConfig);
    this.rc.settings.minimumFetchIntervalMillis = 3600000;
    this.rc.defaultConfig = {
      // Public Mapbox token (pk.*), restricted to Shnell's URLs in Mapbox.
      // Never put a secret key in Remote Config: every visitor can read it.
      mapbox_access_token: '',
    };
    try {
      await fetchAndActivate(this.rc);
    } catch (error) {
      console.error('Remote Config fetch failed, using defaults', error);
    }
    setMapboxToken(this.value('mapbox_access_token'));
  }

  private value(key: string): string {
    return this.rc ? getValue(this.rc, key).asString() : '';
  }

  get mapboxAccessToken(): string { return this.value('mapbox_access_token'); }
}
