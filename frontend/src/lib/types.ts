// Row shapes returned by the backend (raw Postgres rows => snake_case), except auth responses (camelCase).
export type Role = 'viewer' | 'editor' | 'admin' | 'owner';
export interface RbacPermission { id: string; name: string; slug: string; resource: string; action: string; description: string | null; created_at: string; }
export interface RbacRole { id: string; name: string; slug: string; description: string | null; is_system: boolean; is_active: boolean; user_count?: number; permission_count?: number; created_at: string; updated_at?: string; permissions?: RbacPermission[]; }
export interface SystemSetting { id: string; key: string; value: any; category: string; description: string | null; updated_at: string; }
export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  createdAt: string;
  isActive?: boolean;
  isPlatformAdmin?: boolean;
  isSuperAdmin?: boolean;
  roles?: string[];
  roleObjects?: RbacRole[];
  permissions?: string[];
  memberships?: { orgId: string; orgName: string; role: Role }[];
}
export interface Org { 
  id: string; 
  name: string; 
  slug: string; 
  brand_color?: string | null; 
  logo_url?: string | null; 
  data_residency?: string; 
  role?: Role; 
  status?: 'active' | 'suspended' | 'archived';
  description?: string | null;
  workspace_count?: number;
  member_count?: number;
  department_count?: number;
  team_count?: number;
  project_count?: number;
  created_at: string;
}

export interface Workspace {
  id: string;
  org_id: string;
  name: string;
  slug: string;
  description?: string | null;
  brand_color: string;
  owner_id?: string | null;
  owner_name?: string | null;
  owner_email?: string | null;
  is_default: boolean;
  status: 'active' | 'archived';
  member_count?: number;
  project_count?: number;
  created_at: string;
  updated_at?: string;
}

export interface WorkspaceMember {
  id: string;
  workspace_id: string;
  user_id: string;
  role: 'owner' | 'admin' | 'manager' | 'editor' | 'contributor' | 'viewer';
  status: 'active' | 'suspended';
  email: string;
  display_name: string;
  avatar_url?: string | null;
  created_at: string;
}

export interface Department {
  id: string;
  org_id: string;
  name: string;
  description?: string | null;
  manager_id?: string | null;
  manager_name?: string | null;
  manager_email?: string | null;
  team_count?: number;
  member_count?: number;
  created_at: string;
}

export interface Team {
  id: string;
  org_id: string;
  department_id?: string | null;
  department_name?: string | null;
  name: string;
  description?: string | null;
  leader_id?: string | null;
  leader_name?: string | null;
  leader_email?: string | null;
  member_count?: number;
  created_at: string;
}

export interface TeamMember {
  id: string;
  team_id: string;
  user_id: string;
  role: 'lead' | 'member';
  email: string;
  display_name: string;
  avatar_url?: string | null;
  created_at: string;
}

export interface OrgInvitation {
  id: string;
  email: string;
  role: string;
  status: 'pending' | 'accepted' | 'rejected' | 'revoked' | 'expired';
  workspace_name?: string | null;
  invited_by_name?: string | null;
  expires_at: string;
  created_at: string;
  inviteToken?: string;
}

export interface SsoConnection {
  id: string;
  org_id: string;
  name: string;
  provider: 'saml' | 'oidc' | 'okta' | 'azure_ad' | 'google_workspace';
  domain: string;
  is_enforced: boolean;
  isEnforced?: boolean;
  idp_entity_id?: string | null;
  idpEntityId?: string | null;
  idp_sso_url?: string | null;
  idpSsoUrl?: string | null;
  idp_slo_url?: string | null;
  idpSloUrl?: string | null;
  x509_cert?: string | null;
  x509Cert?: string | null;
  sp_entity_id?: string | null;
  spEntityId?: string | null;
  sp_acs_url?: string | null;
  spAcsUrl?: string | null;
  name_id_format?: string | null;
  nameIdFormat?: string | null;
  client_id?: string | null;
  clientId?: string | null;
  issuer_url?: string | null;
  issuerUrl?: string | null;
  default_role?: string;
  defaultRole?: string;
  created_at: string;
  updated_at?: string;
}

export interface SsoLoginEvent {
  id: string;
  org_id: string;
  email: string;
  status: 'success' | 'failure';
  connection_name?: string | null;
  ip_address?: string | null;
  error_message?: string | null;
  created_at: string;
}

