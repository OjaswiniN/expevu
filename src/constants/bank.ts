
export type BankCategory =
  | 'public'
  | 'private'
  | 'small-finance';

export type BankOption = {
  id: string;
  name: string;
  category: BankCategory;
};

export const INDIAN_BANKS: BankOption[] = [
  // Popular private banks
  { id: 'hdfc', name: 'HDFC Bank', category: 'private' },
  { id: 'icici', name: 'ICICI Bank', category: 'private' },
  { id: 'axis', name: 'Axis Bank', category: 'private' },
  { id: 'kotak', name: 'Kotak Mahindra Bank', category: 'private' },
  { id: 'idfc-first', name: 'IDFC FIRST Bank', category: 'private' },
  { id: 'indusind', name: 'IndusInd Bank', category: 'private' },
  { id: 'yes', name: 'YES BANK', category: 'private' },
  { id: 'federal', name: 'Federal Bank', category: 'private' },
  { id: 'rbl', name: 'RBL Bank', category: 'private' },
  { id: 'bandhan', name: 'Bandhan Bank', category: 'private' },
  { id: 'south-indian', name: 'South Indian Bank', category: 'private' },
  { id: 'karnataka', name: 'Karnataka Bank', category: 'private' },

  // Public sector banks
  { id: 'sbi', name: 'State Bank of India', category: 'public' },
  { id: 'pnb', name: 'Punjab National Bank', category: 'public' },
  { id: 'bob', name: 'Bank of Baroda', category: 'public' },
  { id: 'canara', name: 'Canara Bank', category: 'public' },
  { id: 'union', name: 'Union Bank of India', category: 'public' },
  { id: 'boi', name: 'Bank of India', category: 'public' },
  { id: 'indian-bank', name: 'Indian Bank', category: 'public' },
  { id: 'central-bank', name: 'Central Bank of India', category: 'public' },
  { id: 'uco', name: 'UCO Bank', category: 'public' },

  // Small finance banks
  { id: 'au', name: 'AU Small Finance Bank', category: 'small-finance' },
  { id: 'equitas', name: 'Equitas Small Finance Bank', category: 'small-finance' },
  { id: 'ujjivan', name: 'Ujjivan Small Finance Bank', category: 'small-finance' },
];
