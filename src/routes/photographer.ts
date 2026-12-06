import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import QRCode from 'qrcode';
import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  events,
  participants,
  payments,
  photoAssets,
  photoAssignments,
  photographerProfiles,
  plans,
  platformSettings,
  subscriptions,
} from '../db/schema.ts';
import { AuthRequest, requireAuth, requireTenant } from '../middleware/auth.ts';
import { createNotification, recordAuditLog } from '../services/audit.ts';
import { ensureSeeded } from '../db/seed.ts';

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WebP images are supported.'));
    }
  },
});

const router = Router();
router.use(requireAuth, requireTenant);

// Photographer Dashboard Overview
router.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const tenant = req.photographerTenant!;

    const [eventRows, participantCountRes, photoRows, subRows, paymentRows] = await Promise.all([
      db
        .select()
        .from(events)
        .where(eq(events.photographerId, tenant.id))
        .orderBy(desc(events.createdAt)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(participants)
        .where(eq(participants.photographerId, tenant.id)),
      db
        .select()
        .from(photoAssets)
        .where(eq(photoAssets.photographerId, tenant.id))
        .orderBy(desc(photoAssets.createdAt)),
      db
        .select({
          sub: subscriptions,
          planName: plans.name,
          planNameSo: plans.nameSo,
          planCode: plans.code,
          priceCents: plans.priceCents,
        })
        .from(subscriptions)
        .innerJoin(plans, eq(subscriptions.planId, plans.id))
        .where(eq(subscriptions.photographerId, tenant.id))
        .orderBy(desc(subscriptions.createdAt)),
      db
        .select({
          payment: payments,
          planName: plans.name,
        })
        .from(payments)
        .innerJoin(plans, eq(payments.planId, plans.id))
        .where(eq(payments.photographerId, tenant.id))
        .orderBy(desc(payments.createdAt)),
    ]);

    const totalScans = eventRows.reduce((acc, ev) => acc + ev.scanCount, 0);
    const totalDownloads = photoRows.reduce((acc, p) => acc + p.downloadCount, 0);

    res.json({
      tenant,
      stats: {
        eventsCount: eventRows.length,
        participantsCount: participantCountRes[0]?.count ?? 0,
        photosCount: photoRows.length,
        totalScans,
        totalDownloads,
        storageUsedBytes: Number(tenant.storageUsedBytes),
        storageLimitBytes: Number(tenant.storageLimitBytes),
      },
      subscriptions: subRows.map((s) => ({
        ...s.sub,
        planName: s.planName,
        planNameSo: s.planNameSo,
        planCode: s.planCode,
        priceCents: s.priceCents,
      })),
      payments: paymentRows.map((p) => ({
        ...p.payment,
        planName: p.planName,
      })),
      recentEvents: eventRows.slice(0, 6),
    });
  } catch (error) {
    console.error('Photographer dashboard failed:', error);
    res.status(500).json({ error: 'Failed to load photographer dashboard.' });
  }
});

// Events CRUD (Tenant-isolated)
router.get('/events', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    const rows = await db
      .select({
        event: events,
        photoCount: sql<number>`(select count(*)::int from photo_assets where photo_assets.event_id = ${events.id} and photo_assets.photographer_id = ${tenant.id})`,
        participantCount: sql<number>`(select count(*)::int from participants where participants.event_id = ${events.id} and participants.photographer_id = ${tenant.id})`,
      })
      .from(events)
      .where(eq(events.photographerId, tenant.id))
      .orderBy(desc(events.createdAt));

    res.json({
      events: rows.map((r) => ({
        ...r.event,
        photoCount: r.photoCount,
        participantCount: r.participantCount,
      })),
    });
  } catch (error) {
    console.error('Photographer events load failed:', error);
    res.status(500).json({ error: 'Failed to load events.' });
  }
});