export interface ScimConfig {
  id: string;
  org_id: string;
  is_enabled: boolean;
  sync_frequency: string;
  default_role: string;
  status: string;
  activeTokens: number;
  scimBaseUrl: string;
  last_sync_at?: string | null;
  created_at: string;
}

export interface ScimLog {
  id: string;
  org_id: string;
  operation: string;
  resource_type: string;
  resource_id?: string | null;
  status: 'success' | 'failed';
  details: Record<string, any>;
  error_message?: string | null;
  created_at: string;
}

export interface TenantIsolationReport {
  tenant: {
    id: string;
    name: string;
    slug: string;
    data_residency: string;
    status: string;
    created_at: string;
  };
  isolation: {
    strategy: string;
    rlsEnforced: boolean;
    tenantContextActive: boolean;
    isolationMetrics: {
      workspaces: number;
      projects: number;
      assets: number;
      aiGenerations: number;
      renderJobs: number;
    };
    storageNamespace: string;
    renderNamespace: string;
    aiCreditsNamespace: string;
    verificationStatus: string;
  };
}

export interface OrgStats {
  metrics: {
    total_orgs: number;
    active_orgs: number;
    suspended_orgs: number;
    total_workspaces: number;
    active_workspaces: number;
    total_members: number;
    admin_members: number;
    total_departments: number;
    total_teams: number;
    pending_invitations: number;
    total_projects: number;
  };
  recentActivity: Array<{
    id: string;
    action: string;
    actor_id?: string | null;
    target_type?: string | null;
    target_id?: string | null;
    details?: any;
    created_at: string;
  }>;
}

// ============================================================================
// Complete User Management Interfaces
// ============================================================================

export type AccountStatus = 'active' | 'inactive' | 'suspended' | 'pending_verification' | 'pending_invitation' | 'deactivated';

export interface UserStats {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  suspendedUsers: number;
  verifiedUsers: number;
  unverifiedUsers: number;
  administrators: number;
  recentlyRegistered: number;
  pendingInvitations: number;
}

export interface UserDirectoryItem {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  status: AccountStatus;
  isActive: boolean;
  isPlatformAdmin: boolean;
  emailVerified: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  roles: Array<{ id: string; name: string; slug: string; is_system?: boolean }>;
  organizations: Array<{ id: string; name: string; role: string }>;
  workspaces: Array<{ id: string; name: string; role: string }>;
  teams: Array<{ id: string; name: string; role: string; departmentName?: string }>;
  activeSessionsCount: number;
}

export interface UserDetails extends UserDirectoryItem {
  mfaEnabled: boolean;
  mfaEnrolledAt?: string | null;
  failedLoginCount: number;
  mustChangePassword: boolean;
  passwordUpdatedAt?: string;
  permissions: Array<{ id: string; name: string; slug: string; resource: string; action: string; description?: string }>;
  activeSuspension?: {
    id: string;
    reason: string;
    admin_notes?: string;
    suspended_by_name?: string;
    expires_at?: string | null;
    created_at: string;
  } | null;
  recentSessions: Array<{
    id: string;
    user_agent?: string;
    ip_address?: string;
    device?: string;
    browser?: string;
    os?: string;
    createdAt: string;
    last_used_at?: string;
    expires_at: string;
    revoked_at?: string | null;
    isActive: boolean;
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    target_type?: string;
    target_id?: string;
    details?: any;
    created_at: string;
  }>;
}

export interface SessionStats {
  totalActive: number;
  uniqueActiveUsers: number;
  recentlyCreated: number;
  expiringSoon: number;
  revokedSessions: number;
}

export interface UserSessionItem {
  id: string;
  safeSessionRef: string;
  userId: string;
  userEmail: string;
  userName: string;
  userAvatar?: string | null;
  userStatus: string;
  deviceType: string;
  browser: string;
  os: string;
  ipAddress: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  revokedAt?: string | null;
  status: 'active' | 'revoked' | 'expired';
  isActive: boolean;
}

export interface InvitationStats {
  totalInvitations: number;
  pendingInvitations: number;
  acceptedInvitations: number;
  expiredInvitations: number;
  revokedInvitations: number;
}

export interface UserInvitationItem {
  id: string;
  email: string;
  role: string;
  status: 'pending' | 'accepted' | 'expired' | 'revoked';
  orgId?: string;
  organizationName?: string;
  workspaceId?: string;
  workspaceName?: string;
  departmentName?: string;
  teamName?: string;
  invitedByName?: string;
  invitedByEmail?: string;
  welcomeMessage?: string;
  expiresAt: string;
  createdAt: string;
}

