'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { 
  Shield, 
  Key, 
  Smartphone, 
  Lock, 
  Laptop, 
  History, 
  CheckCircle2, 
  AlertTriangle, 
  Copy, 
  RefreshCw, 
  Trash2, 
  LogOut, 
  Eye, 
  EyeOff, 
  QrCode,
  Clock,
  Globe,
  Sparkles,
  Info
} from 'lucide-react';
import { api } from '@/lib/api';
import { Badge, Modal, Spinner, errMsg } from '@/components/ui';
import type { 
  Security2faStatus, 
  Setup2faResponse, 
  UserSessionItem, 
  UserLoginHistoryItem, 
  SecurityDashboardData 
} from '@/lib/types';

export default function PasswordAndSecurityPage() {
  const queryClient = useQueryClient();

  // Queries
  const { data: dashboard, isLoading: dashLoading } = useQuery<SecurityDashboardData>({
    queryKey: ['account-security-dashboard'],
    queryFn: () => api.account.getSecurityDashboard(),
  });

  const { data: twoFaStatus, isLoading: twoFaLoading, refetch: refetch2fa } = useQuery<Security2faStatus>({
    queryKey: ['account-2fa-status'],
    queryFn: () => api.account.get2faStatus(),
  });

  const { data: sessions, isLoading: sessionsLoading, refetch: refetchSessions } = useQuery<UserSessionItem[]>({
    queryKey: ['account-sessions'],
    queryFn: () => api.account.getSessions(),
  });

  const { data: loginHistory, isLoading: historyLoading } = useQuery<UserLoginHistoryItem[]>({
    queryKey: ['account-login-history'],
    queryFn: () => api.account.getLoginHistory({ limit: 15 }),
  });

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  // 2FA Setup state
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [setupData, setSetupData] = useState<Setup2faResponse | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  // 2FA Disable state
  const [disableModalOpen, setDisableModalOpen] = useState(false);
  const [disableKey, setDisableKey] = useState('');

  // Recovery Codes Regenerate modal
  const [regenModalOpen, setRegenModalOpen] = useState(false);
  const [regenPassword, setRegenPassword] = useState('');

  // Password strength calculation
  const passLength = newPassword.length >= 12;
  const passUpper = /[A-Z]/.test(newPassword);
  const passLower = /[a-z]/.test(newPassword);
  const passDigit = /[0-9]/.test(newPassword);
  const passSymbol = /[^A-Za-z0-9]/.test(newPassword);
  const passMatch = newPassword && newPassword === confirmPassword;
  const strengthScore = [passLength, passUpper, passLower, passDigit, passSymbol].filter(Boolean).length;

  // Mutations
  const changePasswordMutation = useMutation({
    mutationFn: () => api.account.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      toast.success('Password changed successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      queryClient.invalidateQueries({ queryKey: ['account-security-dashboard'] });
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const setup2faMutation = useMutation({
    mutationFn: () => api.account.setup2fa(),
    onSuccess: (data) => {
      setSetupData(data);
      setSetupModalOpen(true);
      setTotpCode('');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const verify2faMutation = useMutation({
    mutationFn: () => api.account.verify2fa({ code: totpCode }),
    onSuccess: (data) => {
      setRecoveryCodes(data.recoveryCodes);
      setSetupData(null);
      refetch2fa();
      queryClient.invalidateQueries({ queryKey: ['account-security-dashboard'] });
      toast.success('Two-factor authentication enabled!');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const disable2faMutation = useMutation({
    mutationFn: () => api.account.disable2fa({ passwordOrCode: disableKey }),
    onSuccess: () => {
      toast.success('Two-factor authentication disabled');
      setDisableModalOpen(false);
      setDisableKey('');
      setRecoveryCodes(null);
      refetch2fa();
      queryClient.invalidateQueries({ queryKey: ['account-security-dashboard'] });
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const regenCodesMutation = useMutation({
    mutationFn: () => api.account.regenerateRecoveryCodes({ password: regenPassword }),
    onSuccess: (data) => {
      setRecoveryCodes(data.recoveryCodes);
      setRegenModalOpen(false);
      setRegenPassword('');
      refetch2fa();
      toast.success('New backup recovery codes generated');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (id: string) => api.account.revokeSession(id),
    onSuccess: () => {
      toast.success('Session terminated successfully');
      refetchSessions();
      queryClient.invalidateQueries({ queryKey: ['account-security-dashboard'] });
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const revokeOtherSessionsMutation = useMutation({
    mutationFn: () => {
      const cur = sessions?.find(s => s.isCurrent);
      return api.account.revokeOtherSessions({ currentSessionId: cur?.id });
    },
    onSuccess: (res) => {
      toast.success(`Revoked ${res.revokedCount} other active sessions`);
      refetchSessions();
      queryClient.invalidateQueries({ queryKey: ['account-security-dashboard'] });
    },
    onError: (err) => toast.error(errMsg(err))
  });

  function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPassword) {
      toast.error('Current password is required.');
      return;
    }
    if (strengthScore < 5) {
      toast.error('New password does not meet all complexity requirements.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    changePasswordMutation.mutate();
  }

  return (
    <div className="space-y-8">
      {/* Security Health Top Bar */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="panel border-ink-800 bg-ink-900/60 p-5 rounded-2xl flex items-center justify-between shadow-lg">
          <div>
            <p className="text-xs text-mist-400 font-medium">Security Posture</p>
            <h3 className="text-xl font-bold font-display text-mist-50 mt-1 flex items-center gap-1.5">
              {twoFaStatus?.mfaEnabled ? (
                <span className="text-emerald-400 flex items-center gap-1"><Shield className="h-5 w-5" /> Strong</span>
              ) : (
                <span className="text-amber-400 flex items-center gap-1"><AlertTriangle className="h-5 w-5" /> Moderate</span>
              )}
            </h3>
            <p className="text-[11px] text-mist-500 mt-1">Score: {dashboard?.securityScore || (twoFaStatus?.mfaEnabled ? 95 : 65)}/100</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-brand-500/10 border border-brand-500/20 flex items-center justify-center text-brand-400">
            <Lock className="h-6 w-6" />
          </div>
        </div>

        <div className="panel border-ink-800 bg-ink-900/60 p-5 rounded-2xl flex items-center justify-between shadow-lg">
          <div>
            <p className="text-xs text-mist-400 font-medium">2FA Protection</p>
            <h3 className="text-xl font-bold font-display text-mist-50 mt-1">
              {twoFaStatus?.mfaEnabled ? (
                <Badge tone="ok">Active (TOTP)</Badge>
              ) : (
                <Badge tone="bad">Disabled</Badge>
              )}
            </h3>
            <p className="text-[11px] text-mist-500 mt-1">
              {twoFaStatus?.mfaEnabled ? `${twoFaStatus.remainingRecoveryCodes} recovery codes left` : 'Recommended to enable'}
            </p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
            <Smartphone className="h-6 w-6" />
          </div>
        </div>

        <div className="panel border-ink-800 bg-ink-900/60 p-5 rounded-2xl flex items-center justify-between shadow-lg">
          <div>
            <p className="text-xs text-mist-400 font-medium">Active Devices</p>
            <h3 className="text-xl font-bold font-display text-mist-50 mt-1">
              {sessions?.filter(s => s.status === 'active').length || 1} Sessions
            </h3>
            <p className="text-[11px] text-mist-500 mt-1">Across workstations & mobile</p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400">
            <Laptop className="h-6 w-6" />
          </div>
        </div>

        <div className="panel border-ink-800 bg-ink-900/60 p-5 rounded-2xl flex items-center justify-between shadow-lg">
          <div>
            <p className="text-xs text-mist-400 font-medium">Password Age</p>
            <h3 className="text-sm font-bold font-display text-mist-50 mt-1">
              {dashboard?.lastPasswordChange ? new Date(dashboard.lastPasswordChange).toLocaleDateString() : 'Recent'}
            </h3>
            <p className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> Policy compliant
            </p>
          </div>
          <div className="h-12 w-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <Key className="h-6 w-6" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Left Column: Password Management */}
        <div className="panel border-ink-800 bg-ink-900/60 p-6 rounded-2xl space-y-6">
          <div className="border-b border-ink-800 pb-4">
            <h2 className="text-lg font-display font-semibold text-mist-100 flex items-center gap-2">
              <Key className="h-5 w-5 text-brand-400" />
              Password Management
            </h2>
            <p className="text-xs text-mist-400 mt-0.5">Enforce enterprise password complexity and rotation policies.</p>
          </div>

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-mist-300">Current Password</label>
              <div className="relative">
                <input
                  type={showCurrent ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="field w-full pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent(!showCurrent)}
                  className="absolute right-3 top-2.5 text-mist-400 hover:text-mist-200"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-mist-300">New Password</label>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 12 characters"
                  className="field w-full pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNew(!showNew)}
                  className="absolute right-3 top-2.5 text-mist-400 hover:text-mist-200"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              {/* Password Strength Meter */}
              {newPassword && (
                <div className="pt-2 space-y-2">
                  <div className="flex gap-1 h-1.5 w-full bg-ink-800 rounded-full overflow-hidden">
                    <div className={`h-full transition-all ${strengthScore >= 1 ? (strengthScore < 3 ? 'bg-bad w-1/4' : strengthScore < 5 ? 'bg-amber-500 w-3/4' : 'bg-emerald-500 w-full') : 'w-0'}`} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-mist-400 pt-1">
                    <span className={passLength ? 'text-emerald-400' : 'text-mist-500'}>✓ Min 12 characters</span>
                    <span className={passUpper ? 'text-emerald-400' : 'text-mist-500'}>✓ Uppercase letter (A-Z)</span>
                    <span className={passLower ? 'text-emerald-400' : 'text-mist-500'}>✓ Lowercase letter (a-z)</span>
                    <span className={passDigit ? 'text-emerald-400' : 'text-mist-500'}>✓ Numerical digit (0-9)</span>
                    <span className={passSymbol ? 'text-emerald-400' : 'text-mist-500'}>✓ Special symbol (@#$%)</span>
                    <span className={passMatch ? 'text-emerald-400' : 'text-mist-500'}>✓ Passwords match</span>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-mist-300">Confirm New Password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-type new password"
                className="field w-full"
                required
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={changePasswordMutation.isPending || strengthScore < 5 || !passMatch}
                className="btn-primary text-xs flex items-center gap-2"
              >
                {changePasswordMutation.isPending && <Spinner />}
                Change Password
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Two-Factor Authentication (2FA) */}
        <div className="panel border-ink-800 bg-ink-900/60 p-6 rounded-2xl space-y-6">
          <div className="border-b border-ink-800 pb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-display font-semibold text-mist-100 flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-purple-400" />
                Two-Factor Authentication (TOTP)
              </h2>
              <p className="text-xs text-mist-400 mt-0.5">Secure logins with mobile authenticator apps (1Password, Google Authenticator, Authy).</p>
            </div>
            {twoFaStatus?.mfaEnabled ? (
              <Badge tone="ok">Enabled</Badge>
            ) : (
              <Badge tone="bad">Disabled</Badge>
            )}
          </div>

          {!twoFaStatus?.mfaEnabled ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-ink-800 bg-ink-800/40 p-4 space-y-2 text-xs text-mist-300">
                <p className="font-semibold text-mist-100 flex items-center gap-1.5">
                  <Shield className="h-4 w-4 text-brand-400" />
                  Why enable Two-Factor Authentication?
                </p>
                <p>
                  2FA protects your cloud animation assets, personal API keys, and rendering queues even if your password is compromised.
                </p>
              </div>

              <button
                onClick={() => setup2faMutation.mutate()}
                disabled={setup2faMutation.isPending}
                className="btn-primary w-full py-2.5 flex items-center justify-center gap-2 text-sm"
              >
                {setup2faMutation.isPending ? <Spinner /> : <QrCode className="h-4 w-4" />}
                Set Up Authenticator App
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs space-y-2">
                <p className="font-semibold text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  2FA is protecting your account
                </p>
                <p className="text-mist-300">
                  Enrolled on {twoFaStatus.enrolledAt ? new Date(twoFaStatus.enrolledAt).toLocaleDateString() : 'Active'}. Every sign-in requires your 6-digit TOTP code.
                </p>
              </div>

              <div className="border border-ink-800 rounded-xl p-4 bg-ink-950/40 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-mist-300 font-medium">Backup Recovery Codes</span>
                  <span className="font-mono text-brand-300">{twoFaStatus.remainingRecoveryCodes} Remaining</span>
                </div>
                <p className="text-[11px] text-mist-400">
                  If you lose your mobile phone, one-time recovery codes let you regain immediate access.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setRegenModalOpen(true)}
                    className="btn-secondary text-xs flex items-center gap-1.5"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Regenerate Codes
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisableModalOpen(true)}
                    className="btn-secondary text-xs text-bad border-bad/30 hover:bg-bad/10 ml-auto"
                  >
                    Disable 2FA
                  </button>
                </div>
              </div>

              {recoveryCodes && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4" /> Save Recovery Codes
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(recoveryCodes.join('\n'));
                        toast.success('Recovery codes copied to clipboard');
                      }}
                      className="text-xs text-amber-300 underline flex items-center gap-1"
                    >
                      <Copy className="h-3.5 w-3.5" /> Copy all
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs text-amber-100 bg-ink-950/80 p-3 rounded-lg border border-amber-500/20">
                    {recoveryCodes.map((c, i) => (
                      <span key={i} className="text-center">{c}</span>
                    ))}
                  </div>
                  <p className="text-[11px] text-amber-200/80">
                    These codes will NOT be shown again. Store them securely in a password manager.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Active Sessions Management */}
      <div className="panel border-ink-800 bg-ink-900/60 p-6 rounded-2xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-ink-800 pb-4">
          <div>
            <h2 className="text-lg font-display font-semibold text-mist-100 flex items-center gap-2">
              <Laptop className="h-5 w-5 text-sky-400" />
              Active Login Sessions
            </h2>
            <p className="text-xs text-mist-400 mt-0.5">Devices currently authenticated to your AnimatePro account.</p>
          </div>
          <button
            onClick={() => confirm('Sign out all other devices?') && revokeOtherSessionsMutation.mutate()}
            disabled={revokeOtherSessionsMutation.isPending || !sessions || sessions.length <= 1}
            className="btn-secondary text-xs flex items-center gap-1.5 text-mist-300 hover:text-bad"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out All Other Devices
          </button>
        </div>

        <div className="divide-y divide-ink-800/60 overflow-hidden">
          {sessions && sessions.length > 0 ? (
            sessions.map((s) => (
              <div key={s.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3.5">
                  <div className={`h-9 w-9 rounded-xl flex items-center justify-center border ${s.isCurrent ? 'bg-brand-500/10 border-brand-500/30 text-brand-400' : 'bg-ink-800 border-ink-700 text-mist-400'}`}>
                    <Laptop className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-mist-100">{s.browser} on {s.os}</span>
                      {s.isCurrent && <Badge tone="ok">Current Session</Badge>}
                      <Badge tone={s.status === 'active' ? 'ok' : 'bad'}>{s.status}</Badge>
                    </div>
                    <p className="text-mist-400 text-[11px] mt-0.5 flex items-center gap-2">
                      <span>IP: {s.ipAddress}</span>
                      <span>•</span>
                      <span>{s.location}</span>
                      <span>•</span>
                      <span>Last active: {new Date(s.lastActivity).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </p>
                  </div>
                </div>

                {!s.isCurrent && s.status === 'active' && (
                  <button
                    onClick={() => confirm('Terminate this session?') && revokeSessionMutation.mutate(s.id)}
                    disabled={revokeSessionMutation.isPending}
                    className="btn-secondary text-xs text-bad border-bad/20 hover:bg-bad/10 self-start sm:self-auto"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))
          ) : (
            <div className="py-6 text-center text-xs text-mist-500">No active sessions found.</div>
          )}
        </div>
      </div>

      {/* Login History Log */}
      <div className="panel border-ink-800 bg-ink-900/60 p-6 rounded-2xl space-y-5">
        <div className="border-b border-ink-800 pb-4">
          <h2 className="text-lg font-display font-semibold text-mist-100 flex items-center gap-2">
            <History className="h-5 w-5 text-amber-400" />
            Recent Security & Login History
          </h2>
          <p className="text-xs text-mist-400 mt-0.5">Audit log of recent authentication and credential events.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-ink-800 text-[11px] uppercase font-semibold text-mist-400">
              <tr>
                <th className="py-2.5 px-3">Event Type</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Device & Browser</th>
                <th className="py-2.5 px-3">IP Address</th>
                <th className="py-2.5 px-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-800/40 text-mist-300">
              {loginHistory && loginHistory.length > 0 ? (
                loginHistory.map((h) => (
                  <tr key={h.id} className="hover:bg-ink-800/30">
                    <td className="py-2.5 px-3 font-medium text-mist-100 capitalize">
                      {h.eventType.replace(/_/g, ' ')}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge tone={h.status === 'success' ? 'ok' : 'bad'}>{h.status}</Badge>
                    </td>
                    <td className="py-2.5 px-3">{h.browser} ({h.os})</td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">{h.ipAddress}</td>
                    <td className="py-2.5 px-3 text-mist-400">{new Date(h.createdAt).toLocaleString()}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-mist-500">No login attempts recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2FA Setup Modal */}
      {setupModalOpen && setupData && (
        <Modal open={setupModalOpen} onClose={() => setSetupModalOpen(false)} title="Set Up Two-Factor Authentication">
          <div className="space-y-5 p-4 text-xs">
            <p className="text-mist-300">
              Scan this QR code with your authenticator app (1Password, Google Authenticator, Authy), then enter the 6-digit code.
            </p>

            <div className="flex flex-col sm:flex-row items-center gap-6 justify-center bg-white p-4 rounded-xl">
              <img src={setupData.qrCodeDataUrl} alt="2FA QR Code" className="h-44 w-44" />
              <div className="space-y-2 text-ink-950 text-left">
                <p className="font-semibold text-xs">Can't scan the QR code?</p>
                <p className="text-[11px] text-gray-600">Enter this secret key manually in your app:</p>
                <code className="block bg-gray-100 p-2 rounded text-xs font-mono select-all font-bold tracking-wider text-purple-900 border border-gray-300">
                  {setupData.secret}
                </code>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-mist-300 font-medium">Enter 6-Digit Authenticator Code</label>
              <input
                type="text"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="field w-full text-center font-mono text-lg tracking-[0.3em]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSetupModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                type="button"
                disabled={verify2faMutation.isPending || totpCode.length !== 6}
                onClick={() => verify2faMutation.mutate()}
                className="btn-primary"
              >
                {verify2faMutation.isPending && <Spinner />}
                Verify & Activate 2FA
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 2FA Disable Modal */}
      {disableModalOpen && (
        <Modal open={disableModalOpen} onClose={() => setDisableModalOpen(false)} title="Disable Two-Factor Authentication">
          <div className="space-y-4 p-4 text-xs">
            <div className="rounded-xl border border-bad/30 bg-bad/10 p-3 text-red-200">
              <p className="font-semibold flex items-center gap-1.5"><AlertTriangle className="h-4 w-4 text-bad" /> Security Warning</p>
              <p className="mt-1">
                Disabling 2FA lowers your account defense against unauthorized access and credential compromise.
              </p>
            </div>
            <div>
              <label className="text-mist-300 font-medium">Current Password or 6-Digit TOTP Code</label>
              <input
                type="password"
                value={disableKey}
                onChange={(e) => setDisableKey(e.target.value)}
                placeholder="Password or TOTP code"
                className="field w-full mt-1"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDisableModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                type="button"
                disabled={disable2faMutation.isPending || !disableKey}
                onClick={() => disable2faMutation.mutate()}
                className="btn-danger"
              >
                {disable2faMutation.isPending && <Spinner />}
                Disable 2FA Now
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Regenerate Recovery Codes Modal */}
      {regenModalOpen && (
        <Modal open={regenModalOpen} onClose={() => setRegenModalOpen(false)} title="Regenerate 2FA Recovery Codes">
          <div className="space-y-4 p-4 text-xs">
            <p className="text-mist-300">
              Regenerating recovery codes invalidates all previous backup codes. Confirm with your password to continue.
            </p>
            <div>
              <label className="text-mist-300 font-medium">Account Password</label>
              <input
                type="password"
                value={regenPassword}
                onChange={(e) => setRegenPassword(e.target.value)}
                placeholder="••••••••••••"
                className="field w-full mt-1"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRegenModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                type="button"
                disabled={regenCodesMutation.isPending || !regenPassword}
                onClick={() => regenCodesMutation.mutate()}
                className="btn-primary"
              >
                {regenCodesMutation.isPending && <Spinner />}
                Generate New Codes
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
