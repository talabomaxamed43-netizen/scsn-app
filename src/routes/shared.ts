import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router, Request, Response } from 'express';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  events,
  notifications,
  participants,
  payments,
  photoAssets,
  photoAssignments,
  photographerProfiles,
  plans,
  platformSettings,
  subscriptions,
  supportTickets,
  users,
} from '../db/schema.ts';
import { AuthRequest, requireAuth } from '../middleware/auth.ts';
import { createNotification, recordAuditLog } from '../services/audit.ts';
import { ensureSeeded } from '../db/seed.ts';

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
const router = Router();

// Public plans & payment instructions
router.get('/plans/public', async (_req, res) => {
  try {
    await ensureSeeded();
    const activePlans = await db
      .select()
      .from(plans)
      .where(eq(plans.isActive, true))
      .orderBy(plans.billingModel, plans.priceCents);
    res.json({ plans: activePlans });
  } catch (error) {
    console.error('Public plans error:', error);
    res.status(500).json({ error: 'Failed to load plans.' });
  }
});

// Current authenticated session profile
router.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    let tenantList: Array<{ id: number; studioName: string; accountStatus: string }> = [];
    if (user.role === 'super_admin') {
      tenantList = await db
        .select({
          id: photographerProfiles.id,
          studioName: photographerProfiles.studioName,
          accountStatus: photographerProfiles.accountStatus,
        })
        .from(photographerProfiles)
        .orderBy(photographerProfiles.studioName);
    }

    const unreadCountRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(notifications)
      .where(
        and(
          eq(notifications.isRead, false),
          or(
            eq(notifications.userId, user.id),
            eq(notifications.targetRole, user.role)
          )
        )
      );

    res.json({
      user,
      photographerTenant: req.photographerTenant ?? null,
      availableTenants: tenantList,
      unreadNotifications: unreadCountRes[0]?.count ?? 0,
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
    });
  } catch (error) {
    console.error('/api/me error:', error);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

router.patch('/me/preferences', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const { preferredLang, fullName } = req.body;
    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (preferredLang && ['en', 'so'].includes(preferredLang)) {
      updates.preferredLang = preferredLang;
    }
    if (fullName && String(fullName).trim()) {
      updates.fullName = String(fullName).trim();
    }
    const [updated] = await db.update(users).set(updates).where(eq(users.id, user.id)).returning();
    res.json({ user: updated });
  } catch (error) {
    console.error('Preference update error:', error);
    res.status(500).json({ error: 'Failed to save preferences.' });
  }
});

// Notifications (Role & User Scoped)
router.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = await db
      .select()
      .from(notifications)
      .where(
        user.role === 'super_admin'
          ? or(eq(notifications.userId, user.id), eq(notifications.targetRole, 'super_admin'))
          : eq(notifications.userId, user.id)
      )
      .orderBy(desc(notifications.createdAt))
      .limit(40);
    res.json({ notifications: rows });
  } catch (error) {
    console.error('Notifications fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch notifications.' });
  }
});

router.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const user = req.authUser!;
    const [existing] = await db.select().from(notifications).where(eq(notifications.id, id)).limit(1);
    if (!existing) return res.status(404).json({ error: 'Notification not found.' });

    const canMark =
      existing.userId === user.id ||
      (user.role === 'super_admin' && existing.targetRole === 'super_admin');
    if (!canMark) return res.status(403).json({ error: 'Forbidden' });

    await db.update(notifications).set({ isRead: true }).where(eq(notifications.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Failed to update notification.' });
  }
});

// Support Tickets (Super Admin & Support Admin see all; Photographer/Customer see own)
router.get('/support/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const user = req.authUser!;
    const isStaff = user.role === 'super_admin' || user.role === 'support_admin';

    const rows = await db
      .select({
        ticket: supportTickets,
        requesterName: users.fullName,
        requesterEmail: users.email,
        studioName: photographerProfiles.studioName,
      })
      .from(supportTickets)
      .innerJoin(users, eq(supportTickets.userId, users.id))
      .leftJoin(photographerProfiles, eq(supportTickets.photographerId, photographerProfiles.id))
      .where(isStaff ? undefined : eq(supportTickets.userId, user.id))
      .orderBy(desc(supportTickets.createdAt));

    res.json({
      tickets: rows.map((r) => ({
        ...r.ticket,
        requesterName: r.requesterName,
        requesterEmail: r.requesterEmail,
        studioName: r.studioName,
      })),
    });
  } catch (error) {
    console.error('Tickets load error:', error);
    res.status(500).json({ error: 'Failed to load support tickets.' });
  }
});