export interface SuspendedStats {
  total_suspended: number;
  recent_30d: number;
  temporary_suspensions: number;
  permanent_suspensions: number;
}

export interface SuspendedUserItem {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
  status: string;
  createdAt: string;
  lastLoginAt?: string | null;
  roles: Array<{ name: string; slug: string }>;
  suspension?: {
    id: string;
    reason: string;
    adminNotes?: string;
    suspendedByName: string;
    suspendedAt: string;
    expiresAt?: string | null;
    isPermanent: boolean;
  } | null;
}

export interface SecurityResetStats {
  totalResetRequests: number;
  pendingResets: number;
  completedResets: number;
  expiredResetTokens: number;
  revokedResetTokens: number;
  mfaEnrolledUsers: number;
  recentPasswordChanges: number;
}

export interface PasswordResetRequestItem {
  id: string;
  userId: string;
  userName?: string;
  email: string;
  requestedByName: string;
  status: 'pending' | 'completed' | 'expired' | 'revoked';
  expiresAt: string;
  completedAt?: string | null;
  createdAt: string;
  ipAddress: string;
}

export interface Member { 
  id: string; 
  role: Role; 
  joined_at: string | null; 
  invited_at: string | null; 
  user_id: string; 
  email: string; 
  display_name: string; 
  avatar_url: string | null;
  teams?: string[] | null;
  managed_department?: string | null;
}
export interface Plan { id: string; key: 'starter' | 'pro' | 'studio' | 'enterprise'; display_name: string; monthly_price_cents: number | null; currency: string; ai_generation_limit: number | null; export_minutes_limit: number | null; storage_limit_mb: number | null; seat_limit: number | null }
export interface Subscription { id: string; org_id: string; plan_key: Plan['key']; plan_name: string; status: string; current_period_start: string; current_period_end: string; monthly_price_cents: number | null; ai_generation_limit: number | null; export_minutes_limit: number | null; storage_limit_mb: number | null; seat_limit: number | null; cancel_at_period_end: boolean }
export interface Usage { org_id: string; plan_key?: string; current_period_start: string; current_period_end: string; ai_generations_used: number; ai_generation_limit: number | null; export_minutes_used: number; export_minutes_limit: number | null; storage_mb_used: number; storage_limit_mb: number | null; [k: string]: unknown }
export interface Invoice { id: string; amount_due_cents: number; currency: string; status: string; period_start: string; period_end: string; issued_at: string; paid_at: string | null }
export interface Project { id: string; org_id: string; owner_id: string; name: string; canvas_width: number; canvas_height: number; frame_rate: number; duration_ms: number; background_color: string; thumbnail_url: string | null; is_template: boolean; is_archived: boolean; last_opened_at: string | null; created_at: string; updated_at: string }
export interface Template { id: string; name: string; canvas_width: number; canvas_height: number; thumbnail_url: string | null; category: string; description: string | null; usage_count: number }

export interface TemplateItem {
  id: string;
  name: string;
  category: string;
  description: string | null;
  canvas_width: number;
  canvas_height: number;
  frame_rate?: number;
  duration_ms: number;
  background_color?: string;
  thumbnail_url: string | null;
  usage_count: number;
  is_featured?: boolean;
  published_at?: string;
  created_at?: string;
  scene_count?: number;
  object_count?: number;
}

export interface TemplatePreviewData {
  template: TemplateItem;
  scenes: Scene[];
  objects: Obj[];
}

export interface TemplateAdminItem extends TemplateItem {
  is_public: boolean;
  creator_email?: string;
}
export interface Version { id: string; project_id: string; label: string | null; created_by: string; created_at: string }
export interface Scene {
  id: string;
  project_id: string;
  name: string;
  position: number;
  duration_ms: number;
  transition_type?: string;
  transition_duration_ms?: number;
  background_color?: string;
}
export type ObjectType = 'shape' | 'image' | 'text' | 'character_part' | 'camera' | 'audio' | 'group';
export interface Obj {
  id: string; scene_id: string; parent_object_id: string | null; asset_id: string | null; object_type: ObjectType; name: string | null;
  z_index: number; is_visible: boolean; is_locked: boolean; position_x: number; position_y: number; width: number; height: number;
  rotation_deg: number; scale_x: number; scale_y: number; opacity: number; fill_color: string | null; stroke_color: string | null; stroke_width: number;
  color_tag?: string;
  properties: Record<string, any>;
}
export type CanvasObject = Obj;
export type TrackProp =
  | 'position_x' | 'position_y' | 'scale_x' | 'scale_y' | 'rotation_deg' | 'opacity' | 'width' | 'height'
  | 'fill_color' | 'stroke_color' | 'stroke_width'
  | 'effect_blur' | 'effect_glow' | 'effect_brightness' | 'effect_contrast' | 'effect_saturation' | 'effect_hue' | 'effect_shadow'
  | 'effect_filter_intensity' | 'effect_grade_intensity' | 'effect_outline'
  | 'camera_zoom' | 'camera_x' | 'camera_y' | 'camera_rot' | 'audio_volume';
