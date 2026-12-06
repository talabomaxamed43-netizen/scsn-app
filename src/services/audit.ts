import { db } from '../db/index.ts';
import { auditLogs, notifications } from '../db/schema.ts';

export async function recordAuditLog(params: {
  actorUserId?: number | null;
  actorEmail: string;
  actorRole: string;
  photographerId?: number | null;
  action: string;
  targetType: string;
  targetId: string | number;
  details: string;
  ipAddress?: string;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorUserId: params.actorUserId ?? null,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      photographerId: params.photographerId ?? null,
      action: params.action,
      targetType: params.targetType,
      targetId: String(params.targetId),
      details: params.details,
      ipAddress: params.ipAddress ?? null,
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}

export async function createNotification(params: {
  userId?: number | null;
  targetRole?: string | null;
  photographerId?: number | null;
  title: string;
  titleSo: string;
  message: string;
  messageSo: string;
  type: 'payment' | 'subscription' | 'expiry_reminder' | 'support' | 'system';
}): Promise<void> {
  try {
    await db.insert(notifications).values({
      userId: params.userId ?? null,
      targetRole: params.targetRole ?? null,
      photographerId: params.photographerId ?? null,
      title: params.title,
      titleSo: params.titleSo,
      message: params.message,
      messageSo: params.messageSo,
      type: params.type,
      isRead: false,
    });
  } catch (error) {
    console.error('Failed to create notification:', error);
  }
}
