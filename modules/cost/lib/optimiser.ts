import { actionGaps, canPlan, isCosted, type Action, type Finding, type Mode } from './domain';

type Costed = Action & {upfront:number;monthly:number};
type Plan = {actions:Costed[];upfront:number;monthly:number;year:number;days:number;schedule:Record<string,{start:number;end:number}>};
const cents=(amount:number)=>Math.round(amount*100);
const conflict=(a:Action,b:Action)=>a.incompatible.includes(b.id)||b.incompatible.includes(a.id);
const yearCost=(a:Costed)=>cents(a.upfront)+12*cents(a.monthly);

export function optimise(findings:Finding[],actions:Action[],budget:number,mode:Mode,choices:Record<string,string>={},monthlyCap?:number|null){
 const actionable=new Set(findings.filter(f=>f.status==='action').map(f=>f.id));
 const required=findings.filter(f=>f.mandatory&&actionable.has(f.id)).map(f=>f.id);
 const supported=actions.filter(isCosted).filter(a=>canPlan(a)&&actionGaps(a).some(gap=>actionable.has(gap)));
 const byId=new Map(supported.map(a=>[a.id,a]));
 const groups=required.map(id=>({id,options:supported.filter(a=>actionGaps(a).includes(id)).sort((a,b)=>yearCost(a)-yearCost(b)||a.id.localeCompare(b.id))}));
 const missing=groups.filter(g=>!g.options.length).map(g=>g.id);
 const invalidChoices=groups.filter(g=>choices[g.id]&&!g.options.some(a=>a.id===choices[g.id])).map(g=>g.id);
 const pins=new Map(groups.filter(g=>choices[g.id]&&!invalidChoices.includes(g.id)).map(g=>[g.id,choices[g.id]]));
 const verified=groups.filter(g=>g.options.length);
 const allowed=(a:Costed)=>actionGaps(a).every(gap=>!pins.has(gap)||pins.get(gap)===a.id);
 const verification=findings.filter(f=>f.status==='verify'||f.status==='missing').map(f=>f.id);
 const covered=(actions:Costed[])=>new Set(actions.flatMap(actionGaps));
 const coverage=(plan:Plan)=>required.filter(id=>covered(plan.actions).has(id)).length;
 const score=(p:Plan)=>mode==='fast'?p.days:mode==='balanced'?p.year+50*p.days:p.year;
 const monthlyLimit=monthlyCap==null?Infinity:cents(monthlyCap);
 const upfrontLimit=cents(budget);

 function extend(current:Costed[],action:Costed,stack=new Set<string>()):Costed[]|null{
  if(stack.has(action.id))return null;
  if(current.some(existing=>existing.id===action.id))return current;
  if(!allowed(action)||current.some(existing=>conflict(existing,action)||actionGaps(existing).some(gap=>actionGaps(action).includes(gap))))return null;
  let next=[...current,action];
  const path=new Set([...stack,action.id]);
  for(const id of action.dependencies){
   const dependency=byId.get(id);
   const result=dependency?extend(next,dependency,path):null;
   if(!result)return null;
   next=result;
  }
  return next;
 }
 function calculate(selected:Costed[]):Plan{
  const schedule:Plan['schedule']=Object.create(null);
  function end(a:Costed):number{
   if(!schedule[a.id]){
    const start=Math.max(0,...a.dependencies.map(id=>end(byId.get(id)!)));
    schedule[a.id]={start,end:start+a.days};
   }
   return schedule[a.id].end;
  }
  const upfront=selected.reduce((sum,a)=>sum+cents(a.upfront),0);
  const monthly=selected.reduce((sum,a)=>sum+cents(a.monthly),0);
  return {actions:selected,upfront:upfront/100,monthly:monthly/100,year:(upfront+12*monthly)/100,days:Math.max(0,...selected.map(end)),schedule};
 }
 function search(partial:boolean):{best:Plan|null;cheapest:Plan|null;baseline:Plan|null;limited:boolean}{
  let best:Plan|null=null,cheapest:Plan|null=null,baseline:Plan|null=null,limited=false,visited=0;
  function visit(index:number,selected:Costed[]){
   if(++visited>150000){limited=true;return;}
   if(partial&&(selected.reduce((sum,a)=>sum+cents(a.upfront),0)>upfrontLimit||selected.reduce((sum,a)=>sum+cents(a.monthly),0)>monthlyLimit))return;
   if(index===verified.length){
    const plan=calculate(selected);
    if(cents(plan.monthly)>monthlyLimit)return;
    if(!partial){
     if(!cheapest||plan.upfront<cheapest.upfront||plan.upfront===cheapest.upfront&&plan.year<cheapest.year)cheapest=plan;
     if(!baseline||plan.year>baseline.year)baseline=plan;
    }
    if(cents(plan.upfront)>upfrontLimit)return;
    if(!best||coverage(plan)>coverage(best)||coverage(plan)===coverage(best)&&(score(plan)<score(best)||score(plan)===score(best)&&(plan.year<best.year||plan.year===best.year&&plan.days<best.days)))best=plan;
    return;
   }
   const g=verified[index];
   if(covered(selected).has(g.id)){visit(index+1,selected);return;}
   for(const action of g.options){
    const next=extend(selected,action);
    if(next)visit(index+1,next);
    if(limited)return;
   }
   if(partial)visit(index+1,selected);
  }
  visit(0,[]);
  return {best,cheapest,baseline,limited};
 }
 const full=search(false);
 const partial=full.best?null:search(true);
 const plan=full.best??partial?.best??calculate([]);
 const target=full.best??full.cheapest;
 const deferred=required.filter(id=>!covered(plan.actions).has(id));
 const limited=full.limited||!!partial?.limited;
 const comparable=!!target&&!!full.baseline&&!missing.length&&!limited;
 return {plan,target,shortfall:target&&!missing.length?Math.max(0,cents(target.upfront)-upfrontLimit)/100:null,
  savings:comparable?(cents(full.baseline!.year)-cents(target!.year))/100:null,baseline:comparable?full.baseline:null,
  unresolved:missing,verification,deferred,invalidChoices,limited,complete:!!full.best&&!deferred.length&&!verification.length&&!limited,
  remaining:(upfrontLimit-cents(plan.upfront))/100};
}
