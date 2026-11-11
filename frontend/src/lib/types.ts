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
  totalSuspended?: number;
  suspendedLast30Days?: number;
  temporarySuspensions?: number;
  permanentBans?: number;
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
  suspension_reason?: string;
  suspension_admin_notes?: string;
  suspended_by_name?: string;
  suspended_at?: string;
  suspension_expires_at?: string | null;
}

export interface SecurityResetStats {
  totalResetRequests: number;
  pendingResets: number;
  completedResets: number;
  expiredResetTokens: number;
  revokedResetTokens: number;
  mfaEnrolledUsers: number;
  recentPasswordChanges: number;
  totalRequests?: number;
  pendingRequests?: number;
  completedRequests?: number;
  forcedPasswordChanges?: number;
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
  expires_at?: string;
  created_at?: string;
  completed_at?: string | null;
  user_id?: string;
  user_name?: string;
  displayName?: string;
  display_name?: string;
  ip_address?: string;
  requested_by_name?: string;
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
export interface RigBone {
  id: string;
  name: string;
  parentId: string | null;
  length: number;
  restAngle: number;
  currentAngle?: number;
  minAngle?: number;
  maxAngle?: number;
  x?: number;
  y?: number;
  linkedObjectId?: string | null;
  ikTarget?: boolean;
}

export interface RigConstraint {
  id: string;
  name: string;
  type: 'ik' | 'angle_limit' | 'parent' | 'aim';
  targetBoneId: string;
  sourceBoneId?: string;
  params: Record<string, any>;
}

export interface CharacterRig {
  id: string;
  project_id: string;
  scene_id: string | null;
  root_object_id: string | null;
  root_object_name?: string | null;
  name: string;
  rig_type: 'humanoid' | 'cartoon' | 'animal' | 'facial' | 'custom';
  bones: RigBone[];
  constraints: RigConstraint[];
  poses: Record<string, Record<string, number>>;
  validation_status: { valid: boolean; errors: string[]; validatedAt?: string };
  created_at: string;
  updated_at: string;
}

export interface AudioTrack {
  id: string;
  project_id: string;
  scene_id: string | null;
  object_id: string | null;
  name: string;
  track_type: 'voice' | 'music' | 'sfx' | 'dialogue' | 'ambient';
  src: string;
  start_time_ms: number;
  duration_ms: number;
  trim_start_ms: number;
  trim_end_ms: number;
  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  effects: Array<{ type: string; params: Record<string, any> }>;
  markers: Array<{ id: string; time_ms: number; label: string; phoneme?: string }>;
  tts_config?: { provider: string; voice: string; text: string; generated_at?: string } | null;
  created_at: string;
  updated_at: string;
}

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
export interface Notification {
  id: string;
  notification_type: string;
  title?: string;
  description?: string;
  category?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  action_url?: string | null;
  resource_type?: string | null;
  resource_id?: string | null;
  delivery_status?: string;
  payload: Record<string, any>;
  read_at: string | null;
  created_at: string;
}

export interface NotificationStats {
  total: number;
  unread: number;
  read: number;
  high_priority: number;
  security_alerts: number;
  studio_alerts: number;
  billing_alerts: number;
}

export interface NotificationUserSettings {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  pushEnabled: boolean;
  webhookEnabled: boolean;
  notificationSound: boolean;
  emailFrequency: 'instant' | 'daily_digest' | 'weekly_digest' | 'never';
  digestFrequency: 'daily' | 'weekly';
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  quietHoursTimezone: string;
}

export interface NotificationCategoryPref {
  categoryId: string;
  label: string;
  isCritical: boolean;
  inApp: boolean;
  email: boolean;
  push: boolean;
  webhook: boolean;
  priorityThreshold: 'low' | 'normal' | 'high' | 'urgent';
}

export interface NotificationPreferencesResponse {
  settings: NotificationUserSettings;
  categories: NotificationCategoryPref[];
}

export interface SystemAnnouncement {
  id: string;
  title: string;
  description: string | null;
  content: string;
  category: 'general' | 'maintenance' | 'product_update' | 'new_feature' | 'security_advisory' | 'service_disruption' | 'policy_update';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  target_audience: 'all_users' | 'all_admins' | 'org_admins' | 'specific_orgs' | 'specific_users';
  target_org_ids?: string[];
  target_user_ids?: string[];
  status: 'draft' | 'scheduled' | 'published' | 'archived';
  is_pinned: boolean;
  author_id?: string;
  author_name?: string;
  published_at?: string | null;
  scheduled_at?: string | null;
  expires_at?: string | null;
  created_at: string;
  updated_at: string;
  is_read?: boolean;
  read_count?: number;
}

export interface AnnouncementStats {
  total: number;
  published: number;
  draft: number;
  scheduled: number;
  archived: number;
  pinned: number;
  totalReads: number;
}

export interface EmailDeliveryLog {
  id: string;
  recipient_email: string;
  recipient_user_id: string | null;
  subject: string;
  template_slug: string | null;
  category: string;
  provider: string;
  provider_message_id: string | null;
  status: 'queued' | 'sending' | 'sent' | 'delivered' | 'bounced' | 'failed' | 'deferred' | 'opened' | 'clicked';
  error_message: string | null;
  failure_reason: string | null;
  retry_count: number;
  max_retries: number;
  metadata?: Record<string, any>;
  provider_response?: Record<string, any>;
  sent_at: string;
  delivered_at: string | null;
  opened_at: string | null;
  clicked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmailDeliveryStats {
  total_emails: number;
  delivered: number;
  sent: number;
  bounced: number;
  failed: number;
  opened: number;
  queued: number;
  delivery_rate_pct: number;
}

export interface WebhookDeliveryLog {
  id: string;
  webhook_id: string | null;
  org_id: string | null;
  endpoint_url: string;
  event_type: string;
  delivery_attempt: number;
  http_status_code: number | null;
  duration_ms: number | null;
  status: 'pending' | 'delivered' | 'failed' | 'retrying' | 'disabled';
  request_headers?: Record<string, any>;
  request_payload?: Record<string, any>;
  response_headers?: Record<string, any>;
  response_body?: string | null;
  failure_details?: string | null;
  next_retry_at?: string | null;
  created_at: string;
  delivered_at: string | null;
}

export interface WebhookDeliveryStats {
  total_deliveries: number;
  delivered: number;
  failed: number;
  retrying: number;
  pending: number;
  avg_duration_ms: number;
  success_rate_pct: number;
}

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

// =============================================================================
// ROLE & PERMISSION MANAGEMENT (RBAC) TYPES
// =============================================================================

export interface RbacRoleStats {
  totalRoles: number;
  systemRoles: number;
  customRoles: number;
  activeRoles: number;
  inactiveRoles: number;
  totalAssignments: number;
  unassignedRoles: number;
  orgsUsingCustomRoles: number;
}

export interface RbacRoleItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  scope: 'platform' | 'organization' | 'workspace';
  is_system: boolean;
  is_active: boolean;
  org_id: string | null;
  workspace_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  creator_name?: string | null;
  organization_name?: string | null;
  workspace_name?: string | null;
  user_count: number;
  permission_count: number;
}

export interface RbacRoleDetails extends RbacRoleItem {
  permissions: Array<{
    id: string;
    name: string;
    slug: string;
    module: string;
    resource: string;
    action: string;
    description: string | null;
    is_system: boolean;
  }>;
  users: Array<{
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string | null;
    isActive: boolean;
    assignedAt: string;
  }>;
  stats: {
    totalUsers: number;
    totalPermissions: number;
  };
}

export interface RbacRoleHistoryEntry {
  id: string;
  changeType: string;
  actorId: string | null;
  actorEmail: string | null;
  actorName: string | null;
  details: Record<string, any>;
  createdAt: string;
}

export interface RbacPermissionStats {
  totalPermissions: number;
  activePermissions: number;
  inactivePermissions: number;
  systemPermissions: number;
  customPermissions: number;
  assignedPermissions: number;
  unassignedPermissions: number;
  modulesCount: number;
  modulesBreakdown: Array<{ module: string; count: number }>;
}

export interface RbacPermissionItem {
  id: string;
  name: string;
  slug: string;
  resource: string;
  action: string;
  module: string;
  description: string | null;
  is_system: boolean;
  is_active: boolean;
  created_at: string;
  assigned_roles_count: number;
  assigned_roles?: Array<{ id: string; name: string; slug: string; is_system: boolean }>;
}

export interface RbacMatrixData {
  roles: Array<{
    id: string;
    name: string;
    slug: string;
    scope: string;
    is_system: boolean;
    is_active: boolean;
    permission_count: number;
    user_count: number;
  }>;
  permissions: Array<{
    id: string;
    name: string;
    slug: string;
    resource: string;
    action: string;
    module: string;
    description: string | null;
  }>;
  modules: Record<string, Array<{
    id: string;
    name: string;
    slug: string;
    resource: string;
    action: string;
    module: string;
    description: string | null;
  }>>;
  matrix: Record<string, Record<string, 'allow' | 'deny'>>;
}

export interface RbacDashboardAccessSection {
  key: string;
  label: string;
  icon: string;
  isEnabled: boolean;
  pages: Array<{ id: string; label: string; href: string }>;
  allPages: Array<{ id: string; label: string; href: string }>;
  allowedPages: string[];
}

export interface RbacDashboardAccessData {
  role: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    is_system: boolean;
  };
  sections: RbacDashboardAccessSection[];
  isLocked: boolean;
}

