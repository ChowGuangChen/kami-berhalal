import { blankRow, categories, docTypes, emptyProfile, type Action, type Finding, type Profile } from './domain';

const menu=['Kopi Susu','Kopi O','Kopi C','Flat White','Latte','Cappuccino','Mocha','Americano','Cold Brew','Teh Tarik','Chocolate','Matcha Latte','Butter Toast','Kaya Toast','Scrambled Eggs','Banana Bread','Chocolate Cake','Pandan Cake','Mushroom Sandwich','Tuna Sandwich'];
export const demoProfile:Profile={...emptyProfile,name:'Kopi Kita Café',type:'Independent café',location:'Petaling Jaya',state:'Selangor',duration:'2 years',outlets:1,employees:6,budget:3000,timeline:'8 weeks',
  ssm:'Yes',licence:'Yes',premises:'Yes',certificate:'No',muslimCount:'3',shifts:'Two overlapping shifts',training:'Four staff records available, two pending',typhoid:'Yes',halalTraining:'Unknown',personnel:'Owner coordinates purchasing',
  prep:'Counter service and rear food preparation area',storage:'Shared shelving with some unlabelled containers',equipment:'Coffee machine, toaster, fridge and preparation counter',cleaning:'Daily closing clean',handling:'Ingredients logged at delivery',waste:'Daily collection in lidded bins',pest:'Regular checks',procedures:'Informal staff instructions',
  observations:'Sample observation: several containers have no visible labels. Confirm contents and storage practices in person.',registrationEvidence:'Fictional registration details recorded for the demo.',
  ingredients:menu.map((item,index)=>({...blankRow,menu:item,ingredient:['Coffee beans','Milk','Chocolate syrup','Wheat bread','Pandan paste','Egg'][index%6],status:index%3===0?'Evidence pending':'Demo evidence recorded',evidence:index%3===0?'':'Illustrative supplier record'})),confirmed:true};

