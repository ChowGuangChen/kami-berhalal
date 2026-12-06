import { z } from 'zod';
import { emptyProfile, Ingredient, schemeIds, type Profile, type Scheme } from './domain';

export const fields = [
 'name','type','location','state','duration','outlets','employees','ssm','licence','premises','certificate',
 'muslimCount','shifts','training','typhoid','halalTraining','personnel','prep','storage','equipment',
 'cleaning','handling','waste','pest','procedures','observations'
] as const;
export type IntakeField = typeof fields[number];
export const documentKinds = ['application','registration','licence','premises_registration','menu','recipe','ingredients','packaging','invoice','halal_certificate','employee','training','kitchen','process','financial','oem_agreement','other','unreadable'] as const;
export const intakeMimeTypes=['application/pdf','image/png','image/jpeg','image/webp'] as const;
export const intakeFileLimit=12;
export const intakeByteLimit=6*1024*1024;
export const intakePageLimit=150;

const refs=z.array(z.object({file:z.number().int(),page:z.number().int()})).max(32);
export const IntakeExtraction=z.object({
 fictional:z.boolean(),
 documents:z.array(z.object({file:z.number().int(),kind:z.enum(documentKinds),title:z.string(),summary:z.string(),startPage:z.number().int(),endPage:z.number().int()})).max(150),
 fields:z.array(z.object({field:z.enum(fields),value:z.string(),refs})).max(100),
 ingredients:z.array(Ingredient.pick({menu:true,ingredient:true,brand:true,supplier:true,expiry:true}).extend({refs})).max(120),
 flags:z.array(z.object({kind:z.enum(['conflict','missing']),detail:z.string(),refs})).max(20),
 schemes:z.array(z.object({scheme:z.enum(schemeIds),refs,applicationSchemeText:z.string().optional()})).max(12)
});
export type IntakeExtraction=z.infer<typeof IntakeExtraction>;

type FileInfo={name:string;pages:number;isPdf:boolean};
type Reference=z.infer<typeof refs>[number];
const tidy=(text:string,max:number)=>text.trim().slice(0,max);
const normalise=(value:string)=>value.trim().normalize('NFKC').toLowerCase().replace(/\s+/g,' ');

export function assembleIntake(extraction:IntakeExtraction,files:FileInfo[],sample=false){
 const fictional=sample||extraction.fictional;
 const valid=(file:number,page:number)=>file>=1&&file<=files.length&&page>=1&&page<=files[file-1].pages;
 const label=(file:number,start:number,end=start)=>{
  const item=files[file-1];
  return item.name+(item.isPdf?(start===end?' · p. '+start:' · pp. '+start+'–'+end):'');
 };
 const names=(items:Reference[])=>[...new Set(items.filter(r=>valid(r.file,r.page)).map(r=>label(r.file,r.page)))].slice(0,32);
 const bounds=new Set<string>();
 const documents=extraction.documents.flatMap(doc=>{
  if(!valid(doc.file,doc.startPage)||!valid(doc.file,doc.endPage)||doc.endPage<doc.startPage)return [];
  const key=[doc.file,doc.startPage,doc.endPage,doc.kind].join(':');
  if(bounds.has(key))return [];
  bounds.add(key);
  return [{...doc,name:label(doc.file,doc.startPage,doc.endPage),title:tidy(doc.title,120),summary:tidy(doc.summary,240)}];
 }).sort((a,b)=>a.file-b.file||a.startPage-b.startPage);
 for(const [i,file] of files.entries())if(!documents.some(doc=>doc.file===i+1)){
  documents.push({file:i+1,name:label(i+1,1,file.pages),kind:'unreadable',title:'',summary:'',startPage:1,endPage:file.pages});
 }
 const profile:Profile={...emptyProfile,outlets:null,employees:null,budget:null,ingredients:[],schemes:[],fictional};
 const evidence:Partial<Record<IntakeField|'schemes',string[]>>={};
 const flags:{kind:'conflict'|'missing',detail:string,files:string[],field?:IntakeField,candidates?:{value:string,files:string[]}[]}[]=extraction.flags.flatMap(f=>{
  const refs=names(f.refs);
  return f.detail.trim()&&(f.kind==='missing'||refs.length>=2)?[{kind:f.kind,detail:tidy(f.detail,260),files:refs}]:[];
 });
 for(const key of fields){
  const found=extraction.fields.filter(f=>f.field===key&&names(f.refs).length&&!['','unknown','not provided','not found','tidak diketahui','—'].includes(normalise(f.value)));
  const unique=new Map<string,{value:string,refs:Reference[]}>();
  for(const f of found){
   const normalized=normalise(f.value);
   const existing=unique.get(normalized);
   if(existing)existing.refs.push(...f.refs);
   else unique.set(normalized,{value:tidy(f.value,500),refs:[...f.refs]});
  }
  if(unique.size>1){
   flags.push({kind:'conflict',detail:'',files:names(found.flatMap(f=>f.refs)),field:key,
    candidates:[...unique.values()].map(f=>({value:f.value,files:names(f.refs)}))});
   continue;
  }
  const value=unique.values().next().value?.value;
  if(!value)continue;
  if(key==='employees'||key==='outlets'){
   if(!/^\d{1,7}$/.test(value)||Number(value)<(key==='outlets'?1:0)||Number(value)>1000000)continue;
   profile[key]=Number(value);
  }else profile[key]=value;
  evidence[key]=names(found.flatMap(f=>f.refs));
 }
 const schemeEvidence:Partial<Record<Scheme,string[]>>={};
 for(const item of extraction.schemes){
  // An agreement proves a relationship, not that this applicant selected the OEM scheme.
  const eligibleRefs=item.scheme==='oem'
   ?item.refs.filter(ref=>/\boem\b|pengilangan kontrak|contract manufacturing/i.test(item.applicationSchemeText??'')&&
     documents.some(doc=>doc.kind==='application'&&doc.file===ref.file&&ref.page>=doc.startPage&&ref.page<=doc.endPage))
   :item.refs;
  const refs=names(eligibleRefs);
  if(refs.length)schemeEvidence[item.scheme]=[...new Set([...(schemeEvidence[item.scheme]??[]),...refs])].slice(0,32);
 }
 profile.schemes=schemeIds.filter(s=>schemeEvidence[s]?.length);
 if(profile.schemes.length)evidence.schemes=[...new Set(profile.schemes.flatMap(s=>schemeEvidence[s]??[]))].slice(0,32);
 profile.ingredients=extraction.ingredients.flatMap(({refs,menu,ingredient,brand,supplier,expiry})=>{
  const sources=names(refs);
  return sources.length&&[menu,ingredient,brand,supplier].some(v=>v.trim())?[{
   menu:tidy(menu,200),ingredient:tidy(ingredient,200),brand:tidy(brand,200),supplier:tidy(supplier,200),expiry:tidy(expiry,20),
   evidence:sources.join(', '),status:fictional?'Fictional sample · unverified':'Unverified'
  }]:[];
 });
 profile.evidenceReferences=evidence;
 profile.registrationEvidence=documents.filter(d=>['registration','licence','premises_registration'].includes(d.kind)&&d.summary).map(d=>d.name+': '+d.summary).join('\n');
 return {profile,documents,evidence,flags,schemeEvidence};
}
export type IntakeResult=ReturnType<typeof assembleIntake>;
