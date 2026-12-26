import {
  InfluencerCategory,
  InfluencerContactMethod,
  InfluencerPaymentMethod,
  InfluencerPaymentPurpose,
} from '../../core/models/influencer.model';

export const INFLUENCER_CATEGORIES: { value: InfluencerCategory; label: string }[] = [
  { value: 'FOOD_BLOGGER', label: 'Food Blogger' },
  { value: 'FOOD_INFLUENCER', label: 'Food Influencer' },
  { value: 'LIFESTYLE_INFLUENCER', label: 'Lifestyle Influencer' },
  { value: 'RECIPE_CREATOR', label: 'Recipe Creator' },
  { value: 'MICRO_INFLUENCER', label: 'Micro Influencer' },
  { value: 'OTHER', label: 'Other' },
];

export const INFLUENCER_CONTACT_METHODS: { value: InfluencerContactMethod; label: string }[] = [
  { value: 'PHONE', label: 'Phone' },
  { value: 'EMAIL', label: 'Email' },
  { value: 'INSTAGRAM', label: 'Instagram' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'OTHER', label: 'Other' },
];

export const INFLUENCER_PAYMENT_METHODS: { value: InfluencerPaymentMethod; label: string }[] = [
  { value: 'UPI', label: 'UPI' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CASH', label: 'Cash' },
  { value: 'OTHER', label: 'Other' },
];

export const INFLUENCER_PAYMENT_PURPOSES: { value: InfluencerPaymentPurpose; label: string }[] = [
  { value: 'PAID_PROMOTION', label: 'Paid Promotion' },
  { value: 'INSTAGRAM_REEL', label: 'Instagram Reel' },
  { value: 'INSTAGRAM_STORY', label: 'Instagram Story' },
  { value: 'PRODUCT_REVIEW', label: 'Product Review' },
  { value: 'CONTENT_CREATION', label: 'Content Creation' },
  { value: 'COLLABORATION', label: 'Collaboration' },
  { value: 'OTHER', label: 'Other' },
];

export function influencerCategoryLabel(category: InfluencerCategory): string {
  return INFLUENCER_CATEGORIES.find((item) => item.value === category)?.label || category;
}

export function influencerPurposeLabel(purpose: InfluencerPaymentPurpose): string {
  return INFLUENCER_PAYMENT_PURPOSES.find((item) => item.value === purpose)?.label || purpose;
}

export function paymentMethodLabel(method: string): string {
  return INFLUENCER_PAYMENT_METHODS.find((item) => item.value === method)?.label || method;
}
