// Tailwind logical-property reference for RTL-aware layouts.
export const RTL_CLASS_MAPPINGS = {
  'pl-*': 'ps-*',
  'pr-*': 'pe-*',
  'ml-*': 'ms-*',
  'mr-*': 'me-*',
  'left-*': 'start-*',
  'right-*': 'end-*',
  'text-left': 'text-start',
  'text-right': 'text-end',
  'rounded-l-*': 'rounded-s-*',
  'rounded-r-*': 'rounded-e-*',
  'border-l-*': 'border-s-*',
  'border-r-*': 'border-e-*',
} as const;
