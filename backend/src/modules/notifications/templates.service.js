/**
 * Notification Template Service for AnimatePro
 * Fetches templates from database and renders text/HTML using variable interpolation.
 */
const { serviceQuery } = require('../../db/context');
const logger = require('../../config/logger');

const FALLBACK_TEMPLATES = {
  render_completed: {
    subject: 'Your video render "{{title}}" is complete!',
    in_app: 'Render completed: {{title}}. High-definition export is ready to download.',
    email_html: '<div style="font-family:sans-serif;color:#1e1e2d;"><h2>Render Ready!</h2><p>Your render <strong>{{title}}</strong> completed successfully in {{duration}}s.</p><p><a href="{{action_url}}" style="background:#7c3aed;color:#fff;padding:10px 20px;text-decoration:none;border-radius:6px;">Download Render</a></p></div>',
    email_text: 'Your render {{title}} completed successfully. Access it here: {{action_url}}',
  },
  render_failed: {
    subject: 'Render alert: Failed to render "{{title}}"',
    in_app: 'Render failed for "{{title}}": {{error_reason}}',
    email_html: '<div style="font-family:sans-serif;color:#1e1e2d;"><h2 style="color:#ef4444;">Render Failed</h2><p>Your render job <strong>{{title}}</strong> encountered an issue: {{error_reason}}</p><p><a href="{{action_url}}">View Error Details</a></p></div>',
    email_text: 'Render failed for {{title}}: {{error_reason}}. Details: {{action_url}}',
  },
  ai_generation_ready: {
    subject: 'Your AI Animation "{{title}}" is ready',
    in_app: 'AI generation finished: Character keyframes have been baked into timeline.',
    email_html: '<div style="font-family:sans-serif;color:#1e1e2d;"><h2>AI Animation Ready</h2><p>Creative AI finished generating motion clips for <strong>{{title}}</strong>.</p><a href="{{action_url}}" style="background:#7c3aed;color:#fff;padding:10px 20px;border-radius:6px;">Open in Studio</a></div>',
    email_text: 'AI animation ready for {{title}}: {{action_url}}',
  },
  security_alert: {
    subject: 'AnimatePro Security Alert: {{title}}',
    in_app: 'Security warning: {{description}}',
    email_html: '<div style="font-family:sans-serif;color:#1e1e2d;"><h2 style="color:#dc2626;">Security Notification</h2><p>{{description}}</p><a href="{{action_url}}">Review Security Settings</a></div>',
    email_text: 'Security alert: {{description}} ({{action_url}})',
  },
  invoice_generated: {
    subject: 'New AnimatePro Invoice: #{{invoice_number}}',
    in_app: 'A new invoice of {{amount}} has been generated for your workspace.',
    email_html: '<div style="font-family:sans-serif;color:#1e1e2d;"><h2>Invoice Generated</h2><p>Invoice #{{invoice_number}} for {{amount}} has been billed.</p><a href="{{action_url}}">View Invoice Receipt</a></div>',
    email_text: 'New invoice #{{invoice_number}} of {{amount}} is ready. View: {{action_url}}',
  },
  project_shared: {
    subject: '{{actor_name}} shared project "{{title}}" with you',
    in_app: '{{actor_name}} granted you access to "{{title}}".',
    email_html: '<div style="font-family:sans-serif;color:#1e1e2d;"><h2>Project Shared</h2><p>{{actor_name}} invited you to collaborate on <strong>{{title}}</strong>.</p><a href="{{action_url}}" style="background:#7c3aed;color:#fff;padding:10px 20px;border-radius:6px;">Open Project</a></div>',
    email_text: '{{actor_name}} invited you to collaborate on {{title}}: {{action_url}}',
  },
  general: {
    subject: 'AnimatePro: {{title}}',
    in_app: '{{title}}: {{description}}',
    email_html: '<div style="font-family:sans-serif;color:#1e1e2d;"><h2>{{title}}</h2><p>{{description}}</p><a href="{{action_url}}">View in AnimatePro</a></div>',
    email_text: '{{title}} - {{description}} ({{action_url}})',
  },
};

function interpolate(templateString, variables = {}) {
  if (!templateString) return '';
  return templateString.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    return variables[key] !== undefined && variables[key] !== null ? String(variables[key]) : '';
  });
}

async function getTemplate(slug) {
  try {
    const { rows } = await serviceQuery(
      `SELECT * FROM app.notification_templates WHERE slug = $1 AND is_active = true`,
      [slug]
    );
    if (rows.length > 0) {
      return {
        subject: rows[0].subject_template,
        in_app: rows[0].in_app_template,
        email_html: rows[0].email_html_template,
        email_text: rows[0].email_text_template,
      };
    }
  } catch (err) {
    logger.warn(`Could not load template ${slug} from DB: ${err.message}`);
  }
  return FALLBACK_TEMPLATES[slug] || FALLBACK_TEMPLATES.general;
}

async function renderTemplate(slug, variables = {}) {
  const template = await getTemplate(slug);
  return {
    subject: interpolate(template.subject, variables),
    in_app: interpolate(template.in_app, variables),
    email_html: interpolate(template.email_html, variables),
    email_text: interpolate(template.email_text, variables),
  };
}

module.exports = {
  renderTemplate,
  getTemplate,
  interpolate,
};
