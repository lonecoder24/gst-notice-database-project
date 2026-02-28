
import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { db } from '../db';
import { io, type Socket } from 'socket.io-client';
import { generateAccessKey } from '../utils/security';

// ── Module-level socket / state refs (shared across renders without re-registration) ──
const socketRef: React.MutableRefObject<Socket | null> = { current: null };
const isApplyingChange: React.MutableRefObject<boolean> = { current: false };
const activeSocketFns: React.MutableRefObject<{ emit: (ch: string, p: any) => void } | null> = { current: null };

// One-time Dexie hook registration — reads from stable ref, never re-registers
; (function registerDexieHooks() {
  // Tables to skip (avoid LAN sync feedback loops on meta tables)
  const SKIP_TABLES = new Set(['auditLogs', 'notifications', 'appConfig']);

  const handleHook = (primKey: any, obj: any, action: string, tableName: string) => {
    if (isApplyingChange.current) return;
    if (SKIP_TABLES.has(tableName)) return;
    if (activeSocketFns.current) {
      activeSocketFns.current.emit('push_change', {
        table: tableName, action, id: primKey,
        data: action === 'delete' ? null : { ...obj, id: primKey },
      });
    }
  };

  (db as any).tables.forEach((table: any) => {
    if (SKIP_TABLES.has(table.name)) return;
    table.hook('creating', function (pk: any, obj: any) { handleHook(pk, obj, 'create', table.name); });
    table.hook('updating', function (this: any, mods: any, pk: any, obj: any) { handleHook(pk, { ...obj, ...mods }, 'update', table.name); });
    table.hook('deleting', function (pk: any, obj: any) { handleHook(pk, obj, 'delete', table.name); });
  });
})();



interface SyncConfig {
  mode: 'HOST' | 'CLIENT' | 'OFFLINE';
  hostIp?: string;
  port?: number;
  accessKey?: string;
}

interface SyncContextType {
  config: SyncConfig;
  setSyncConfig: (cfg: SyncConfig) => void;
  status: 'CONNECTED' | 'DISCONNECTED' | 'OFFLINE' | 'SYNCING';
  startHost: () => Promise<any>;
  stopHost: () => Promise<any>;
  disconnect: () => Promise<void>;
  lastSyncTime: string | null;
  connectError: string | null;
}

const SyncContext = createContext<SyncContextType | undefined>(undefined);

