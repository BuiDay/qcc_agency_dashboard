/** Trạng thái chăm sóc khách hàng tiềm năng (brief gửi từ landing page) */
export enum LeadStatus {
  /** Mới gửi, chưa ai liên hệ */
  New = 'new',
  /** Đã liên hệ / đang trao đổi */
  Contacted = 'contacted',
  /** Đã gửi đề xuất / báo giá */
  Proposal = 'proposal',
  /** Chốt hợp đồng */
  Won = 'won',
  /** Không thành / không phù hợp */
  Lost = 'lost',
}

export const LEAD_STATUS_ORDER: LeadStatus[] = [LeadStatus.New, LeadStatus.Contacted, LeadStatus.Proposal, LeadStatus.Won, LeadStatus.Lost];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  [LeadStatus.New]: 'Mới',
  [LeadStatus.Contacted]: 'Đã liên hệ',
  [LeadStatus.Proposal]: 'Đã gửi đề xuất',
  [LeadStatus.Won]: 'Chốt hợp đồng',
  [LeadStatus.Lost]: 'Không thành',
};

/** Nguồn khách hàng tiềm năng */
export enum LeadSource {
  LandingBrief = 'landing_brief',
}

/** Giới hạn độ dài các trường form brief (dùng chung landing page + API) */
export const LEAD_LIMITS = {
  short: 200,
  long: 2000,
  listItems: 10,
} as const;
