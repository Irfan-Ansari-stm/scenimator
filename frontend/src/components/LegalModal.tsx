'use client';

import { X, ShieldCheck, FileText } from 'lucide-react';
import { Modal } from '@/components/ui';

interface LegalModalProps {
  type: 'privacy' | 'terms' | null;
  onClose: () => void;
}

export function LegalModal({ type, onClose }: LegalModalProps) {
  if (!type) return null;

  const isPrivacy = type === 'privacy';

  return (
    <Modal
      open={Boolean(type)}
      onClose={onClose}
      title={isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
      footer={
        <button type="button" className="btn-primary !px-5" onClick={onClose}>
          Understood & Close
        </button>
      }
    >
      <div className="space-y-4 text-xs text-mist-300 leading-relaxed max-h-[60vh] overflow-y-auto pr-2">
        {isPrivacy ? (
          <>
            <div className="flex items-center gap-2 rounded-lg bg-ink-800 p-3 text-mist-100 border border-ink-700">
              <ShieldCheck className="h-5 w-5 text-brand-400 shrink-0" />
              <p className="font-medium text-xs">
                Your animation projects, assets, and credentials are protected with enterprise encryption and tenant isolation.
              </p>
            </div>

            <section className="space-y-1.5">
              <h4 className="font-semibold text-mist-100 text-sm">1. Information We Collect</h4>
              <p>
                We collect your email address, display name, and authentication tokens required to administer your account and workspace memberships. Uploaded assets and project keyframe files are stored strictly within your workspace boundary.
              </p>
            </section>

            <section className="space-y-1.5">
              <h4 className="font-semibold text-mist-100 text-sm">2. Data Isolation & Row-Level Security</h4>
              <p>
                AnimatePro enforces PostgreSQL Row-Level Security (RLS) on all application tables. Your projects, scenes, tracks, and assets are partitioned by organization ID and cannot be accessed by unauthorized tenants.
              </p>
            </section>

            <section className="space-y-1.5">
              <h4 className="font-semibold text-mist-100 text-sm">3. Authentication & Passwords</h4>
              <p>
                Passwords are never stored in plaintext; they are hashed using Argon2/bcrypt algorithms. Access and refresh tokens are signed with standard cryptographic keys and refreshed through single-flight secure rotation.
              </p>
            </section>

            <section className="space-y-1.5">
              <h4 className="font-semibold text-mist-100 text-sm">4. Account Deletion</h4>
              <p>
                You may request account deactivation or delete your projects at any time from the Account Settings panel. Deleted records are immediately removed or soft-deleted according to workspace audit policies.
              </p>
            </section>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 rounded-lg bg-ink-800 p-3 text-mist-100 border border-ink-700">
              <FileText className="h-5 w-5 text-key-400 shrink-0" />
              <p className="font-medium text-xs">
                Terms governing usage of the AnimatePro 2D Animation platform, workspace subscriptions, and exports.
              </p>
            </div>

            <section className="space-y-1.5">
              <h4 className="font-semibold text-mist-100 text-sm">1. Ownership of Animation Content</h4>
              <p>
                You retain full and complete ownership of all animations, rigged characters, illustrations, keyframes, and rendered video files produced within AnimatePro. We claim no intellectual property rights over your exported files.
              </p>
            </section>

            <section className="space-y-1.5">
              <h4 className="font-semibold text-mist-100 text-sm">2. Workspace Quotas & Usage</h4>
              <p>
                Usage of generative AI features, video export minutes, and cloud storage is metered on a monthly cycle based on your active subscription plan (Starter, Pro, Studio, or Enterprise). Quotas reset at the start of each billing period.
              </p>
            </section>

            <section className="space-y-1.5">
              <h4 className="font-semibold text-mist-100 text-sm">3. Permitted Platform Use</h4>
              <p>
                You agree not to use the animation platform to distribute malicious software, bypass security controls, reverse-engineer API endpoints, or conduct automated denial-of-service activities against the infrastructure.
              </p>
            </section>

            <section className="space-y-1.5">
              <h4 className="font-semibold text-mist-100 text-sm">4. Service Availability</h4>
              <p>
                AnimatePro is provided with high-availability cloud architecture. Platform maintenance windows and status updates are communicated transparently via the application interface.
              </p>
            </section>
          </>
        )}
      </div>
    </Modal>
  );
}