router.post('/support/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const { subject, category, priority, description } = req.body;
    if (!subject || !description) {
      return res.status(400).json({ error: 'Subject and description are required.' });
    }

    const [created] = await db
      .insert(supportTickets)
      .values({
        photographerId: req.photographerTenant?.id ?? null,
        userId: user.id,
        subject: String(subject).trim(),
        category: ['billing', 'technical', 'storage', 'gallery_access'].includes(category)
          ? category
          : 'technical',
        priority: ['low', 'medium', 'high', 'urgent'].includes(priority) ? priority : 'medium',
        status: 'open',
        description: String(description).trim(),
      })
      .returning();

    await createNotification({
      targetRole: 'super_admin',
      photographerId: req.photographerTenant?.id ?? null,
      title: `New Support Ticket: ${created.subject}`,
      titleSo: `Codsi Taageero Cusub: ${created.subject}`,
      message: `${user.fullName} opened a ${created.priority} priority ticket.`,
      messageSo: `${user.fullName} wuxuu furay codsi taageero oo ahmiyad leh.`,
      type: 'support',
    });

    res.status(201).json({ ticket: created });
  } catch (error) {
    console.error('Create ticket error:', error);
    res.status(500).json({ error: 'Failed to create support ticket.' });
  }
});

router.patch('/support/tickets/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    if (user.role !== 'super_admin' && user.role !== 'support_admin') {
      return res.status(403).json({ error: 'Only Support Admin or Super Admin can update ticket status.' });
    }
    const id = Number(req.params.id);
    const { status, resolutionNote } = req.body;

    const updates: Partial<typeof supportTickets.$inferInsert> = {
      updatedAt: new Date(),
      assignedToUserId: user.id,
    };
    if (status && ['open', 'in_progress', 'resolved', 'closed'].includes(status)) {
      updates.status = status;
    }
    if (resolutionNote !== undefined) {
      updates.resolutionNote = String(resolutionNote).trim();
    }

    const [updated] = await db
      .update(supportTickets)
      .set(updates)
      .where(eq(supportTickets.id, id))
      .returning();

    if (!updated) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }

    await recordAuditLog({
      actorUserId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      photographerId: updated.photographerId,
      action: 'SUPPORT_TICKET_UPDATED',
      targetType: 'support_ticket',
      targetId: updated.id,
      details: `Ticket #${updated.id} moved to ${updated.status}`,
    });

    res.json({ ticket: updated });
  } catch (error) {
    console.error('Update ticket error:', error);
    res.status(500).json({ error: 'Failed to update ticket.' });
  }
});

// Online Payment Checkout (Strict Server-Side Verification — Never trusts client success)
router.post('/payments/online/checkout', requireAuth, async (req: AuthRequest, res) => {
  try {
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!stripeKey || !webhookSecret) {
      return res.status(503).json({
        error:
          'Online payment gateway is not configured. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in server environment secrets, or submit a verified Manual Payment.',
        configured: false,
      });
    }

    const tenant = req.photographerTenant;
    if (!tenant) {
      return res.status(403).json({ error: 'Photographer tenant profile required.' });
    }

    const { planId, eventId } = req.body;
    const [plan] = await db
      .select()
      .from(plans)
      .where(and(eq(plans.id, Number(planId)), eq(plans.isActive, true)))
      .limit(1);

    if (!plan) {
      return res.status(404).json({ error: 'Selected plan not found.' });
    }

    const appUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const body = new URLSearchParams({
      mode: 'payment',
      success_url: `${appUrl}/?checkout=pending_webhook`,
      cancel_url: `${appUrl}/?checkout=cancelled`,
      'line_items[0][price_data][currency]': plan.currency.toLowerCase(),
      'line_items[0][price_data][product_data][name]': `SnapQR - ${plan.name}`,
      'line_items[0][price_data][unit_amount]': String(plan.priceCents),
      'line_items[0][quantity]': '1',
      'metadata[photographerId]': String(tenant.id),
      'metadata[planId]': String(plan.id),
      'metadata[eventId]': eventId ? String(eventId) : '',
    });

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const sessionData = (await stripeRes.json()) as { id?: string; url?: string; error?: { message?: string } };
    if (!stripeRes.ok || !sessionData.url) {
      return res.status(502).json({
        error: sessionData.error?.message || 'Payment gateway failed to create checkout session.',
      });
    }

    res.json({
      checkoutUrl: sessionData.url,
      sessionId: sessionData.id,
      note: 'Subscription activates only after signed webhook verification.',
    });
  } catch (error) {
    console.error('Online checkout error:', error);
    res.status(500).json({ error: 'Failed to initiate online checkout.' });
  }
});