// =============================================================================
// BILLING & SUBSCRIPTION TYPES
// =============================================================================

export interface BillingPlanStats {
  totalPlans: number;
  activePlans: number;
  freePlans: number;
  paidPlans: number;
  totalSubscriptions: number;
  activeSubscribers: number;
  trialSubscribers: number;
  canceledSubscribers: number;
  annualSubscriptions: number;
  monthlySubscriptions: number;
  mrrCents: number;
  arrCents: number;
  mrrFormatted: string;
  arrFormatted: string;
}

export interface BillingPlanItem {
  id: string;
  key: string;
  display_name: string;
  monthly_price_cents: number;
  annual_price_cents: number;
  currency: string;
  description: string;
  trial_days: number;
  ai_generation_limit: number | null;
  export_minutes_limit: number | null;
  storage_limit_mb: number | null;
  render_quota_minutes: number | null;
  max_resolution: string;
  seat_limit: number | null;
  workspace_limit: number | null;
  support_level: string;
  features: string[];
  is_public: boolean;
  is_active: boolean;
  sort_order: number;
  subscriber_count?: number;
  created_at: string;
  updated_at: string;
}

export interface BillingSubscriptionItem {
  id: string;
  org_id: string;
  plan_id: string;
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'paused';
  payment_provider: string;
  billing_interval: 'month' | 'year';
  current_period_start: string;
  current_period_end: string;
  trial_start?: string | null;
  trial_end?: string | null;
  cancel_at_period_end: boolean;
  canceled_at?: string | null;
  plan_key: string;
  plan_name: string;
  monthly_price_cents: number;
  annual_price_cents?: number;
  currency: string;
  ai_generation_limit?: number | null;
  export_minutes_limit?: number | null;
  storage_limit_mb?: number | null;
  render_quota_minutes?: number | null;
  max_resolution?: string;
  seat_limit?: number | null;
  workspace_limit?: number | null;
  support_level?: string;
  features?: string[];
}

export interface BillingInvoiceStats {
  totalInvoices: number;
  paidCount: number;
  openCount: number;
  voidCount: number;
  uncollectibleCount: number;
  grossRevenueCents: number;
  netRevenueCents: number;
  totalRefundedCents: number;
  outstandingCents: number;
  grossRevenueFormatted: string;
  netRevenueFormatted: string;
  totalRefundedFormatted: string;
  outstandingFormatted: string;
}

