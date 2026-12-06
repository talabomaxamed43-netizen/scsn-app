import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  events,
  notifications,
  participants,
  payments,
  photoAssets,
  photographerProfiles,
  plans,
  platformSettings,
  subscriptions,
  supportTickets,
  users,
} from '../db/schema.ts';
import { AuthRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { createNotification, recordAuditLog } from '../services/audit.ts';
import { ensureSeeded } from '../db/seed.ts';

const router = Router();

router.use(requireAuth);

// Overview accessible to super_admin and limited operational summary to support_admin
router.get('/overview', requireRole('super_admin', 'support_admin'), async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const isSuperAdmin = req.authUser?.role === 'super_admin';

    const [
      photographerRows,
      customerCountRes,
      eventCountRes,
      photoStatsRes,
      subRows,
      paymentRows,
      ticketOpenRes,
      recentAuditRows,
    ] = await Promise.all([
      db.select().from(photographerProfiles),
      db.select({ count: sql<number>`count(*)::int` }).from(participants),
      db.select({ count: sql<number>`count(*)::int` }).from(events),
      db
        .select({
          count: sql<number>`count(*)::int`,
          totalBytes: sql<number>`coalesce(sum(${photoAssets.sizeBytes}), 0)::bigint`,
        })
        .from(photoAssets),
      db.select().from(subscriptions),
      db.select().from(payments),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(supportTickets)
        .where(sql`${supportTickets.status} in ('open', 'in_progress')`),
      isSuperAdmin
        ? db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(8)
        : Promise.resolve([]),
    ]);

    const activePhotographers = photographerRows.filter((p) => p.accountStatus === 'active').length;
    const suspendedPhotographers = photographerRows.filter((p) => p.accountStatus === 'suspended').length;
    const gracePhotographers = photographerRows.filter((p) => p.accountStatus === 'grace_period').length;

    const totalStorageUsedBytes = photographerRows.reduce(
      (acc, p) => acc + Number(p.storageUsedBytes || 0),
      0
    );
    const totalStorageLimitBytes = photographerRows.reduce(
      (acc, p) => acc + Number(p.storageLimitBytes || 0),
      0
    );

    const activeSubscriptions = subRows.filter((s) => s.status === 'active').length;
    const graceSubscriptions = subRows.filter((s) => s.status === 'grace_period').length;
    const pendingPayments = paymentRows.filter((p) => p.status === 'pending').length;

    const verifiedRevenueCents = isSuperAdmin
      ? paymentRows
          .filter((p) => p.status === 'approved' || p.status === 'verified')
          .reduce((acc, p) => acc + Number(p.amountCents || 0), 0)
      : null;

    res.json({
      role: req.authUser?.role,
      metrics: {
        totalPhotographers: photographerRows.length,
        activePhotographers,
        gracePhotographers,
        suspendedPhotographers,
        totalCustomers: customerCountRes[0]?.count ?? 0,
        totalEvents: eventCountRes[0]?.count ?? 0,
        totalPhotos: photoStatsRes[0]?.count ?? 0,
        activeSubscriptions,
        graceSubscriptions,
        pendingManualPayments: pendingPayments,
        openSupportTickets: ticketOpenRes[0]?.count ?? 0,
        verifiedRevenueCents,
        totalStorageUsedBytes,
        totalStorageLimitBytes,
      },
      recentAuditLogs: recentAuditRows,
    });
  } catch (error: any) {
    console.error('Admin overview failed:', error);
    res.status(500).json({ error: 'Failed to load platform overview.' });
  }
});

