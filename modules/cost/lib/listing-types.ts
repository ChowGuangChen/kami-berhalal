export type ListingKind='milk'|'food-handler';
export type Listing={
 id:string;label:string;provider:string;url:string;unit:string;price:number|null;available:boolean;checkedAt:string;
};
export const verificationLinks={
 milk:'https://www.islam.gov.my/en/law-legal/halal-status-check',
 'food-handler':'https://hq.moh.gov.my/fsq/sekolah-latihan-pengendali-makanan-diiktiraf'
} as const;
