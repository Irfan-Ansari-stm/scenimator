'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  Mail, 
  MessageSquare, 
  Building2, 
  Clock, 
  Send, 
  CheckCircle2, 
  Sparkles, 
  ShieldCheck,
  ArrowRight
} from 'lucide-react';
import { toast } from 'sonner';
import { PublicLayout } from '@/components/marketing/PublicLayout';
import { AppShell } from '@/components/AppShell';
import { Container } from '@/components/marketing/Container';
import { SectionHeading } from '@/components/marketing/SectionHeading';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/lib/auth';

export default function ContactPage() {
  const { user, ready } = useAuth();
  const isLoggedIn = Boolean(ready && user);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('support');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1').replace(/\/$/, '');
      const res = await fetch(`${apiUrl}/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, topic, message }),
      });
      if (!res.ok) {
        throw new Error('Failed to send message. Please try again or email support@animatepro.studio');
      }
      setSubmitted(true);
      toast.success('Your message has been sent to our studio team!');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit contact form');
    } finally {
      setSubmitting(false);
    }
  };

  const LayoutWrapper = isLoggedIn ? AppShell : PublicLayout;

  return (
    <LayoutWrapper>
      {/* Hero Header */}
      <section className="relative overflow-hidden pt-16 pb-12 md:pt-24 md:pb-16 border-b border-ink-800">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,rgba(110,86,255,0.14),transparent)]" />
        <Container className="relative z-10 text-center">
          <span className="inline-block font-display text-xs font-semibold uppercase tracking-wider text-brand-500 dark:text-brand-400 mb-3">
            Contact & Support
          </span>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-mist-100 dark:text-white max-w-3xl mx-auto">
            Get in Touch with the AnimatePro Team
          </h1>
          <p className="mt-4 text-sm sm:text-base text-mist-300 max-w-xl mx-auto leading-relaxed">
            Have questions about enterprise licensing, API automation, character rigging pipelines, or technical support? We are here to help.
          </p>
        </Container>
      </section>

      {/* Main Form & Details Section */}
      <section className="py-14 md:py-20">
        <Container>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start max-w-5xl mx-auto">
            {/* Left: Contact Channels info */}
            <div className="lg:col-span-5 space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold text-mist-100">Direct Studio Channels</h2>
                <p className="mt-1 text-xs text-mist-400 leading-relaxed">
                  Connect with the right engineering or creative specialist for your team.
                </p>
              </div>

              <div className="space-y-4">
                <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-mist-100">
                    <Mail className="h-4 w-4 text-brand-400" />
                    <span>Technical Support</span>
                  </div>
                  <p className="text-xs text-mist-400">
                    Troubleshooting editor bugs, canvas performance, or export failures.
                  </p>
                  <span className="font-mono text-[11px] text-brand-500 dark:text-brand-300 block pt-1">
                    support@animatepro.studio
                  </span>
                </div>

                <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-mist-100">
                    <Building2 className="h-4 w-4 text-amber-500" />
                    <span>Enterprise & Custom Licensing</span>
                  </div>
                  <p className="text-xs text-mist-400">
                    SAML SSO setup, custom seat allocations, and dedicated rendering servers.
                  </p>
                  <span className="font-mono text-[11px] text-amber-600 dark:text-amber-300 block pt-1">
                    sales@animatepro.studio
                  </span>
                </div>

                <div className="rounded-xl border border-ink-800 bg-ink-900/60 p-4 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-mist-100">
                    <Clock className="h-4 w-4 text-ok" />
                    <span>Response Commitment</span>
                  </div>
                  <p className="text-xs text-mist-400">
                    Studio support responds within 2 hours during active business hours (Mon – Fri, 9am – 6pm EST).
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-ink-800 bg-ink-950 flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 text-brand-400 shrink-0" />
                <div className="text-xs text-mist-400">
                  <span>Looking for documentation? </span>
                  <Link href="/docs" className="text-brand-300 hover:underline font-medium">
                    Browse Developer Docs & Guides
                  </Link>
                </div>
              </div>
            </div>

            {/* Right: Contact Form */}
            <div className="lg:col-span-7">
              <div className="panel p-6 sm:p-8">
                {submitted ? (
                  <div className="py-12 text-center space-y-4 animate-in fade-in-50">
                    <div className="w-14 h-14 rounded-full bg-ok/15 text-ok mx-auto flex items-center justify-center border border-ok/30">
                      <CheckCircle2 className="h-8 w-8" />
                    </div>
                    <h3 className="font-display text-2xl font-bold text-mist-100">Message Received!</h3>
                    <p className="text-xs text-mist-400 max-w-sm mx-auto leading-relaxed">
                      Thank you for reaching out, <strong className="text-mist-100">{name}</strong>. A member of our studio team will follow up at <strong className="text-mist-100">{email}</strong> shortly.
                    </p>
                    <div className="pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitted(false);
                          setMessage('');
                        }}
                        className="btn-ghost !px-5 !py-2 text-xs border border-ink-700"
                      >
                        Send Another Message
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                    <div>
                      <h3 className="font-display text-lg font-bold text-mist-100">Send Us a Direct Note</h3>
                      <p className="text-mist-400 text-xs mt-0.5">
                        Fill in your details below and our team will get right back to you.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      <div className="space-y-1.5">
                        <label className="font-semibold text-mist-300">Your Full Name</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Maya Lin"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="w-full rounded-xl border border-ink-700 bg-ink-950 px-3.5 py-2.5 text-xs text-mist-100 placeholder-mist-600 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="font-semibold text-mist-300">Email Address</label>
                        <input
                          type="email"
                          required
                          placeholder="name@company.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full rounded-xl border border-ink-700 bg-ink-950 px-3.5 py-2.5 text-xs text-mist-100 placeholder-mist-600 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-mist-300">Topic of Inquiry</label>
                      <select
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        className="w-full rounded-xl border border-ink-700 bg-ink-950 px-3.5 py-2.5 text-xs text-mist-100 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                      >
                        <option value="support">Technical Support & Studio Bugs</option>
                        <option value="enterprise">Enterprise Sales & Custom Quotas</option>
                        <option value="feature">Feature Request & Suggestions</option>
                        <option value="billing">Billing & Subscription Inquiry</option>
                        <option value="api">API Automation & Webhooks</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-semibold text-mist-300">Your Message</label>
                      <textarea
                        required
                        rows={5}
                        placeholder="Describe your workflow questions or requirements in detail..."
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        className="w-full rounded-xl border border-ink-700 bg-ink-950 p-3.5 text-xs text-mist-100 placeholder-mist-600 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                      />
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="btn-primary w-full justify-center !py-3 text-xs font-semibold flex items-center gap-2 shadow-lg shadow-brand-500/20"
                      >
                        {submitting ? (
                          <>
                            <Spinner />
                            <span>Sending message...</span>
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            <span>Send Message</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </Container>
      </section>
    </LayoutWrapper>
  );
}