// Photographers Management
router.get('/photographers', requireRole('super_admin', 'support_admin'), async (req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select({
        profile: photographerProfiles,
        user: {
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          status: users.status,
          preferredLang: users.preferredLang,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(photographerProfiles)
      .innerJoin(users, eq(photographerProfiles.userId, users.id))
      .orderBy(desc(photographerProfiles.createdAt));

    const allSubs = await db
      .select({
        sub: subscriptions,
        planName: plans.name,
        planCode: plans.code,
      })
      .from(subscriptions)
      .innerJoin(plans, eq(subscriptions.planId, plans.id))
      .orderBy(desc(subscriptions.createdAt));

    const eventCounts = await db
      .select({
        photographerId: events.photographerId,
        count: sql<number>`count(*)::int`,
      })
      .from(events)
      .groupBy(events.photographerId);

    const eventCountMap = new Map(eventCounts.map((e) => [e.photographerId, e.count]));

    const result = rows.map((r) => {
      const latestSub = allSubs.find(
        (s) => s.sub.photographerId === r.profile.id && s.sub.billingModel === 'monthly'
      );
      return {
        ...r.profile,
        user: r.user,
        eventsCount: eventCountMap.get(r.profile.id) ?? 0,
        activeSubscription: latestSub
          ? {
              ...latestSub.sub,
              planName: latestSub.planName,
              planCode: latestSub.planCode,
            }
          : null,
      };
    });

    res.json({ photographers: result });
  } catch (error) {
    console.error('Failed to list photographers:', error);
    res.status(500).json({ error: 'Failed to fetch photographers.' });
  }
});

router.post('/photographers', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const { email, fullName, studioName, phone, city, country, storageLimitGb, planId } = req.body;
    if (!email || !fullName || !studioName) {
      return res.status(400).json({ error: 'Email, full name, and studio name are required.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    const limitGb = Number(storageLimitGb) > 0 ? Number(storageLimitGb) : 10;
    const limitBytes = Math.round(limitGb * 1024 * 1024 * 1024);

    const created = await db.transaction(async (tx) => {
      const [newUser] = await tx
        .insert(users)
        .values({
          uid: `invited_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          email: normalizedEmail,
          fullName: String(fullName).trim(),
          role: 'photographer',
          status: 'active',
          preferredLang: 'en',
        })
        .returning();

      const slugBase = String(studioName)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');

      const [newProfile] = await tx
        .insert(photographerProfiles)
        .values({
          userId: newUser.id,
          studioName: String(studioName).trim(),
          slug: `${slugBase || 'studio'}-${newUser.id}`,
          phone: phone ? String(phone).trim() : null,
          city: city ? String(city).trim() : null,
          country: country ? String(country).trim() : null,
          storageLimitBytes: limitBytes,
          accountStatus: 'active',
        })
        .returning();

      if (planId) {
        const planRows = await tx.select().from(plans).where(eq(plans.id, Number(planId))).limit(1);
        if (planRows[0]) {
          const p = planRows[0];
          const now = new Date();
          const expires = new Date(now.getTime() + (p.eventDurationDays || 30) * 86400000);
          await tx.insert(subscriptions).values({
            photographerId: newProfile.id,
            planId: p.id,
            billingModel: p.billingModel,
            status: 'active',
            startsAt: now,
            expiresAt: expires,
            graceEndsAt: new Date(expires.getTime() + p.gracePeriodDays * 86400000),
            autoRenew: p.autoRenewSupported,
          });
          await tx
            .update(photographerProfiles)
            .set({ storageLimitBytes: p.storageLimitBytes })
            .where(eq(photographerProfiles.id, newProfile.id));
        }
      }

      return { user: newUser, profile: newProfile };
    });

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'super_admin',
      photographerId: created.profile.id,
      action: 'PHOTOGRAPHER_CREATED',
      targetType: 'photographer_profile',
      targetId: created.profile.id,
      details: `Created photographer tenant ${created.profile.studioName} (${created.user.email})`,
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Create photographer failed:', error);
    res.status(500).json({ error: 'Failed to create photographer tenant.' });
  }
});

router.patch('/photographers/:id', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid photographer ID.' });
    }

    const { accountStatus, storageLimitGb, notes, studioName } = req.body;
    const existing = await db
      .select()
      .from(photographerProfiles)
      .where(eq(photographerProfiles.id, id))
      .limit(1);

    if (!existing[0]) {
      return res.status(404).json({ error: 'Photographer not found.' });
    }

    const updates: Partial<typeof photographerProfiles.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (accountStatus && ['active', 'grace_period', 'suspended'].includes(accountStatus)) {
      updates.accountStatus = accountStatus;
    }
    if (storageLimitGb !== undefined && Number(storageLimitGb) > 0) {
      updates.storageLimitBytes = Math.round(Number(storageLimitGb) * 1024 * 1024 * 1024);
    }
    if (notes !== undefined) {
      updates.notes = String(notes);
    }
    if (studioName) {
      updates.studioName = String(studioName).trim();
    }

    const [updated] = await db
      .update(photographerProfiles)
      .set(updates)
      .where(eq(photographerProfiles.id, id))
      .returning();

    if (accountStatus === 'suspended' || accountStatus === 'active') {
      await db
        .update(users)
        .set({ status: accountStatus === 'suspended' ? 'suspended' : 'active', updatedAt: new Date() })
        .where(eq(users.id, existing[0].userId));

      await createNotification({
        userId: existing[0].userId,
        targetRole: 'photographer',
        photographerId: id,
        title: accountStatus === 'suspended' ? 'Account Suspended' : 'Account Reactivated',
        titleSo: accountStatus === 'suspended' ? 'Akoonkaaga waa la Hakiyay' : 'Akoonkaaga waa la Hawlgeliyay',
        message:
          accountStatus === 'suspended'
            ? 'Your studio account was suspended by administration. Renew your plan or contact support.'
            : 'Your studio account is now active with full access.',
        messageSo:
          accountStatus === 'suspended'
            ? 'Akoonkaaga istuudiyaha waa la hakiyay. Fadlan cusboonaysii rukhsadda ama la xidhiidh taageerada.'
            : 'Akoonkaaga istuudiyaha hadda waa firfircoon yahay.',
        type: 'subscription',
      });
    }

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'super_admin',
      photographerId: id,
      action:
        accountStatus === 'suspended'
          ? 'ACCOUNT_SUSPENDED'
          : accountStatus === 'active'
          ? 'ACCOUNT_REACTIVATED'
          : 'PHOTOGRAPHER_UPDATED',
      targetType: 'photographer_profile',
      targetId: id,
      details: `Updated ${updated.studioName}: status=${updated.accountStatus}, storageLimit=${Math.round(
        Number(updated.storageLimitBytes) / (1024 * 1024 * 1024)
      )}GB`,
    });

    res.json({ photographer: updated });
  } catch (error) {
    console.error('Update photographer failed:', error);
    res.status(500).json({ error: 'Failed to update photographer.' });
  }
});

// Customer Management (Participants across platform)
router.get('/customers', requireRole('super_admin', 'support_admin'), async (req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select({
        participant: participants,
        eventTitle: events.title,
        eventCode: events.eventCode,
        studioName: photographerProfiles.studioName,
      })
      .from(participants)
      .innerJoin(events, eq(participants.eventId, events.id))
      .innerJoin(photographerProfiles, eq(participants.photographerId, photographerProfiles.id))
      .orderBy(desc(participants.createdAt));

    res.json({
      customers: rows.map((r) => ({
        ...r.participant,
        eventTitle: r.eventTitle,
        eventCode: r.eventCode,
        studioName: r.studioName,
      })),
    });
  } catch (error) {
    console.error('Failed to list customers:', error);
    res.status(500).json({ error: 'Failed to load customers.' });
  }
});

// Plans CRUD (Monthly & Per Event)
router.get('/plans', requireRole('super_admin', 'support_admin'), async (_req, res) => {
  try {
    await ensureSeeded();
    const allPlans = await db.select().from(plans).orderBy(plans.billingModel, plans.priceCents);
    res.json({ plans: allPlans });
  } catch (error) {
    console.error('Failed to list plans:', error);
    res.status(500).json({ error: 'Failed to load subscription plans.' });
  }
});

router.post('/plans', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const {
      code,
      name,
      nameSo,
      billingModel,
      priceDollars,
      storageLimitGb,
      maxEvents,
      maxPhotosPerEvent,
      eventDurationDays,
      gracePeriodDays,
      autoRenewSupported,
      description,
      descriptionSo,
    } = req.body;

    if (!code || !name || !billingModel || priceDollars === undefined) {
      return res.status(400).json({ error: 'Code, name, billing model, and price are required.' });
    }
    if (!['monthly', 'per_event'].includes(billingModel)) {
      return res.status(400).json({ error: 'Billing model must be monthly or per_event.' });
    }

    const priceCents = Math.round(Number(priceDollars) * 100);
    const storageBytes = Math.round((Number(storageLimitGb) || 10) * 1024 * 1024 * 1024);

    const [created] = await db
      .insert(plans)
      .values({
        code: String(code).trim().toUpperCase().replace(/\s+/g, '_'),
        name: String(name).trim(),
        nameSo: String(nameSo || name).trim(),
        billingModel,
        priceCents,
        currency: 'USD',
        storageLimitBytes: storageBytes,
        maxEvents: maxEvents ? Number(maxEvents) : null,
        maxPhotosPerEvent: maxPhotosPerEvent ? Number(maxPhotosPerEvent) : null,
        eventDurationDays: billingModel === 'per_event' ? Number(eventDurationDays) || 30 : null,
        gracePeriodDays: Number(gracePeriodDays) >= 0 ? Number(gracePeriodDays) : 5,
        autoRenewSupported: Boolean(autoRenewSupported),
        isActive: true,
        description: String(description || name).trim(),
        descriptionSo: String(descriptionSo || description || name).trim(),
      })
      .returning();

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'super_admin',
      action: 'PLAN_CREATED',
      targetType: 'plan',
      targetId: created.id,
      details: `Created ${created.billingModel} plan ${created.name} ($${(created.priceCents / 100).toFixed(2)})`,
    });

    res.status(201).json({ plan: created });
  } catch (error) {
    console.error('Create plan failed:', error);
    res.status(500).json({ error: 'Failed to create plan.' });
  }
});

router.patch('/plans/:id', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid plan ID.' });
    }

    const {
      name,
      nameSo,
      priceDollars,
      storageLimitGb,
      maxEvents,
      eventDurationDays,
      gracePeriodDays,
      autoRenewSupported,
      isActive,
      description,
      descriptionSo,
    } = req.body;

    const updates: Partial<typeof plans.$inferInsert> = { updatedAt: new Date() };
    if (name !== undefined) updates.name = String(name).trim();
    if (nameSo !== undefined) updates.nameSo = String(nameSo).trim();
    if (priceDollars !== undefined) updates.priceCents = Math.round(Number(priceDollars) * 100);
    if (storageLimitGb !== undefined)
      updates.storageLimitBytes = Math.round(Number(storageLimitGb) * 1024 * 1024 * 1024);
    if (maxEvents !== undefined) updates.maxEvents = maxEvents === '' || maxEvents === null ? null : Number(maxEvents);
    if (eventDurationDays !== undefined)
      updates.eventDurationDays = eventDurationDays === '' || eventDurationDays === null ? null : Number(eventDurationDays);
    if (gracePeriodDays !== undefined) updates.gracePeriodDays = Number(gracePeriodDays);
    if (autoRenewSupported !== undefined) updates.autoRenewSupported = Boolean(autoRenewSupported);
    if (isActive !== undefined) updates.isActive = Boolean(isActive);
    if (description !== undefined) updates.description = String(description).trim();
    if (descriptionSo !== undefined) updates.descriptionSo = String(descriptionSo).trim();

    const [updated] = await db.update(plans).set(updates).where(eq(plans.id, id)).returning();
    if (!updated) {
      return res.status(404).json({ error: 'Plan not found.' });
    }

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'super_admin',
      action: 'PLAN_UPDATED',
      targetType: 'plan',
      targetId: updated.id,
      details: `Updated plan ${updated.name} ($${(updated.priceCents / 100).toFixed(2)}, active=${updated.isActive})`,
    });

    res.json({ plan: updated });
  } catch (error) {
    console.error('Update plan failed:', error);
    res.status(500).json({ error: 'Failed to update plan.' });
  }
});

// Subscriptions Management
router.get('/subscriptions', requireRole('super_admin'), async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select({
        subscription: subscriptions,
        studioName: photographerProfiles.studioName,
        accountStatus: photographerProfiles.accountStatus,
        planName: plans.name,
        planCode: plans.code,
        priceCents: plans.priceCents,
      })
      .from(subscriptions)
      .innerJoin(photographerProfiles, eq(subscriptions.photographerId, photographerProfiles.id))
      .innerJoin(plans, eq(subscriptions.planId, plans.id))
      .orderBy(desc(subscriptions.createdAt));

    res.json({
      subscriptions: rows.map((r) => ({
        ...r.subscription,
        studioName: r.studioName,
        accountStatus: r.accountStatus,
        planName: r.planName,
        planCode: r.planCode,
        priceCents: r.priceCents,
      })),
    });
  } catch (error) {
    console.error('Failed to list subscriptions:', error);
    res.status(500).json({ error: 'Failed to load subscriptions.' });
  }
});

router.post('/subscriptions', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const { photographerId, planId, eventId, autoRenew } = req.body;
    if (!photographerId || !planId) {
      return res.status(400).json({ error: 'Photographer and plan are required.' });
    }

    const [plan] = await db.select().from(plans).where(eq(plans.id, Number(planId))).limit(1);
    const [tenant] = await db
      .select()
      .from(photographerProfiles)
      .where(eq(photographerProfiles.id, Number(photographerId)))
      .limit(1);

    if (!plan || !tenant) {
      return res.status(404).json({ error: 'Photographer or plan not found.' });
    }

    const now = new Date();
    const durationDays = plan.billingModel === 'per_event' ? plan.eventDurationDays || 30 : 30;
    const expiresAt = new Date(now.getTime() + durationDays * 86400000);
    const graceEndsAt = new Date(expiresAt.getTime() + plan.gracePeriodDays * 86400000);

    const [created] = await db.transaction(async (tx) => {
      const [sub] = await tx
        .insert(subscriptions)
        .values({
          photographerId: tenant.id,
          planId: plan.id,
          eventId: eventId ? Number(eventId) : null,
          billingModel: plan.billingModel,
          status: 'active',
          startsAt: now,
          expiresAt,
          graceEndsAt,
          autoRenew: Boolean(autoRenew) && plan.autoRenewSupported,
        })
        .returning();

      await tx
        .update(photographerProfiles)
        .set({
          storageLimitBytes: plan.storageLimitBytes,
          accountStatus: 'active',
          updatedAt: now,
        })
        .where(eq(photographerProfiles.id, tenant.id));

      return [sub];
    });

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'super_admin',
      photographerId: tenant.id,
      action: 'SUBSCRIPTION_ASSIGNED',
      targetType: 'subscription',
      targetId: created.id,
      details: `Assigned ${plan.name} to ${tenant.studioName}`,
    });

    res.status(201).json({ subscription: created });
  } catch (error) {
    console.error('Create subscription failed:', error);
    res.status(500).json({ error: 'Failed to assign subscription.' });
  }
});

router.patch('/subscriptions/:id', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { status, autoRenew, extendDays, sendReminder } = req.body;
    const [existing] = await db.select().from(subscriptions).where(eq(subscriptions.id, id)).limit(1);
    if (!existing) {
      return res.status(404).json({ error: 'Subscription not found.' });
    }

    const updates: Partial<typeof subscriptions.$inferInsert> = { updatedAt: new Date() };
    if (status && ['active', 'grace_period', 'expired', 'suspended', 'cancelled'].includes(status)) {
      updates.status = status;
    }
    if (autoRenew !== undefined) {
      updates.autoRenew = Boolean(autoRenew);
    }
    if (extendDays && Number(extendDays) > 0) {
      const baseDate = existing.expiresAt > new Date() ? existing.expiresAt : new Date();
      const newExpiry = new Date(baseDate.getTime() + Number(extendDays) * 86400000);
      updates.expiresAt = newExpiry;
      updates.graceEndsAt = new Date(newExpiry.getTime() + 5 * 86400000);
      updates.status = 'active';
    }
    if (sendReminder) {
      updates.expiryReminderSentAt = new Date();
    }

    const [updated] = await db
      .update(subscriptions)
      .set(updates)
      .where(eq(subscriptions.id, id))
      .returning();

    if (sendReminder) {
      const [tenant] = await db
        .select()
        .from(photographerProfiles)
        .where(eq(photographerProfiles.id, existing.photographerId))
        .limit(1);
      if (tenant) {
        await createNotification({
          userId: tenant.userId,
          targetRole: 'photographer',
          photographerId: tenant.id,
          title: 'Subscription Expiry Reminder',
          titleSo: 'Xasuusin Dhicitaanka Rukhsadda',
          message: `Your subscription expires on ${updated.expiresAt.toISOString().slice(0, 10)}. Please renew on time.`,
          messageSo: `Rukhsaddaadu waxay dhacaysaa ${updated.expiresAt.toISOString().slice(0, 10)}. Fadlan cusboonaysii.`,
          type: 'expiry_reminder',
        });
      }
    }

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'super_admin',
      photographerId: existing.photographerId,
      action: 'SUBSCRIPTION_UPDATED',
      targetType: 'subscription',
      targetId: id,
      details: `Updated subscription #${id} -> status=${updated.status}`,
    });

    res.json({ subscription: updated });
  } catch (error) {
    console.error('Update subscription failed:', error);
    res.status(500).json({ error: 'Failed to update subscription.' });
  }
});

// Sweep expired & grace period subscriptions
router.post('/subscriptions/sweep-expiry', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const now = new Date();
    const allSubs = await db.select().from(subscriptions);
    let movedToGrace = 0;
    let suspendedCount = 0;

    for (const sub of allSubs) {
      if (sub.status === 'active' && sub.expiresAt < now) {
        const graceEnd = sub.graceEndsAt || new Date(sub.expiresAt.getTime() + 5 * 86400000);
        if (graceEnd > now) {
          await db
            .update(subscriptions)
            .set({ status: 'grace_period', expiryReminderSentAt: now, updatedAt: now })
            .where(eq(subscriptions.id, sub.id));
          await db
            .update(photographerProfiles)
            .set({ accountStatus: 'grace_period', updatedAt: now })
            .where(eq(photographerProfiles.id, sub.photographerId));
          movedToGrace++;
        } else {
          await db
            .update(subscriptions)
            .set({ status: 'suspended', updatedAt: now })
            .where(eq(subscriptions.id, sub.id));
          await db
            .update(photographerProfiles)
            .set({ accountStatus: 'suspended', updatedAt: now })
            .where(eq(photographerProfiles.id, sub.photographerId));
          suspendedCount++;
        }
      } else if (sub.status === 'grace_period' && sub.graceEndsAt && sub.graceEndsAt < now) {
        await db
          .update(subscriptions)
          .set({ status: 'suspended', updatedAt: now })
          .where(eq(subscriptions.id, sub.id));
        await db
          .update(photographerProfiles)
          .set({ accountStatus: 'suspended', updatedAt: now })
          .where(eq(photographerProfiles.id, sub.photographerId));
        suspendedCount++;
      }
    }

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'super_admin',
      action: 'EXPIRY_SWEEP_EXECUTED',
      targetType: 'subscription',
      targetId: 'batch',
      details: `Lifecycle sweep completed: ${movedToGrace} moved to grace period, ${suspendedCount} suspended.`,
    });

    res.json({ movedToGrace, suspendedCount });
  } catch (error) {
    console.error('Expiry sweep failed:', error);
    res.status(500).json({ error: 'Failed to execute expiry sweep.' });
  }
});

// Payments Management & Manual Verification
router.get('/payments', requireRole('super_admin'), async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select({
        payment: payments,
        studioName: photographerProfiles.studioName,
        planName: plans.name,
        billingModel: plans.billingModel,
      })
      .from(payments)
      .innerJoin(photographerProfiles, eq(payments.photographerId, photographerProfiles.id))
      .innerJoin(plans, eq(payments.planId, plans.id))
      .orderBy(desc(payments.createdAt));

    res.json({
      payments: rows.map((r) => ({
        ...r.payment,
        studioName: r.studioName,
        planName: r.planName,
        billingModel: r.billingModel,
      })),
    });
  } catch (error) {
    console.error('Failed to load payments:', error);
    res.status(500).json({ error: 'Failed to load payment records.' });
  }
});