export interface BillingInvoiceItem {
  id: string;
  invoice_number: string;
  org_id: string;
  subscription_id?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  subtotal_cents: number;
  tax_cents: number;
  discount_cents: number;
  amount_due_cents: number;
  amount_paid_cents: number;
  amount_remaining_cents: number;
  currency: string;
  status: 'paid' | 'open' | 'void' | 'uncollectible';
  payment_method: string;
  due_date?: string | null;
  paid_at?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  line_items: Array<{
    description: string;
    quantity: number;
    unitPriceCents: number;
    totalCents: number;
  }>;
  billing_details?: Record<string, any>;
  notes?: string | null;
  refund_reason?: string | null;
  refunded_at?: string | null;
  created_at: string;
  issued_at?: string;
}

export interface BillingUsageStats {
  subscription: {
    status: string;
    billingInterval: string;
    periodStart: string;
    periodEnd: string;
  };
  metrics: {
    aiCredits: {
      used: number;
      limit: number;
      percentUsed: number;
      isOverQuota: boolean;
      unit: string;
    };
    renderMinutes: {
      used: number;
      limit: number;
      percentUsed: number;
      isOverQuota: boolean;
      unit: string;
    };
    storageMb: {
      used: number;
      limit: number;
      percentUsed: number;
      isOverQuota: boolean;
      unit: string;
    };
    seats: {
      used: number;
      limit: number;
      percentUsed: number;
      unit: string;
    };
    workspaces: {
      used: number;
      limit: number;
      percentUsed: number;
      unit: string;
    };
  };
  burnRate: {
    periodDaysTotal: number;
    daysElapsed: number;
    daysRemaining: number;
    projectedEndCredits: number;
  };
}