export interface Track { id: string; object_id: string; property: TrackProp; loop_mode: 'none' | 'loop' | 'ping_pong'; playback_speed: number; source: 'manual' | 'ai_generated'; ai_generation_id: string | null }
export type Easing = 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out' | 'bounce' | 'elastic' | 'hold' | 'step' | 'custom';
export interface Keyframe { id: string; track_id: string; time_ms: number; value_numeric: number | null; value_extra: Record<string, any> | null; easing: Easing; custom_easing_curve: number[] | null }
export type EffectType =
  | 'filter' | 'color_grade' | 'adjust'
  | 'shadow' | 'glow' | 'outer_glow' | 'inner_shadow'
  | 'outline' | 'stroke' | 'pixelate' | 'noise'
  | 'vignette' | 'duotone' | 'background_blur'
  | 'blur' | 'motion_blur' | 'bloom'
  | 'transition' | 'compositing';
export interface Effect { id: string; object_id: string | null; scene_id: string | null; effect_type: EffectType; is_enabled: boolean; params: Record<string, any> }
export interface EffectPreset {
  id: string;
  preset_type: 'filter' | 'color_grade' | 'visual';
  name: string;
  slug: string;
  category: string;
  thumbnail_svg: string | null;
  css_filter: string;
  default_params: Record<string, any>;
  description: string | null;
  sort_order: number;
}
export interface Asset { 
  id: string; 
  org_id: string | null; 
  source: string; 
  provider?: string;
  category: string; 
  name: string; 
  tags: string[]; 
  storage_key: string; 
  thumbnail_url: string | null; 
  preview_url?: string | null;
  download_url?: string | null;
  mime_type: string; 
  file_size_bytes: number; 
  width: number | null; 
  height: number | null; 
  duration_ms?: number | null;
  is_rigged: boolean; 
  rig_definition: { name: string; parent: string | null }[] | null; 
  author_name?: string;
  author_url?: string | null;
  license?: string;
  attribution?: string | null;
  is_featured?: boolean;
  usage_count?: number;
  created_at: string; 
}

export interface CreativeAsset {
  id: string;
  provider: string;
  providerAssetId?: string;
  name: string;
  description?: string | null;
  category: string;
  subcategory?: string | null;
  assetType?: string;
  fileFormat?: string | null;
  thumbnailUrl?: string | null;
  previewUrl?: string | null;
  downloadUrl?: string | null;
  svgData?: string | null;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
  mimeType?: string;
  tags?: string[];
  searchKeywords?: string[];
  isRigged?: boolean;
  rigDefinition?: { name: string; parent: string | null; x?: number; y?: number; w?: number; h?: number; pivot?: number[] }[] | null;
  layerHierarchy?: { id: string; name: string; zIndex?: number; pivot?: number[] }[] | null;
  animationMetadata?: Record<string, any> | null;
  isAnimationReady?: boolean;
  isPublished?: boolean;
  tracks?: Array<{ property: string; keyframes: Array<{ timeMs: number; valueNumeric: number; easing?: string }> }>;
  supportedTransformations?: string[];
  compatibilityInfo?: Record<string, any>;
  authorName?: string;
  folder_id?: string | null;
  folderId?: string | null;
  authorUrl?: string | null;
  license?: string;
  attribution?: string | null;
  isFeatured?: boolean;
  usageCount?: number;
}

