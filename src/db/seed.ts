import { sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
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
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  try {
    const existingPlans = await db.select({ count: sql<number>`count(*)::int` }).from(plans);
    if ((existingPlans[0]?.count ?? 0) > 0) {
      return;
    }

    await db.transaction(async (tx) => {
      const check = await tx.select({ count: sql<number>`count(*)::int` }).from(plans);
      if ((check[0]?.count ?? 0) > 0) {
        return;
      }

      // 1. Plans (Monthly & Per-Event)
      const insertedPlans = await tx
        .insert(plans)
        .values([
          {
            code: 'MONTHLY_STARTER',
            name: 'Starter Studio',
            nameSo: 'Qorshaha Bilowga',
            billingModel: 'monthly',
            priceCents: 2900,
            currency: 'USD',
            storageLimitBytes: 10 * 1024 * 1024 * 1024, // 10 GB
            maxEvents: 8,
            maxPhotosPerEvent: 800,
            eventDurationDays: null,
            gracePeriodDays: 5,
            autoRenewSupported: true,
            isActive: true,
            description: 'Monthly studio rental for independent event photographers with 10 GB cloud storage and QR participant delivery.',
            descriptionSo: 'Kiro bille ah oo loogu talagalay sawir-qaadayaasha madaxa-bannaan oo leh 10 GB kayd iyo QR code.',
          },
          {
            code: 'MONTHLY_PRO',
            name: 'Pro Studio',
            nameSo: 'Qorshaha Xirfadlaha',
            billingModel: 'monthly',
            priceCents: 7900,
            currency: 'USD',
            storageLimitBytes: 100 * 1024 * 1024 * 1024, // 100 GB
            maxEvents: 40,
            maxPhotosPerEvent: 4000,
            eventDurationDays: null,
            gracePeriodDays: 7,
            autoRenewSupported: true,
            isActive: true,
            description: 'High-volume monthly subscription for busy wedding and corporate studios with 100 GB storage and analytics.',
            descriptionSo: 'Qorshe bille ah oo loogu talagalay istuudiyooyinka aroosyada iyo shirarka oo leh 100 GB kayd.',
          },
          {
            code: 'MONTHLY_AGENCY',
            name: 'Agency Enterprise',
            nameSo: 'Qorshaha Wakaaladda',
            billingModel: 'monthly',
            priceCents: 19900,
            currency: 'USD',
            storageLimitBytes: 500 * 1024 * 1024 * 1024, // 500 GB
            maxEvents: null,
            maxPhotosPerEvent: null,
            eventDurationDays: null,
            gracePeriodDays: 10,
            autoRenewSupported: true,
            isActive: true,
            description: 'Unlimited events and 500 GB storage for multi-photographer agencies.',
            descriptionSo: 'Munaasabado aan xadidnayn iyo 500 GB oo kayd ah oo loogu talagalay wakaaladaha waaweyn.',
          },
          {
            code: 'EVENT_SINGLE',
            name: 'Single Event Pass',
            nameSo: 'Hal Munaasabad',
            billingModel: 'per_event',
            priceCents: 1500,
            currency: 'USD',
            storageLimitBytes: 5 * 1024 * 1024 * 1024, // 5 GB
            maxEvents: 1,
            maxPhotosPerEvent: 1200,
            eventDurationDays: 30,
            gracePeriodDays: 3,
            autoRenewSupported: false,
            isActive: true,
            description: 'Pay-per-event access valid for 30 days with dedicated event QR code and private customer galleries.',
            descriptionSo: 'Hal munaasabad oo shaqaynaysa 30 maalmood oo leh QR code gaar ah.',
          },
          {
            code: 'EVENT_PREMIER',
            name: 'Premier Event Pass',
            nameSo: 'Munaasabad Sare (90 Maalmood)',
            billingModel: 'per_event',
            priceCents: 3500,
            currency: 'USD',
            storageLimitBytes: 25 * 1024 * 1024 * 1024, // 25 GB
            maxEvents: 1,
            maxPhotosPerEvent: 5000,
            eventDurationDays: 90,
            gracePeriodDays: 5,
            autoRenewSupported: false,
            isActive: true,
            description: 'Extended 90-day event hosting for multi-day summits, graduations, and destination weddings.',
            descriptionSo: 'Martigelin 90 maalmood ah oo loogu talagalay shirarka waaweyn iyo qalin-jabinta.',
          },
        ])
        .returning();

      const starterPlan = insertedPlans[0];
      const proPlan = insertedPlans[1];
      const agencyPlan = insertedPlans[2];
      const singleEventPlan = insertedPlans[3];

      // 2. Seed Users across all 4 roles
      const insertedUsers = await tx
        .insert(users)
        .values([
          {
            uid: 'seed_super_admin_abdirisak',
            email: 'abdirisaklab@gmail.com',
            fullName: 'Abdirisak Warsame',
            role: 'super_admin',
            status: 'active',
            preferredLang: 'en',
            avatarUrl: '/src/assets/images/avatar_photographer_studio_1796393891765.jpg',
          },
          {
            uid: 'seed_support_admin_halima',
            email: 'support@snapqr.io',
            fullName: 'Halima Farah',
            role: 'support_admin',
            status: 'active',
            preferredLang: 'so',
          },
          {
            uid: 'seed_photographer_hargeisa',
            email: 'studio@hargeisalens.com',
            fullName: 'Yusuf Jama',
            role: 'photographer',
            status: 'active',
            preferredLang: 'so',
            avatarUrl: '/src/assets/images/avatar_photographer_studio_1796393891765.jpg',
          },
          {
            uid: 'seed_photographer_mogadishu',
            email: 'hello@mogadishuframe.so',
            fullName: 'Amina Hassan',
            role: 'photographer',
            status: 'active',
            preferredLang: 'en',
          },
          {
            uid: 'seed_photographer_nairobi',
            email: 'events@horizonstudio.co.ke',
            fullName: 'Daniel Ochieng',
            role: 'photographer',
            status: 'suspended',
            preferredLang: 'en',
          },
          {
            uid: 'seed_customer_layla',
            email: 'layla.ali@example.com',
            fullName: 'Layla Ali',
            role: 'customer',
            status: 'active',
            preferredLang: 'so',
          },
        ])
        .returning();

      const superAdmin = insertedUsers[0];
      const supportAdmin = insertedUsers[1];
      const phUser1 = insertedUsers[2];
      const phUser2 = insertedUsers[3];
      const phUser3 = insertedUsers[4];
      const customerUser = insertedUsers[5];

      // 3. Photographer Profiles (Tenants)
      const insertedProfiles = await tx
        .insert(photographerProfiles)
        .values([
          {
            userId: phUser1.id,
            studioName: 'Hargeisa Lens Studio',
            slug: 'hargeisa-lens',
            phone: '+252 63 441 9021',
            city: 'Hargeisa',
            country: 'Somaliland',
            storageUsedBytes: 1840000000,
            storageLimitBytes: proPlan.storageLimitBytes,
            accountStatus: 'active',
            notes: 'High-volume wedding and graduation studio',
          },
          {
            userId: phUser2.id,
            studioName: 'Mogadishu Frame House',
            slug: 'mogadishu-frame',
            phone: '+252 61 552 8830',
            city: 'Mogadishu',
            country: 'Somalia',
            storageUsedBytes: 420000000,
            storageLimitBytes: starterPlan.storageLimitBytes,
            accountStatus: 'grace_period',
            notes: 'Awaiting manual EVC Plus renewal approval',
          },
          {
            userId: phUser3.id,
            studioName: 'Horizon Event Photography',
            slug: 'horizon-events',
            phone: '+254 712 880 411',
            city: 'Nairobi',
            country: 'Kenya',
            storageUsedBytes: 910000000,
            storageLimitBytes: starterPlan.storageLimitBytes,
            accountStatus: 'suspended',
            notes: 'Expired monthly billing past grace period',
          },
        ])
        .returning();

      const tenant1 = insertedProfiles[0];
      const tenant2 = insertedProfiles[1];
      const tenant3 = insertedProfiles[2];

      const now = new Date();
      const in24Days = new Date(now.getTime() + 24 * 86400000);
      const in2Days = new Date(now.getTime() + 2 * 86400000);
      const ago40Days = new Date(now.getTime() - 40 * 86400000);
      const ago10Days = new Date(now.getTime() - 10 * 86400000);
      const ago3Days = new Date(now.getTime() - 3 * 86400000);

      // 4. Events
      const insertedEvents = await tx
        .insert(events)
        .values([
          {
            photographerId: tenant1.id,
            title: 'Warsame & Hodan Courtyard Wedding',
            eventCode: 'WED-2026-014',
            eventType: 'wedding',
            location: 'Maansoor Courtyard, Hargeisa',
            eventDate: '2026-11-28',
            coverImageUrl: '/src/assets/images/event_wedding_hero_1796393891273.jpg',
            qrToken: 'qr_wed_2026_014_hls',
            subscriptionStatus: 'active',
            accessExpiresAt: in24Days,
            isPublished: true,
            scanCount: 342,
          },
          {
            photographerId: tenant1.id,
            title: 'East Africa Tech & Media Summit',
            eventCode: 'GALA-2026-008',
            eventType: 'conference',
            location: 'Damal Convention Hall',
            eventDate: '2026-12-01',
            coverImageUrl: '/src/assets/images/event_gala_summit_1796393889766.jpg',
            qrToken: 'qr_gala_2026_008_hls',
            subscriptionStatus: 'active',
            accessExpiresAt: in24Days,
            isPublished: true,
            scanCount: 189,
          },
          {
            photographerId: tenant2.id,
            title: 'Benadir University Class of 2026',
            eventCode: 'GRAD-2026-021',
            eventType: 'graduation',
            location: 'Mogadishu Campus Pavilion',
            eventDate: '2026-11-19',
            coverImageUrl: '/src/assets/images/event_graduation_joy_1796393891861.jpg',
            qrToken: 'qr_grad_2026_021_mfh',
            subscriptionStatus: 'active',
            accessExpiresAt: in2Days,
            isPublished: true,
            scanCount: 514,
          },
        ])
        .returning();

      const event1 = insertedEvents[0];
      const event2 = insertedEvents[1];
      const event3 = insertedEvents[2];

      // 5. Subscriptions
      const insertedSubs = await tx
        .insert(subscriptions)
        .values([
          {
            photographerId: tenant1.id,
            planId: proPlan.id,
            billingModel: 'monthly',
            status: 'active',
            startsAt: ago10Days,
            expiresAt: in24Days,
            graceEndsAt: new Date(in24Days.getTime() + 7 * 86400000),
            autoRenew: true,
          },
          {
            photographerId: tenant2.id,
            planId: starterPlan.id,
            billingModel: 'monthly',
            status: 'grace_period',
            startsAt: ago40Days,
            expiresAt: ago3Days,
            graceEndsAt: in2Days,
            autoRenew: false,
            expiryReminderSentAt: ago3Days,
          },
          {
            photographerId: tenant3.id,
            planId: starterPlan.id,
            billingModel: 'monthly',
            status: 'suspended',
            startsAt: ago40Days,
            expiresAt: ago10Days,
            graceEndsAt: ago3Days,
            autoRenew: false,
          },
          {
            photographerId: tenant1.id,
            planId: singleEventPlan.id,
            eventId: event2.id,
            billingModel: 'per_event',
            status: 'active',
            startsAt: ago3Days,
            expiresAt: in24Days,
            autoRenew: false,
          },
        ])
        .returning();

      // 6. Payments (Manual pending + approved, and Online verified)
      await tx.insert(payments).values([
        {
          photographerId: tenant2.id,
          planId: starterPlan.id,
          subscriptionId: insertedSubs[1].id,
          method: 'manual',
          provider: 'evc_plus',
          amountCents: 2900,
          currency: 'USD',
          status: 'pending',
          transactionRef: 'EVC-20261204-8821',
          proofNote: 'Sent $29 via EVC Plus from +252615528830 for December renewal.',
        },
        {
          photographerId: tenant1.id,
          planId: agencyPlan.id,
          method: 'manual',
          provider: 'zaad',
          amountCents: 19900,
          currency: 'USD',
          status: 'pending',
          transactionRef: 'ZAAD-20261204-4190',
          proofNote: 'Upgrading Hargeisa Lens Studio to Agency Enterprise (500 GB).',
        },
        {
          photographerId: tenant1.id,
          planId: proPlan.id,
          subscriptionId: insertedSubs[0].id,
          method: 'online',
          provider: 'stripe',
          amountCents: 7900,
          currency: 'USD',
          status: 'verified',
          transactionRef: 'pi_3QVerifiedExample001',
          externalEventId: 'evt_stripe_verified_001',
          proofNote: 'Verified via signed Stripe webhook',
          reviewedByUserId: superAdmin.id,
          reviewedAt: ago10Days,
        },
        {
          photographerId: tenant1.id,
          planId: singleEventPlan.id,
          subscriptionId: insertedSubs[3].id,
          eventId: event2.id,
          method: 'manual',
          provider: 'bank_transfer',
          amountCents: 1500,
          currency: 'USD',
          status: 'approved',
          transactionRef: 'DAH-993014',
          proofNote: 'Dahabshiil bank transfer verified by finance.',
          reviewedByUserId: superAdmin.id,
          reviewedAt: ago3Days,
        },
      ]);

      // 7. Participants
      const insertedParticipants = await tx
        .insert(participants)
        .values([
          {
            photographerId: tenant1.id,
            eventId: event1.id,
            customerUserId: customerUser.id,
            fullName: 'Layla Ali & Omar Farah',
            email: 'layla.ali@example.com',
            phone: '+252 63 400 1122',
            photoCode: 'VIP-101',
            galleryPin: '4829',
            qrAccessToken: 'pt_vip101_wed014',
          },
          {
            photographerId: tenant1.id,
            eventId: event1.id,
            fullName: 'Khadra Ahmed',
            email: 'khadra@example.com',
            phone: '+252 63 411 7788',
            photoCode: 'VIP-102',
            galleryPin: '7310',
            qrAccessToken: 'pt_vip102_wed014',
          },
          {
            photographerId: tenant2.id,
            eventId: event3.id,
            fullName: 'Abdiqadir Mohamed',
            email: 'abdiqadir.grad@example.com',
            phone: '+252 61 509 3321',
            photoCode: 'GRAD-018',
            galleryPin: '2026',
            qrAccessToken: 'pt_grad018_grad021',
          },
        ])
        .returning();

      // 8. Photo Assets
      const insertedPhotos = await tx
        .insert(photoAssets)
        .values([
          {
            photographerId: tenant1.id,
            eventId: event1.id,
            fileName: 'courtyard_couple_walk.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 4820000,
            storageUrl: '/src/assets/images/gallery_couple_portrait_1796393891211.jpg',
            manualPhotoCode: 'VIP-101',
            isWatermarked: false,
            downloadCount: 14,
          },
          {
            photographerId: tenant1.id,
            eventId: event1.id,
            fileName: 'reception_lights_dance.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 5640000,
            storageUrl: '/src/assets/images/event_wedding_hero_1796393891273.jpg',
            manualPhotoCode: 'VIP-101',
            isWatermarked: false,
            downloadCount: 9,
          },
          {
            photographerId: tenant1.id,
            eventId: event2.id,
            fileName: 'keynote_stage_opening.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 4120000,
            storageUrl: '/src/assets/images/event_gala_summit_1796393889766.jpg',
            manualPhotoCode: 'VIP-102',
            isWatermarked: true,
            downloadCount: 5,
          },
          {
            photographerId: tenant2.id,
            eventId: event3.id,
            fileName: 'graduation_golden_hour.jpg',
            mimeType: 'image/jpeg',
            sizeBytes: 3980000,
            storageUrl: '/src/assets/images/event_graduation_joy_1796393891861.jpg',
            manualPhotoCode: 'GRAD-018',
            isWatermarked: false,
            downloadCount: 22,
          },
        ])
        .returning();

      // 9. Photo Assignments
      await tx.insert(photoAssignments).values([
        {
          photographerId: tenant1.id,
          eventId: event1.id,
          photoAssetId: insertedPhotos[0].id,
          participantId: insertedParticipants[0].id,
          assignedCode: 'VIP-101',
          assignedByUserId: phUser1.id,
        },
        {
          photographerId: tenant1.id,
          eventId: event1.id,
          photoAssetId: insertedPhotos[1].id,
          participantId: insertedParticipants[0].id,
          assignedCode: 'VIP-101',
          assignedByUserId: phUser1.id,
        },
        {
          photographerId: tenant2.id,
          eventId: event3.id,
          photoAssetId: insertedPhotos[3].id,
          participantId: insertedParticipants[2].id,
          assignedCode: 'GRAD-018',
          assignedByUserId: phUser2.id,
        },
      ]);

      // 10. Support Tickets
      await tx.insert(supportTickets).values([
        {
          photographerId: tenant2.id,
          userId: phUser2.id,
          assignedToUserId: supportAdmin.id,
          subject: 'Confirm EVC Plus reference EVC-20261204-8821',
          category: 'billing',
          priority: 'high',
          status: 'open',
          description: 'Submitted our $29 monthly renewal reference 15 minutes ago; graduation guests are actively downloading photos.',
        },
        {
          photographerId: tenant1.id,
          userId: phUser1.id,
          assignedToUserId: supportAdmin.id,
          subject: 'Increase max resolution upload limit for Agency plan',
          category: 'storage',
          priority: 'medium',
          status: 'in_progress',
          description: 'Requesting confirmation on 500 GB quota migration once ZAAD upgrade is approved.',
          resolutionNote: 'Pending Super Admin approval of ZAAD-20261204-4190.',
        },
      ]);

      // 11. Notifications
      await tx.insert(notifications).values([
        {
          targetRole: 'super_admin',
          photographerId: tenant2.id,
          title: '2 Manual Payments Awaiting Verification',
          titleSo: '2 Lacag-bixin Gacan-ku-hubin ah ayaa Sugaya',
          message: 'Mogadishu Frame House ($29 EVC Plus) and Hargeisa Lens Studio ($199 Zaad) submitted payment proofs.',
          messageSo: 'Mogadishu Frame House ($29 EVC Plus) iyo Hargeisa Lens Studio ($199 Zaad) waxay soo direen caddaynta lacagta.',
          type: 'payment',
          isRead: false,
        },
        {
          userId: phUser2.id,
          targetRole: 'photographer',
          photographerId: tenant2.id,
          title: 'Subscription in Grace Period (2 days left)',
          titleSo: 'Rukhsaddaadu Waxay Ku Jirtaa Muddada Naxariista (2 maalmood ayaa hadhay)',
          message: 'Your Starter Studio plan expired 3 days ago. Renew before grace period ends to avoid suspension.',
          messageSo: 'Qorshahaaga Starter Studio wuxuu dhacay 3 maalmood ka hor. Fadlan cusboonaysii.',
          type: 'expiry_reminder',
          isRead: false,
        },
      ]);

      // 12. Audit Logs
      await tx.insert(auditLogs).values([
        {
          actorUserId: superAdmin.id,
          actorEmail: superAdmin.email,
          actorRole: 'super_admin',
          photographerId: tenant3.id,
          action: 'ACCOUNT_SUSPENDED',
          targetType: 'photographer_profile',
          targetId: String(tenant3.id),
          details: 'Automated suspension after Starter Studio grace period elapsed.',
        },
        {
          actorUserId: superAdmin.id,
          actorEmail: superAdmin.email,
          actorRole: 'super_admin',
          photographerId: tenant1.id,
          action: 'PAYMENT_APPROVED',
          targetType: 'payment',
          targetId: '4',
          details: 'Approved Dahabshiil transfer DAH-993014 ($15.00) for Single Event Pass.',
        },
      ]);

      // 13. Platform Settings
      await tx.insert(platformSettings).values([
        { key: 'platform_name', value: 'SnapQR (snp-photo)', updatedByUserId: superAdmin.id },
        { key: 'default_currency', value: 'USD', updatedByUserId: superAdmin.id },
        { key: 'default_grace_period_days', value: '5', updatedByUserId: superAdmin.id },
        { key: 'expiry_reminder_days_before', value: '3', updatedByUserId: superAdmin.id },
        { key: 'auto_suspend_expired', value: 'true', updatedByUserId: superAdmin.id },
        { key: 'default_storage_limit_gb', value: '10', updatedByUserId: superAdmin.id },
        { key: 'evc_plus_merchant', value: '*712*615009911*AMOUNT# (SnapQR Billing)', updatedByUserId: superAdmin.id },
        { key: 'zaad_merchant', value: '*220*634009911*AMOUNT# (SnapQR Somaliland)', updatedByUserId: superAdmin.id },
        { key: 'bank_transfer_instructions', value: 'Dahabshiil Bank · Account: 1004-882910-01 · Name: SnapQR Technologies', updatedByUserId: superAdmin.id },
        { key: 'support_email', value: 'support@snapqr.io', updatedByUserId: superAdmin.id },
      ]);
    });
  } catch (error) {
    console.error('Database seed failed:', error);
    throw new Error('Failed to initialize platform baseline data.', { cause: error });
  }
}
