import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('photographer'), // super_admin | photographer | customer | support_admin
    status: text('status').notNull().default('active'), // active | suspended | pending
    preferredLang: text('preferred_lang').notNull().default('en'), // en | so
    avatarUrl: text('avatar_url'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('users_role_idx').on(table.role),
    index('users_status_idx').on(table.status),
  ]
);

export const photographerProfiles = pgTable(
  'photographer_profiles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    studioName: text('studio_name').notNull(),
    slug: text('slug').notNull().unique(),
    phone: text('phone'),
    city: text('city'),
    country: text('country'),
    storageUsedBytes: bigint('storage_used_bytes', { mode: 'number' }).notNull().default(0),
    storageLimitBytes: bigint('storage_limit_bytes', { mode: 'number' }).notNull().default(5368709120), // 5 GB
    accountStatus: text('account_status').notNull().default('active'), // active | grace_period | suspended
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('photographer_status_idx').on(table.accountStatus),
  ]
);

export const plans = pgTable(
  'plans',
  {
    id: serial('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    nameSo: text('name_so').notNull(),
    billingModel: text('billing_model').notNull(), // monthly | per_event
    priceCents: integer('price_cents').notNull(),
    currency: text('currency').notNull().default('USD'),
    storageLimitBytes: bigint('storage_limit_bytes', { mode: 'number' }).notNull(),
    maxEvents: integer('max_events'),
    maxPhotosPerEvent: integer('max_photos_per_event'),
    eventDurationDays: integer('event_duration_days'), // for per_event plans
    gracePeriodDays: integer('grace_period_days').notNull().default(5),
    autoRenewSupported: boolean('auto_renew_supported').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    description: text('description').notNull(),
    descriptionSo: text('description_so').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('plans_billing_model_idx').on(table.billingModel),
    index('plans_active_idx').on(table.isActive),
  ]
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    photographerId: integer('photographer_id')
      .references(() => photographerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    planId: integer('plan_id')
      .references(() => plans.id)
      .notNull(),
    eventId: integer('event_id'), // populated for per_event subscriptions
    billingModel: text('billing_model').notNull(), // monthly | per_event
    status: text('status').notNull().default('active'), // active | grace_period | expired | suspended | pending_payment | cancelled
    startsAt: timestamp('starts_at').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    graceEndsAt: timestamp('grace_ends_at'),
    autoRenew: boolean('auto_renew').notNull().default(false),
    expiryReminderSentAt: timestamp('expiry_reminder_sent_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('subscriptions_photographer_idx').on(table.photographerId),
    index('subscriptions_status_idx').on(table.status),
    index('subscriptions_expires_idx').on(table.expiresAt),
  ]
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    photographerId: integer('photographer_id')
      .references(() => photographerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    planId: integer('plan_id')
      .references(() => plans.id)
      .notNull(),
    subscriptionId: integer('subscription_id').references(() => subscriptions.id),
    eventId: integer('event_id'),
    method: text('method').notNull(), // manual | online
    provider: text('provider').notNull(), // evc_plus | zaad | bank_transfer | stripe | manual_other
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull().default('USD'),
    status: text('status').notNull().default('pending'), // pending | approved | rejected | verified | failed
    transactionRef: text('transaction_ref').notNull(),
    externalEventId: text('external_event_id').unique(), // webhook idempotency key
    proofNote: text('proof_note'),
    proofFileUrl: text('proof_file_url'),
    reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
    reviewedAt: timestamp('reviewed_at'),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('payments_photographer_idx').on(table.photographerId),
    index('payments_status_idx').on(table.status),
    index('payments_method_idx').on(table.method),
    index('payments_tx_ref_idx').on(table.transactionRef),
  ]
);

export const events = pgTable(
  'events',
  {
    id: serial('id').primaryKey(),
    photographerId: integer('photographer_id')
      .references(() => photographerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    eventCode: text('event_code').notNull().unique(),
    eventType: text('event_type').notNull().default('wedding'), // wedding | conference | graduation | corporate | portrait
    location: text('location').notNull(),
    eventDate: text('event_date').notNull(),
    coverImageUrl: text('cover_image_url'),
    qrToken: text('qr_token').notNull().unique(),
    subscriptionStatus: text('subscription_status').notNull().default('active'), // active | pending_payment | expired
    accessExpiresAt: timestamp('access_expires_at'),
    isPublished: boolean('is_published').notNull().default(true),
    scanCount: integer('scan_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('events_photographer_idx').on(table.photographerId),
    index('events_status_idx').on(table.subscriptionStatus),
  ]
);

export const participants = pgTable(
  'participants',
  {
    id: serial('id').primaryKey(),
    photographerId: integer('photographer_id')
      .references(() => photographerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    eventId: integer('event_id')
      .references(() => events.id, { onDelete: 'cascade' })
      .notNull(),
    customerUserId: integer('customer_user_id').references(() => users.id),
    fullName: text('full_name').notNull(),
    email: text('email'),
    phone: text('phone'),
    photoCode: text('photo_code').notNull(),
    galleryPin: text('gallery_pin').notNull(),
    qrAccessToken: text('qr_access_token').notNull().unique(),
    lastAccessedAt: timestamp('last_accessed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('participants_photographer_idx').on(table.photographerId),
    index('participants_event_idx').on(table.eventId),
    index('participants_code_idx').on(table.photoCode),
  ]
);

export const photoAssets = pgTable(
  'photo_assets',
  {
    id: serial('id').primaryKey(),
    photographerId: integer('photographer_id')
      .references(() => photographerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    eventId: integer('event_id')
      .references(() => events.id, { onDelete: 'cascade' })
      .notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    storageUrl: text('storage_url').notNull(),
    manualPhotoCode: text('manual_photo_code'),
    isWatermarked: boolean('is_watermarked').notNull().default(false),
    downloadCount: integer('download_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('photo_assets_photographer_idx').on(table.photographerId),
    index('photo_assets_event_idx').on(table.eventId),
    index('photo_assets_code_idx').on(table.manualPhotoCode),
  ]
);

export const photoAssignments = pgTable(
  'photo_assignments',
  {
    id: serial('id').primaryKey(),
    photographerId: integer('photographer_id')
      .references(() => photographerProfiles.id, { onDelete: 'cascade' })
      .notNull(),
    eventId: integer('event_id')
      .references(() => events.id, { onDelete: 'cascade' })
      .notNull(),
    photoAssetId: integer('photo_asset_id')
      .references(() => photoAssets.id, { onDelete: 'cascade' })
      .notNull(),
    participantId: integer('participant_id')
      .references(() => participants.id, { onDelete: 'cascade' })
      .notNull(),
    assignedCode: text('assigned_code').notNull(),
    assignedByUserId: integer('assigned_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('photo_assignments_photographer_idx').on(table.photographerId),
    index('photo_assignments_participant_idx').on(table.participantId),
    index('photo_assignments_asset_idx').on(table.photoAssetId),
  ]
);

export const supportTickets = pgTable(
  'support_tickets',
  {
    id: serial('id').primaryKey(),
    photographerId: integer('photographer_id').references(() => photographerProfiles.id, {
      onDelete: 'set null',
    }),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    assignedToUserId: integer('assigned_to_user_id').references(() => users.id),
    subject: text('subject').notNull(),
    category: text('category').notNull().default('technical'), // billing | technical | storage | gallery_access
    priority: text('priority').notNull().default('medium'), // low | medium | high | urgent
    status: text('status').notNull().default('open'), // open | in_progress | resolved | closed
    description: text('description').notNull(),
    resolutionNote: text('resolution_note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('tickets_status_idx').on(table.status),
    index('tickets_photographer_idx').on(table.photographerId),
  ]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    targetRole: text('target_role'), // super_admin | photographer | support_admin | customer
    photographerId: integer('photographer_id').references(() => photographerProfiles.id, {
      onDelete: 'cascade',
    }),
    title: text('title').notNull(),
    titleSo: text('title_so').notNull(),
    message: text('message').notNull(),
    messageSo: text('message_so').notNull(),
    type: text('type').notNull().default('system'), // payment | subscription | expiry_reminder | support | system
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_user_idx').on(table.userId),
    index('notifications_role_idx').on(table.targetRole),
    index('notifications_photographer_idx').on(table.photographerId),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => users.id),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    photographerId: integer('photographer_id').references(() => photographerProfiles.id),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    details: text('details').notNull(),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_action_idx').on(table.action),
    index('audit_logs_photographer_idx').on(table.photographerId),
    index('audit_logs_created_idx').on(table.createdAt),
  ]
);

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const usersRelations = relations(users, ({ one, many }) => ({
  photographerProfile: one(photographerProfiles, {
    fields: [users.id],
    references: [photographerProfiles.userId],
  }),
  tickets: many(supportTickets),
  notifications: many(notifications),
}));

export const photographerProfilesRelations = relations(photographerProfiles, ({ one, many }) => ({
  user: one(users, {
    fields: [photographerProfiles.userId],
    references: [users.id],
  }),
  subscriptions: many(subscriptions),
  payments: many(payments),
  events: many(events),
  participants: many(participants),
  photoAssets: many(photoAssets),
}));

export const plansRelations = relations(plans, ({ many }) => ({
  subscriptions: many(subscriptions),
  payments: many(payments),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  photographer: one(photographerProfiles, {
    fields: [subscriptions.photographerId],
    references: [photographerProfiles.id],
  }),
  plan: one(plans, {
    fields: [subscriptions.planId],
    references: [plans.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  photographer: one(photographerProfiles, {
    fields: [payments.photographerId],
    references: [photographerProfiles.id],
  }),
  plan: one(plans, {
    fields: [payments.planId],
    references: [plans.id],
  }),
  subscription: one(subscriptions, {
    fields: [payments.subscriptionId],
    references: [subscriptions.id],
  }),
}));

export const eventsRelations = relations(events, ({ one, many }) => ({
  photographer: one(photographerProfiles, {
    fields: [events.photographerId],
    references: [photographerProfiles.id],
  }),
  participants: many(participants),
  photoAssets: many(photoAssets),
}));

export const participantsRelations = relations(participants, ({ one, many }) => ({
  photographer: one(photographerProfiles, {
    fields: [participants.photographerId],
    references: [photographerProfiles.id],
  }),
  event: one(events, {
    fields: [participants.eventId],
    references: [events.id],
  }),
  assignments: many(photoAssignments),
}));

export const photoAssetsRelations = relations(photoAssets, ({ one, many }) => ({
  photographer: one(photographerProfiles, {
    fields: [photoAssets.photographerId],
    references: [photographerProfiles.id],
  }),
  event: one(events, {
    fields: [photoAssets.eventId],
    references: [events.id],
  }),
  assignments: many(photoAssignments),
}));

export const photoAssignmentsRelations = relations(photoAssignments, ({ one }) => ({
  photographer: one(photographerProfiles, {
    fields: [photoAssignments.photographerId],
    references: [photographerProfiles.id],
  }),
  event: one(events, {
    fields: [photoAssignments.eventId],
    references: [events.id],
  }),
  photoAsset: one(photoAssets, {
    fields: [photoAssignments.photoAssetId],
    references: [photoAssets.id],
  }),
  participant: one(participants, {
    fields: [photoAssignments.participantId],
    references: [participants.id],
  }),
}));
