
import { useState, useRef, useCallback, useEffect } from 'react';
import { useToast } from './useToast';

type ParityType = 'none' | 'even' | 'odd';

interface SerialOptions {
  baudRate: number;
  dataBits?: number;
  stopBits?: number;
  parity?: ParityType;
}

interface UseSerialScaleReturn {
  isSupported: boolean;
  isConnected: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  lastData: string | null;
  error: string | null;
}

export const useSerialScale = (
  onDataReceived: (data: string) => void,
  options: SerialOptions = { baudRate: 9600 }
): UseSerialScaleReturn => {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastData, setLastData] = useState<string | null>(null);
  const { addToast } = useToast();

  const portRef = useRef<any>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<string> | null>(null);
  const keepReadingRef = useRef(false);

  // Check browser support safely
  const isSupported = typeof navigator !== 'undefined' && 'serial' in navigator;

  const disconnect = useCallback(async () => {
    keepReadingRef.current = false;

    if (readerRef.current) {
      try {
        await readerRef.current.cancel();
      } catch (e) {
        console.error("Error cancelling reader", e);
      }
      readerRef.current = null;
    }

    if (portRef.current) {
      try {
        await portRef.current.close();
      } catch (e) {
        console.error("Error closing port", e);
      }
      portRef.current = null;
    }

    setIsConnected(false);
  }, []);

  const readLoop = async () => {
    while (portRef.current && portRef.current.readable && keepReadingRef.current) {
      const textDecoder = new TextDecoderStream();
      const readableStreamClosed = portRef.current.readable.pipeTo(textDecoder.writable);
      const reader = textDecoder.readable.getReader();
      readerRef.current = reader;

      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) {
            break;
          }
          if (value) {
            const cleanValue = value.trim();
            if (cleanValue) {
                setLastData(cleanValue);
                onDataReceived(cleanValue);
            }
          }
        }
      } catch (error) {
        console.error("Serial read error:", error);
        setError("Device disconnected unexpectedly.");
      } finally {
        reader.releaseLock();
      }
    }
  };

  // Internal helper to open a specific port
  const openPort = useCallback(async (port: any) => {
      try {
        await port.open({ baudRate: options.baudRate });
        portRef.current = port;
        setIsConnected(true);
        keepReadingRef.current = true;
        setError(null);

        // Handle physical disconnection
        port.addEventListener('disconnect', () => {
            setIsConnected(false);
            addToast("Serial device disconnected.", 'info');
            keepReadingRef.current = false;
        });

        // Start reading (non-blocking)
        readLoop();
      } catch (err) {
          console.error("Failed to open port:", err);
          // Don't set global error here for auto-connect to avoid UI noise
          // But re-throw for manual connect to catch
          throw err;
      }
  }, [options.baudRate, addToast]); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = useCallback(async () => {
    if (!isSupported) {
      addToast("Web Serial API not supported in this browser.", 'error');
      return;
    }

    try {
      console.log("Requesting Serial Port...");
      // Request a port (User Gesture Required)
      const port = await (navigator as any).serial.requestPort();
      console.log("Port selected, opening...");
      await openPort(port);
      addToast("Device connected!", 'success');

    } catch (err) {
      console.error("Serial connection failed:", err);
      const msg = err instanceof Error ? err.message : String(err);
      // Ignore "User cancelled" errors
      if (!msg.includes("No port selected")) {
          setError(msg);
          addToast("Failed to connect to device.", 'error');
      }
      setIsConnected(false);
    }
  }, [isSupported, openPort, addToast]);

  // Auto-connect on mount
  useEffect(() => {
      if (isSupported && (navigator as any).serial) {
          // We catch errors here to prevent "Access to the feature 'serial' is disallowed" from crashing execution
          (navigator as any).serial.getPorts()
            .then((ports: any[]) => {
                if (ports.length > 0 && !isConnected) {
                    console.log("Found previously authorized serial port, auto-connecting...");
                    openPort(ports[0]).catch(e => console.warn("Auto-connect failed", e));
                }
            })
            .catch((err: any) => {
                console.warn("Auto-connect serial check failed (likely permission policy):", err);
            });
      }
  }, [isSupported, openPort, isConnected]);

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