router.post('/events', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    if (tenant.accountStatus === 'suspended' && req.authUser?.role !== 'super_admin') {
      return res.status(403).json({
        error: 'Account suspended. Renew your subscription before creating events.',
      });
    }

    const { title, eventType, location, eventDate, accessDays } = req.body;
    if (!title || !location || !eventDate) {
      return res.status(400).json({ error: 'Title, location, and event date are required.' });
    }

    const codeSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const prefix = String(eventType || 'EVT').slice(0, 4).toUpperCase();
    const eventCode = `${prefix}-${new Date().getFullYear()}-${codeSuffix}`;
    const qrToken = `qr_${crypto.randomBytes(8).toString('hex')}`;
    const days = Number(accessDays) > 0 ? Number(accessDays) : 30;
    const accessExpiresAt = new Date(Date.now() + days * 86400000);

    const coverByType: Record<string, string> = {
      wedding: '/src/assets/images/event_wedding_hero_1796393891273.jpg',
      conference: '/src/assets/images/event_gala_summit_1796393889766.jpg',
      graduation: '/src/assets/images/event_graduation_joy_1796393891861.jpg',
      corporate: '/src/assets/images/event_gala_summit_1796393889766.jpg',
      portrait: '/src/assets/images/gallery_couple_portrait_1796393891211.jpg',
    };

    const [created] = await db
      .insert(events)
      .values({
        photographerId: tenant.id,
        title: String(title).trim(),
        eventCode,
        eventType: String(eventType || 'wedding'),
        location: String(location).trim(),
        eventDate: String(eventDate).trim(),
        coverImageUrl: coverByType[String(eventType || 'wedding')] || coverByType.wedding,
        qrToken,
        subscriptionStatus: 'active',
        accessExpiresAt,
        isPublished: true,
      })
      .returning();

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'photographer',
      photographerId: tenant.id,
      action: 'EVENT_CREATED',
      targetType: 'event',
      targetId: created.id,
      details: `Created event ${created.title} (${created.eventCode})`,
    });

    res.status(201).json({ event: created });
  } catch (error) {
    console.error('Create event failed:', error);
    res.status(500).json({ error: 'Failed to create event.' });
  }
});

router.delete('/events/:id', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    const id = Number(req.params.id);
    const [deleted] = await db
      .delete(events)
      .where(and(eq(events.id, id), eq(events.photographerId, tenant.id)))
      .returning();

    if (!deleted) {
      return res.status(404).json({ error: 'Event not found in your studio.' });
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete event failed:', error);
    res.status(500).json({ error: 'Failed to delete event.' });
  }
});

// QR Code Generation for Event
router.get('/events/:id/qr', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    const id = Number(req.params.id);
    const [ev] = await db
      .select()
      .from(events)
      .where(and(eq(events.id, id), eq(events.photographerId, tenant.id)))
      .limit(1);

    if (!ev) {
      return res.status(404).json({ error: 'Event not found in your studio.' });
    }

    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const galleryUrl = `${baseUrl}/?view=gallery&eventCode=${encodeURIComponent(ev.eventCode)}&qr=${encodeURIComponent(ev.qrToken)}`;
    const qrDataUrl = await QRCode.toDataURL(galleryUrl, {
      width: 320,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });

    res.json({
      eventId: ev.id,
      eventCode: ev.eventCode,
      qrToken: ev.qrToken,
      galleryUrl,
      qrDataUrl,
    });
  } catch (error) {
    console.error('QR generation failed:', error);
    res.status(500).json({ error: 'Failed to generate QR code.' });
  }
});

// Participants Management (Tenant-isolated)
router.get('/participants', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    const eventIdFilter = req.query.eventId ? Number(req.query.eventId) : null;

    const condition = eventIdFilter
      ? and(eq(participants.photographerId, tenant.id), eq(participants.eventId, eventIdFilter))
      : eq(participants.photographerId, tenant.id);

    const rows = await db
      .select({
        participant: participants,
        eventTitle: events.title,
        eventCode: events.eventCode,
        assignedCount: sql<number>`(select count(*)::int from photo_assignments where photo_assignments.participant_id = ${participants.id} and photo_assignments.photographer_id = ${tenant.id})`,
      })
      .from(participants)
      .innerJoin(events, eq(participants.eventId, events.id))
      .where(condition)
      .orderBy(desc(participants.createdAt));

    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const enriched = await Promise.all(
      rows.map(async (r) => {
        const directUrl = `${baseUrl}/?view=gallery&qrToken=${encodeURIComponent(r.participant.qrAccessToken)}`;
        const qrDataUrl = await QRCode.toDataURL(directUrl, {
          width: 220,
          margin: 1,
          color: { dark: '#0F172A', light: '#FFFFFF' },
        });
        return {
          ...r.participant,
          eventTitle: r.eventTitle,
          eventCode: r.eventCode,
          assignedCount: r.assignedCount,
          directUrl,
          qrDataUrl,
        };
      })
    );

    res.json({ participants: enriched });
  } catch (error) {
    console.error('Participants load failed:', error);
    res.status(500).json({ error: 'Failed to load participants.' });
  }
});

