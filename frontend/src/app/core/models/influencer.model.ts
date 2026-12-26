export type InfluencerCategory =
  | 'FOOD_BLOGGER'
  | 'FOOD_INFLUENCER'
  | 'LIFESTYLE_INFLUENCER'
  | 'RECIPE_CREATOR'
  | 'MICRO_INFLUENCER'
  | 'OTHER';

export type InfluencerStatus = 'ACTIVE' | 'INACTIVE';

export type InfluencerContactMethod =
  | 'PHONE'
  | 'EMAIL'
  | 'INSTAGRAM'
  | 'WHATSAPP'
  | 'OTHER';

export type InfluencerPaymentPurpose =
  | 'PAID_PROMOTION'
  | 'INSTAGRAM_REEL'
  | 'INSTAGRAM_STORY'
  | 'PRODUCT_REVIEW'
  | 'CONTENT_CREATION'
  | 'COLLABORATION'
  | 'OTHER';

export type InfluencerPaymentMethod = 'UPI' | 'BANK_TRANSFER' | 'CASH' | 'OTHER';

export interface Influencer {
  id: string;
  influencerId: string;
  name: string;
  instagramUsername: string | null;
  instagramProfileUrl: string | null;
  otherSocialProfileUrl: string | null;
  contactPerson: string | null;
  mobileNumber: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  category: InfluencerCategory;
  followerCount: number;
  preferredContactMethod: InfluencerContactMethod | null;
  notes: string | null;
  status: InfluencerStatus;
  createdAt: string;
  updatedAt: string;
}

export interface InfluencerListItem extends Influencer {
  totalPayments: number;
  totalAmountPaid: number;
  lastPaymentDate: string | null;
}

export type InfluencerPaymentOption = Pick<Influencer, 'id' | 'influencerId' | 'name' | 'instagramUsername'>;

export interface InfluencerDetail extends Influencer {
  paymentSummary: {
    totalAmountPaid: number;
    totalPayments: number;
    lastPaymentDate: string | null;
    averagePaymentAmount: number;
  };
}

export interface InfluencerPayment {
  id: string;
  influencerId: string;
  expenseId: string;
  idempotencyKey: string;
  paymentDate: string;
  amount: number;
  paymentMethod: InfluencerPaymentMethod;
  referenceNumber: string | null;
  purpose: InfluencerPaymentPurpose;
  campaignName: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  influencer: Pick<Influencer, 'id' | 'influencerId' | 'name' | 'instagramUsername'>;
  expense: {
    id: string;
    expenseNumber: string;
    title: string;
    isConfirmed: boolean;
    attachmentPath: string | null;
    attachmentName: string | null;
    category: { name: string };
  };
}

export interface InfluencerOverview {
  totalInfluencers: number;
  activeInfluencers: number;
  totalAmountPaid: number;
  totalPayments: number;
  paymentsThisMonth: { count: number; amount: number };
  monthly: { month: number; total: number }[];
  recentPayments: InfluencerPayment[];
}

export interface InfluencerPage<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface InfluencerFormValue {
  name: string;
  instagramUsername: string;
  instagramProfileUrl: string;
  otherSocialProfileUrl: string;
  contactPerson: string;
  mobileNumber: string;
  email: string;
  city: string;
  state: string;
  category: InfluencerCategory | '';
  followerCount: number;
  preferredContactMethod: InfluencerContactMethod | '';
  notes: string;
}

export interface InfluencerPaymentFormValue {
  influencerId: string;
  paymentDate: string;
  amount: number;
  paymentMethod: InfluencerPaymentMethod;
  referenceNumber: string;
  purpose: InfluencerPaymentPurpose | '';
  campaignName: string;
  notes: string;
}

export type CreateInfluencerPaymentPayload = InfluencerPaymentFormValue & {
  idempotencyKey: string;
};
