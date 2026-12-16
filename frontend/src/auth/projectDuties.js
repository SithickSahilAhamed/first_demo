// Project duties refine broad account roles. These rules describe navigation only.
// The API rechecks grant, party, record ownership, workflow state and signatures.
export const duties={
    MANAGER:['Project manager','Assign reserved work, resolve holds and follow progress.',
        'The contractor reports progress. The site supervisor checks it.',
        ['execution','Allocate work'],['delivery','Review delivery'],['packages','Manage funding']],
    VENDOR:['Contractor','Accept your assignments, check site access and submit progress with photos.',
        'Your supervisor checks progress. An independent engineer verifies the work.',
        ['execution','Open my shifts'],['orders','Review orders'],['delivery','Submit evidence']],
    LEAD:['Site supervisor','Check site occupancy, confirm progress or return it for correction.',
        'The contractor corrects returned work. The field engineer handles inspections.',
        ['execution','Check progress'],['reservations','Check occupancy'],['permits','Review site access']],
    ENGINEER:['Field engineer','Inspect submitted work, request corrections and record measurements.',
        'The contractor handles rework. The contract officer reviews the bill.',
        ['delivery','Inspect work'],['orders','Review quality plans']],
    REVIEWER:['Quality reviewer','Check draft clauses against the original agreement and review exceptions.',
        'Return corrections to the author. The author prepares orders from approved terms.',
        ['terms','Review agreements'],['delivery','Review exceptions']],
    SPONSOR:['Finance officer','Check funding, review outstanding balances and record simulated settlements.',
        'Check certification with the contract officer. No live funds move.',
        ['delivery','Review balances'],['packages','Check funding']],
    ISSUER:['Contract officer','Issue approved work orders, answer clarifications and check bills.',
        'The contractor responds to orders. Finance reviews certified amounts.',
        ['orders','Review work orders'],['delivery','Check bills'],['execution','Review changes']],
    PLANNER:['Work planner','Prepare boundaries, book site access and coordinate dependent work.',
        'Road and utility authorities check boundaries. The supervisor checks site access.',
        ['reservations','Plan reservations'],['extents','Prepare boundaries'],['execution','Review schedule']],
    ROAD:['Road authority','Check proposed road boundaries and review site handovers.',
        'The utility authority signs independently. Return boundary corrections to the planner.',
        ['extents','Review boundaries'],['delivery','Review handovers']],
    UTILITY:['Utility authority','Check proposed boundaries for utility conflicts.',
        'The road authority signs separately. The planner corrects returned boundaries.',
        ['extents','Review boundaries']],
    COORDINATOR:['Permit coordinator','Attach signed permit sources to the correct work orders and submit updates.',
        'A separate permit verifier checks the signed source.',
        ['permits','Manage permits'],['reservations','Check reservations']],
    VERIFIER:['Permit verifier','Check signed sources and record permit decisions.',
        'The coordinator submits corrections. The supervisor checks site access.',
        ['permits','Verify permits'],['reservations','Check reservations']],
    AUTHOR:['Agreement author','Upload and classify agreements and prepare work orders.',
        'The reviewer checks the extracted clauses before they are used.',
        ['terms','Prepare agreements'],['orders','Draft orders']],
    TENDER:['Tender officer','Prepare tender notices and record awards.',
        'The project manager reviews notices before publication.',
        ['notices','Manage tenders']],
    EMERGENCY:['Emergency officer','Record incidents and temporary site restrictions.',
        'The project manager reassesses access before work resumes.',
        ['reservations','Review site access']]
};

// Read scopes in Packages, Notices, Extents, Terms, Orders, SiteController and Delivery.
// Notices also offers public discovery and personal alerts without issuer access.
const site=['PLANNER','MANAGER','COORDINATOR','VERIFIER','LEAD','EMERGENCY','ISSUER','ENGINEER','VENDOR'];
const staff=['MANAGER','AUTHOR','REVIEWER','ENGINEER','ISSUER'];
const readers={
    packages:['MANAGER','SPONSOR'],extents:['PLANNER','ROAD','UTILITY','MANAGER'],
    terms:staff, orders:[...staff,'VENDOR'],reservations:site,permits:site,execution:site,
    delivery:['MANAGER','ENGINEER','ISSUER','SPONSOR','LEAD','REVIEWER','ROAD','UTILITY','VENDOR']
};
export const dutyFor=(grant,role)=>role==='VENDOR'?'VENDOR':grant?.duty;
export const canOpen=(id,grant,role)=>id==='notices'||!readers[id]||readers[id].includes(dutyFor(grant,role));
export function projectLink(id,g,params={}){
    return '/operations/'+id+'?'+new URLSearchParams({projectId:g.projectId,grant:g.grantId,...params});
}
export function homeFor(role,permissions=[]){
    if(permissions.includes('SITE_WORKSPACE'))return '/operations/dispatch';
    if(!permissions.length)return '/operations/parties';
    if(permissions.length===1&&permissions[0]==='VIEW_AUDIT_TRAIL')return '/operations/assurance';
    if(role==='PLATFORM_ADMIN')return '/profile';
    if(role==='VENDOR'&&permissions.includes('VIEW_ASSIGNED_WORK'))return '/my-work';
    if(role==='PROJECT_MANAGER'&&permissions.includes('VIEW_OVERVIEW'))return '/overview';
    return '/my-tasks';
}
export function projectChoices(grants,role,id,project,grantId){
    const choices=grants.filter(g=>canOpen(id,g,role));
    const match=choices.find(g=>(!project||g.projectId===project)&&(!grantId||g.grantId===grantId));
    // Never silently open a different project for a stale or revoked deep link.
    return {choices,match};
}

export function grantFor({activeGrant,grants,user},id,projectId){
    return [activeGrant,...grants].find(g=>g&&(!projectId||projectId===g.projectId)&&canOpen(id,g,user.role));
}
export function signInDestination(role,permissions,from){
    const home=homeFor(role,permissions);
    if(!from||['/operations/dispatch','/operations/assurance','/operations/parties'].includes(home))return home;
    const path=from.pathname;
    return typeof path==='string'&&/^\/(?![\/\\])/.test(path)&&!['/','/login','/overview'].includes(path)
        ?path+(from.search||'')+(from.hash||''):home;
}