router.post('/payments/:id/review', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { decision, rejectionReason } = req.body;
    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be approved or rejected.' });
    }

    const result = await db.transaction(async (tx) => {
      const [payment] = await tx.select().from(payments).where(eq(payments.id, id)).limit(1);
      if (!payment) {
        return { error: 'Payment not found', status: 404 as const };
      }
      if (payment.method !== 'manual') {
        return { error: 'Only manual payments can be manually reviewed.', status: 400 as const };
      }
      if (payment.status !== 'pending') {
        return { error: 'Payment has already been processed.', status: 409 as const };
      }

      const now = new Date();
      const [updatedPayment] = await tx
        .update(payments)
        .set({
          status: decision,
          reviewedByUserId: req.authUser?.id ?? null,
          reviewedAt: now,
          rejectionReason: decision === 'rejected' ? String(rejectionReason || 'Verification rejected') : null,
          updatedAt: now,
        })
        .where(eq(payments.id, id))
        .returning();

      const [tenant] = await tx
        .select()
        .from(photographerProfiles)
        .where(eq(photographerProfiles.id, payment.photographerId))
        .limit(1);

      const [plan] = await tx.select().from(plans).where(eq(plans.id, payment.planId)).limit(1);

      if (decision === 'approved' && tenant && plan) {
        const durationDays = plan.billingModel === 'per_event' ? plan.eventDurationDays || 30 : 30;
        const expiresAt = new Date(now.getTime() + durationDays * 86400000);
        const graceEndsAt = new Date(expiresAt.getTime() + plan.gracePeriodDays * 86400000);

        let subId = payment.subscriptionId;
        if (subId) {
          await tx
            .update(subscriptions)
            .set({
              planId: plan.id,
              status: 'active',
              startsAt: now,
              expiresAt,
              graceEndsAt,
              updatedAt: now,
            })
            .where(eq(subscriptions.id, subId));
        } else {
          const [newSub] = await tx
            .insert(subscriptions)
            .values({
              photographerId: tenant.id,
              planId: plan.id,
              eventId: payment.eventId,
              billingModel: plan.billingModel,
              status: 'active',
              startsAt: now,
              expiresAt,
              graceEndsAt,
              autoRenew: plan.autoRenewSupported,
            })
            .returning();
          subId = newSub.id;
          await tx.update(payments).set({ subscriptionId: subId }).where(eq(payments.id, id));
        }

        // Reactivate photographer account & apply plan storage limit
        const newLimit = Math.max(Number(tenant.storageLimitBytes), Number(plan.storageLimitBytes));
        await tx
          .update(photographerProfiles)
          .set({
            accountStatus: 'active',
            storageLimitBytes: plan.billingModel === 'monthly' ? plan.storageLimitBytes : newLimit,
            updatedAt: now,
          })
          .where(eq(photographerProfiles.id, tenant.id));

        await tx
          .update(users)
          .set({ status: 'active', updatedAt: now })
          .where(eq(users.id, tenant.userId));

        if (payment.eventId) {
          await tx
            .update(events)
            .set({
              subscriptionStatus: 'active',
              accessExpiresAt: expiresAt,
              updatedAt: now,
            })
            .where(and(eq(events.id, payment.eventId), eq(events.photographerId, tenant.id)));
        }
      }

      return { payment: updatedPayment, tenant, plan };
    });

    if ('error' in result) {
      return res.status(result.status ?? 400).json({ error: result.error });
    }

    if (result.tenant) {
      await createNotification({
        userId: result.tenant.userId,
        targetRole: 'photographer',
        photographerId: result.tenant.id,
        title: decision === 'approved' ? 'Payment Approved & Subscription Active' : 'Manual Payment Rejected',
        titleSo:
          decision === 'approved'
            ? 'Lacag-bixinta Waa La Ansixiyay'
            : 'Lacag-bixinta Gacanta Waa La Diiday',
        message:
          decision === 'approved'
            ? `Payment ${result.payment.transactionRef} was verified. Your ${result.plan?.name} subscription is now active.`
            : `Payment ${result.payment.transactionRef} was rejected: ${result.payment.rejectionReason}`,
        messageSo:
          decision === 'approved'
            ? `Lacagta ${result.payment.transactionRef} waa la xaqiijiyay. Qorshahaagu hadda waa firfircoon yahay.`
            : `Lacagta ${result.payment.transactionRef} waa la diiday: ${result.payment.rejectionReason}`,
        type: 'payment',
      });
    }

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'super_admin',
      photographerId: result.payment.photographerId,
      action: decision === 'approved' ? 'PAYMENT_APPROVED' : 'PAYMENT_REJECTED',
      targetType: 'payment',
      targetId: result.payment.id,
      details: `${decision.toUpperCase()} manual payment ${result.payment.transactionRef} ($${(
        result.payment.amountCents / 100
      ).toFixed(2)})`,
    });

    res.json({ payment: result.payment });
  } catch (error) {
    console.error('Payment review failed:', error);
    res.status(500).json({ error: 'Failed to process payment review.' });
  }
});

