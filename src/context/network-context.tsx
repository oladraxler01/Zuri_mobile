import React, { createContext, useContext, useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

interface NetworkContextType {
  /** false only when we know the device has no internet */
  isOnline: boolean;
  /** Mobile data, or a connection the phone says costs money (such as a hotspot). */
  isMetered: boolean;
}

const NetworkContext = createContext<NetworkContextType>({ isOnline: true, isMetered: false });

export function NetworkProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [isMetered, setIsMetered] = useState(true); // until the phone says otherwise

  useEffect(() => {
    return NetInfo.addEventListener((state) => {
      // isInternetReachable is null while unknown; treat unknown as online.
      setIsOnline(state.isConnected !== false && state.isInternetReachable !== false);
      setIsMetered(state.type === 'cellular' || (state.details as { isConnectionExpensive?: boolean } | null)?.isConnectionExpensive === true);
    });
  }, []);

  return <NetworkContext.Provider value={{ isOnline, isMetered }}>{children}</NetworkContext.Provider>;
}

export function useNetwork() {
  return useContext(NetworkContext);
}