// Signed Stripe Webhook Handler (must be passed raw Buffer body)
export async function handleStripeWebhook(req: Request, res: Response) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return res.status(503).json({ error: 'Webhook secret is not configured.' });
  }

  const sigHeader = req.headers['stripe-signature'];
  if (!sigHeader || typeof sigHeader !== 'string') {
    return res.status(400).json({ error: 'Missing Stripe-Signature header.' });
  }

  const rawBody = req.body instanceof Buffer ? req.body.toString('utf8') : '';
  if (!rawBody) {
    return res.status(400).json({ error: 'Empty webhook payload.' });
  }

  // Verify Stripe HMAC-SHA256 signature
  const parts = Object.fromEntries(sigHeader.split(',').map((p) => p.split('=')));
  const timestamp = Number(parts.t);
  const signature = parts.v1;
  if (!timestamp || !signature || Math.abs(Date.now() / 1000 - timestamp) > 300) {
    return res.status(400).json({ error: 'Invalid or expired webhook timestamp.' });
  }

  const expectedSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex');

  const sigBuffer = Buffer.from(signature, 'hex');
  const expectedBuffer = Buffer.from(expectedSig, 'hex');
  if (sigBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
    return res.status(400).json({ error: 'Webhook signature verification failed.' });
  }

  try {
    const event = JSON.parse(rawBody);
    if (event.type === 'checkout.session.completed') {
      const session = event.data?.object || {};
      const externalEventId = String(event.id);
      const photographerId = Number(session.metadata?.photographerId);
      const planId = Number(session.metadata?.planId);
      const eventId = session.metadata?.eventId ? Number(session.metadata.eventId) : null;

      if (!photographerId || !planId) {
        return res.status(400).json({ error: 'Missing tenant metadata in webhook.' });
      }

      // Duplicate processing guard via externalEventId unique constraint
      const existing = await db
        .select()
        .from(payments)
        .where(eq(payments.externalEventId, externalEventId))
        .limit(1);

      if (existing.length > 0) {
        return res.json({ received: true, duplicate: true });
      }

      await db.transaction(async (tx) => {
        const [plan] = await tx.select().from(plans).where(eq(plans.id, planId)).limit(1);
        const [tenant] = await tx
          .select()
          .from(photographerProfiles)
          .where(eq(photographerProfiles.id, photographerId))
          .limit(1);
        if (!plan || !tenant) return;

        const now = new Date();
        const durationDays = plan.billingModel === 'per_event' ? plan.eventDurationDays || 30 : 30;
        const expiresAt = new Date(now.getTime() + durationDays * 86400000);

        const [sub] = await tx
          .insert(subscriptions)
          .values({
            photographerId: tenant.id,
            planId: plan.id,
            eventId,
            billingModel: plan.billingModel,
            status: 'active',
            startsAt: now,
            expiresAt,
            graceEndsAt: new Date(expiresAt.getTime() + plan.gracePeriodDays * 86400000),
            autoRenew: plan.autoRenewSupported,
          })
          .returning();

        await tx.insert(payments).values({
          photographerId: tenant.id,
          planId: plan.id,
          subscriptionId: sub.id,
          eventId,
          method: 'online',
          provider: 'stripe',
          amountCents: Number(session.amount_total) || plan.priceCents,
          currency: plan.currency,
          status: 'verified',
          transactionRef: String(session.payment_intent || session.id),
          externalEventId,
          proofNote: 'Verified via signed Stripe webhook',
          reviewedAt: now,
        });

        await tx
          .update(photographerProfiles)
          .set({
            accountStatus: 'active',
            storageLimitBytes: plan.storageLimitBytes,
            updatedAt: now,
          })
          .where(eq(photographerProfiles.id, tenant.id));
      });
    }

    res.json({ received: true });
  } catch (error) {
    console.error('Stripe webhook processing error:', error);
    res.status(500).json({ error: 'Webhook processing failed.' });
  }
}