const entries=[
 ['registration',0,'Business registration records','satisfied','Sample business registration and premises licence recorded.','Keep current registration and licence copies available.','low'],
 ['suppliers',1,'Supplier evidence for key ingredients','action','Supplier evidence is missing for two packaged ingredients.','Request product-specific evidence from the current suppliers.','high'],
 ['ingredients',1,'Complete ingredient traceability records','action','Several menu ingredients lack complete brand and supplier details.','Build and maintain a raw material register with purchase evidence.','high'],
 ['menu',2,'Documented menu and food preparation','satisfied','The demo café has recorded all 20 menu items and described preparation.','Retain reviewed menu and process descriptions.','low'],
 ['staffing',3,'Staffing arrangement review','verify','Aggregate staffing exists, but scheme applicability and shift coverage are unverified.','Confirm staffing and shift arrangements with the relevant authority.','high'],
 ['training',4,'Food handler training records','missing','Training evidence for two employees is unavailable. Their training status is unknown.','Request existing training records and verify the recognised training requirements.','high'],
 ['storage',5,'Identifiable storage containers','action','Some containers are visibly unlabelled in the sample scenario.','Confirm storage practices, label contents and review shelf separation.','medium'],
 ['documents',6,'Written cleaning and receiving procedures','action','Staff follow verbal instructions but have no written procedure.','Draft practical instructions and verify them with the team.','medium'],
 ['controls',7,'Internal halal control applicability','verify','The owner coordinates purchases. Formal control requirements need review.','Confirm applicable IHCS documents and designated responsibilities.','medium'],
 ['operations',8,'Written waste and pest control routine','satisfied','Routine checks and daily waste handling are described in the demo.','Retain applicable procedures and keep records going forward.','low']
] as const;
export const demoFindings:Finding[]=entries.map(([id,category,title,status,situation,next,priority])=>({
 id,category:categories[category],title,status,situation,next,priority,mandatory:true,sourceIds:[],businessEvidence:[category===1?'Fictional supplier invoice and menu':'Fictional café business records'],
 regulation:'Illustrative food premises scenario. Verify applicability with the relevant authority.',
 gap:status==='satisfied'?'No gap identified in the fictional records.':situation,
 reason:'Complete, traceable evidence helps reviewers understand how the café operates.',
 evidence:status==='satisfied'?'Keep the recorded evidence available.':next
}));
function alternative(id:string,gapId:string,title:string,description:string,upfront:number,monthly:number,days:number,dependencies:string[]=[],incompatible:string[]=[],verify=false):Action{
 return {id,gapId,title,description,upfront,monthly,days,dependencies,incompatible,verify,
 feasibility:verify?'unresolved':'supported',resources:'Owner or shift lead, current supplier and premises records',
 regulation:'Demo food premises scenario. Confirm scheme requirements before implementation.',
 costSource:'Fictional demo estimate in MYR',confidence:'low'};
}
export const demoActions:Action[]=[
 alternative('request','suppliers','Request current supplier evidence','Ask each vendor for product-specific evidence, match the product and manufacturer, and record the expiry.',0,0,7),
 alternative('switch','suppliers','Change to an evidence-ready supplier','Compare quotations and verify the replacement product and manufacturer before ordering.',480,45,3,[],['manual']),
 alternative('pending','suppliers','Consider a new local supplier','Obtain official evidence and confirmation of product scope before committing.',150,0,3,[],[],true),
 alternative('manual','ingredients','Create a simple ingredient register','Record each ingredient, brand, supplier and supporting document in a spreadsheet.',60,0,4,['request']),
 alternative('audit','ingredients','Use a guided stocktake service','Review the ingredient list with a stocktake provider and receive a completed register to check.',540,10,2),
 alternative('label','storage','Label and rearrange existing storage','Label food-grade containers and review the shelf layout with staff.',220,0,5),
 alternative('bins','storage','Purchase labelled modular storage','Get quotations for suitable containers, arrange shelves and review how ingredients are separated.',880,0,2),
 alternative('write','documents','Draft procedures with your team','Write, review and brief staff on cleaning, receiving and ingredient handling routines.',180,0,6),
 alternative('consult','documents','Get a reviewed procedure pack','Ask a qualified adviser to tailor draft procedures and confirm their applicability.',720,0,3)
];
const bodies=[
 'Purpose\nMaintain clear controls for ingredient purchasing, storage and preparation.\n\nResponsibilities\nOwner: [confirm owner or designated role].\n\nReview cycle\n[Set a review date and review when products or suppliers change.]',
 'Product | Ingredient | Brand | Supplier | Evidence | Expiry\n'+demoProfile.ingredients.map(r=>[r.menu,r.ingredient,r.brand,r.supplier,r.evidence,r.expiry].join(' | ')).join('\n'),
 'Supplier | Product | Contact | Evidence on file | Review date\n[Confirm supplier] | [List product] | [Add business contact] | [Review proof] | [Set date]',
 'Menu item | Raw material | Purchase reference | Batch or lot | Date received\n[Add rows from verified receipts and packages]',
 'Receive and check ingredients → Label and store → Prepare → Cook or assemble → Serve → Perform closing clean\n\n[Check this flow against each menu item and the actual kitchen layout.]',
 'Scope\nCounter, preparation area, storage and shared equipment.\n\nSteps\n1. Remove food and packaging.\n2. Clean each surface using the correct product and instructions.\n3. Let surfaces dry and record the actual clean.\n\nFrequency and responsibility\n[Record verified frequency and assigned role.]',
 'Control points\nIngredient approval, receiving checks, storage labels and staff briefing.\n\nDesignated responsibilities\n[Confirm applicable IHCS scope and assign roles.]',
 'Role or staff reference | Training topic | Provider | Completion date | Evidence\n[Complete only from actual training records after receiving them.]',
 '□ Review business registration and licences\n□ Confirm supplier evidence and ingredient registers\n□ Review staffing, training and written procedures\n□ Confirm application requirements with the authorised body'
];
export function demoDraft(kind:string){return 'Kopi Kita Café\nFictional demo • Draft for review\n\n'+(bodies[docTypes.indexOf(kind as typeof docTypes[number])]||'');}