// All Events (Platform-wide)
router.get('/events', requireRole('super_admin', 'support_admin'), async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select({
        event: events,
        studioName: photographerProfiles.studioName,
        photoCount: sql<number>`(select count(*)::int from photo_assets where photo_assets.event_id = ${events.id})`,
        participantCount: sql<number>`(select count(*)::int from participants where participants.event_id = ${events.id})`,
      })
      .from(events)
      .innerJoin(photographerProfiles, eq(events.photographerId, photographerProfiles.id))
      .orderBy(desc(events.createdAt));

    res.json({
      events: rows.map((r) => ({
        ...r.event,
        studioName: r.studioName,
        photoCount: r.photoCount,
        participantCount: r.participantCount,
      })),
    });
  } catch (error) {
    console.error('Failed to fetch platform events:', error);
    res.status(500).json({ error: 'Failed to load events.' });
  }
});

// Storage Management
router.get('/storage', requireRole('super_admin'), async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select({
        profile: photographerProfiles,
        photoCount: sql<number>`(select count(*)::int from photo_assets where photo_assets.photographer_id = ${photographerProfiles.id})`,
      })
      .from(photographerProfiles)
      .orderBy(desc(photographerProfiles.storageUsedBytes));

    res.json({
      tenants: rows.map((r) => ({
        ...r.profile,
        photoCount: r.photoCount,
      })),
    });
  } catch (error) {
    console.error('Storage query failed:', error);
    res.status(500).json({ error: 'Failed to load storage telemetry.' });
  }
});