export const SyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [config, setConfig] = useState<SyncConfig>({ mode: 'OFFLINE', port: 4000 });
  const [status, setStatus] = useState<'CONNECTED' | 'DISCONNECTED' | 'OFFLINE' | 'SYNCING'>('OFFLINE');
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);
  const isFirstConnect = useRef(true);


  // ── Load / initialise access key from DB (never from localStorage raw) ────
  useEffect(() => {
    const initConfig = async () => {
      let keyConfig = await db.appConfig.get({ key: 'lan_access_key' });
      if (!keyConfig) {
        const newKey = generateAccessKey();
        await db.appConfig.add({ key: 'lan_access_key', value: newKey });
        keyConfig = { key: 'lan_access_key', value: newKey } as any;
      }

      const savedPort = parseInt(localStorage.getItem('lan_port') || '4000', 10);
      const savedMode = (localStorage.getItem('lan_mode') || 'OFFLINE') as SyncConfig['mode'];
      const savedIp = localStorage.getItem('lan_host_ip') || '';

      setConfig({
        mode: savedMode === 'HOST' ? 'OFFLINE' : savedMode, // never auto-resume hosting
        port: savedPort,
        accessKey: keyConfig!.value as string,
        hostIp: savedIp,
      });
    };
    initConfig();
  }, []);

  // Persist non-sensitive config (mode, port, ip — NOT the key) to localStorage
  useEffect(() => {
    if (!config.port) return;
    localStorage.setItem('lan_port', String(config.port));
    localStorage.setItem('lan_mode', config.mode);
    if (config.hostIp) localStorage.setItem('lan_host_ip', config.hostIp);
  }, [config.mode, config.port, config.hostIp]);

  // Update the module-level socket emit ref whenever status or socket changes
  useEffect(() => {
    if (status === 'CONNECTED' && socketRef.current) {
      activeSocketFns.current = { emit: (ch, p) => socketRef.current?.emit(ch, p) };
    } else {
      activeSocketFns.current = null;
    }
  }, [status]);



  // ── HOST ─────────────────────────────────────────────────────────────────
  const startHost = async () => {
    const electronAPI = (window as any).electronAPI;
    const isElectron = !!electronAPI;

    if (!isElectron) {
      setConnectError(
        '⚠️ "Start Host" requires the GST Nexus desktop app. ' +
        'The LAN server cannot be started from a browser window. ' +
        'Please launch the packaged .exe to use Host mode.'
      );
      return;
    }

    const res = await electronAPI.startLanServer({ port: config.port, accessKey: config.accessKey });
    if (res.success) {
      setConnectError(null);
      setConfig(prev => ({ ...prev, hostIp: res.ip, mode: 'HOST' }));
      connectSocket(res.ip, true);
      // Push current DB to master (host-only init — server will reject from other IPs)
      const exportData: Record<string, any[]> = {};
      for (const table of (db as any).tables) {
        exportData[table.name] = await table.toArray();
      }
      await fetch(`http://${res.ip}:${config.port}/api/sync/init`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.accessKey}`,
        },
        body: JSON.stringify(exportData),
      });
      return res;
    } else {
      setConnectError(`Failed to start server: ${res.error}`);
      throw new Error(res.error);
    }
  };


  const stopHost = async () => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI) await electronAPI.stopLanServer();
    setConfig(prev => ({ ...prev, mode: 'OFFLINE' }));
    setStatus('OFFLINE');
    if (socketRef.current) socketRef.current.disconnect();
  };

  // ── CLIENT SOCKET ─────────────────────────────────────────────────────────
  const connectSocket = (ip: string, isHost = false) => {
    if (socketRef.current) socketRef.current.disconnect();
    setConnectError(null);
    isFirstConnect.current = true;

    const socket = io(`http://${ip}:${config.port}`, {
      auth: { token: config.accessKey },
      reconnectionAttempts: 5,
    });

    socket.on('connect', async () => {
      if (isFirstConnect.current) {
        setStatus('SYNCING');
        isFirstConnect.current = false;

        try {
          // Full pull only on first connect; subsequent reconnects request delta
          const since = lastSyncTime ? new Date(lastSyncTime).toISOString() : '';
          const res = await fetch(
            `http://${ip}:${config.port}/api/sync/pull${since ? `?since=${encodeURIComponent(since)}` : ''}`,
            { headers: { 'Authorization': `Bearer ${config.accessKey}` } }
          );

          if (res.status === 401) {
            setConnectError('Authentication failed — wrong access key');
            socket.disconnect();
            return;
          }

          const masterData = await res.json();
          isApplyingChange.current = true;

          await (db as any).transaction('rw', (db as any).tables, async () => {
            for (const tableName of Object.keys(masterData)) {
              const table = (db as any).table(tableName);
              if (!since) {
                // First ever sync: overwrite local
                await table.clear();
                await table.bulkAdd(masterData[tableName]);
              } else {
                // Delta sync: merge by putting records (upsert)
                if (masterData[tableName].length) {
                  await table.bulkPut(masterData[tableName]);
                }
              }
            }
            await db.auditLogs.add({
              entityType: 'System', entityId: 'LAN_INIT', action: 'Update',
              timestamp: new Date().toISOString(), user: 'System (LAN)',
              details: `${since ? 'Delta' : 'Full'} sync from Host ${ip}`,
            });
          });

          isApplyingChange.current = false;
          setLastSyncTime(new Date().toISOString());
          setStatus('CONNECTED');
        } catch (e) {
          console.error('Initial Sync Failed', e);
          setConnectError('Sync failed — host may be unreachable');
          setStatus('DISCONNECTED');
        }
      } else {
        // Reconnect after brief drop — just switch back to CONNECTED
        setStatus('CONNECTED');
        setConnectError(null);
      }
    });

    socket.on('disconnect', () => setStatus('DISCONNECTED'));
    socket.on('connect_error', (err: any) => {
      setStatus('DISCONNECTED');
      const msg = err?.message || '';
      if (msg.includes('Authentication') || msg.includes('401')) {
        setConnectError('Authentication failed — wrong access key');
      } else {
        setConnectError(`Cannot reach host at ${ip}:${config.port}`);
      }
    });

    socket.on('pull_change', async (change: any) => {
      isApplyingChange.current = true;
      try {
        const table = (db as any).table(change.table);
        if (change.action === 'delete') {
          await table.delete(change.id);
        } else {
          await table.put(change.data);
        }
        if (['notices', 'payments', 'taxpayers', 'documents'].includes(change.table)) {
          await db.auditLogs.add({
            entityType: 'System', entityId: change.id || 'SYNC_EVENT', action: 'Update',
            timestamp: new Date().toISOString(), user: 'System (LAN)',
            details: `Synced ${change.action} on ${change.table} from LAN`,
          });
        }
        setLastSyncTime(new Date().toISOString());
      } catch (e) {
        console.error('Sync Apply Error', e);
      }
      isApplyingChange.current = false;
    });

    socketRef.current = socket;
  };

  const connectClient = () => {
    if (!config.hostIp?.trim()) {
      setConnectError('Please enter the host IP address');
      return;
    }
    if (!config.accessKey?.trim()) {
      setConnectError('Access key is required');
      return;
    }
    setConfig(prev => ({ ...prev, mode: 'CLIENT' }));
    connectSocket(config.hostIp!);
  };

  const disconnect = async () => {
    if (socketRef.current) socketRef.current.disconnect();
    setStatus('OFFLINE');
    setConfig(prev => ({ ...prev, mode: 'OFFLINE' }));
    setConnectError(null);
  };

  useEffect(() => {
    if (config.mode === 'CLIENT' && config.hostIp) {
      connectSocket(config.hostIp);
    }
    return () => { if (socketRef.current) socketRef.current.disconnect(); };
  }, []); // only on first mount — connectClient() handles subsequent connects

  return (
    <SyncContext.Provider value={{ config, setSyncConfig: setConfig, status, startHost, stopHost, disconnect, lastSyncTime, connectError }}>
      {children}
    </SyncContext.Provider>
  );
};

export const useSync = () => {
  const context = useContext(SyncContext);
  if (!context) throw new Error('useSync must be used within SyncProvider');
  return context;
};
