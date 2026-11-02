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
export interface Org { id: string; name: string; slug: string; brand_color?: string | null; logo_url?: string | null; data_residency?: string; role?: Role; created_at: string }
export interface Member { id: string; role: Role; joined_at: string | null; invited_at: string | null; user_id: string; email: string; display_name: string; avatar_url: string | null }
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
export interface AiRequest { id: string; project_id: string; object_id: string | null; prompt: string; animation_type: string | null; motion_style: string | null; motion_intensity: number | null; duration_ms: number | null; status: 'queued' | 'processing' | 'succeeded' | 'failed'; result_payload: any; error_message: string | null; tokens_used: number | null; requested_at: string; completed_at: string | null }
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
