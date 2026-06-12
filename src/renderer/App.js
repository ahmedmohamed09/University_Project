import React, { useState } from 'react';
import LandingPage from '../pages/LandingPage';
import HostSetupPage from '../pages/HostSetupPage';
import HostDashboard from '../pages/HostDashboard';
import GuestJoinPage from '../pages/GuestJoinPage';
import GuestDashboard from '../pages/GuestDashboard';
import TitleBar from '../components/TitleBar';
import { hostServer } from './hostServer';
import '../styles/global.css';

export default function App() {
  const [view, setView] = useState('landing');
  const [hostData, setHostData] = useState(null);
  const [guestData, setGuestData] = useState(null);

  const go = (page, data) => {
    setView(page);
    if (data?.host) setHostData(data.host);
    if (data?.guest) setGuestData(data.guest);
  };

  const handleSwitchToGuest = () => {
    go('guest-join');
  };

  const handleReopen = (code) => {
    const loaded = hostServer.loadFromStore(code);
    if (loaded) {
      hostServer.start(hostServer.establishmentName, code);
      setHostData({
        establishmentCode: hostServer.establishmentCode,
        establishmentName: hostServer.establishmentName,
      });
      // Need to wait for REGISTERED event, but start immediately with data
      const onStarted = () => {
        hostServer.removeEventListener('server_started', onStarted);
      };
      hostServer.addEventListener('server_started', onStarted);
      go('host-dashboard', {
        host: {
          establishmentCode: hostServer.establishmentCode,
          establishmentName: hostServer.establishmentName,
        },
      });
    }
  };

  return (
    <div className="app-root">
      <TitleBar hostRunning={!!hostData} hostCode={hostData?.establishmentCode} />
      <div className="app-content">
        {view === 'landing' && <LandingPage onChoose={(role) => go(role === 'host' ? 'host-setup' : 'guest-join')} onReopen={handleReopen} />}
        {view === 'host-setup' && <HostSetupPage onStarted={(data) => go('host-dashboard', { host: data })} onBack={() => go('landing')} />}
        {view === 'host-dashboard' && <HostDashboard hostData={hostData} onShutdown={() => { setHostData(null); go('landing'); }} onSwitchToGuest={handleSwitchToGuest} />}
        {view === 'guest-join' && <GuestJoinPage onJoined={(data) => go('guest-dashboard', { guest: data })} onBack={() => go(hostData ? 'host-dashboard' : 'landing')} hostRunning={!!hostData} hostCode={hostData?.establishmentCode} />}
        {view === 'guest-dashboard' && <GuestDashboard guestData={guestData} onLeave={() => { setGuestData(null); go(hostData ? 'host-dashboard' : 'landing'); }} />}
      </div>
    </div>
  );
}