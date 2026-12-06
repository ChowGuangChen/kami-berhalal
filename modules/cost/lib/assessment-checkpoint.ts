import type {Action,Finding,ResearchResult,Source,SourceRetrieval} from './domain';

export type AssessmentResult={findings:Finding[];actions:Action[];sources:Source[];notice:string;retrievals?:SourceRetrieval[]};
export type AssessmentStage='research'|'assess'|'alternatives';
export type AssessmentCheckpoint={
 research?:ResearchResult;
 draft?:AssessmentResult;
 failure?:{stage:AssessmentStage;message:string};
};
