import { z } from 'zod';

export const categories = ['Business registration','Ingredients and suppliers','Menu and food preparation','Staffing','Employee training','Kitchen and premises','Documentation','Internal halal controls','Operational procedures'] as const;
export const statuses = ['satisfied','action','missing','verify','na'] as const;
export const statusLabels = ['Appears satisfied based on provided evidence','Action required','Missing information','Requires official or professional verification','Not applicable'];
export const statusMs = ['Kelihatan dipenuhi berdasarkan bukti','Tindakan diperlukan','Maklumat tiada','Perlu pengesahan rasmi atau profesional','Tidak berkenaan'];
export const Finding = z.object({
  id:z.string(), category:z.enum(categories), title:z.string(), regulation:z.string(), sourceIds:z.array(z.string()),
  situation:z.string(), gap:z.string(), reason:z.string(), evidence:z.string(), next:z.string(),
  priority:z.enum(['high','medium','low']), status:z.enum(statuses), mandatory:z.boolean(),
  businessEvidence:z.array(z.string().max(380)).max(32).optional()
});
export const Source = z.object({
  id:z.string(),title:z.string(),url:z.url({protocol:/^https$/}),excerpt:z.string(),
  retrievedAt:z.iso.datetime().optional(),reference:z.string().max(200).optional(),
  grounding:z.object({domain:z.string(),chunkIndex:z.number().int().nonnegative()}).optional()
});
export const Action = z.object({
  id:z.string(), gapId:z.string(), title:z.string(), description:z.string(),
  upfront:z.number().min(0).max(1000000).nullable(), monthly:z.number().min(0).max(1000000).nullable(), days:z.number().int().min(1).max(730),
  resources:z.string(), dependencies:z.array(z.string()), incompatible:z.array(z.string()), regulation:z.string(),
  covers:z.array(z.string()).max(30).optional(), prerequisites:z.string().optional(),
  verify:z.boolean(), feasibility:z.enum(['supported','unresolved']), costSource:z.string(), confidence:z.enum(['low','medium','high'])
});
export const Ingredient = z.object({menu:z.string(),ingredient:z.string(),brand:z.string(),supplier:z.string(),evidence:z.string(),expiry:z.string(),status:z.string()});
export const schemeIds=['food_products','food_premises','oem','other'] as const;
export type Scheme=typeof schemeIds[number];
export const schemeLabels:Record<Scheme,readonly [string,string]>={
 food_products:['Food & beverage products','Produk makanan & minuman'],
 food_premises:['Food premises','Premis makanan'],oem:['Contract manufacturing (OEM)','Pengilangan kontrak (OEM)'],other:['Other scheme','Skim lain']
};
export const Profile = z.object({
  name:z.string(),type:z.string(),location:z.string(),state:z.string(),duration:z.string(),outlets:z.number().int().min(1).nullable(),
  employees:z.number().int().min(0).nullable(),budget:z.number().min(0).max(1000000).nullable(),timeline:z.string(),
  ssm:z.string(),licence:z.string(),premises:z.string(),certificate:z.string(),muslimCount:z.string(),shifts:z.string(),
  training:z.string(),typhoid:z.string(),halalTraining:z.string(),personnel:z.string(),
  prep:z.string(),storage:z.string(),equipment:z.string(),cleaning:z.string(),handling:z.string(),waste:z.string(),pest:z.string(),
  procedures:z.string(), ingredients:z.array(Ingredient).max(300),
  schemes:z.array(z.enum(schemeIds)).max(schemeIds.length).optional(),fictional:z.boolean().optional(),
  evidenceReferences:z.record(z.string().max(40),z.array(z.string().max(380)).max(32)).optional(),
  observations:z.string(), registrationEvidence:z.string(), confirmed:z.boolean()
});
export type Profile = z.infer<typeof Profile>;
export type Finding = z.infer<typeof Finding>;
export type Action = z.infer<typeof Action>;
export type Source = z.infer<typeof Source>;
export type SourceRetrieval = {
 id:string;title:string;url:string;urlContextStatus:string;
 status:'url_context'|'official_pdf'|'unavailable';retrievedAt?:string;verifiedCopyDate?:string;
};
export type ResearchResult = {research:string;sources:Source[];notice:string;retrievedAt?:string;cached?:boolean;retrievals?:SourceRetrieval[]};
export type Ingredient = z.infer<typeof Ingredient>;
export const blankRow:Ingredient={menu:'',ingredient:'',brand:'',supplier:'',evidence:'',expiry:'',status:'Unverified'};
export const emptyProfile:Profile={
  name:'',type:'',location:'',state:'',duration:'',outlets:1,employees:0,budget:3000,timeline:'',
  ssm:'',licence:'',premises:'',certificate:'',muslimCount:'',shifts:'',training:'',typhoid:'',halalTraining:'',personnel:'',
  prep:'',storage:'',equipment:'',cleaning:'',handling:'',waste:'',pest:'',procedures:'',ingredients:[],observations:'',registrationEvidence:'',confirmed:false
};
export const disclaimer='Kami Ber-Halal is an AI-powered preparation and decision-support tool. It is not an official halal certification authority and does not guarantee certification approval. Regulatory requirements and cost estimates must be verified before implementation. Final certification decisions remain with the relevant authorised Malaysian halal certification bodies.';
export const money=(n:number|null)=>n===null?'—':new Intl.NumberFormat('en-MY',{style:'currency',currency:'MYR',currencyDisplay:'narrowSymbol',maximumFractionDigits:Number.isInteger(n)?0:2}).format(n);
export const modes=['cost','fast','balanced'] as const;
export type Mode=typeof modes[number];
export const docTypes=['Halal policy','Raw material master list','Supplier register','Ingredient traceability register','Food preparation process flow','Cleaning procedure','IHCS documentation','Staff training record','Application preparation checklist'] as const;
export const suitabilityQuestions=['Who are your target customers?','Have customers asked whether your business is halal-certified?','Have you lost business opportunities because you lack certification?','Do you plan to expand, franchise or access new markets?','Does your business serve pork or alcohol?','Why are you considering halal certification?'];

export const actionGaps=(action:Action)=>[...new Set([action.gapId,...action.covers??[]])];
export const isCosted=(action:Action):action is Action&{upfront:number;monthly:number}=>action.upfront!==null&&action.monthly!==null;
export const canPlan=(action:Action)=>isCosted(action)&&!action.verify&&action.feasibility==='supported';