// Revenue Reports
router.get('/reports/revenue', requireRole('super_admin'), async (_req, res) => {
  try {
    await ensureSeeded();
    const allPayments = await db
      .select({
        payment: payments,
        billingModel: plans.billingModel,
        planName: plans.name,
      })
      .from(payments)
      .innerJoin(plans, eq(payments.planId, plans.id))
      .orderBy(desc(payments.createdAt));

    const settled = allPayments.filter(
      (p) => p.payment.status === 'approved' || p.payment.status === 'verified'
    );

    const monthlyTotalCents = settled
      .filter((p) => p.billingModel === 'monthly')
      .reduce((acc, p) => acc + p.payment.amountCents, 0);
    const perEventTotalCents = settled
      .filter((p) => p.billingModel === 'per_event')
      .reduce((acc, p) => acc + p.payment.amountCents, 0);
    const manualTotalCents = settled
      .filter((p) => p.payment.method === 'manual')
      .reduce((acc, p) => acc + p.payment.amountCents, 0);
    const onlineTotalCents = settled
      .filter((p) => p.payment.method === 'online')
      .reduce((acc, p) => acc + p.payment.amountCents, 0);

    const pendingTotalCents = allPayments
      .filter((p) => p.payment.status === 'pending')
      .reduce((acc, p) => acc + p.payment.amountCents, 0);

    // Group by provider
    const byProviderMap = new Map<string, number>();
    for (const row of settled) {
      const prev = byProviderMap.get(row.payment.provider) ?? 0;
      byProviderMap.set(row.payment.provider, prev + row.payment.amountCents);
    }

    res.json({
      summary: {
        totalSettledCents: monthlyTotalCents + perEventTotalCents,
        monthlyTotalCents,
        perEventTotalCents,
        manualTotalCents,
        onlineTotalCents,
        pendingTotalCents,
        transactionCount: settled.length,
      },
      byProvider: Array.from(byProviderMap.entries()).map(([provider, amountCents]) => ({
        provider,
        amountCents,
      })),
    });
  } catch (error) {
    console.error('Revenue report failed:', error);
    res.status(500).json({ error: 'Failed to generate revenue report.' });
  }
});