router.post('/participants', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    const { eventId, fullName, email, phone, photoCode, galleryPin } = req.body;
    if (!eventId || !fullName || !photoCode) {
      return res.status(400).json({ error: 'Event, participant name, and photo code are required.' });
    }

    const [ev] = await db
      .select()
      .from(events)
      .where(and(eq(events.id, Number(eventId)), eq(events.photographerId, tenant.id)))
      .limit(1);

    if (!ev) {
      return res.status(404).json({ error: 'Event not found in your studio.' });
    }

    const normalizedCode = String(photoCode).trim().toUpperCase();
    const pin = galleryPin ? String(galleryPin).trim() : String(Math.floor(1000 + Math.random() * 9000));
    const qrAccessToken = `pt_${crypto.randomBytes(8).toString('hex')}`;

    const [created] = await db
      .insert(participants)
      .values({
        photographerId: tenant.id,
        eventId: ev.id,
        fullName: String(fullName).trim(),
        email: email ? String(email).trim().toLowerCase() : null,
        phone: phone ? String(phone).trim() : null,
        photoCode: normalizedCode,
        galleryPin: pin,
        qrAccessToken,
      })
      .returning();

    // Auto-link any already uploaded photos in this event that share this manualPhotoCode
    const matchingPhotos = await db
      .select()
      .from(photoAssets)
      .where(
        and(
          eq(photoAssets.photographerId, tenant.id),
          eq(photoAssets.eventId, ev.id),
          eq(photoAssets.manualPhotoCode, normalizedCode)
        )
      );

    for (const photo of matchingPhotos) {
      await db.insert(photoAssignments).values({
        photographerId: tenant.id,
        eventId: ev.id,
        photoAssetId: photo.id,
        participantId: created.id,
        assignedCode: normalizedCode,
        assignedByUserId: req.authUser?.id ?? null,
      });
    }

    res.status(201).json({ participant: created });
  } catch (error) {
    console.error('Create participant failed:', error);
    res.status(500).json({ error: 'Failed to create participant.' });
  }
});

router.delete('/participants/:id', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    const id = Number(req.params.id);
    const [deleted] = await db
      .delete(participants)
      .where(and(eq(participants.id, id), eq(participants.photographerId, tenant.id)))
      .returning();

    if (!deleted) {
      return res.status(404).json({ error: 'Participant not found.' });
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete participant failed:', error);
    res.status(500).json({ error: 'Failed to delete participant.' });
  }
});

// Photo Assets & Manual Photo Code Assignment (Tenant-isolated)
router.get('/photos', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    const eventIdFilter = req.query.eventId ? Number(req.query.eventId) : null;
    const condition = eventIdFilter
      ? and(eq(photoAssets.photographerId, tenant.id), eq(photoAssets.eventId, eventIdFilter))
      : eq(photoAssets.photographerId, tenant.id);

    const rows = await db
      .select({
        photo: photoAssets,
        eventTitle: events.title,
        eventCode: events.eventCode,
      })
      .from(photoAssets)
      .innerJoin(events, eq(photoAssets.eventId, events.id))
      .where(condition)
      .orderBy(desc(photoAssets.createdAt));

    res.json({
      photos: rows.map((r) => ({
        ...r.photo,
        eventTitle: r.eventTitle,
        eventCode: r.eventCode,
      })),
    });
  } catch (error) {
    console.error('Photos load failed:', error);
    res.status(500).json({ error: 'Failed to load photo assets.' });
  }
});

