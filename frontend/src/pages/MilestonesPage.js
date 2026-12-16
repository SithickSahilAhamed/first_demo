import {RegisterLink} from '../components/layout/DutyActions';
import {DutyActions} from '../components/layout/DutyActions';
import {element,Fragment,localSignal,derive,observe,stable,reference,authState,themeState} from "../view";

import { Landmark, CheckCircle2, Clock, Lock, Info } from "../icons";
import { PageContainer } from '../components/layout/PageContainer';
import { PageHeader } from '../components/common/PageHeader';
import { MetricCard } from '../components/dashboard/MetricCard';
import { StatusBadge } from '../components/common/StatusBadge';
import { SearchInput } from '../components/common/SearchInput';
import { Modal } from '../components/common/Modal';
import {backendClient} from '../services/api';
import {allPages} from '../services/records';
export const MilestonesPage = () => {
    const [milestones,setMilestones]=localSignal([]);
    const [search, setSearch] = localSignal('');
    const [statusFilter, setStatusFilter] = localSignal('ALL');
    const [authSuccess, setAuthSuccess] = localSignal(null);
    const [confirmModalMilestone, setConfirmModalMilestone] = localSignal(null);
    const {user,hasPermission}=authState();
    const [error,setError]=localSignal('');
    const [busy,setBusy]=localSignal(false);
    const load=async()=>{
        try {
            const [rows,requests,payments]=await Promise.all([
                allPages(user.role==='VENDOR'?'/v1/milestones/vendor/me':'/v1/milestones'),
                hasPermission('REVIEW_PAYMENT_REQUEST')?allPages('/v1/payment-requests'):[],
                hasPermission('AUTHORIZE_PAYMENTS')?allPages('/v1/payments'):[]
            ]);
            setMilestones(rows.map(m=>{
                const outstanding=payments.find(p=>p.milestoneId===m.id && p.status==='AUTHORIZED');
                const request=outstanding?requests.find(r=>r.id===outstanding.paymentRequestId):requests.find(r=>r.milestoneId===m.id && r.status==='APPROVED');
                return {...m,request,outstanding,amount:m.milestoneValue,milestoneName:m.name,
                    workZoneName:m.assignments.map(a=>a.zoneName).join(', ')||m.projectName,pinCode:m.milestoneCode,
                    approvalStatus:m.authorizedAmount>=m.milestoneValue?'APPROVED':request||m.eligibleForPayment?'ELIGIBLE':'LOCKED',
                    paymentStatus:m.status==='PAID'?'DISBURSED':m.status,
                    inspectionStatus:request?.humanInspectionDecisionType||m.assignments.map(a=>a.releaseStatus).join(', ')||'PENDING'};
            }));
        } catch(e){setError(e.message)}
    };
    observe(()=>{load()},[user.id]);
    const formatCurrency=(val,currency)=>new Intl.NumberFormat('en-IN',{style:'currency',currency}).format(val);
    const total=fn=>[...new Set(milestones.map(m=>m.currency))].map(currency=>
        formatCurrency(milestones.filter(m=>m.currency===currency).reduce((sum,m)=>sum+fn(m),0),currency)).join(' / ')||'0';
    const totalAmount=total(m=>m.amount);
    const disbursedAmount=total(m=>m.settledAmount);
    const pendingAmount=total(m=>m.remainingBalance);
    const handleAuthorizeMilestone=async()=>{
        const request=confirmModalMilestone?.request;
        if(!request || busy)return;
        setBusy(true);
        setError('');
        try{
            const auth=confirmModalMilestone.outstanding||(await backendClient.post('/v1/finance/payment-requests/'+request.id+'/authorize',{idempotencyKey:'milestone-'+request.id})).data.data;
            await backendClient.post('/v1/payments/'+auth.id+'/simulate-settlement',{});
            setAuthSuccess('Simulated settlement recorded for '+request.paymentRequestCode+'. No money was transferred.');
        }catch(e){setError(e.message)}
        finally{setBusy(false);setConfirmModalMilestone(null);await load()}
    };
    const filtered = milestones.filter((m) => {
        const matchesSearch = m.id.toLowerCase().includes(search.toLowerCase()) || m.milestoneCode.toLowerCase().includes(search.toLowerCase()) ||
            m.milestoneName.toLowerCase().includes(search.toLowerCase()) ||
            m.vendorName.toLowerCase().includes(search.toLowerCase()) ||
            m.workZoneName.toLowerCase().includes(search.toLowerCase());
        const matchesStatus = statusFilter === 'ALL' || m.approvalStatus === statusFilter;
        return matchesSearch && matchesStatus;
    });
    return (element(PageContainer, null,
        element(PageHeader, { title: "Milestones & payments", subtitle: "Review sign-offs and simulated payments. No funds move.", badge: element("span", { className: "px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200" }, "Payment Simulation") }),
        element('nav',{className:'ip-actions mb-4'},
                element(RegisterLink,{id:'terms',label:'Agreement review'}),element(RegisterLink,{id:'orders',label:'Reviewed work orders'}),
                element(RegisterLink,{id:'packages',label:'Funding and packages'}),
                element(RegisterLink,{id:'notices',label:'Tender register'})),
        element(DutyActions,{}),
        element("div", { className: "mb-6 p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-3 text-xs text-ink-secondary" },
            element(Info, { className: "w-4 h-4 text-blue-600 shrink-0" }),
            element("div", null,
                element("span", { className: "font-bold text-ink-primary" }, "Stage 2 Financial Gateway Simulation:"),
                " Payment triggers simulate municipal escrow authorization. Production disbursement APIs and treasury accounting integration are planned for Stage 12.")),
        error && element('p',{role:'alert'},error),authSuccess && (element("div", { className: "mb-6 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2 animate-in fade-in" },
            element(CheckCircle2, { className: "w-4 h-4 text-emerald-600 shrink-0" }),
            element("span", null, authSuccess))),
        element("div", { className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-6" },
            element(MetricCard, { title: "Total Contract Value", value: totalAmount, subtitle: milestones.length+' milestone tranches', icon: Landmark, accentColor: "navy" }),
            element(MetricCard, { title: "Simulated Settlements", value: disbursedAmount, subtitle: "Certified completed works", icon: CheckCircle2, accentColor: "emerald" }),
            element(MetricCard, { title: "Pending Approval", value: pendingAmount, subtitle: "Awaiting inspection sign-off", icon: Clock, accentColor: "amber" }),
            element(MetricCard, { title: "Blocked Milestones", value: "\u20B9 14.0 Lakh", subtitle: "1 failed quality gate", icon: Lock, accentColor: "rose", alertBadge: "LOCKED" })),
        element("div", { className: "bg-white rounded-xl border border-surface-border shadow-card overflow-hidden" },
            element("div", { className: "p-4 border-b border-surface-border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3" },
                element("div", null,
                    element("h3", { className: "font-bold text-sm text-ink-primary" }, "Milestone Payment Authorization Queue"),
                    element("p", { className: "text-xs text-ink-secondary" }, "Strict payment gates release funds only after physical work verification")),
                element("div", { className: "flex items-center gap-2" },
                    element("select", { value: statusFilter, onChange: (e) => setStatusFilter(e.target.value), className: "text-xs px-2.5 py-1.5 border border-surface-border rounded-lg bg-slate-50 outline-none" },
                        element("option", { value: "ALL" }, "All Approvals"),
                        element("option", { value: "ELIGIBLE" }, "Eligible (Ready)"),
                        element("option", { value: "LOCKED" }, "Locked"),
                        element("option", { value: "APPROVED" }, "Approved"),
                        element("option", { value: "REJECTED" }, "Rejected")),
                    element(SearchInput, { value: search, onChange: setSearch, placeholder: "Search milestone, vendor, zone...", className: "w-48 sm:w-64" }))),
            element("div", { className: "overflow-x-auto" },
                element("table", { className: "w-full text-left text-xs" },
                    element("thead", { className: "bg-slate-50 border-b border-surface-border text-ink-muted uppercase tracking-wider font-semibold" },
                        element("tr", null,
                            element("th", { className: "py-3 px-4" }, "Milestone ID"),
                            element("th", { className: "py-3 px-4" }, "Milestone Scope"),
                            element("th", { className: "py-3 px-4" }, "Contractor"),
                            element("th", { className: "py-3 px-4" }, "Tranche Value"),
                            element("th", { className: "py-3 px-4" }, "QA Inspection"),
                            element("th", { className: "py-3 px-4" }, "Approval State"),
                            element("th", { className: "py-3 px-4" }, "Payment State"),
                            element("th", { className: "py-3 px-4 text-right" }, "Authorize"))),
                    element("tbody", { className: "divide-y divide-slate-100 text-ink-primary" }, filtered.map((m) => (element("tr", { key: m.id, className: "hover:bg-slate-50/70 transition-colors" },
                        element("td", { className: "py-3 px-4 font-mono font-bold text-blue-700" }, m.id),
                        element("td", { className: "py-3 px-4" },
                            element("p", { className: "font-semibold text-ink-primary" }, m.milestoneName),
                            element("p", { className: "text-[11px] text-ink-muted" },
                                m.workZoneName,
                                " (PIN: ",
                                m.pinCode,
                                ")")),
                        element("td", { className: "py-3 px-4 font-medium" }, m.vendorName),
                        element("td", { className: "py-3 px-4 font-bold text-ink-primary" }, formatCurrency(m.amount,m.currency)),
                        element("td", { className: "py-3 px-4" },
                            element(StatusBadge, { status: m.inspectionStatus, size: "sm" })),
                        element("td", { className: "py-3 px-4" },
                            element(StatusBadge, { status: m.approvalStatus, size: "sm" })),
                        element("td", { className: "py-3 px-4" },
                            element(StatusBadge, { status: m.paymentStatus, size: "sm" })),
                        element("td", { className: "py-3 px-4 text-right" }, m.request && hasPermission('AUTHORIZE_PAYMENTS') ? (element("button", { onClick: () => setConfirmModalMilestone(m), className: "px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] rounded-lg shadow-sm transition-colors" }, m.outstanding?"Complete simulation":"Authorize Release")) : m.status === 'PAID' ? (element("span", { className: "text-emerald-700 font-semibold text-[11px] flex items-center justify-end gap-1" },
                            element(CheckCircle2, { className: "w-3.5 h-3.5" }),
                            " Settled (simulated)")) : (element("span", { className: "text-rose-600 font-semibold text-[11px] flex items-center justify-end gap-1" },
                            element(Lock, { className: "w-3.5 h-3.5" }),
                            " Locked")))))))))),
        confirmModalMilestone && (element(Modal, { isOpen: !!confirmModalMilestone, onClose: () => setConfirmModalMilestone(null), title: "Authorize Milestone Disbursement", subtitle: `Release of funds for Milestone ${confirmModalMilestone.id}`, footer: element("div", { className: "flex gap-2" },
                element("button", { onClick: () => setConfirmModalMilestone(null), className: "px-3 py-1.5 text-xs text-ink-secondary hover:text-ink-primary" }, "Cancel"),
                element("button", { disabled:busy,onClick: handleAuthorizeMilestone, className: "px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold" },
                     "Confirm simulated settlement ",
                    formatCurrency(confirmModalMilestone.request.requestedAmount,confirmModalMilestone.currency))) },
            element("div", { className: "space-y-3 text-xs" },
                element("p", { className: "text-ink-secondary" }, "This records a simulated settlement only. No funds will move."),
                element("div", { className: "p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5" },
                    element("div", { className: "flex justify-between" },
                        element("span", { className: "text-ink-muted" }, "Milestone:"),
                        element("span", { className: "font-bold text-ink-primary" }, confirmModalMilestone.milestoneName)),
                    element("div", { className: "flex justify-between" },
                        element("span", { className: "text-ink-muted" }, "Contractor Entity:"),
                        element("span", { className: "font-semibold text-ink-primary" }, confirmModalMilestone.vendorName)),
                    element("div", { className: "flex justify-between" },
                        element("span", { className: "text-ink-muted" }, "QA Verification:"),
                        element("span", { className: "text-emerald-700 font-bold" }, confirmModalMilestone.inspectionStatus)),
                    element("div", { className: "flex justify-between border-t border-slate-200 pt-1.5" },
                        element("span", { className: "text-ink-muted" }, "Total Release Amount:"),
                        element("span", { className: "font-bold text-ink-primary text-sm" }, formatCurrency(confirmModalMilestone.request.requestedAmount,confirmModalMilestone.currency)))))))));
};
