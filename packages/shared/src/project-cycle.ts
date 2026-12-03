export enum ProjectCycleStatus {
  Active = 'active',
  Accepted = 'accepted',
}

/** Giới hạn mục tiêu KPI mỗi loại nội dung trong 1 đợt */
export const MAX_CYCLE_KPI_TARGET = 1000;

/** KPI đợt sau nghiệm thu: dự án có giám sát → chờ giám sát chốt mới ghi nhận chính thức */
export enum CycleKpiStatus {
  AwaitingConfirm = 'awaiting_confirm',
  Confirmed = 'confirmed',
}

export enum CycleDelayStatus {
  Pending = 'pending',
  Approved = 'approved',
  Rejected = 'rejected',
  Applied = 'applied',
}
