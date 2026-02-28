import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db';
import { UserRole, User } from '../../types';
import { UserPlus, Key, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { hashPassword, generateSalt } from '../../utils/security';

const UsersView: React.FC = () => {
    const users = useLiveQuery(() => db.users.toArray());
    const configRoles = useLiveQuery(() => db.appConfig.get({ key: 'user_roles' }));

    const { user: currentUser } = useAuth();

    // Password Reset State
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [selectedUserForReset, setSelectedUserForReset] = useState<User | null>(null);
    const [newPasswordInput, setNewPasswordInput] = useState('');

    // New User Form State
    const [newUser, setNewUser] = useState({
        username: '',
        password: '',
        fullName: '',
        email: '',
        role: UserRole.JUNIOR_ASSOCIATE as string
    });

    const availableRoles = configRoles?.value?.length > 0 ? configRoles.value : Object.values(UserRole);

    const handleAddUser = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const salt = generateSalt();
            const passwordHash = await hashPassword(newUser.password, salt);
            await db.users.add({
                username: newUser.username,
                passwordHash,
                salt,
                fullName: newUser.fullName,
                email: newUser.email,
                role: newUser.role,
                isActive: true
            });
            setNewUser({ username: '', password: '', fullName: '', email: '', role: UserRole.JUNIOR_ASSOCIATE });
            alert('User created successfully');
        } catch (err) { alert('Error creating user. Username might exist.'); }
    };

    const handleDeleteUser = async (id: number) => {
        if (confirm('Delete this user?')) {
            const userToDelete = await db.users.get(id);
            if (userToDelete) {
                await db.users.delete(id);
                await db.auditLogs.add({
                    entityType: 'Auth', entityId: id, action: 'Delete', timestamp: new Date().toISOString(),
                    user: currentUser?.username || 'System', details: `Deleted user ${userToDelete.username}`
                });
            }
        }
    };

    const openPasswordModal = (user: User) => {
        setSelectedUserForReset(user);
        setNewPasswordInput('');
        setShowPasswordModal(true);
    };

    const handlePasswordUpdate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUserForReset || !newPasswordInput) return;

        try {
            await db.users.update(selectedUserForReset.id!, { passwordHash: newPasswordInput });
            await db.auditLogs.add({
                entityType: 'Auth', entityId: selectedUserForReset.id!, action: 'Update', timestamp: new Date().toISOString(),
                user: currentUser?.username || 'System', details: `Password changed for user ${selectedUserForReset.username}`
            });
            alert('Password updated successfully');
            setShowPasswordModal(false);
            setNewPasswordInput('');
            setSelectedUserForReset(null);
        } catch (err) {
            console.error(err);
            alert('Failed to update password');
        }
    };

    return (
        <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div>
                    <h3 className="font-black text-slate-800 text-xl mb-6 flex items-center gap-3"><UserPlus className="text-blue-600" /> Create Authority</h3>
                    <form onSubmit={handleAddUser} className="bg-slate-50 p-8 rounded-3xl border border-slate-200 space-y-6 shadow-inner">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1"><label className="text-[10px] font-black uppercase text-slate-400 ml-1">Username</label><input type="text" className="w-full p-3 border rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500 transition-all" value={newUser.username} onChange={e => setNewUser({ ...newUser, username: e.target.value })} required /></div>
                            <div className="space-y-1"><label className="text-[10px] font-black uppercase text-slate-400 ml-1">Password</label><input type="password" className="w-full p-3 border rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500 transition-all" value={newUser.password} onChange={e => setNewUser({ ...newUser, password: e.target.value })} required /></div>
                        </div>
                        <div className="space-y-1"><label className="text-[10px] font-black uppercase text-slate-400 ml-1">Full Identity</label><input type="text" className="w-full p-3 border rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500 transition-all" value={newUser.fullName} onChange={e => setNewUser({ ...newUser, fullName: e.target.value })} required /></div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-black uppercase text-slate-400 ml-1">Assigned Role</label>
                            <select className="w-full p-3 border rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500 transition-all appearance-none font-bold text-slate-700" value={newUser.role} onChange={e => setNewUser({ ...newUser, role: e.target.value })}>
                                {availableRoles.map((role: string) => <option key={role} value={role}>{role}</option>)}
                            </select>
                        </div>
                        <button type="submit" className="w-full bg-slate-900 text-white py-3.5 rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-slate-800 transition-all shadow-xl shadow-slate-200">Initialize Account</button>
                    </form>
                </div>
                <div>
                    <h3 className="font-black text-slate-800 text-xl mb-6">Active Directory</h3>
                    <div className="border border-slate-100 rounded-3xl overflow-hidden bg-white shadow-xl shadow-slate-100/50">
                        <div className="divide-y divide-slate-50">
                            {users?.map(u => (
                                <div key={u.id} className="p-5 flex items-center justify-between hover:bg-slate-50 transition-colors">
                                    <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center font-black text-slate-600 border border-slate-200 shadow-sm">{u.fullName.charAt(0)}</div>
                                        <div>
                                            <div className="font-black text-slate-800 text-sm">{u.fullName}</div>
                                            <div className="text-xs text-slate-500 font-bold uppercase flex items-center gap-2">@{u.username} <span className="w-1 h-1 bg-slate-300 rounded-full"></span> <span className="text-blue-600">{u.role}</span></div>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={() => openPasswordModal(u)} className="p-2 text-slate-300 hover:text-blue-600 hover:bg-white rounded-lg transition-all"><Key size={18} /></button>
                                        {u.username !== 'admin' && <button onClick={() => handleDeleteUser(u.id!)} className="p-2 text-slate-300 hover:text-rose-500 hover:bg-white rounded-lg transition-all"><Trash2 size={18} /></button>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {showPasswordModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6 animate-in zoom-in-95">
                        <h3 className="font-bold text-lg mb-4 text-slate-800">Reset Password</h3>
                        <p className="text-sm text-slate-500 mb-4">Set new password for <b>{selectedUserForReset?.username}</b></p>
                        <form onSubmit={handlePasswordUpdate}>
                            <input type="text" autoFocus placeholder="New Password" className="w-full p-2.5 border rounded-lg mb-4" value={newPasswordInput} onChange={e => setNewPasswordInput(e.target.value)} required />
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={() => setShowPasswordModal(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg font-medium">Cancel</button>
                                <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-blue-700">Update</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default UsersView;
