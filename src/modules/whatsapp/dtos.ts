export type MessageStatus = 'NEW' | 'REVIEWED' | 'IGNORED';
export type MediaStatus = 'NONE' | 'HELD' | 'PENDING' | 'READY' | 'FAILED';

export interface WhatsAppMessage {
  id: string;
  phone: string | null;
  profileName: string | null;
  type: string;
  text: string | null;
  sentAt: string;
  status: MessageStatus;
  reviewedAt: string | null;
  reviewedBy: { id: string; name: string } | null;
  mediaStatus: MediaStatus;
  mediaMime: string | null;
  mediaName: string | null;
  mediaAttempts: number;
  sender: { id: string; name: string; warehouse: { id: string; name: string } | null } | null;
  section: { id: string; name: string } | null;
  isReply: boolean;
  replyTo: { type: string; text: string | null; senderName: string | null } | null;
  changedLater: 'edit' | 'revoke' | null;
}

export interface MessagesPage { data: WhatsAppMessage[]; hasMore: boolean }

export interface MessageFilters {
  status: MessageStatus | '';
  senderId: string;
  sectionId: string; // none = بدون قسم
  from: string;
  to: string;
  blocked: boolean;
}

export interface WhatsAppSender {
  id: string;
  name: string;
  phone: string | null;
  active: boolean;
  warehouse: { id: string; name: string } | null;
  sections: { id: string; name: string }[]; // النشطة فقط
}

export interface WhatsAppSection {
  id: string;
  name: string;
  instructions?: string; // للمالك فقط
  active: boolean;
  party: { id: string; name: string } | null;
  warehouse: { id: string; name: string } | null;
}

export interface SectionDto { name?: string; instructions?: string; partyId?: string | null; warehouseId?: string | null; active?: boolean }

export interface WhatsAppCounts { new: number; unsorted: number; sections: Record<string, number>; blocked: number }

export interface SenderDto { sectionIds?: string[]; name?: string; phone?: string; warehouseId?: string; messageId?: string; active?: boolean }