export interface AssetSearchResult {
  items: CreativeAsset[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  provider: string;
}

export interface AssetProviderItem {
  key: string;
  name: string;
  description?: string;
  is_enabled: boolean;
  supported_types: string[];
  attribution_text?: string;
  website_url?: string;
  has_api_key?: boolean;
}

export interface AssetStats {
  totalAssets: number;
  images: number;
  videos: number;
  audio: number;
  svgs: number;
  characters: number;
  backgrounds: number;
  props: number;
  lottie: number;
  storageBytes: number;
  recentUploads: Array<{
    id: string;
    name: string;
    category: string;
    subcategory?: string;
    mime_type: string;
    file_size_bytes: number;
    thumbnail_url?: string;
    preview_url?: string;
    is_rigged?: boolean;
    created_at: string;
  }>;
  mostUsed: Array<{
    id: string;
    name: string;
    category: string;
    subcategory?: string;
    mime_type: string;
    file_size_bytes: number;
    thumbnail_url?: string;
    preview_url?: string;
    is_rigged?: boolean;
    usage_count: number;
  }>;
  categoriesBreakdown: Array<{
    category: string;
    count: number;
    storage_bytes: number;
  }>;
}

export interface AssetFolder {
  id: string;
  org_id: string | null;
  user_id: string | null;
  name: string;
  color: string;
  parent_id: string | null;
  asset_count?: number;
  created_at: string;
  updated_at: string;
}

export interface MediaUploadItem {
  id: string;
  org_id: string | null;
  user_id: string | null;
  asset_id: string | null;
  filename: string;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  storage_key: string;
  category: string;
  status: 'queued' | 'uploading' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  error_message?: string | null;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface StockProviderTestResult {
  success: boolean;
  provider: string;
  status: 'connected' | 'degraded' | 'error';
  message: string;
  latencyMs?: number;
  supportedTypes?: string[];
  timestamp: string;
}
export interface AiRequest { id: string; project_id: string; object_id: string | null; prompt: string; animation_type: string | null; motion_style: string | null; motion_intensity: number | null; duration_ms: number | null; status: 'queued' | 'processing' | 'succeeded' | 'failed' | 'cancelled'; result_payload: any; error_message: string | null; tokens_used: number | null; requested_at: string; completed_at: string | null }

export interface AiPreset {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string | null;
  animation_type: string;
  property: string;
  easing: string;
  duration_ms: number;
  intensity: number;
  keyframes_payload: Array<{ timeMs: number; value: number }>;
  is_system: boolean;
  usage_count: number;
  created_at: string;
  author_name?: string | null;
}

export interface AiProvider {
  id: string;
  key: string;
  name: string;
  provider_type: string;
  base_url: string;
  is_enabled: boolean;
  is_default: boolean;
  priority: number;
  timeout_ms: number;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface AiModel {
  id: string;
  provider_key: string;
  provider_name?: string;
  provider_status?: string;
  key: string;
  name: string;
  capabilities: string[];
  max_duration_sec: number;
  credit_cost: number;
  is_enabled: boolean;
  description: string | null;
  created_at: string;
}

export interface AiGuardrails {
  id?: string;
  org_id?: string | null;
  max_prompt_length: number;
  rate_limit_per_hour: number;
  daily_org_limit: number;
  blocked_keywords: string[];
  content_filter_level: 'standard' | 'strict' | 'enterprise';
  is_enabled: boolean;
  updated_at?: string;
}

export interface AiCreditSummary {
  balance: number;
  allowance: number;
  usedThisCycle: number;
  planName: string;
  billingCycleReset: string;
  modelBreakdown: Array<{ category: string; count: number; total_tokens: number }>;
}

export interface AiCreditTransaction {
  id: string;
  org_id: string;
  user_id: string | null;
  user_name?: string | null;
  user_email?: string | null;
  transaction_type: 'allocation' | 'deduction' | 'refund' | 'adjustment';
  amount: number;
  balance_after: number;
  reference_type: string | null;
  reference_id?: string | null;
  description: string | null;
  created_at: string;
}

export interface AiJobItem extends AiRequest {
  project_title?: string;
  requester_name?: string;
  requester_email?: string;
  object_name?: string;
  object_type?: string;
}

export interface AiQueueResponse {
  jobs: AiJobItem[];
  summary: {
    total_jobs: number | string;
    in_progress: number | string;
    succeeded: number | string;
    failed: number | string;
    total_tokens: number | string;
  };
}
export interface ExportJob { id: string; project_id: string; format: string; resolution_width: number | null; resolution_height: number | null; quality: string; status: string; progress_pct: number; output_url: string | null; output_file_size_bytes: number | null; error_message: string | null; requested_at: string; completed_at: string | null }
export interface Comment { id: string; project_id: string; object_id: string | null; time_ms: number | null; author_id: string; author_name: string; body: string; resolved_at: string | null; created_at: string }
export interface Notification { id: string; notification_type: string; payload: Record<string, any>; read_at: string | null; created_at: string }
export interface NotifPref { notificationType: string; isEnabled: boolean }
export interface Sso { id: string; provider: string; domain: string; is_enforced: boolean; is_active?: boolean; created_at: string }
export interface ApiKey { id: string; name: string; key_prefix: string; scopes: string[]; last_used_at: string | null; created_at: string; revoked_at: string | null; key?: string }
export interface ScimToken { id: string; is_active: boolean; created_at: string; last_used_at: string | null; revoked_at: string | null; token?: string }
export interface Webhook { id: string; url: string; event_types: string[]; is_active: boolean; created_at: string; signing_secret?: string; secret?: string }
export interface WebhookDelivery { id: string; event_type: string; status: string; response_status: number | null; attempt_count?: number; created_at: string; [k: string]: unknown }
export interface Flag { id: string; key: string; description: string | null; environment: 'development' | 'staging' | 'production'; is_enabled: boolean; rollout_percentage: number }
export interface Moderation { id: string; target_type: string; target_id: string; reason: string; status: string; created_at: string; review_notes: string | null }
export interface AuditLog { id: string; action: string; org_id: string | null; actor_user_id: string | null; target_type: string | null; target_id: string | null; created_at: string; metadata: any }

export interface DashboardPage {
  id: string;
  label: string;
  href: string;
}

export interface DashboardSection {
  key: string;
  label: string;
  icon: string;
  isEnabled: boolean;
  pages: DashboardPage[];
  allPages?: DashboardPage[];
  allowedPages?: string[];
}

export interface DashboardConfigResponse {
  isSuperAdmin: boolean;
  roles: string[];
  canManageDashboard: boolean;
  sections: DashboardSection[];
  allSections: DashboardSection[];
}

export interface SystemHealthData {
  status: string;
  timestamp: string;
  uptimeSeconds: number;
  nodeVersion: string;
  memory: {
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
  };
  database: {
    status: string;
    activeConnections: number;
    sizeBytes: number;
    version: string;
  };
  storage: {
    totalAssets: number;
    totalBytes: number;
  };
  backgroundJobs: {
    pending: number;
    succeeded: number;
    failed: number;
  };
  moderation: {
    pendingReviews: number;
  };
}

export interface OverviewMetricsData {
  users: {
    total: number;
    active: number;
    suspended: number;
    created_this_month: number;
  };
  organizations: {
    total: number;
    active_workspaces: number;
  };
  projects: {
    total: number;
    total_scenes: number;
    total_objects: number;
  };
  assets: {
    total: number;
    total_bytes: number;
  };
  exports: {
    total: number;
    succeeded: number;
    failed: number;
  };
  subscriptions: Array<{
    plan: string;
    subscriber_count: number;
  }>;
}

export interface TextPresetItem {
  id: string;
  org_id?: string | null;
  name: string;
  description: string | null;
  category: string;
  text_content: string;
  font_family: string;
  font_size: number;
  font_weight: number;
  font_style: string;
  text_color: string;
  text_align: string;
  line_height: number;
  letter_spacing: number;
  text_transform: string;
  text_decoration?: string;
  stroke_color: string | null;
  stroke_width: number;
  shadow_config?: { color?: string; blur?: number; offsetX?: number; offsetY?: number } | null;
  gradient_config?: { enabled?: boolean; start?: string; end?: string; direction?: string } | null;
  animation_preset: string;
  animation_config?: Record<string, any>;
  preview_thumbnail?: string | null;
  is_public: boolean;
  is_featured: boolean;
  usage_count: number;
  created_at: string;
}

export interface TextPresetListResponse {
  items: TextPresetItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface TextPresetCategoryItem {
  category: string;
  count: number;
}

export interface TextPresetUseResult {
  preset: TextPresetItem;
  objectPayload: Record<string, any>;
  animationTracks: Array<{
    property: string;
    keyframes: Array<{
      timeMs: number;
      valueNumeric: number;
      easing: string;
    }>;
  }>;
}

export interface ShapePresetItem {
  id: string;
  org_id?: string | null;
  name: string;
  description: string | null;
  category: string;
  shape_type: string;
  path_data: string | null;
  view_box: string;
  default_width: number;
  default_height: number;
  fill_color: string;
  stroke_color: string | null;
  stroke_width: number;
  stroke_style: string;
  border_radius: number;
  opacity: number;
  gradient_config?: Record<string, any>;
  shadow_config?: Record<string, any>;
  transform_config?: Record<string, any>;
  animation_preset: string;
  animation_config?: Record<string, any>;
  preview_thumbnail?: string | null;
  is_public: boolean;
  is_featured: boolean;
  usage_count: number;
  created_at: string;
}

export interface ShapePresetListResponse {
  items: ShapePresetItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface ShapePresetCategoryItem {
  category: string;
  count: number;
}

export interface ShapePresetUseResult {
  success: boolean;
  preset: ShapePresetItem;
  objectPayload: Record<string, any>;
  animationTracks: Array<{
    property: string;
    keyframes: Array<{
      timeMs: number;
      valueNumeric: number;
      easing: string;
    }>;
  }>;
}

export interface ElementPresetItem {
  id: string;
  org_id?: string | null;
  name: string;
  description: string | null;
  category: string;
  element_type: string;
  svg_data?: string | null;
  path_data: string | null;
  view_box: string;
  default_width: number;
  default_height: number;
  fill_color: string;
  stroke_color: string | null;
  stroke_width: number;
  stroke_style: string;
  opacity: number;
  properties_config?: Record<string, any>;
  animation_preset: string;
  animation_config?: Record<string, any>;
  tags: string[];
  license_info?: string;
  provider?: string;
  preview_thumbnail?: string | null;
  is_public: boolean;
  is_featured: boolean;
  usage_count: number;
  created_at: string;
}

export interface ElementPresetListResponse {
  items: ElementPresetItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface ElementPresetCategoryItem {
  category: string;
  count: number;
}

export interface ElementPresetUseResult {
  success: boolean;
  preset: ElementPresetItem;
  objectPayload: Record<string, any>;
  animationTracks: Array<{
    property: string;
    keyframes: Array<{
      timeMs: number;
      valueNumeric: number;
      easing: string;
    }>;
  }>;
}

// -------------------------------------------------------------
// Unified Design System & Preset Types
// -------------------------------------------------------------
export type DesignPresetType = 'typography' | 'vector_shape' | 'graphic_element' | 'visual_effect' | 'motion_easing';

export interface ShaderUniformDef {
  type: 'float' | 'int' | 'vec2' | 'vec3' | 'vec4' | 'mat3' | 'mat4' | 'sampler2D';
  default: any;
  min?: number;
  max?: number;
}

export interface ShaderDefinition {
  shaderType: 'vertex' | 'fragment';
  uniforms?: Record<string, ShaderUniformDef>;
  vertexShader?: string;
  fragmentShader: string;
}

export interface DesignPresetItem {
  id: string;
  preset_type: DesignPresetType;
  name: string;
  slug?: string;
  description?: string;
  category: string;
  subcategory?: string;
  tags?: string[];
  preview_url?: string;
  preview_data?: Record<string, any>;
  config: Record<string, any>;
  shader_definition?: ShaderDefinition | null;
  bezier_curve?: number[] | null;
  org_id?: string | null;
  created_by?: string | null;
  is_public: boolean;
  is_system: boolean;
  is_featured: boolean;
  version: number;
  usage_count: number;
  created_at: string;
  updated_at: string;
}

export interface FontAssetItem {
  id: string;
  org_id?: string | null;
  created_by?: string | null;
  family_name: string;
  font_category: 'sans-serif' | 'serif' | 'display' | 'handwritten' | 'monospace' | 'decorative' | 'variable' | 'custom';
  file_format: 'woff' | 'woff2' | 'ttf' | 'otf' | 'system' | 'google';
  font_weight?: string;
  font_style?: string;
  file_url: string;
  file_size_bytes?: number;
  is_enabled: boolean;
  is_system: boolean;
  is_public: boolean;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface DesignPresetListResponse {
  items: DesignPresetItem[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface PresetCategoryItem {
  category: string;
  count: number;
}

export interface PresetSummary {
  typography: number;
  vector_shape: number;
  graphic_element: number;
  visual_effect: number;
  motion_easing: number;
  categoriesCount: number;
  totalFavorites: number;
}

// -----------------------------------------------------------------------------
// Render & Export Engine Infrastructure Types
// -----------------------------------------------------------------------------
export interface RenderJobItem {
  id: string;
  project_id: string;
  project_name: string;
  canvas_width?: number;
  canvas_height?: number;
  requested_by: string;
  requested_by_name?: string;
  requested_by_email?: string;
  worker_id?: string | null;
  worker_name?: string | null;
  worker_status?: string | null;
  preset_id?: string | null;
  preset_name?: string | null;
  format: string;
  resolution_width?: number;
  resolution_height?: number;
  fps?: number;
  quality: string;
  video_codec?: string;
  audio_codec?: string;
  status: 'queued' | 'processing' | 'completed' | 'succeeded' | 'failed' | 'cancelled' | 'canceled' | 'pending' | 'draft';
  progress_pct: number;
  output_storage_key?: string | null;
  output_url?: string | null;
  cdn_url?: string | null;
  output_file_size_bytes?: number | null;
  error_message?: string | null;
  idempotency_key?: string | null;
  render_config?: Record<string, any>;
  render_logs?: Array<{ timestamp: string; level: 'info' | 'warn' | 'error'; message: string }>;
  scene_ids?: string[];
  render_duration_ms?: number | null;
  estimated_duration_sec?: number | null;
  priority?: number;
  retry_count?: number;
  requested_at: string;
  started_at?: string | null;
  completed_at?: string | null;
}

export interface RenderWorkerItem {
  id: string;
  name: string;
  worker_key: string;
  hostname: string;
  ip_address: string;
  status: 'online' | 'idle' | 'busy' | 'offline' | 'unhealthy' | 'maintenance';
  max_concurrency: number;
  current_jobs: number;
  capabilities: string[];
  system_info: {
    os?: string;
    ffmpeg?: string;
    cpu_cores?: number;
    gpu?: string;
    memory_total_gb?: number;
    platform?: string;
    cpu_model?: string;
  };
  metrics: {
    cpu_pct?: number;
    memory_pct?: number;
    uptime_sec?: number;
  };
  last_heartbeat_at?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ExportPresetItem {
  id: string;
  name: string;
  description: string | null;
  category: 'social' | 'web' | 'broadcast' | 'archive' | 'transparent' | 'audio' | 'custom';
  format: string;
  container: string;
  video_codec?: string;
  audio_codec?: string;
  resolution_width: number;
  resolution_height: number;
  aspect_ratio: string;
  fps: number;
  video_bitrate_kbps: number;
  audio_bitrate_kbps: number;
  quality: 'draft' | 'medium' | 'high' | 'lossless';
  pixel_fmt?: string;
  preset_speed?: string;
  crf?: number;
  config?: Record<string, any>;
  is_default: boolean;
  is_system: boolean;
  organization_id?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface StorageProviderItem {
  id: string;
  name: string;
  provider_type: 'local' | 's3' | 'r2' | 's3_compatible';
  endpoint?: string | null;
  bucket_name?: string | null;
  region?: string;
  cdn_domain?: string | null;
  is_default: boolean;
  is_active: boolean;
  settings?: Record<string, any>;
  stats?: { total_files?: number; used_bytes?: number };
  created_at: string;
}

export interface StorageObjectItem {
  id: string;
  provider_id?: string | null;
  provider_name?: string | null;
  provider_type?: string | null;
  project_id?: string | null;
  project_name?: string | null;
  job_id?: string | null;
  file_key: string;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  storage_class: string;
  cdn_url?: string | null;
  is_public: boolean;
  retention_days: number;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface CodecCapabilityInfo {
  ffmpegInstalled: boolean;
  version: string;
  videoCodecs: Array<{ id: string; name: string; ffmpegEncoder: string; supported: boolean; hardwareAccelerated: boolean }>;
  audioCodecs: Array<{ id: string; name: string; ffmpegEncoder: string; supported: boolean }>;
  containers: Array<{ id: string; name: string; extensions: string[]; supported: boolean }>;
}

export interface RenderSummary {
  jobs: {
    total_jobs: number;
    queued_jobs: number;
    processing_jobs: number;
    completed_jobs: number;
    failed_jobs: number;
    cancelled_jobs: number;
    avg_duration_ms: number;
    total_render_ms: number;
    total_output_bytes: number;
  };
  workers: {
    total_workers: number;
    online_workers: number;
    busy_workers: number;
    idle_workers: number;
    offline_workers: number;
    total_capacity: number;
    active_assignments: number;
  };
  presetsCount: number;
  storage: {
    total_files: number;
    used_bytes: number;
  };
  systemTelemetry: {
    hostname: string;
    platform: string;
    arch: string;
    cpuModel: string;
    cpuCores: number;
    cpuUsagePct: number;
    memoryTotalBytes: number;
    memoryUsedBytes: number;
    memoryFreeBytes: number;
    memoryUsagePct: number;
    uptimeSeconds: number;
  };
}


