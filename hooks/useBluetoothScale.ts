
import { useState, useRef, useCallback, useEffect } from 'react';
import { useToast } from './useToast';

interface UseBluetoothScaleReturn {
  isSupported: boolean;
  isConnected: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  lastData: string | null;
  error: string | null;
}

// Common UUIDs for BLE Serial (UART) services
const NORDIC_UART_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const HM10_SERVICE = '0000ffe0-0000-1000-8000-00805f9b34fb';

export const useBluetoothScale = (
  onDataReceived: (data: string) => void
): UseBluetoothScaleReturn => {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastData, setLastData] = useState<string | null>(null);
  const { addToast } = useToast();

  // Refs to keep track of connection objects
  const deviceRef = useRef<any>(null);
  const serverRef = useRef<any>(null);
  const bufferRef = useRef<string>('');

  const isSupported = typeof navigator !== 'undefined' && 'bluetooth' in navigator;

  const handleCharacteristicValueChanged = useCallback((event: any) => {
    const value = event.target.value;
    const decoder = new TextDecoder('utf-8');
    const textChunk = decoder.decode(value);

    // Buffer logic: split by newlines to handle fragmented packets
    bufferRef.current += textChunk;

    if (bufferRef.current.includes('\n') || bufferRef.current.includes('\r')) {
        const lines = bufferRef.current.split(/\r?\n/);

        // Process all complete lines
        for (let i = 0; i < lines.length - 1; i++) {
            const line = lines[i].trim();
            if (line) {
                setLastData(line);
                onDataReceived(line);
            }
        }

        // Keep the last incomplete chunk in buffer
        bufferRef.current = lines[lines.length - 1];
    }
  }, [onDataReceived]);

  const disconnect = useCallback(() => {
    if (deviceRef.current && deviceRef.current.gatt.connected) {
      deviceRef.current.gatt.disconnect();
    }
    deviceRef.current = null;
    serverRef.current = null;
    setIsConnected(false);
    bufferRef.current = '';
  }, []);

  // Internal helper to connect to a specific device object
  const connectToDevice = useCallback(async (device: any) => {
      try {
        console.log("Connecting to device:", device.name);
        deviceRef.current = device;

        device.addEventListener('gattserverdisconnected', () => {
            setIsConnected(false);
            addToast("Bluetooth device disconnected.", 'info');
        });

        const server = await device.gatt.connect();
        serverRef.current = server;
        console.log("GATT connected");

        // Find the primary service (Nordic or HM10)
        let service;
        try {
            service = await server.getPrimaryService(NORDIC_UART_SERVICE);
        } catch (e) {
            console.log("Nordic service not found, trying HM10...");
            try {
                service = await server.getPrimaryService(HM10_SERVICE);
            } catch (e2) {
                throw new Error("Could not find a supported UART service (Nordic/HM10) on this device.");
            }
        }

        // Find the characteristic that supports Notify
        const characteristics = await service.getCharacteristics();
        const notifyChar = characteristics.find((c: any) => c.properties.notify);

        if (!notifyChar) {
            throw new Error("Could not find a notification characteristic.");
        }

        await notifyChar.startNotifications();
        notifyChar.addEventListener('characteristicvaluechanged', handleCharacteristicValueChanged);

        setIsConnected(true);
        setError(null);
        addToast("Bluetooth connected!", 'success');
      } catch (err) {
          // Re-throw for manual connect to handle, catch silently for auto-connect
          throw err;
      }
  }, [addToast, handleCharacteristicValueChanged]);

  const connect = useCallback(async () => {
    if (!isSupported) {
      addToast("Web Bluetooth API not supported in this browser.", 'error');
      return;
    }

    // Check availability
    if ('getAvailability' in (navigator as any).bluetooth) {
        try {
            const isAvailable = await (navigator as any).bluetooth.getAvailability();
            if (!isAvailable) {
                addToast("Bluetooth is turned off or no adapter found.", 'error');
                return;
            }
        } catch (e) {
            console.warn("Bluetooth availability check failed", e);
        }
    }

    try {
      console.log("Requesting Bluetooth Device...");
      // Use acceptAllDevices to ensure we find generic UART modules
      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [NORDIC_UART_SERVICE, HM10_SERVICE]
      });

      await connectToDevice(device);

    } catch (err) {
      console.error("Bluetooth connection failed:", err);
      const msg = err instanceof Error ? err.message : String(err);
      // Ignore "User cancelled" errors to avoid spamming toast
      if (!msg.includes("cancelled") && !msg.includes("User canceled")) {
          setError(msg);
          if (msg.includes("adapter not available")) {
              addToast("Bluetooth adapter not available. Ensure Bluetooth is on.", 'error');
          } else {
              addToast(`Failed to connect: ${msg}`, 'error');
          }
      }
      setIsConnected(false);
    }
  }, [isSupported, addToast, connectToDevice]);

  // Auto-connect on mount
  useEffect(() => {
      if (isSupported && (navigator as any).bluetooth && 'getDevices' in (navigator as any).bluetooth) {
          (navigator as any).bluetooth.getDevices()
            .then((devices: any[]) => {
                if (devices.length > 0 && !isConnected) {
                    console.log("Found authorized Bluetooth device, auto-connecting...");
                    // Try connecting to the most recent one (last in list usually, or just first)
                    connectToDevice(devices[0]).catch(e => console.warn("Auto-connect failed (device might be off or out of range)", e));
                }
            })
            .catch((err: any) => {
                console.warn("Auto-connect bluetooth check failed:", err);
            });
      }
  }, [isSupported, connectToDevice, isConnected]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (isConnected) {
        disconnect();
      }
    };
  }, []);

  return {
    isSupported,
    isConnected,
    connect,
    disconnect,
    lastData,
    error
  };
};
