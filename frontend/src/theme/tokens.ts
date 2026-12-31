export const CHART_PALETTE = [
  '#1B5E4A',
  '#C85A32',
  '#D97706',
  '#65A30D',
  '#9F1239',
  '#78716C',
] as const;

export type SemanticTone = 'brand' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const TONE_CLASSES: Record<SemanticTone, string> = {
  brand: 'border-[#1B5E4A]/20 bg-[#E6F2EE] text-[#1B5E4A]',
  accent: 'border-[#C85A32]/20 bg-[#FAEDE8] text-[#C85A32]',
  success: 'border-[#15803D]/20 bg-[#DCFCE7] text-[#15803D]',
  warning: 'border-[#B45309]/20 bg-[#FEF3C7] text-[#B45309]',
  danger: 'border-[#BE123C]/20 bg-[#FFE4E6] text-[#BE123C]',
  info: 'border-[#7A6329]/20 bg-[#F5EFE0] text-[#7A6329]',
  neutral: 'border-[#E7E2D8] bg-[#F2EFE9] text-[#57534E]',
};
