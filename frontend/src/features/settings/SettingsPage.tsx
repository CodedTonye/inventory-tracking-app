import React, { useCallback, useEffect, useState } from 'react';
import { Settings, Users, KeyRound, Plus, Shield } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { Role, UserResponse } from '../../types/api';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input, Select } from '../../components/ui/Input';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { Modal } from '../../components/ui/Modal';
import { normalizeName, validateEmail, validateName, validateNewPassword } from '../../utils/validation';

export function SettingsPage() {
  const { user, settings, isOwner, isManagerUp, refreshMeta } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  // Business settings form
  const [bizName, setBizName] = useState(settings?.name ?? '');
  const [currency, setCurrency] = useState('NGN');
  const [timezone, setTimezone] = useState(settings?.timezone ?? 'UTC');
  const [lowStockPct, setLowStockPct] = useState(String(settings?.defaultLowStockPct ?? 40));
  const [savingSettings, setSavingSettings] = useState(false);

  // Team
  const [team, setTeam] = useState<UserResponse[]>([]);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<Role>('STAFF');
  const [savingUser, setSavingUser] = useState(false);

  // Change / Reset password
  const [curPw, setCurPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [confirmNextPw, setConfirmNextPw] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (settings) {
      setBizName(settings.name);
      setCurrency('NGN');
      setTimezone(settings.timezone);
      setLowStockPct(String(settings.defaultLowStockPct));
    }
  }, [settings]);

  const loadTeam = useCallback(async () => {
    if (!isManagerUp) return;
    try {
      setTeam(await api.listUsers());
    } catch {
      // ignore if staff
    }
  }, [isManagerUp]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateName(bizName, 'Business name');
    if (nameErr) {
      toast.error('Invalid business name', nameErr);
      return;
    }
    setSavingSettings(true);
    try {
      await api.updateSettings({
        name: normalizeName(bizName),
        currency: currency.trim().toUpperCase(),
        timezone: timezone.trim(),
        defaultLowStockPct: Number(lowStockPct),
      });
      toast.success('Settings updated', 'Business configuration saved.');
      await refreshMeta();
    } catch (err) {
      toast.error('Could not save settings', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateName(newName, 'User name');
    const emailErr = validateEmail(newEmail);
    const pwErr = validateNewPassword(newPassword, newEmail);
    if (nameErr || emailErr || pwErr) {
      toast.error('Check team member details', nameErr || emailErr || pwErr || undefined);
      return;
    }
    setSavingUser(true);
    try {
      await api.createUser({
        name: normalizeName(newName),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
      });
      toast.success('Team member added');
      setUserModalOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('STAFF');
      await loadTeam();
    } catch (err) {
      toast.error('Could not create user', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingUser(false);
    }
  };

  const toggleUserActive = async (member: UserResponse) => {
    if (member.active) {
      const accepted = await confirm({
        title: 'Deactivate Team Member?',
        message: `Deactivate ${member.name} (${member.email})? They will immediately lose access on their next request.`,
        confirmLabel: 'Deactivate',
        cancelLabel: 'Decline',
        tone: 'danger',
      });
      if (!accepted) return;
    }
    try {
      await api.updateUser(member.id, { name: member.name, role: member.role, active: !member.active });
      toast.success(member.active ? 'Account deactivated' : 'Account reactivated');
      await loadTeam();
    } catch (err) {
      toast.error('Update failed', err instanceof Error ? err.message : undefined);
    }
  };

  const toggleUserRole = async (member: UserResponse) => {
    const nextRole: Role = member.role === 'MANAGER' ? 'STAFF' : 'MANAGER';
    try {
      await api.updateUser(member.id, { name: member.name, role: nextRole, active: member.active });
      toast.success(`Role changed to ${nextRole}`);
      await loadTeam();
    } catch (err) {
      toast.error('Update failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const pwErr = validateNewPassword(nextPw, user?.email);
    if (pwErr) {
      toast.error('Invalid new password', pwErr);
      return;
    }
    if (nextPw === curPw) {
      toast.error('Invalid new password', 'New password must be different from your current password.');
      return;
    }
    if (nextPw !== confirmNextPw) {
      toast.error('Passwords do not match', 'Please re-enter the same new password to confirm.');
      return;
    }
    setSavingPw(true);
    try {
      await api.changePassword(curPw, nextPw);
      toast.success('Password updated');
      setCurPw('');
      setNextPw('');
      setConfirmNextPw('');
    } catch (err) {
      toast.error('Password change failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Business Settings */}
      <div className="card-surface p-6">
        <div className="flex items-center gap-2.5 mb-5">
          <div className="p-2 rounded-xl bg-forest-100 dark:bg-forest-900/70 text-forest-800 dark:text-forest-300">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#102019] dark:text-white">Business Configuration</h3>
            <p className="text-xs text-[#5d7469] dark:text-[#8ba89c]">
              {isOwner ? 'Manage your business identity, currency, time zone, and default alert threshold.' : 'Read-only — only the business owner can update these settings.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input label="Business Name" value={bizName} onChange={(e) => setBizName(e.target.value)} disabled={!isOwner} required />
            <Select label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled>
              <option value="NGN">NGN (₦) — Nigerian Naira</option>
            </Select>
            <Input label="Time Zone" value={timezone} onChange={(e) => setTimezone(e.target.value)} disabled={!isOwner} required />
          </div>

          <div className="p-4 rounded-xl bg-[#f5f9f7] dark:bg-[#0a1612] border border-[#e0ebe5] dark:border-[#1b332a] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#324a40] dark:text-[#b4cdc2]">Default Low-Stock Alert Percentage</span>
              <span className="font-mono font-extrabold text-forest-700 dark:text-forest-300">{lowStockPct}%</span>
            </div>
            <input
              type="range"
              min="5"
              max="80"
              step="1"
              disabled={!isOwner}
              value={lowStockPct}
              onChange={(e) => setLowStockPct(e.target.value)}
              className="w-full accent-forest-700"
            />
            <p className="text-[11px] text-[#647d72]">
              Products without a custom reorder percentage will alert when stock reaches or falls below this share of full reference stock.
            </p>
          </div>

          {isOwner && (
            <div className="flex justify-end">
              <Button type="submit" loading={savingSettings}>
                Save Business Settings
              </Button>
            </div>
          )}
        </form>
      </div>

      {/* Team Management */}
      {isManagerUp && (
        <div className="card-surface overflow-hidden">
          <div className="p-6 border-b border-[#e2ece7] dark:border-[#1a3128] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-forest-100 dark:bg-forest-900/70 text-forest-800 dark:text-forest-300">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#102019] dark:text-white">Team & Roles</h3>
                <p className="text-xs text-[#5d7469] dark:text-[#8ba89c]">
                  Role changes and deactivations take effect immediately on the user's next request.
                </p>
              </div>
            </div>
            {isOwner && (
              <Button size="sm" onClick={() => setUserModalOpen(true)} icon={<Plus className="w-4 h-4" />}>
                Add Member
              </Button>
            )}
          </div>

          <div className="divide-y divide-[#ebf2ee] dark:divide-[#172c24]">
            {team.map((m) => (
              <div key={m.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-[#102019] dark:text-white">{m.name}</p>
                    <Badge tone={m.role === 'OWNER' ? 'forest' : m.role === 'MANAGER' ? 'teal' : 'neutral'}>
                      <Shield className="w-3 h-3" /> {m.role}
                    </Badge>
                    {!m.active && <Badge tone="danger">Disabled</Badge>}
                  </div>
                  <p className="text-xs text-[#647d72]">{m.email}</p>
                </div>

                {isOwner && m.role !== 'OWNER' && (
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => toggleUserRole(m)}>
                      Make {m.role === 'MANAGER' ? 'STAFF' : 'MANAGER'}
                    </Button>
                    <Button
                      size="sm"
                      variant={m.active ? 'danger' : 'secondary'}
                      onClick={() => toggleUserActive(m)}
                    >
                      {m.active ? 'Deactivate' : 'Reactivate'}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Password Security */}
      <div className="card-surface p-6">
        <div className="flex items-center gap-2.5 mb-5">
          <div className="p-2 rounded-xl bg-gold-100 dark:bg-amber-950/60 text-gold-700 dark:text-amber-300">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#102019] dark:text-white">Reset / Change Your Password</h3>
            <p className="text-xs text-[#5d7469] dark:text-[#8ba89c]">Signed in as {user?.email}</p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            <PasswordInput
              label="Current Password"
              autoComplete="current-password"
              placeholder="Enter current password"
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              required
            />
            <PasswordInput
              label="New Password (8+ chars)"
              autoComplete="new-password"
              minLength={8}
              placeholder="At least 8 characters"
              value={nextPw}
              onChange={(e) => setNextPw(e.target.value)}
              required
            />
            <PasswordInput
              label="Confirm New Password"
              autoComplete="new-password"
              minLength={8}
              placeholder="Re-enter new password"
              value={confirmNextPw}
              onChange={(e) => setConfirmNextPw(e.target.value)}
              error={confirmNextPw.length > 0 && confirmNextPw !== nextPw ? 'Passwords do not match' : undefined}
              required
            />
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={savingPw}>
              Update Password
            </Button>
          </div>
        </form>
      </div>

      <Modal open={userModalOpen} onClose={() => setUserModalOpen(false)} title="Add Team Member">
        <form onSubmit={handleCreateUser} className="space-y-4">
          <Input
            label="Full Name *"
            placeholder="Tariere Ebiware"
            hint="Space allowed after at least 3 letters"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <Input label="Email Address *" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
          <PasswordInput
            label="Temporary Password *"
            autoComplete="new-password"
            minLength={8}
            placeholder="At least 8 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <Select label="Role *" value={newRole} onChange={(e) => setNewRole(e.target.value as Role)}>
            <option value="STAFF">STAFF (Sales counter, receiving dock, task updates)</option>
            <option value="MANAGER">MANAGER (Full inventory, POs, voids/returns, reports)</option>
          </Select>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#e2ece7] dark:border-[#1a3128]">
            <Button type="button" variant="outline" onClick={() => setUserModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingUser}>
              Create Member
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