router.post('/photos/upload', upload.single('photo'), async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    if (tenant.accountStatus === 'suspended' && req.authUser?.role !== 'super_admin') {
      if (req.file) fs.unlinkSync(req.file.path);
      return res.status(403).json({ error: 'Account suspended. Uploads are locked until renewal.' });
    }

    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'Please select an image file to upload.' });
    }

    const eventId = Number(req.body.eventId);
    const manualPhotoCode = req.body.manualPhotoCode
      ? String(req.body.manualPhotoCode).trim().toUpperCase()
      : null;

    const [ev] = await db
      .select()
      .from(events)
      .where(and(eq(events.id, eventId), eq(events.photographerId, tenant.id)))
      .limit(1);

    if (!ev) {
      fs.unlinkSync(file.path);
      return res.status(404).json({ error: 'Event not found in your studio.' });
    }

    if (Number(tenant.storageUsedBytes) + file.size > Number(tenant.storageLimitBytes)) {
      fs.unlinkSync(file.path);
      return res.status(413).json({
        error: 'Storage quota exceeded. Upgrade your SnapQR plan or free up space.',
      });
    }

    const storageUrl = `/uploads/${file.filename}`;

    const created = await db.transaction(async (tx) => {
      const [asset] = await tx
        .insert(photoAssets)
        .values({
          photographerId: tenant.id,
          eventId: ev.id,
          fileName: file.originalname,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          storageUrl,
          manualPhotoCode,
          isWatermarked: Boolean(req.body.isWatermarked === 'true'),
        })
        .returning();

      await tx
        .update(photographerProfiles)
        .set({
          storageUsedBytes: sql`${photographerProfiles.storageUsedBytes} + ${file.size}`,
          updatedAt: new Date(),
        })
        .where(eq(photographerProfiles.id, tenant.id));

      if (manualPhotoCode) {
        const matchingParticipants = await tx
          .select()
          .from(participants)
          .where(
            and(
              eq(participants.photographerId, tenant.id),
              eq(participants.eventId, ev.id),
              eq(participants.photoCode, manualPhotoCode)
            )
          );
        for (const p of matchingParticipants) {
          await tx.insert(photoAssignments).values({
            photographerId: tenant.id,
            eventId: ev.id,
            photoAssetId: asset.id,
            participantId: p.id,
            assignedCode: manualPhotoCode,
            assignedByUserId: req.authUser?.id ?? null,
          });
        }
      }

      return asset;
    });

    res.status(201).json({ photo: created });
  } catch (error) {
    console.error('Photo upload failed:', error);
    res.status(500).json({ error: 'Failed to upload photo.' });
  }
});

router.patch('/photos/:id/code', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    const photoId = Number(req.params.id);
    const { manualPhotoCode, participantId } = req.body;

    const [photo] = await db
      .select()
      .from(photoAssets)
      .where(and(eq(photoAssets.id, photoId), eq(photoAssets.photographerId, tenant.id)))
      .limit(1);

    if (!photo) {
      return res.status(404).json({ error: 'Photo asset not found in your studio.' });
    }

    const normalizedCode = manualPhotoCode ? String(manualPhotoCode).trim().toUpperCase() : null;

    const [updated] = await db
      .update(photoAssets)
      .set({ manualPhotoCode: normalizedCode })
      .where(and(eq(photoAssets.id, photoId), eq(photoAssets.photographerId, tenant.id)))
      .returning();

    if (participantId) {
      const [participant] = await db
        .select()
        .from(participants)
        .where(
          and(
            eq(participants.id, Number(participantId)),
            eq(participants.photographerId, tenant.id),
            eq(participants.eventId, photo.eventId)
          )
        )
        .limit(1);

      if (participant) {
        await db.insert(photoAssignments).values({
          photographerId: tenant.id,
          eventId: photo.eventId,
          photoAssetId: photo.id,
          participantId: participant.id,
          assignedCode: normalizedCode || participant.photoCode,
          assignedByUserId: req.authUser?.id ?? null,
        });
      }
    } else if (normalizedCode) {
      const matchingParticipants = await db
        .select()
        .from(participants)
        .where(
          and(
            eq(participants.photographerId, tenant.id),
            eq(participants.eventId, photo.eventId),
            eq(participants.photoCode, normalizedCode)
          )
        );
      for (const p of matchingParticipants) {
        await db.insert(photoAssignments).values({
          photographerId: tenant.id,
          eventId: photo.eventId,
          photoAssetId: photo.id,
          participantId: p.id,
          assignedCode: normalizedCode,
          assignedByUserId: req.authUser?.id ?? null,
        });
      }
    }

    res.json({ photo: updated });
  } catch (error) {
    console.error('Manual photo code assignment failed:', error);
    res.status(500).json({ error: 'Failed to assign photo code.' });
  }
});

router.delete('/photos/:id', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    const photoId = Number(req.params.id);

    const [deleted] = await db
      .delete(photoAssets)
      .where(and(eq(photoAssets.id, photoId), eq(photoAssets.photographerId, tenant.id)))
      .returning();

    if (!deleted) {
      return res.status(404).json({ error: 'Photo asset not found.' });
    }

    await db
      .update(photographerProfiles)
      .set({
        storageUsedBytes: sql`GREATEST(0, ${photographerProfiles.storageUsedBytes} - ${deleted.sizeBytes})`,
        updatedAt: new Date(),
      })
      .where(eq(photographerProfiles.id, tenant.id));

    if (deleted.storageUrl.startsWith('/uploads/')) {
      const fileName = path.basename(deleted.storageUrl);
      const targetPath = path.resolve(UPLOAD_DIR, fileName);
      if (targetPath.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('Delete photo failed:', error);
    res.status(500).json({ error: 'Failed to delete photo.' });
  }
});

