import type { Listing, ListingKind } from '../lib/listing-types';

const catalog:Record<ListingKind,(Pick<Listing,'id'|'label'|'provider'|'url'|'unit'>&{marker:RegExp;pricePattern:RegExp})[]>={
 milk:[
  {id:'farm-fresh',label:'Farm Fresh UHT Fresh Milk',provider:'Farm Fresh',url:'https://shop.farmfresh.com.my/products/farm-fresh-uht-fresh-milk-1l-x-1-pack',unit:'1 L',marker:/Farm Fresh UHT Fresh Milk 1L/i,pricePattern:/property="product:price:amount" content="([\d.]+)"[\s\S]{0,200}property="product:price:currency" content="MYR"/i},
  {id:'magnolia',label:'Magnolia UHT Full Cream Milk',provider:'Mydin',url:'https://mydin.my/bm/product/magnolia-uht-milk-1l-f-crm-15062913002',unit:'1 L',marker:/Magnolia UHT Full Cream Milk/i,pricePattern:/"priceCurrency"\s*:\s*"MYR"\s*,\s*"price"\s*:\s*"?([\d.]+)/i}
 ],
 'food-handler':[
  {id:'niat',label:'Online Food Handler Course',provider:'Niat Murni',url:'https://www.niatmurni.my/en/kursus-pengendali-makanan-online',unit:'person · online',marker:/Online Food Handler Course/i,pricePattern:/RM\s*([\d.]+)\s*(?:per person|\/ person)/i},
  {id:'edufood',label:'Online Food Handler Training',provider:'EduFood',url:'https://edufood.com/register/',unit:'person · online',marker:/Food Handler Training/i,pricePattern:/Food Handler Training\s+ONLINE\s*\(ENGLISH\)[\s\W]{0,35}RM\s*([\d.]+)/i}
 ]
};
const cache=new Map<ListingKind,{until:number;results:Listing[]}>();
const pending=new Map<ListingKind,Promise<Listing[]>>();
const successTtl=15*60_000;

async function fetchListing({marker,pricePattern,...item}:typeof catalog[ListingKind][number]):Promise<Listing>{
 const checkedAt=new Date().toISOString();
 try{
  const response=await fetch(item.url,{redirect:'error',signal:AbortSignal.timeout(6500),headers:{accept:'text/html'}});
  if(!response.ok||!response.headers.get('content-type')?.includes('text/html')||!response.body)throw Error('Unavailable');
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let html='',bytes=0;
  try{
   for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    bytes+=value.byteLength;
    if(bytes>2_000_000)break;
    html+=decoder.decode(value,{stream:true});
   }
  }finally{await reader.cancel().catch(()=>{});}
  const available=marker.test(html);
  const match=html.replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/\s+/g,' ').match(pricePattern)??html.match(pricePattern);
  const price=match?Number(match[1]):NaN;
  return {...item,available,checkedAt,price:available&&Number.isFinite(price)&&price>0&&price<10000?price:null};
 }catch{return {...item,available:false,price:null,checkedAt};}
}

export function lookupListings(kind:ListingKind){
 const remembered=cache.get(kind);
 if(remembered&&remembered.until>Date.now())return Promise.resolve({listings:remembered.results,cached:true});
 const request=pending.get(kind)??Promise.all(catalog[kind].map(fetchListing)).finally(()=>pending.delete(kind));
 pending.set(kind,request);
 return request.then(listings=>{
  if(listings.some(item=>item.available))cache.set(kind,{until:Date.now()+successTtl,results:listings});
  return {listings,cached:false};
 });
}
