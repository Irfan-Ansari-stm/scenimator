'use client';

import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { 
  User, 
  Mail, 
  Phone, 
  Building, 
  Briefcase, 
  Globe, 
  MapPin, 
  Clock, 
  Camera, 
  Trash2, 
  Shield, 
  Save, 
  X, 
  CheckCircle2, 
  AlertTriangle, 
  Key, 
  Calendar,
  Sparkles,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Badge, Modal, Spinner, errMsg } from '@/components/ui';
import type { UserProfileData } from '@/lib/types';

export default function ProfileInformationPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: authUser, setUser: setAuthUser, signOut } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Profile data fetch
  const { data: profile, isLoading, refetch } = useQuery<UserProfileData>({
    queryKey: ['account-profile'],
    queryFn: () => api.account.getProfile(),
  });

  // Local form state
  const [form, setForm] = useState<Partial<UserProfileData>>({});
  const [isEditing, setIsEditing] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  // Modals state
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailForm, setEmailForm] = useState({ newEmail: '', currentPassword: '', token: '' });
  const [emailStep, setEmailStep] = useState<'request' | 'verify'>('request');

  const [phoneModalOpen, setPhoneModalOpen] = useState(false);
  const [newPhone, setNewPhone] = useState('');

  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState('');

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  // Sync profile data to form
  useEffect(() => {
    if (profile) {
      setForm({
        displayName: profile.displayName || '',
        username: profile.username || '',
        phoneNumber: profile.phoneNumber || '',
        jobTitle: profile.jobTitle || '',
        companyName: profile.companyName || '',
        department: profile.department || '',
        country: profile.country || '',
        state: profile.state || '',
        city: profile.city || '',
        timezone: profile.timezone || 'UTC',
        preferredLanguage: profile.preferredLanguage || 'en',
        biography: profile.biography || ''
      });
      setAvatarPreview(profile.avatarUrl);
    }
  }, [profile]);

  // Mutations
  const updateMutation = useMutation({
    mutationFn: (updated: Partial<UserProfileData>) => api.account.updateProfile(updated),
    onSuccess: (data) => {
      queryClient.setQueryData(['account-profile'], data);
      if (authUser) {
        setAuthUser({
          ...authUser,
          displayName: data.displayName,
          avatarUrl: data.avatarUrl
        });
      }
      setIsEditing(false);
      toast.success('Profile details saved successfully');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const avatarUploadMutation = useMutation({
    mutationFn: (fd: FormData) => api.account.uploadAvatar(fd),
    onSuccess: (res) => {
      setAvatarPreview(res.avatarUrl);
      if (authUser) {
        setAuthUser({ ...authUser, avatarUrl: res.avatarUrl });
      }
      queryClient.invalidateQueries({ queryKey: ['account-profile'] });
      toast.success('Profile picture updated successfully');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const removeAvatarMutation = useMutation({
    mutationFn: () => api.account.removeAvatar(),
    onSuccess: () => {
      setAvatarPreview(null);
      if (authUser) {
        setAuthUser({ ...authUser, avatarUrl: null });
      }
      queryClient.invalidateQueries({ queryKey: ['account-profile'] });
      toast.success('Profile picture removed');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const emailChangeMutation = useMutation({
    mutationFn: () => api.account.requestEmailChange({ newEmail: emailForm.newEmail, currentPassword: emailForm.currentPassword }),
    onSuccess: (res) => {
      toast.success(res.message);
      if (res.previewToken) {
        setEmailForm((prev) => ({ ...prev, token: res.previewToken! }));
      }
      setEmailStep('verify');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const emailVerifyMutation = useMutation({
    mutationFn: () => api.account.verifyEmailChange({ token: emailForm.token, newEmail: emailForm.newEmail }),
    onSuccess: () => {
      toast.success('Email address updated successfully');
      setEmailModalOpen(false);
      setEmailStep('request');
      setEmailForm({ newEmail: '', currentPassword: '', token: '' });
      refetch();
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const phoneMutation = useMutation({
    mutationFn: () => api.account.requestPhoneChange({ phoneNumber: newPhone }),
    onSuccess: () => {
      toast.success('Phone number updated successfully');
      setPhoneModalOpen(false);
      refetch();
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const deactivateMutation = useMutation({
    mutationFn: () => api.account.deactivateAccount({ password: deactivatePassword }),
    onSuccess: async () => {
      toast.success('Account deactivated. Signing out...');
      await signOut();
      router.replace('/login');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.account.deleteAccount({ password: deletePassword }),
    onSuccess: async () => {
      toast.success('Account deleted. Signing out...');
      await signOut();
      router.replace('/login');
    },
    onError: (err) => toast.error(errMsg(err))
  });

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file (PNG, JPG, WebP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be under 5MB');
      return;
    }

    const fd = new FormData();
    fd.append('avatar', file);
    avatarUploadMutation.mutate(fd);
  }

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!form.displayName || !form.displayName.trim()) {
      toast.error('Full name is required.');
      return;
    }
    updateMutation.mutate(form);
  }

  function handleCancel() {
    if (profile) {
      setForm({
        displayName: profile.displayName || '',
        username: profile.username || '',
        phoneNumber: profile.phoneNumber || '',
        jobTitle: profile.jobTitle || '',
        companyName: profile.companyName || '',
        department: profile.department || '',
        country: profile.country || '',
        state: profile.state || '',
        city: profile.city || '',
        timezone: profile.timezone || 'UTC',
        preferredLanguage: profile.preferredLanguage || 'en',
        biography: profile.biography || ''
      });
    }
    setIsEditing(false);
  }

  if (isLoading || !profile) {
    return (
      <div className="space-y-6">
        <div className="h-20 animate-pulse rounded-2xl bg-ink-900/60 border border-ink-800" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="h-96 animate-pulse rounded-2xl bg-ink-900/60 border border-ink-800 lg:col-span-2" />
          <div className="h-96 animate-pulse rounded-2xl bg-ink-900/60 border border-ink-800" />
        </div>
      </div>
    );
  }

  const initials = (profile.displayName || profile.email || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || 'U';

  return (
    <div className="space-y-8">
      {/* Top Header Card */}
      <div className="panel border-ink-800 bg-gradient-to-r from-ink-900/90 via-ink-900/60 to-purple-950/20 p-6 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl">
        <div className="flex items-center gap-5">
          <div className="relative group">
            <div className="h-20 w-20 rounded-2xl overflow-hidden border-2 border-brand-500/40 bg-ink-800 flex items-center justify-center text-2xl font-bold text-mist-100 shadow-inner">
              {avatarPreview ? (
                <img src={avatarPreview} alt={profile.displayName} className="h-full w-full object-cover" />
              ) : (
                <span className="font-display tracking-wider text-brand-300">{initials}</span>
              )}
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="absolute -bottom-2 -right-2 p-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white shadow-lg transition-transform hover:scale-105"
              title="Upload new photo"
              aria-label="Upload new photo"
            >
              <Camera className="h-4 w-4" />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelect}
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-display font-bold text-mist-50 tracking-tight">{profile.displayName}</h1>
              <Badge tone="ok" className="capitalize">{profile.assignedRole}</Badge>
              {profile.accountType.includes('Enterprise') && (
                <span className="flex items-center gap-1 rounded bg-purple-500/20 px-2 py-0.5 text-[11px] font-semibold text-purple-300 border border-purple-500/30">
                  <Sparkles className="h-3 w-3" />
                  Enterprise
                </span>
              )}
            </div>
            <p className="text-sm text-mist-400 flex items-center gap-3 flex-wrap">
              <span className="font-mono text-xs text-brand-400">@{profile.username}</span>
              <span>•</span>
              <span>{profile.jobTitle} at {profile.companyName}</span>
              <span>•</span>
              <span className="flex items-center gap-1 text-mist-400"><MapPin className="h-3.5 w-3.5" />{profile.city}, {profile.country}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {avatarPreview && (
            <button
              onClick={() => confirm('Remove profile photo?') && removeAvatarMutation.mutate()}
              disabled={removeAvatarMutation.isPending}
              className="btn-secondary text-xs flex items-center gap-1.5 border-ink-700 hover:text-bad"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Photo
            </button>
          )}

          {!isEditing ? (
            <button
              onClick={() => setIsEditing(true)}
              className="btn-primary flex items-center gap-2"
            >
              <User className="h-4 w-4" />
              Edit Profile
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancel}
                className="btn-secondary text-xs flex items-center gap-1.5"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveProfile}
                disabled={updateMutation.isPending}
                className="btn-primary text-xs flex items-center gap-1.5"
              >
                {updateMutation.isPending ? <Spinner /> : <Save className="h-3.5 w-3.5" />}
                Save Changes
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Editable Profile Form */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSaveProfile} className="panel border-ink-800 bg-ink-900/60 p-6 rounded-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-ink-800 pb-4">
              <div>
                <h2 className="text-lg font-display font-semibold text-mist-100 flex items-center gap-2">
                  <User className="h-5 w-5 text-brand-400" />
                  Personal Information
                </h2>
                <p className="text-xs text-mist-400 mt-0.5">Manage your public persona, job title, and studio contact preferences.</p>
              </div>
              {isEditing && (
                <span className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full animate-pulse">
                  Unsaved changes
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">Full Display Name *</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  value={form.displayName || ''}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  placeholder="e.g. Jane Doe"
                  className="field w-full disabled:opacity-60"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">Username *</label>
                <div className="relative">
                  <span className="absolute left-3.5 top-2.5 text-xs text-mist-500">@</span>
                  <input
                    type="text"
                    disabled={!isEditing}
                    value={form.username || ''}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="janedoe_anim"
                    className="field w-full pl-8 disabled:opacity-60 font-mono text-xs"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">Email Address (Primary)</label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Mail className="absolute left-3.5 top-2.5 h-4 w-4 text-mist-500" />
                    <input
                      type="email"
                      disabled
                      value={profile.email}
                      className="field w-full pl-10 opacity-70 cursor-not-allowed"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => { setEmailModalOpen(true); setEmailStep('request'); }}
                    className="btn-secondary text-xs px-3 py-2 whitespace-nowrap"
                  >
                    Change
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">Phone Number</label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Phone className="absolute left-3.5 top-2.5 h-4 w-4 text-mist-500" />
                    <input
                      type="text"
                      disabled={!isEditing}
                      value={form.phoneNumber || ''}
                      onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                      placeholder="+1 (555) 000-0000"
                      className="field w-full pl-10 disabled:opacity-60"
                    />
                  </div>
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => { setNewPhone(profile.phoneNumber || ''); setPhoneModalOpen(true); }}
                      className="btn-secondary text-xs px-3 py-2 whitespace-nowrap"
                    >
                      Update
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">Job Title</label>
                <div className="relative">
                  <Briefcase className="absolute left-3.5 top-2.5 h-4 w-4 text-mist-500" />
                  <input
                    type="text"
                    disabled={!isEditing}
                    value={form.jobTitle || ''}
                    onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                    placeholder="Senior 2D Animator"
                    className="field w-full pl-10 disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">Company / Studio</label>
                <div className="relative">
                  <Building className="absolute left-3.5 top-2.5 h-4 w-4 text-mist-500" />
                  <input
                    type="text"
                    disabled={!isEditing}
                    value={form.companyName || ''}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                    placeholder="AnimatePro Studios"
                    className="field w-full pl-10 disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">Department</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  value={form.department || ''}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  placeholder="Creative & Motion VFX"
                  className="field w-full disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">Country</label>
                <div className="relative">
                  <Globe className="absolute left-3.5 top-2.5 h-4 w-4 text-mist-500" />
                  <input
                    type="text"
                    disabled={!isEditing}
                    value={form.country || ''}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    placeholder="United States"
                    className="field w-full pl-10 disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">State / Region</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  value={form.state || ''}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  placeholder="California"
                  className="field w-full disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">City</label>
                <input
                  type="text"
                  disabled={!isEditing}
                  value={form.city || ''}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="San Francisco"
                  className="field w-full disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">Time Zone</label>
                <div className="relative">
                  <Clock className="absolute left-3.5 top-2.5 h-4 w-4 text-mist-500" />
                  <select
                    disabled={!isEditing}
                    value={form.timezone || 'UTC'}
                    onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                    className="field w-full pl-10 disabled:opacity-60 appearance-none cursor-pointer"
                  >
                    <option value="UTC">UTC (Universal Coordinated Time)</option>
                    <option value="America/New_York">America/New_York (EST / EDT)</option>
                    <option value="America/Chicago">America/Chicago (CST / CDT)</option>
                    <option value="America/Denver">America/Denver (MST / MDT)</option>
                    <option value="America/Los_Angeles">America/Los_Angeles (PST / PDT)</option>
                    <option value="Europe/London">Europe/London (GMT / BST)</option>
                    <option value="Europe/Paris">Europe/Paris (CET / CEST)</option>
                    <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="Australia/Sydney">Australia/Sydney (AEST)</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-mist-300">Preferred Language</label>
                <select
                  disabled={!isEditing}
                  value={form.preferredLanguage || 'en'}
                  onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
                  className="field w-full disabled:opacity-60 appearance-none cursor-pointer"
                >
                  <option value="en">English (US)</option>
                  <option value="en-GB">English (UK)</option>
                  <option value="es">Español</option>
                  <option value="fr">Français</option>
                  <option value="de">Deutsch</option>
                  <option value="ja">日本語</option>
                  <option value="zh">中文</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-mist-300">Biography / Studio Role</label>
              <textarea
                disabled={!isEditing}
                rows={3}
                value={form.biography || ''}
                onChange={(e) => setForm({ ...form, biography: e.target.value })}
                placeholder="Share a brief overview of your animation specializations, rig setups, or production roles..."
                className="field w-full disabled:opacity-60 resize-none"
              />
            </div>

            {isEditing && (
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-ink-800">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="btn-primary flex items-center gap-2"
                >
                  {updateMutation.isPending && <Spinner />}
                  Save Changes
                </button>
              </div>
            )}
          </form>

          {/* Account Security & Sensitivity Actions */}
          <div className="panel border-ink-800 bg-ink-900/60 p-6 rounded-2xl space-y-4">
            <h3 className="text-sm font-display font-semibold text-mist-200">Account Management & Security Controls</h3>
            <p className="text-xs text-mist-400">
              Manage sensitive account lifecycles. Operations here require password re-authentication.
            </p>
            <div className="flex items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => setDeactivateModalOpen(true)}
                className="btn-secondary text-xs text-amber-400 hover:border-amber-500/50 hover:bg-amber-500/10"
              >
                Deactivate Account
              </button>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(true)}
                className="btn-danger text-xs"
              >
                Delete Account Permanently
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Account Meta & System Context */}
        <div className="space-y-6">
          {/* Account Information Card */}
          <div className="panel border-ink-800 bg-ink-900/60 p-6 rounded-2xl space-y-5">
            <div className="flex items-center gap-2.5 border-b border-ink-800 pb-3">
              <Shield className="h-5 w-5 text-brand-400" />
              <h3 className="text-sm font-display font-semibold text-mist-100">Account Metadata</h3>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-ink-800/50">
                <span className="text-mist-400">User ID</span>
                <span className="font-mono text-[11px] text-mist-200">{profile.userId.slice(0, 8)}...{profile.userId.slice(-4)}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-ink-800/50">
                <span className="text-mist-400">Account Status</span>
                <Badge tone={profile.isActive ? 'ok' : 'bad'}>{profile.accountStatus}</Badge>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-ink-800/50">
                <span className="text-mist-400">Account Tier</span>
                <span className="font-medium text-mist-200">{profile.accountType}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-ink-800/50">
                <span className="text-mist-400">Assigned RBAC Role</span>
                <span className="font-medium text-brand-300 capitalize">{profile.assignedRole}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-ink-800/50">
                <span className="text-mist-400">Primary Organization</span>
                <span className="font-medium text-mist-200">{profile.organization}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-ink-800/50">
                <span className="text-mist-400">Active Workspace</span>
                <span className="font-medium text-mist-200">{profile.workspace}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-ink-800/50">
                <span className="text-mist-400">Email Verification</span>
                {profile.emailVerified ? (
                  <span className="text-emerald-400 flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Verified</span>
                ) : (
                  <span className="text-amber-400 flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" /> Pending</span>
                )}
              </div>

              <div className="flex items-center justify-between py-1 border-b border-ink-800/50">
                <span className="text-mist-400">Account Created</span>
                <span className="text-mist-300">{new Date(profile.createdAt).toLocaleDateString()}</span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-ink-800/50">
                <span className="text-mist-400">Last Profile Update</span>
                <span className="text-mist-300">{profile.updatedAt ? new Date(profile.updatedAt).toLocaleDateString() : 'Never'}</span>
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-mist-400">Last Active Session</span>
                <span className="text-mist-300">{profile.lastLoginAt ? new Date(profile.lastLoginAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Online now'}</span>
              </div>
            </div>
          </div>

          {/* Quick Security Status Callout */}
          <div className="panel border-brand-500/30 bg-brand-950/20 p-5 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-brand-300 uppercase tracking-wider flex items-center gap-1.5">
                <Key className="h-4 w-4" />
                Security Snapshot
              </span>
              <button
                onClick={() => router.push('/account/security')}
                className="text-xs text-brand-400 hover:text-brand-300 flex items-center gap-1"
              >
                Manage <ExternalLink className="h-3 w-3" />
              </button>
            </div>
            <p className="text-xs text-mist-300">
              Your account password and Two-Factor Authentication (TOTP) settings can be configured in the Security Center.
            </p>
          </div>
        </div>
      </div>

      {/* Email Change Modal */}
      {emailModalOpen && (
        <Modal open={emailModalOpen} onClose={() => setEmailModalOpen(false)} title="Change Account Email">
          <div className="space-y-4 p-4 text-xs">
            {emailStep === 'request' ? (
              <>
                <p className="text-mist-400">
                  Enter your new email address and confirm your current account password.
                </p>
                <div className="space-y-3">
                  <div>
                    <label className="text-mist-300 font-medium">New Email Address</label>
                    <input
                      type="email"
                      value={emailForm.newEmail}
                      onChange={(e) => setEmailForm({ ...emailForm, newEmail: e.target.value })}
                      className="field w-full mt-1"
                      placeholder="newemail@domain.com"
                    />
                  </div>
                  <div>
                    <label className="text-mist-300 font-medium">Current Password</label>
                    <input
                      type="password"
                      value={emailForm.currentPassword}
                      onChange={(e) => setEmailForm({ ...emailForm, currentPassword: e.target.value })}
                      className="field w-full mt-1"
                      placeholder="••••••••••••"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <button type="button" onClick={() => setEmailModalOpen(false)} className="btn-secondary">Cancel</button>
                  <button
                    type="button"
                    disabled={emailChangeMutation.isPending || !emailForm.newEmail || !emailForm.currentPassword}
                    onClick={() => emailChangeMutation.mutate()}
                    className="btn-primary"
                  >
                    {emailChangeMutation.isPending && <Spinner />}
                    Send Verification Token
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-mist-400">
                  A verification token was dispatched. Enter the token below to finalize your new email.
                </p>
                <div>
                  <label className="text-mist-300 font-medium">Verification Token</label>
                  <input
                    type="text"
                    value={emailForm.token}
                    onChange={(e) => setEmailForm({ ...emailForm, token: e.target.value })}
                    className="field w-full mt-1 font-mono text-center tracking-widest"
                    placeholder="Verification token"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-3">
                  <button type="button" onClick={() => setEmailStep('request')} className="btn-secondary">Back</button>
                  <button
                    type="button"
                    disabled={emailVerifyMutation.isPending || !emailForm.token}
                    onClick={() => emailVerifyMutation.mutate()}
                    className="btn-primary"
                  >
                    {emailVerifyMutation.isPending && <Spinner />}
                    Verify & Confirm
                  </button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}

      {/* Phone Number Modal */}
      {phoneModalOpen && (
        <Modal open={phoneModalOpen} onClose={() => setPhoneModalOpen(false)} title="Update Phone Number">
          <div className="space-y-4 p-4 text-xs">
            <p className="text-mist-400">Enter your direct mobile contact for urgent production alerts and SMS updates.</p>
            <div>
              <label className="text-mist-300 font-medium">Mobile Phone Number</label>
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+1 (555) 019-2834"
                className="field w-full mt-1"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button type="button" onClick={() => setPhoneModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                type="button"
                disabled={phoneMutation.isPending || !newPhone}
                onClick={() => phoneMutation.mutate()}
                className="btn-primary"
              >
                {phoneMutation.isPending && <Spinner />}
                Save Phone Number
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Account Deactivation Modal */}
      {deactivateModalOpen && (
        <Modal open={deactivateModalOpen} onClose={() => setDeactivateModalOpen(false)} title="Confirm Account Deactivation">
          <div className="space-y-4 p-4 text-xs">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-200">
              <p className="font-semibold flex items-center gap-1.5"><AlertTriangle className="h-4 w-4" /> Account Suspension Warning</p>
              <p className="mt-1">
                Deactivating your account will immediately terminate all active sessions across all devices. You can reactivate by contacting your organization workspace administrator.
              </p>
            </div>
            <div>
              <label className="text-mist-300 font-medium">Confirm with Current Password</label>
              <input
                type="password"
                value={deactivatePassword}
                onChange={(e) => setDeactivatePassword(e.target.value)}
                placeholder="••••••••••••"
                className="field w-full mt-1"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button type="button" onClick={() => setDeactivateModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                type="button"
                disabled={deactivateMutation.isPending || !deactivatePassword}
                onClick={() => deactivateMutation.mutate()}
                className="btn-secondary text-amber-400 border-amber-500/40 hover:bg-amber-500/20"
              >
                {deactivateMutation.isPending && <Spinner />}
                Confirm Deactivation
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Permanent Account Deletion Modal */}
      {deleteModalOpen && (
        <Modal open={deleteModalOpen} onClose={() => setDeleteModalOpen(false)} title="Delete Account Permanently">
          <div className="space-y-4 p-4 text-xs">
            <div className="rounded-xl border border-bad/30 bg-bad/10 p-3 text-red-200">
              <p className="font-semibold flex items-center gap-1.5"><AlertTriangle className="h-4 w-4 text-bad" /> Irreversible Data Destruction</p>
              <p className="mt-1">
                This action irreversibly revokes your personal access, signs you out of all devices, and schedules your profile data for permanent purging according to retention guidelines.
              </p>
            </div>
            <div>
              <label className="text-mist-300 font-medium">Confirm with Current Password</label>
              <input
                type="password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="••••••••••••"
                className="field w-full mt-1"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button type="button" onClick={() => setDeleteModalOpen(false)} className="btn-secondary">Cancel</button>
              <button
                type="button"
                disabled={deleteMutation.isPending || !deletePassword}
                onClick={() => deleteMutation.mutate()}
                className="btn-danger"
              >
                {deleteMutation.isPending && <Spinner />}
                Delete Account Forever
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
