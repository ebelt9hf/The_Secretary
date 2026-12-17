import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { AppChromeBridgeHost, AppVersionBanner } from '../../src/components/AppVersionBanner';
import { ConnectScreen } from '../../src/components/ConnectScreen';
import { TopbarNav } from '../../src/components/TopbarNav';
import { PrefsPanel } from '../../src/components/prefs/PrefsPanel';
import { resetAppChromeStore } from '../../src/store/appChromeStore';
import { resetPrefsStore } from '../../src/store/prefsStore';

export function mountConnectScreenChromeForTest(): () => void {
  resetAppChromeStore();
  const host = document.createElement('div');
  host.setAttribute('data-test-app-chrome-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(AppChromeBridgeHost),
        React.createElement(ConnectScreen),
      ),
    );
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetAppChromeStore();
    delete window.__secretaryAppChromeBridge;
  };
}

export function mountCloudSyncChromeForTest(): () => void {
  resetAppChromeStore();
  resetPrefsStore();
  const host = document.createElement('div');
  host.setAttribute('data-test-cloud-sync-chrome-host', 'true');
  document.body.appendChild(host);

  let root: Root | null = createRoot(host);
  act(() => {
    root?.render(
      React.createElement(
        React.Fragment,
        null,
        React.createElement(AppChromeBridgeHost),
        React.createElement(AppVersionBanner, { variant: 'main' }),
        React.createElement(TopbarNav),
        React.createElement(PrefsPanel),
      ),
    );
  });

  return () => {
    act(() => {
      root?.unmount();
    });
    root = null;
    host.remove();
    resetAppChromeStore();
    resetPrefsStore();
    delete window.__secretaryAppChromeBridge;
    delete window.__secretaryTopbarBridge;
    delete window.__secretaryPrefsBridge;
    delete window.__secretaryPrefsAiBridge;
    delete window.__secretaryPrefsScheduleBridge;
  };
}