// Subscriptions & Manual Payment Submission
router.get('/billing', async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const tenant = req.photographerTenant!;
    const [activePlans, mySubs, myPayments, settingsRows] = await Promise.all([
      db.select().from(plans).where(eq(plans.isActive, true)).orderBy(plans.priceCents),
      db
        .select({
          sub: subscriptions,
          planName: plans.name,
          planNameSo: plans.nameSo,
          priceCents: plans.priceCents,
        })
        .from(subscriptions)
        .innerJoin(plans, eq(subscriptions.planId, plans.id))
        .where(eq(subscriptions.photographerId, tenant.id))
        .orderBy(desc(subscriptions.createdAt)),
      db
        .select({
          payment: payments,
          planName: plans.name,
        })
        .from(payments)
        .innerJoin(plans, eq(payments.planId, plans.id))
        .where(eq(payments.photographerId, tenant.id))
        .orderBy(desc(payments.createdAt)),
      db.select().from(platformSettings),
    ]);

    const instructions: Record<string, string> = {};
    for (const s of settingsRows) {
      instructions[s.key] = s.value;
    }

    res.json({
      plans: activePlans,
      subscriptions: mySubs.map((s) => ({
        ...s.sub,
        planName: s.planName,
        planNameSo: s.planNameSo,
        priceCents: s.priceCents,
      })),
      payments: myPayments.map((p) => ({
        ...p.payment,
        planName: p.planName,
      })),
      paymentInstructions: {
        evcPlus: instructions.evc_plus_merchant || '',
        zaad: instructions.zaad_merchant || '',
        bankTransfer: instructions.bank_transfer_instructions || '',
        stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET),
      },
    });
  } catch (error) {
    console.error('Billing load failed:', error);
    res.status(500).json({ error: 'Failed to load billing details.' });
  }
});

router.post('/payments/manual', async (req: AuthRequest, res) => {
  try {
    const tenant = req.photographerTenant!;
    const { planId, eventId, provider, transactionRef, proofNote } = req.body;

    if (!planId || !provider || !transactionRef) {
      return res.status(400).json({ error: 'Plan, payment provider, and transaction reference are required.' });
    }
    if (!['evc_plus', 'zaad', 'bank_transfer', 'manual_other'].includes(provider)) {
      return res.status(400).json({ error: 'Unsupported manual payment provider.' });
    }

    const [plan] = await db
      .select()
      .from(plans)
      .where(and(eq(plans.id, Number(planId)), eq(plans.isActive, true)))
      .limit(1);

    if (!plan) {
      return res.status(404).json({ error: 'Selected plan not found or inactive.' });
    }

    if (eventId) {
      const [ev] = await db
        .select()
        .from(events)
        .where(and(eq(events.id, Number(eventId)), eq(events.photographerId, tenant.id)))
        .limit(1);
      if (!ev) {
        return res.status(404).json({ error: 'Event not found in your studio.' });
      }
    }

    const [created] = await db
      .insert(payments)
      .values({
        photographerId: tenant.id,
        planId: plan.id,
        eventId: eventId ? Number(eventId) : null,
        method: 'manual',
        provider,
        amountCents: plan.priceCents,
        currency: plan.currency,
        status: 'pending',
        transactionRef: String(transactionRef).trim(),
        proofNote: proofNote ? String(proofNote).trim() : null,
      })
      .returning();

    await createNotification({
      targetRole: 'super_admin',
      photographerId: tenant.id,
      title: `New Manual Payment (${provider.toUpperCase()})`,
      titleSo: `Lacag-bixin Cusub (${provider.toUpperCase()})`,
      message: `${tenant.studioName} submitted ref ${created.transactionRef} ($${(
        created.amountCents / 100
      ).toFixed(2)}) for ${plan.name}.`,
      messageSo: `${tenant.studioName} waxay soo dirtay tixraac ${created.transactionRef} ($${(
        created.amountCents / 100
      ).toFixed(2)}) qorshaha ${plan.nameSo}.`,
      type: 'payment',
    });

    await recordAuditLog({
      actorUserId: req.authUser?.id,
      actorEmail: req.authUser?.email || 'system',
      actorRole: req.authUser?.role || 'photographer',
      photographerId: tenant.id,
      action: 'MANUAL_PAYMENT_SUBMITTED',
      targetType: 'payment',
      targetId: created.id,
      details: `Submitted manual payment ${created.transactionRef} for ${plan.name}`,
    });

    res.status(201).json({ payment: created });
  } catch (error) {
    console.error('Manual payment submission failed:', error);
    res.status(500).json({ error: 'Failed to submit manual payment.' });
  }
});

export default router;