// Audit Logs
router.get('/audit-logs', requireRole('super_admin'), async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
    res.json({ logs: rows });
  } catch (error) {
    console.error('Audit log query failed:', error);
    res.status(500).json({ error: 'Failed to fetch audit logs.' });
  }
});

// Platform Settings
router.get('/settings', requireRole('super_admin'), async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(platformSettings);
    const settingsObj: Record<string, string> = {};
    for (const row of rows) {
      settingsObj[row.key] = row.value;
    }
    res.json({
      settings: settingsObj,
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
    });
  } catch (error) {
    console.error('Settings load failed:', error);
    res.status(500).json({ error: 'Failed to load platform settings.' });
  }
});

router.put('/settings', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const entries = req.body?.settings;
    if (!entries || typeof entries !== 'object') {
      return res.status(400).json({ error: 'Invalid settings payload.' });
    }

    const allowedKeys = new Set([
      'platform_name',
      'default_currency',
      'default_grace_period_days',
      'expiry_reminder_days_before',
      'auto_suspend_expired',
      'default_storage_limit_gb',
      'evc_plus_merchant',
      'zaad_merchant',
      'bank_transfer_instructions',
      'support_email',
    ]);

    for (const [key, value] of Object.entries(entries)) {
      if (!allowedKeys.has(key)) continue;
      await db
        .insert(platformSettings)
        .values({
          key,
          value: String(value),
          updatedByUserId: req.authUser?.id ?? null,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: platformSettings.key,
          set: {
            value: String(value),
            updatedByUserId: req.authUser?.id ?? null,
            updatedAt: new Date(),
          },
        });
    }

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'super_admin',
      action: 'SETTINGS_UPDATED',
      targetType: 'platform_settings',
      targetId: 'global',
      details: 'Updated global platform configuration and payment instructions.',
    });

    res.json({ ok: true });
  } catch (error) {
    console.error('Settings save failed:', error);
    res.status(500).json({ error: 'Failed to save platform settings.' });
  }
});

// User Roles Management
router.get('/users', requireRole('super_admin'), async (_req, res) => {
  try {
    await ensureSeeded();
    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
    res.json({ users: allUsers });
  } catch (error) {
    console.error('Users list failed:', error);
    res.status(500).json({ error: 'Failed to list users.' });
  }
});

router.patch('/users/:id/role', requireRole('super_admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { role } = req.body;
    if (!['super_admin', 'photographer', 'customer', 'support_admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role.' });
    }
    const [updated] = await db
      .update(users)
      .set({ role, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'User not found.' });
    }

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'super_admin',
      action: 'USER_ROLE_CHANGED',
      targetType: 'user',
      targetId: id,
      details: `Changed role of ${updated.email} to ${role}`,
    });

    res.json({ user: updated });
  } catch (error) {
    console.error('Role update failed:', error);
    res.status(500).json({ error: 'Failed to update user role.' });
  }
});

export default router;