export interface BillingUsageEvent {
  id: string;
  org_id: string;
  metric_type: 'ai_credits' | 'render_minutes' | 'storage_mb';
  quantity: number;
  actor_user_id?: string | null;
  target_id?: string | null;
  description?: string | null;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface BillingGatewayConfig {
  providers: Array<{
    id: string;
    key: string;
    provider_key?: string;
    name: string;
    is_active: boolean;
    is_test_mode: boolean;
    publishable_key: string;
    supported_currencies: string[];
    supported_methods: string[];
    config_metadata: Record<string, any>;
    has_secret_key: boolean;
    has_webhook_secret: boolean;
  }>;
  webhookUrl: string;
}

export interface BillingLicenseStats {
  totalLicenses: number;
  activeLicenses: number;
  expiredLicenses: number;
  suspendedLicenses: number;
  expiringIn30Days: number;
  totalSeatsCommitted: number;
  totalSeatsAssigned: number;
  totalSeatsAvailable: number;
  annualContractValueCents: number;
  acvFormatted: string;
}

export interface BillingLicenseSeat {
  id: string;
  license_id: string;
  user_id: string;
  seat_role: 'admin' | 'editor' | 'viewer';
  assigned_at: string;
  user_email: string;
  user_name: string;
}

export interface BillingLicenseItem {
  id: string;
  name: string;
  contract_number: string;
  org_id: string;
  org_name?: string;
  org_slug?: string;
  total_seats: number;
  assigned_seats_count: number;
  available_seats_count: number;
  status: 'active' | 'expired' | 'suspended';
  starts_at: string;
  expires_at: string;
  annual_value_cents: number;
  currency: string;
  features: string[];
  dedicated_support: boolean;
  custom_sla: boolean;
  notes?: string;
  seats?: BillingLicenseSeat[];
  created_at: string;
  updated_at: string;
}

// =============================================================================
// API & DEVELOPER PLATFORM TYPES
// =============================================================================

export interface ApiKeyStats {
  totalKeys: number;
  activeKeys: number;
  revokedKeys: number;
  expiredKeys: number;
  requestsToday: number;
  failedRequestsToday: number;
  avgDurationMs: number;
  lastActivityAt?: string | null;
}

export interface ApiKeyItem {
  id: string;
  org_id: string;
  workspace_id?: string | null;
  name: string;
  key_prefix: string;
  key_secret_prefix: string;
  scopes: string[];
  rate_limit_rpm: number;
  last_used_at?: string | null;
  last_used_ip?: string | null;
  expires_at?: string | null;
  is_active: boolean;
  revoked_at?: string | null;
  revoked_reason?: string | null;
  created_at: string;
  updated_at: string;
  created_by_name?: string;
  workspace_name?: string;
  requests_30d?: number;
}

export interface ApiKeyCreatedResponse extends ApiKeyItem {
  secret: string; // Plaintext token returned ONLY ONCE!
}

export interface ApiKeyScope {
  id: string;
  label: string;
  description: string;
}

export interface WebhookStats {
  totalEndpoints: number;
  activeEndpoints: number;
  disabledEndpoints: number;
  totalDeliveries: number;
  successfulDeliveries: number;
  failedDeliveries: number;
  pendingDeliveries: number;
  avgLatencyMs: number;
}

export interface WebhookItem {
  id: string;
  org_id: string;
  workspace_id?: string | null;
  url: string;
  description?: string;
  signing_secret?: string;
  signingSecretMasked?: string;
  event_types: string[];
  is_active: boolean;
  retry_limit: number;
  timeout_seconds: number;
  last_delivery_at?: string | null;
  last_delivery_status?: string | null;
  created_at: string;
  updated_at: string;
  workspace_name?: string;
  total_deliveries?: number;
  successful_deliveries?: number;
}

export interface WebhookDeliveryItem {
  id: string;
  webhook_id: string;
  event_id?: string | null;
  event_type: string;
  payload: Record<string, any>;
  status: 'pending' | 'delivered' | 'failed' | 'retrying';
  response_status?: number | null;
  response_body?: string | null;
  error_message?: string | null;
  latency_ms: number;
  attempt_count: number;
  max_attempts: number;
  delivered_at?: string | null;
  created_at: string;
  webhook_url?: string;
  webhook_description?: string;
}

export interface WebhookEventItem {
  event: string;
  category: string;
  description: string;
}

export interface OpenApiSpecData {
  openapi: string;
  info: {
    title: string;
    version: string;
    description: string;
  };
  servers: Array<{
    url: string;
    description: string;
  }>;
  paths: Record<string, Record<string, any>>;
  components?: Record<string, any>;
}

export interface ApiExplorerResult {
  status: number;
  durationMs: number;
  headers: Record<string, string>;
  body: any;
  endpoint: string;
  method: string;
}

export interface RateLimitStats {
  requestsToday: number;
  allowedToday: number;
  rejectedToday: number;
  serverErrorsToday: number;
  activeKeysToday: number;
  requestsThisMonth: number;
  rejectedThisMonth: number;
  monthlyQuota: number;
  monthlyQuotaUsedPct: number;
  currentRpmCeiling: number;
  currentBurstCeiling: number;
}

export interface RateLimitPolicyItem {
  id: string;
  name: string;
  scope_type: 'plan' | 'org' | 'api_key' | 'default';
  target_id: string;
  requests_per_minute: number;
  requests_per_hour: number;
  requests_per_day: number;
  monthly_quota: number;
  burst_limit: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  requestsPerMinute?: number;
  requestsPerHour?: number;
  requestsPerDay?: number;
  monthlyQuota?: number;
  burstLimit?: number;
  isActive?: boolean;
}

export interface RateLimitUsageData {
  timeRange: string;
  timeline: Array<{
    time_bucket: string;
    total_requests: number;
    successful_requests: number;
    throttled_requests: number;
    avg_duration_ms: number;
  }>;
  topEndpoints: Array<{
    endpoint: string;
    method: string;
    request_count: number;
    throttled_count: number;
    avg_latency_ms: number;
  }>;
  topKeys: Array<{
    id: string;
    name: string;
    key_prefix: string;
    request_count: number;
    throttled_count: number;
  }>;
}

// =============================================================================
// SECURITY & COMPLIANCE INTERFACES
// =============================================================================

export interface SecurityAuditSummary {
  totalEvents: number;
  eventsToday: number;
  loginSuccess: number;
  loginFailed: number;
  suspiciousActivities: number;
  permissionDenied: number;
  passwordChanges: number;
  mfaChanges: number;
  criticalEvents: number;
  activeAlerts: number;
  categories: Array<{ category: string; count: number }>;
}

export interface SecurityAuditLogItem {
  id: string;
  org_id?: string;
  actor_user_id?: string;
  actor_is_admin?: boolean;
  action: string;
  target_type?: string;
  target_id?: string;
  metadata?: any;
  ip_address?: string;
  created_at: string;
  actor_email?: string;
  actor_name?: string;
  organization_name?: string;
  category: string;
  result: 'success' | 'failure';
  severity: string;
}

export interface SecuritySessionStats {
  totalActiveSessions: number;
  activeUsers: number;
  expiredSessions: number;
  recentlyRevoked: number;
  mfaEnabledUsers: number;
  mfaEnrollmentRate: number;
  failedMfaChallenges: number;
  suspiciousSessions: number;
}

export interface SecuritySessionItem {
  id: string;
  maskedId: string;
  userId: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  ipAddress: string;
  userAgent: string;
  browser: string;
  os: string;
  device: string;
  locationEstimate: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
  revokedAt?: string;
  mfaVerified: boolean;
  status: 'active' | 'revoked' | 'expired';
}

export interface SecurityPolicyStats {
  totalPolicies: number;
  activePolicies: number;
  disabledPolicies: number;
  policyViolations: number;
  lastPolicyUpdate: string;
  complianceStatus: string;
}

export interface SecurityPolicyItem {
  id: string;
  org_id?: string;
  name: string;
  slug: string;
  category: 'auth' | 'mfa' | 'session' | 'access_control' | 'network' | 'data_security';
  description?: string;
  is_enabled: boolean;
  is_system: boolean;
  severity: 'low' | 'medium' | 'high' | 'critical';
  rules: Record<string, any>;
  version: number;
  created_at: string;
  updated_at: string;
  created_by_email?: string;
}

export interface SecurityPolicyViolationItem {
  id: string;
  violation_type: string;
  severity: string;
  details: any;
  ip_address?: string;
  resolved: boolean;
  created_at: string;
  policy_name?: string;
  policy_category?: string;
  user_email?: string;
}

export interface DataResidencyInfo {
  id: string;
  org_id: string;
  region: string;
  storage_location: string;
  processing_location: string;
  backup_region: string;
  migration_status: string;
  last_verified_at: string;
  notes?: string;
  regionDetails: {
    name: string;
    code: string;
    storageLocation: string;
    processingLocation: string;
    backupRegion: string;
    jurisdiction: string;
    badge: string;
  };
  availableRegions: Array<{
    name: string;
    code: string;
    storageLocation: string;
    processingLocation: string;
    backupRegion: string;
    jurisdiction: string;
    badge: string;
  }>;
  stats: {
    privacyRequestsTotal: number;
    activeConsentRecords: number;
    retentionPoliciesActive: number;
  };
}

export interface PrivacyRequestItem {
  id: string;
  org_id?: string;
  user_id: string;
  request_type: 'access_export' | 'rectification' | 'erasure_deletion' | 'restriction' | 'portability';
  status: 'submitted' | 'identity_verification' | 'under_review' | 'approved' | 'processing' | 'completed' | 'rejected';
  due_date: string;
  rejection_reason?: string;
  export_file_url?: string;
  legal_hold_exempt: boolean;
  created_at: string;
  updated_at: string;
  completed_at?: string;
  user_email: string;
  user_name: string;
  reviewer_email?: string;
}

export interface ConsentRecordItem {
  id: string;
  user_id: string;
  purpose: string;
  granted: boolean;
  consent_source: string;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
  withdrawn_at?: string;
}

export interface DataRetentionPolicyItem {
  id: string;
  data_category: string;
  retention_days: number;
  action_after_retention: 'archive' | 'hard_delete' | 'anonymize';
  is_active: boolean;
  legal_hold_active: boolean;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// CONTENT MODERATION & SAFETY TYPES
// ============================================================================

export interface ModerationStats {
  totalCases: number;
  pendingReviews: number;
  inProgressReviews: number;
  highPriority: number;
  criticalViolations: number;
  approvedCases: number;
  rejectedCases: number;
  escalatedCases: number;
  avgResolutionTime: number;
  resolvedToday: number;
}

export interface ModerationCase {
  id: string;
  case_number: string;
  org_id?: string;
  target_type: string;
  target_id: string;
  content_title: string;
  content_type: string;
  thumbnail_url?: string;
  preview_data?: Record<string, any>;
  submitted_by?: string;
  detection_source: string;
  violation_category: string;
  risk_severity: 'informational' | 'low' | 'medium' | 'high' | 'critical';
  status: 'pending' | 'under_review' | 'awaiting_info' | 'escalated' | 'approved' | 'rejected' | 'removed' | 'restored' | 'closed';
  assigned_moderator_id?: string;
  assigned_at?: string;
  sla_deadline?: string;
  is_escalated: boolean;
  escalated_to?: string;
  escalation_reason?: string;
  resolution_time_sec?: number;
  created_at: string;
  updated_at: string;
  resolved_at?: string;
  organization_name?: string;
  submitter_name?: string;
  submitter_email?: string;
  moderator_name?: string;
  moderator_email?: string;
}

export interface ModerationCaseDetails extends ModerationCase {
  notes?: Array<{
    id: string;
    case_id: string;
    author_id: string;
    author_name?: string;
    note: string;
    is_internal: boolean;
    created_at: string;
  }>;
  decisions?: Array<{
    id: string;
    case_id: string;
    action: string;
    previous_status?: string;
    new_status: string;
    reason: string;
    moderator_id?: string;
    moderator_name?: string;
    evidence_summary?: Record<string, any>;
    created_at: string;
  }>;
  appeals?: Array<{
    id: string;
    case_id: string;
    appellant_id: string;
    appellant_name?: string;
    appeal_reason: string;
    evidence_urls?: string[];
    status: string;
    reviewed_by?: string;
    review_decision?: string;
    created_at: string;
  }>;
}

export interface FlaggedAssetsStats {
  totalFlagged: number;
  flaggedImages: number;
  flaggedVideos: number;
  flaggedAudio: number;
  flaggedCharacters: number;
  flaggedTemplates: number;
  pendingReviews: number;
  removedAssets: number;
  restoredAssets: number;
  repeatedViolations: number;
}

export interface FlaggedAssetItem {
  id: string;
  asset_id: string;
  case_id?: string;
  org_id?: string;
  asset_type: string;
  asset_name: string;
  owner_id?: string;
  detection_source: string;
  violation_category: string;
  severity: string;
  review_status: string;
  quarantine_reason?: string;
  is_quarantined: boolean;
  is_public_restricted: boolean;
  is_gallery_removed: boolean;
  repeat_count: number;
  last_action?: string;
  moderator_id?: string;
  created_at: string;
  updated_at: string;
  thumbnail_url?: string;
  preview_url?: string;
  mime_type?: string;
  file_size_bytes?: number;
  width?: number;
  height?: number;
  is_public_template_asset?: boolean;
  organization_name?: string;
  owner_name?: string;
  owner_email?: string;
  moderator_name?: string;
  real_asset_name?: string;
  category?: string;
  uploaded_at?: string;
}

export interface PromptSafetyStats {
  totalScanned: number;
  safePrompts: number;
  flaggedPrompts: number;
  blockedPrompts: number;
  manualReviewRequired: number;
  falsePositives: number;
  detectionRate: number;
}

export interface PromptViolationItem {
  id: string;
  violation_code: string;
  user_id?: string;
  org_id?: string;
  job_id?: string;
  prompt_raw: string;
  prompt_masked: string;
  detection_category: string;
  severity: string;
  detection_source: string;
  classifier_version: string;
  confidence_score: number;
  is_blocked: boolean;
  is_false_positive: boolean;
  review_status: string;
  assigned_reviewer_id?: string;
  internal_notes?: string;
  policy_recommendation?: string;
  reviewed_at?: string;
  created_at: string;
  organization_name?: string;
  user_name?: string;
  user_email?: string;
  reviewer_name?: string;
}

export interface SafetyPolicyItem {
  id: string;
  key: string;
  name: string;
  category: string;
  description?: string;
  severity_level: string;
  action_type: string;
  is_enabled: boolean;
  confidence_threshold: number;
  keywords: string[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface DmcaStats {
  totalNotices: number;
  newNotices: number;
  pendingReview: number;
  validatedNotices: number;
  rejectedNotices: number;
  activeTakedowns: number;
  counterNotices: number;
  restoredContent: number;
  overdueCases: number;
  avgResolutionDays: number;
}

export interface DmcaNoticeItem {
  id: string;
  notice_number: string;
  org_id?: string;
  complainant_name: string;
  complainant_email: string;
  complainant_company?: string;
  complainant_phone?: string;
  copyrighted_work_description: string;
  original_work_url?: string;
  target_type: string;
  target_id: string;
  alleged_infringing_url?: string;
  infringement_explanation: string;
  status: string;
  takedown_status: string;
  counter_notice_status: string;
  assigned_reviewer_id?: string;
  response_deadline: string;
  electronic_signature: string;
  rejection_reason?: string;
  legal_notes?: string;
  created_at: string;
  updated_at: string;
  closed_at?: string;
  organization_name?: string;
  reviewer_name?: string;
  asset_name?: string;
  asset_thumbnail?: string;
  asset_owner_name?: string;
  asset_owner_email?: string;
}

export interface DmcaNoticeDetails extends DmcaNoticeItem {
  evidence?: Array<{
    id: string;
    notice_id: string;
    file_name: string;
    file_url: string;
    evidence_type: string;
    created_at: string;
  }>;
  counterNotices?: Array<{
    id: string;
    notice_id: string;
    respondent_name: string;
    respondent_email: string;
    respondent_address: string;
    respondent_phone: string;
    defense_explanation: string;
    status: string;
    created_at: string;
  }>;
  actions?: Array<{
    id: string;
    notice_id: string;
    action_type: string;
    performed_by_name?: string;
    reason: string;
    created_at: string;
  }>;
}

export interface AnalyticsKpi {
  id: string;
  title: string;
  value: number;
  formattedValue: string;
  changePct: number;
  trend: 'up' | 'down' | 'neutral';
  periodLabel: string;
  subtext: string;
  targetUrl?: string;
}

export interface AnalyticsTrendPoint {
  date: string;
  newUsers: number;
  newProjects: number;
  aiRequests: number;
  aiSuccess: number;
  aiFailed: number;
  renderJobs: number;
  renderSuccess: number;
  renderFailed: number;
}

export interface PlatformOverviewData {
  kpis: AnalyticsKpi[];
  trends: {
    daily: AnalyticsTrendPoint[];
    totals: {
      newUsers: number;
      newProjects: number;
      aiRequests: number;
      renderJobs: number;
    };
  };
  dateRange: {
    range: string;
    startDate: string;
    endDate: string;
    durationDays: number;
  };
  lastUpdated: string;
}

export interface StudioRenderMetricsData {
  studio: {
    totalProjects: number;
    activeProjects: number;
    projectsCreated: number;
    projectsEdited: number;
    totalScenes: number;
    totalKeyframes: number;
    totalObjects: number;
    charactersUsed: number;
    estimatedSessions: number;
    avgEditingDurationMins: number;
  };
  render: {
    totalRenders: number;
    queued: number;
    processing: number;
    completed: number;
    failed: number;
    cancelled: number;
    successRate: number;
    avgDurationSec: number;
    avgQueueWaitSec: number;
    totalStorageGb: number;
    workers: Array<{
      id: string;
      name: string;
      hostname: string;
      status: string;
      current_jobs: number;
      max_concurrency: number;
      utilization_pct: number;
    }>;
    formatDistribution: Array<{ format: string; count: number }>;
    resolutionDistribution: Array<{ resolution_bucket: string; count: number }>;
    timeline: Array<{
      date: string;
      total: number;
      succeeded: number;
      failed: number;
      avgDurationSec: number;
    }>;
  };
  lastUpdated: string;
}

export interface RenderJobListItem {
  id: string;
  project_id: string;
  project_name: string;
  user_name: string;
  user_email: string;
  organization_name: string;
  format: string;
  resolution_width?: number;
  resolution_height?: number;
  quality?: string;
  status: string;
  progress_pct: number;
  render_duration_ms?: number;
  error_message?: string;
  output_url?: string;
  output_file_size_bytes?: number;
  requested_at: string;
  started_at?: string;
  completed_at?: string;
  worker_name?: string;
  preset_name?: string;
}

export interface RenderJobsResponse {
  jobs: RenderJobListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AiModelStat {
  model_key: string;
  model_name: string;
  credit_cost: number;
  is_enabled: boolean;
  total_usage: number;
  succeeded: number;
  failed: number;
  tokens_consumed: number;
  failureRate: number;
}

export interface AiUtilizationData {
  overview: {
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    pendingRequests: number;
    successRate: number;
    totalCreditsConsumed: number;
    remainingQuotaCredits: number;
    monthlyQuota: number;
    avgDurationSec: number;
    avgCreditsPerGeneration: number;
    avgLatencyMs: number;
  };
  models: AiModelStat[];
  animationTypes: Array<{ animation_type: string; count: number; tokens: number }>;
  timeline: Array<{
    date: string;
    requests: number;
    succeeded: number;
    failed: number;
    creditsConsumed: number;
  }>;
  lastUpdated: string;
}

export interface AiGenerationListItem {
  id: string;
  prompt: string;
  animation_type: string;
  motion_style: string;
  motion_intensity: number;
  duration_ms: number;
  status: string;
  tokens_used?: number;
  error_message?: string;
  requested_at: string;
  completed_at?: string;
  duration_seconds: number;
  project_name: string;
  user_name: string;
  user_email: string;
  organization_name: string;
}

export interface AiGenerationsResponse {
  generations: AiGenerationListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface UserCohort {
  cohort: string;
  userCount: number;
  day1: number | null;
  day7: number | null;
  day14: number | null;
  day30: number | null;
  day60: number | null;
  day90: number | null;
}

export interface UserGrowthData {
  overview: {
    totalUsers: number;
    newUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    dau: number;
    wau: number;
    mau: number;
    returningUsers: number;
    suspendedUsers: number;
    verifiedUsers: number;
    invitedUsers: number;
    activationRate: number;
    day1Retention: number;
    day7Retention: number;
    day30Retention: number;
    churnRate: number;
  };
  growthTimeline: Array<{
    date: string;
    newUsers: number;
    verified: number;
    newWorkspaces: number;
    cumulativeUsers: number;
  }>;
  cohorts: UserCohort[];
  lastUpdated: string;
}

export interface UserAnalyticsListItem {
  id: string;
  email: string;
  display_name: string;
  is_active: boolean;
  is_platform_admin: boolean;
  status: string;
  created_at: string;
  last_login_at?: string;
  organization_name: string;
  subscription_plan: string;
  projects_count: number;
  ai_generations_count: number;
  render_jobs_count: number;
  engagementScore: number;
  engagementCategory: 'champion' | 'active' | 'casual' | 'at_risk' | 'dormant' | 'suspended';
}

export interface UserAnalyticsResponse {
  users: UserAnalyticsListItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface SystemIncident {
  id: string;
  service_name: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  first_detected: string;
  last_updated: string;
  resolved_at?: string;
  duration_seconds: number;
  affected_component: string;
  status: 'open' | 'acknowledged' | 'investigating' | 'resolved';
  resolution_details?: string;
}

export interface SystemIncidentsResponse {
  incidents: SystemIncident[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface SystemHealthData {
  overallStatus: 'healthy' | 'warning' | 'degraded' | 'critical';
  metrics: {
    apiUptime: number;
    apiLatencyMs: number;
    apiErrorRate: number;
    serverCpuPct: number;
    serverMemoryPct: number;
    dbLatencyMs: number;
    renderQueueDepth: number;
  };
  services: Array<{
    id: string;
    name: string;
    status: 'healthy' | 'warning' | 'degraded' | 'critical';
    uptimePct?: number;
    latencyMs?: number;
    errorRatePct?: number;
    requestVolume24h?: number;
    workersAvailable?: number;
    totalWorkers?: number;
    queueDepth?: number;
    activeJobs?: number;
    activeProviders?: number;
    totalProviders?: number;
    avgLatencyMs?: number;
    successRatePct?: number;
    activeConnections?: number;
    totalConnections?: number;
    maxPool?: number;
    queryLatencyMs?: number;
    providers?: number;
    invalidationLatencyMs?: number;
    availabilityPct?: number;
  }>;
  incidentSummary: {
    total_incidents: number;
    open_incidents: number;
    investigating_incidents: number;
    acknowledged_incidents: number;
    resolved_incidents: number;
  };
  workers: Array<{
    id: string;
    name: string;
    hostname: string;
    status: string;
    max_concurrency: number;
    current_jobs: number;
    last_heartbeat_at: string;
  }>;
  lastUpdated: string;
}

export interface AnalyticsFilterData {
  organizations: Array<{ id: string; name: string }>;
  datePresets: Array<{ id: string; label: string }>;
}

// =========================================================================
// SYSTEM ADMINISTRATION ENTERPRISE TYPES
// =========================================================================

export interface SystemSettingItem {
  id: string;
  key: string;
  value: any;
  category: string;
  description: string | null;
  updatedAt: string;
  updatedBy: string;
}

export interface SystemSettingsResponse {
  settings: SystemSettingItem[];
  categories: Record<string, SystemSettingItem[]>;
}

export interface FeatureFlagItem {
  id: string;
  key: string;
  name: string;
  description: string | null;
  category: string;
  environment: 'development' | 'staging' | 'production';
  isEnabled: boolean;
  rolloutPercentage: number;
  orgAllowList: string[];
  userGroupAllowList: string[];
  activationAt: string | null;
  expiresAt: string | null;
  previousState: any | null;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeatureFlagsResponse {
  flags: FeatureFlagItem[];
  categories: string[];
}

export interface SystemNodeItem {
  id: string;
  nodeId: string;
  name: string;
  type: string;
  hostIdentifier: string;
  region: string;
  environment: string;
  cpuUtilization: number;
  memoryUtilization: number;
  diskUtilization: number;
  currentWorkload: string | null;
  status: 'healthy' | 'warning' | 'degraded' | 'offline' | 'maintenance';
  lastHeartbeat: string;
  metadata?: Record<string, any>;
  createdAt: string;
  metricsHistory?: Array<{ time: string; cpu: number; mem: number }>;
}

export interface SystemIncidentItem {
  id: string;
  service_name: string;
  severity: string;
  title: string;
  description: string;
  first_detected: string;
  last_updated: string;
  resolved_at: string | null;
  duration_seconds: number | null;
  affected_component: string;
  status: string;
  resolution_details: string | null;
}

export interface SystemHealthTelemetry {
  status: 'healthy' | 'degraded' | 'warning';
  timestamp: string;
  uptimeSeconds: number;
  nodeVersion: string;
  environment: string;
  applicationHealth: {
    frontendAvailability: number;
    backendAvailability: number;
    apiHealth: string;
    uptimeSeconds: number;
    requestThroughputPerSec: number;
    responseLatencyP50Ms: number;
    responseLatencyP95Ms: number;
    responseLatencyP99Ms: number;
    errorRatePct: number;
    http4xxCount24h: number;
    http5xxCount24h: number;
  };
  serverHealth: {
    cpuCount: number;
    cpuModel: string;
    cpuUtilizationPct: number;
    memoryTotalBytes: number;
    memoryUsedBytes: number;
    memoryFreeBytes: number;
    memoryUtilizationPct: number;
    processMemoryRssBytes: number;
    processMemoryHeapUsedBytes: number;
    processMemoryHeapTotalBytes: number;
    systemLoadAvg: number[];
    diskUsagePct: number;
  };
  databaseHealth: {
    status: string;
    engine: string;
    version: string;
    sizeBytes: number;
    activeConnections: number;
    idleConnections: number;
    waitingConnections: number;
    maxConnections: number;
    poolUtilizationPct: number;
    queryLatencyAvgMs: number;
    slowQueries24h: number;
    totalTables: number;
  };
  backgroundWorkers: {
    aiGenerationWorkers: { count: number; activeJobs: number; status: string };
    renderingWorkers: { count: number; activeRenders: number; queued: number; status: string };
    exportWorkers: { succeeded: number; failed: number; status: string };
    notificationWorkers: { queueDepth: number; throughputPerSec: number; status: string };
    overallStatus: string;
  };
  externalServices: {
    aiProvider: { provider: string; status: string; latencyMs: number };
    emailProvider: { provider: string; status: string; latencyMs: number };
    storageProvider: { provider: string; status: string; latencyMs: number };
    cdnProvider: { provider: string; status: string; latencyMs: number };
    paymentGateway: { provider: string; status: string; latencyMs: number };
  };
}

export interface DatabaseOverviewData {
  databaseEngine: string;
  databaseVersion: string;
  databaseName: string;
  databaseSizeBytes: number;
  databaseSizePretty: string;
  totalTables: number;
  activeConnections: number;
  idleConnections: number;
  waitingConnections: number;
  totalConnections: number;
  maxConnectionCapacity: number;
  connectionPoolUtilizationPct: number;
  averageQueryLatencyMs: number;
  slowQueryCount: number;
  databaseUptime: string;
  status: string;
}

export interface DatabasePoolItem {
  poolName: string;
  databaseName: string;
  minimumConnections: number;
  maximumConnections: number;
  activeConnections: number;
  idleConnections: number;
  waitingConnections: number;
  connectionAcquisitionTimeMs: number;
  connectionTimeoutMs: number;
  idleTimeoutMs: number;
  poolHealth: string;
  sslEnabled: boolean;
}

export interface DatabasePerformanceData {
  slowQueries: Array<{
    pid: number;
    userName: string;
    applicationName: string;
    durationMs: number;
    state: string;
    queryPreview: string;
  }>;
  indexUsage: Array<{
    tableName: string;
    sequentialScans: number;
    indexScans: number;
    indexHitRatio: number;
  }>;
  tableSizes: Array<{
    tableName: string;
    estimatedRows: number;
    totalBytes: number;
    totalSizePretty: string;
    tableSizePretty: string;
    indexSizePretty: string;
  }>;
}

export interface DatabasePartitionItem {
  partitionName: string;
  parentTable: string;
  boundary: string;
  sizeBytes: number;
  sizePretty: string;
  estimatedRows: number;
  status: string;
}

export interface DatabasePartitionsData {
  parentTable: string;
  partitionStrategy: string;
  partitions: DatabasePartitionItem[];
  policies: Array<{
    id: string;
    tableName: string;
    strategy: string;
    retentionMonths: number;
    autoCreateMonthsAhead: number;
    archiveStorage: string;
    isActive: boolean;
    lastEvaluatedAt: string | null;
  }>;
}

export interface MaintenanceWindowItem {
  id: string;
  title: string;
  description: string | null;
  maintenanceMode: 'platform_wide' | 'api' | 'ai_generation' | 'rendering' | 'database' | 'storage';
  affectedServices: string[];
  startTime: string;
  endTime: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'canceled';
  maintenanceMessage: string;
  notifyUsers: boolean;
  startedAt: string | null;
  completedAt: string | null;
  canceledAt: string | null;
  createdBy: string;
  createdAt: string;
}

export interface MaintenanceResponse {
  status: {
    isMaintenanceActive: boolean;
    activeWindow: MaintenanceWindowItem | null;
  };
  windows: MaintenanceWindowItem[];
}

export interface BackupJobItem {
  id: string;
  name: string;
  backupType: 'full' | 'incremental' | 'differential' | 'database' | 'assets' | 'configuration';
  source: string;
  sizeBytes: number;
  storageDestination: string;
  filePath: string;
  checksum: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'canceled';
  verificationStatus: 'unverified' | 'verified' | 'failed';
  verifiedAt: string | null;
  retentionUntil: string | null;
  metadata?: Record<string, any>;
  errorMessage?: string | null;
  startedAt: string;
  completedAt: string | null;
  createdBy: string;
}

export interface BackupScheduleItem {
  id: string;
  name: string;
  backupType: string;
  cronExpression: string;
  retentionDays: number;
  storageDestination: string;
  isEnabled: boolean;
  nextRunAt: string | null;
}

export interface BackupsResponse {
  backups: BackupJobItem[];
  schedules: BackupScheduleItem[];
}

export interface BackupMetricsData {
  totalBackups: number;
  successfulBackups: number;
  failedBackups: number;
  successRatePct: number;
  totalStorageBytes: number;
  lastSuccessfulBackup: string | null;
  nextScheduledBackup: string;
}

// =============================================================================
// My Account & Profile Data Types
// =============================================================================

export interface UserProfileData {
  userId: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  username: string;
  phoneNumber: string;
  jobTitle: string;
  companyName: string;
  department: string;
  country: string;
  state: string;
  city: string;
  timezone: string;
  preferredLanguage: string;
  biography: string;
  isActive: boolean;
  accountStatus: string;
  accountType: string;
  assignedRole: string;
  allRoles: string[];
  organization: string;
  organizationId: string | null;
  workspace: string;
  workspaceId: string | null;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Security2faStatus {
  mfaEnabled: boolean;
  enrolledAt: string | null;
  remainingRecoveryCodes: number;
}

export interface Setup2faResponse {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

export interface UserSessionItem {
  id: string;
  deviceName: string;
  browser: string;
  os: string;
  ipAddress: string;
  location: string;
  loginDate: string;
  lastActivity: string;
  status: 'active' | 'expired' | 'revoked';
  isCurrent: boolean;
}

export interface UserLoginHistoryItem {
  id: string;
  eventType: string;
  ipAddress: string;
  deviceName: string;
  browser: string;
  os: string;
  location: string;
  status: 'success' | 'failure' | 'warning';
  failureReason: string | null;
  createdAt: string;
}

export interface SecurityDashboardData {
  passwordStatus: string;
  lastPasswordChange: string;
  twoFactorEnabled: boolean;
  activeSessionCount: number;
  securityScore: number;
  recentEvents: {
    id: string;
    eventType: string;
    description: string;
    severity: string;
    ipAddress: string;
    createdAt: string;
  }[];
}

export interface NotificationPreferenceItem {
  key: string;
  group: string;
  label: string;
  description: string;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  pushEnabled: boolean;
  frequency: 'instant' | 'daily_digest' | 'weekly_digest' | 'disabled';
  isMandatory: boolean;
}

export interface NotificationGroup {
  label: string;
  items: NotificationPreferenceItem[];
}

export interface NotificationPreferencesResponse {
  global: {
    inAppEnabled: boolean;
    emailEnabled: boolean;
    pushEnabled: boolean;
    notificationSound: boolean;
    emailFrequency: string;
    digestFrequency: string;
    quietHoursEnabled: boolean;
    quietHoursStart: string;
    quietHoursEnd: string;
    quietHoursTimezone: string;
  };
  groups: Record<string, NotificationGroup>;
}

export interface PersonalApiTokenItem {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  status: 'active' | 'expired' | 'revoked';
}

export interface PersonalApiTokenCreateResult {
  plaintextToken: string;
  token: PersonalApiTokenItem;
}

export interface PersonalApiTokenScope {
  id: string;
  label: string;
  description: string;
}

export interface PersonalApiTokenUsageItem {
  id: string;
  endpoint: string;
  method: string;
  statusCode: number;
  ipAddress: string;
  userAgent: string;
  responseTimeMs: number;
  createdAt: string;
}

export interface PersonalApiTokenAnalytics {
  totalTokens: number;
  activeTokens: number;
  revokedTokens: number;
  expiredTokens: number;
  totalRequests: number;
  lastRequestAt: string | null;
}