// Customer Private Gallery Access (QR Token OR EventCode + PhotoCode + PIN)
router.get('/gallery/access', async (req, res) => {
  try {
    await ensureSeeded();
    const { qrToken, eventCode, photoCode, pin } = req.query;

    let participantRow: typeof participants.$inferSelect | undefined;
    let eventRow: typeof events.$inferSelect | undefined;

    if (qrToken && typeof qrToken === 'string') {
      const [p] = await db
        .select()
        .from(participants)
        .where(eq(participants.qrAccessToken, qrToken.trim()))
        .limit(1);
      if (p) {
        participantRow = p;
        const [ev] = await db.select().from(events).where(eq(events.id, p.eventId)).limit(1);
        eventRow = ev;
      }
    } else if (
      eventCode &&
      photoCode &&
      pin &&
      typeof eventCode === 'string' &&
      typeof photoCode === 'string' &&
      typeof pin === 'string'
    ) {
      const [ev] = await db
        .select()
        .from(events)
        .where(eq(events.eventCode, eventCode.trim().toUpperCase()))
        .limit(1);

      if (ev) {
        const [p] = await db
          .select()
          .from(participants)
          .where(
            and(
              eq(participants.eventId, ev.id),
              eq(participants.photoCode, photoCode.trim().toUpperCase()),
              eq(participants.galleryPin, pin.trim())
            )
          )
          .limit(1);
        if (p) {
          participantRow = p;
          eventRow = ev;
        }
      }
    } else {
      return res.status(400).json({
        error: 'Provide either a participant QR token or Event Code, Photo Code, and PIN.',
      });
    }

    if (!participantRow || !eventRow) {
      return res.status(404).json({
        error: 'No private gallery matched those credentials. Verify your Event Code, Photo Code, and PIN.',
      });
    }

    if (
      eventRow.subscriptionStatus !== 'active' ||
      (eventRow.accessExpiresAt && eventRow.accessExpiresAt < new Date())
    ) {
      return res.status(403).json({
        error: 'This event gallery access has expired. Contact your photographer.',
      });
    }

    const [studio] = await db
      .select({ studioName: photographerProfiles.studioName })
      .from(photographerProfiles)
      .where(eq(photographerProfiles.id, eventRow.photographerId))
      .limit(1);

    // Fetch strictly assigned photos OR photos matching the participant's manualPhotoCode within the SAME tenant & event
    const assignedRows = await db
      .select({ photoAssetId: photoAssignments.photoAssetId })
      .from(photoAssignments)
      .where(
        and(
          eq(photoAssignments.participantId, participantRow.id),
          eq(photoAssignments.photographerId, eventRow.photographerId)
        )
      );

    const assignedIds = assignedRows.map((a) => a.photoAssetId);

    const photoRows = await db
      .select()
      .from(photoAssets)
      .where(
        and(
          eq(photoAssets.photographerId, eventRow.photographerId),
          eq(photoAssets.eventId, eventRow.id),
          assignedIds.length > 0
            ? or(
                inArray(photoAssets.id, assignedIds),
                eq(photoAssets.manualPhotoCode, participantRow.photoCode)
              )
            : eq(photoAssets.manualPhotoCode, participantRow.photoCode)
        )
      )
      .orderBy(desc(photoAssets.createdAt));

    // Record gallery scan & access timestamp
    await db
      .update(events)
      .set({ scanCount: sql`${events.scanCount} + 1` })
      .where(eq(events.id, eventRow.id));
    await db
      .update(participants)
      .set({ lastAccessedAt: new Date() })
      .where(eq(participants.id, participantRow.id));

    res.json({
      event: {
        id: eventRow.id,
        title: eventRow.title,
        eventCode: eventRow.eventCode,
        eventDate: eventRow.eventDate,
        location: eventRow.location,
        studioName: studio?.studioName || 'SnapQR Studio',
      },
      participant: {
        id: participantRow.id,
        fullName: participantRow.fullName,
        photoCode: participantRow.photoCode,
      },
      photos: photoRows,
    });
  } catch (error) {
    console.error('Private gallery access error:', error);
    res.status(500).json({ error: 'Failed to open private gallery.' });
  }
});

// Safe upload file serving with path confinement
router.get('/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  const resolved = path.resolve(UPLOAD_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'File not found.' });
  }
  res.sendFile(resolved);
});

// Download counter increment for gallery photos
router.post('/gallery/photo/:id/download', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { qrToken } = req.body;
    if (!qrToken) {
      return res.status(401).json({ error: 'Gallery token required.' });
    }
    const [participant] = await db
      .select()
      .from(participants)
      .where(eq(participants.qrAccessToken, String(qrToken)))
      .limit(1);
    if (!participant) {
      return res.status(403).json({ error: 'Unauthorized gallery download.' });
    }
    await db
      .update(photoAssets)
      .set({ downloadCount: sql`${photoAssets.downloadCount} + 1` })
      .where(and(eq(photoAssets.id, id), eq(photoAssets.eventId, participant.eventId)));
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to track download.' });
  }
});

export default router;
