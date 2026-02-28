import React, { useState, useEffect, useRef } from 'react';
import { db } from '../../db';
import { HardDrive, FolderInput, Download, Upload } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

const DataView: React.FC = () => {
    const [appPaths, setAppPaths] = useState<{ userData: string; executable: string; configFile: string } | null>(null);
    const restoreInputRef = useRef<HTMLInputElement>(null);
    const { user: currentUser } = useAuth();

    useEffect(() => {
        if ((window as any).require) {
            const { ipcRenderer } = (window as any).require('electron');
            ipcRenderer.invoke('get-app-paths')
                .then((paths: any) => setAppPaths(paths))
                .catch((err: any) => console.error("Failed to get app paths", err));
        }
    }, []);

    const handleMoveDataFolder = async () => {
        if ((window as any).require) {
            const { ipcRenderer } = (window as any).require('electron');
            const newPath = await ipcRenderer.invoke('select-data-folder');
            if (newPath) {
                if (confirm(`Move data to: ${newPath}?\nThe application will restart.`)) {
                    await ipcRenderer.invoke('update-data-path', newPath);
                }
            }
        }
    };

    const handleBackup = async () => {
        const data: any = {};
        for (const table of (db as any).tables) {
            data[table.name] = await table.toArray();
        }
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `GSTNexus_Backup_${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleRestoreClick = () => {
        if (confirm("WARNING: Restoring will overwrite all current data with the backup. This action cannot be undone.\n\nAre you sure you want to proceed?")) {
            restoreInputRef.current?.click();
        }
    };

    const processRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const jsonStr = event.target?.result as string;
                const backupData = JSON.parse(jsonStr);

                await (db as any).transaction('rw', (db as any).tables, async () => {
                    // Clear and populate tables
                    for (const tableName of Object.keys(backupData)) {
                        const table = (db as any).table(tableName);
                        if (table) {
                            await table.clear();
                            await table.bulkAdd(backupData[tableName]);
                        }
                    }

                    // Log the restore action
                    await db.auditLogs.add({
                        entityType: 'System',
                        entityId: 'RESTORE',
                        action: 'Update',
                        timestamp: new Date().toISOString(),
                        user: currentUser?.username || 'System',
                        details: `Database restored from ${file.name}`
                    });
                });

                alert("Database restored successfully. The application will reload.");
                window.location.reload();
            } catch (err) {
                console.error("Restore failed:", err);
                alert("Failed to restore database. Invalid backup file.");
            }
        };
        reader.readAsText(file);
        // Reset input
        if (restoreInputRef.current) restoreInputRef.current.value = '';
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300 max-w-2xl">
            <h3 className="font-black text-slate-800 text-xl mb-6 flex items-center gap-3"><HardDrive className="text-slate-600" /> Data Management</h3>

            <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-6">
                <div>
                    <h4 className="font-bold text-slate-800 mb-2">Storage Location</h4>
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 font-mono text-xs text-slate-600 break-all">
                        {appPaths?.userData || 'Default System Path'}
                    </div>
                    <button onClick={handleMoveDataFolder} className="mt-3 text-sm bg-slate-800 text-white px-4 py-2 rounded-xl font-bold hover:bg-slate-700 flex items-center gap-2">
                        <FolderInput size={16} /> Move Data Folder
                    </button>
                </div>

                <div className="pt-6 border-t border-slate-100">
                    <h4 className="font-bold text-slate-800 mb-2">Backup & Restore</h4>
                    <p className="text-sm text-slate-500 mb-4">Export all database records to a JSON file for safekeeping.</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <button onClick={handleBackup} className="w-full py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl font-bold shadow-lg shadow-green-200 transition-all flex items-center justify-center gap-2">
                            <Download size={18} /> Export Backup
                        </button>
                        <button onClick={handleRestoreClick} className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-lg shadow-blue-200 transition-all flex items-center justify-center gap-2">
                            <Upload size={18} /> Restore Database
                        </button>
                        <input type="file" ref={restoreInputRef} className="hidden" accept=".json" onChange={processRestore} />
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DataView;