const msFindings=[
 ['Rekod pendaftaran perniagaan','Pendaftaran perniagaan dan lesen premis contoh telah direkodkan.','Simpan salinan pendaftaran dan lesen semasa.'],
 ['Bukti pembekal bagi ramuan utama','Bukti pembekal untuk dua ramuan berbungkus masih tiada.','Minta bukti khusus bagi setiap produk daripada pembekal semasa.'],
 ['Lengkapkan rekod kebolehkesanan ramuan','Beberapa ramuan belum mempunyai butiran jenama dan pembekal yang lengkap.','Bina dan selenggara daftar bahan mentah dengan bukti pembelian.'],
 ['Dokumentasi menu dan penyediaan makanan','Kafe demo merekodkan semua 20 item menu dan menerangkan cara penyediaan.','Simpan menu dan penerangan proses yang telah disemak.'],
 ['Semakan susunan perjawatan','Bilangan pekerja direkodkan. Liputan syif dan keperluan skim belum disahkan.','Sahkan keperluan perjawatan dan syif dengan pihak berkuasa berkenaan.'],
 ['Rekod latihan pengendali makanan','Bukti latihan dua pekerja belum tersedia. Status latihan masih belum diketahui.','Minta rekod latihan sedia ada dan sahkan syarat latihan yang diiktiraf.'],
 ['Bekas simpanan yang dapat dikenal pasti','Beberapa bekas dalam senario contoh tiada label yang kelihatan.','Semak amalan simpanan, labelkan kandungan dan semak pengasingan rak.'],
 ['Prosedur bertulis pembersihan dan penerimaan bahan','Pekerja mengikuti arahan lisan tetapi tiada prosedur bertulis.','Drafkan arahan praktikal dan semak bersama pasukan.'],
 ['Pemakaian kawalan halal dalaman','Pemilik menyelaras pembelian. Keperluan kawalan rasmi masih perlu disemak.','Sahkan dokumentasi IHCS dan tanggungjawab yang terpakai.'],
 ['Rutin bertulis pengurusan sisa dan kawalan perosak','Pemeriksaan rutin dan pengurusan sisa harian diterangkan dalam demo.','Simpan prosedur yang berkenaan dan rekod baharu.']
];
export const demoFindingsMs=demoFindings.map((f,i)=>{
 const [title,situation,next]=msFindings[i];
 return {...f,title,situation,next,regulation:'Senario ilustrasi premis makanan. Sahkan keperluan dengan pihak berkuasa berkenaan.',
 gap:f.status==='satisfied'?'Tiada jurang dikenal pasti dalam rekod rekaan.':situation,reason:'Bukti yang lengkap dan boleh dijejaki membantu penyemak memahami operasi kafe.',
 evidence:f.status==='satisfied'?'Simpan bukti yang direkodkan.':next};
});
const msActions=[
 ['Minta bukti daripada pembekal sedia ada','Minta bukti khusus produk daripada setiap pembekal. Padankan produk dan pengilang, kemudian rekod tarikh luput.'],
 ['Tukar kepada pembekal yang mempunyai bukti','Bandingkan sebut harga. Sahkan bukti produk dan pengilang sebelum membuat pesanan.'],
 ['Pertimbangkan pembekal tempatan baharu','Dapatkan bukti rasmi dan pengesahan skop produk sebelum membuat komitmen.'],
 ['Cipta daftar ramuan ringkas','Rekodkan ramuan, jenama, pembekal dan dokumen sokongan dalam hamparan.'],
 ['Gunakan khidmat semakan stok','Semak senarai ramuan bersama penyedia khidmat dan semak daftar yang disediakan.'],
 ['Labelkan dan susun semula tempat simpanan','Labelkan bekas gred makanan dan semak susun atur rak bersama pekerja.'],
 ['Beli bekas simpanan berlabel','Dapatkan sebut harga bekas yang sesuai, susun rak dan semak pengasingan ramuan.'],
 ['Draf prosedur bersama pasukan','Tulis dan semak rutin pembersihan, penerimaan dan pengendalian ramuan. Beri taklimat kepada pekerja.'],
 ['Dapatkan prosedur yang disemak','Minta penasihat berkelayakan menyesuaikan draf prosedur dan mengesahkan pemakaiannya.']
];
export const demoActionsMs=demoActions.map((a,i)=>({...a,title:msActions[i][0],description:msActions[i][1],
 resources:'Pemilik atau ketua syif serta rekod pembekal dan premis semasa',
 regulation:'Senario demo premis makanan. Sahkan keperluan skim sebelum pelaksanaan.',costSource:'Anggaran demo rekaan dalam MYR'}));
